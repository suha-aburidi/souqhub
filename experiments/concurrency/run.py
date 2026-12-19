"""Phase 8. Run under the Ubuntu mysql OS account with python3 -B."""
import argparse
import math
import os
import pwd
import select
import signal
import statistics
import subprocess
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / 'transactions'))
from sandbox import Sandbox, Session, require

BEGIN = 'START TRANSACTION'
READ = 'SELECT units FROM cc8.stock WHERE product_id=1'
LOCK = READ + ' FOR UPDATE'
TAKE = 'UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()'
DEC2 = 'UPDATE cc8.stock SET units=units-1 WHERE product_id=2'
STATE = ('SELECT (SELECT units FROM cc8.stock WHERE product_id=1),'
         '(SELECT units FROM cc8.stock WHERE product_id=2),'
         '(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),'
         '(SELECT COUNT(*) FROM cc8.receipts)')
BAD = ('SELECT COUNT(*) FROM cc8.orders o LEFT JOIN cc8.items i ON o.id=i.order_id '
       'WHERE i.order_id IS NULL OR o.total_cents<>125*i.qty OR i.qty<>1')
SERVER = ('SELECT VERSION(),@@innodb_deadlock_detect,@@innodb_rollback_on_timeout,'
          '@@innodb_flush_log_at_trx_commit,@@sync_binlog,@@log_bin,@@performance_schema')
DEADLOCKS = "SELECT COUNT FROM information_schema.innodb_metrics WHERE NAME='lock_deadlocks' AND STATUS='enabled'"
CLOCK = time.perf_counter
ATTEMPTS, STOCK, REPS = 200, 150, 3


def elapsed(start):
    return (CLOCK() - start) * 1000


def order(number, customer, product=1):
    return (f'INSERT INTO cc8.orders VALUES ({number},{customer},125); '
            f'INSERT INTO cc8.items VALUES ({number},{product},1)')


def reset(observer, units):
    # Clear delete-marked index records before reusing the same IDs in another trial.
    observer.query('SET SESSION foreign_key_checks=0')
    try:
        for name in ('receipts', 'items', 'orders'):
            observer.query('TRUNCATE TABLE cc8.' + name)
    finally:
        observer.query('SET SESSION foreign_key_checks=1')
    observer.query(f'UPDATE cc8.stock SET units=IF(product_id=1,{units},10)')
    require(observer.query(STATE) == f'{units}\t10\t0\t0\t0', 'Reset failed')


def configure(lab, conn):
    row = conn.query('SELECT @@datadir,@@socket,@@skip_networking,@@server_uuid,CONNECTION_ID()')
    data, socket, private, uuid, sid = row.split('\t')
    require(Path(data) == lab.data and Path(socket) == lab.socket and private == '1'
            and uuid == lab.uuid, 'Wrong instance')
    conn.sid = int(sid)
    conn.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ')
    conn.query('SET SESSION innodb_lock_wait_timeout=5,lock_wait_timeout=5')
    require(conn.query('SELECT @@transaction_isolation,@@autocommit') == 'REPEATABLE-READ\t1',
            'Unexpected session settings')


class Schedule:
    def __init__(self, lab):
        self.db = lab.observer
        self.actors = lab.sessions[:2] + lab.sessions[3:4]
        self.a, self.b, self.c = self.actors
        self.results = []
        self.details = []

    def note(self, conn, text):
        self.log.append(f'{elapsed(self.started):9.3f} ms {conn.label}> {text}')

    def send(self, conn, sql):
        self.note(conn, sql)
        conn.send(sql)

    def finish(self, conn, expected=''):
        value = conn.receive()
        self.note(conn, '=> ' + (value or 'OK'))
        if expected is not None:
            require(value == str(expected), f'Expected {expected!r}, observed {value!r}')
        return value

    def q(self, conn, sql, expected=''):
        self.send(conn, sql)
        return self.finish(conn, expected)

    def wait_edge(self, blocked, holder):
        sql = ('SELECT d.OBJECT_NAME,d.LOCK_MODE,d.LOCK_DATA FROM performance_schema.data_lock_waits w '
               'JOIN performance_schema.data_locks d ON w.REQUESTING_ENGINE_LOCK_ID=d.ENGINE_LOCK_ID '
               'JOIN performance_schema.threads r ON w.REQUESTING_THREAD_ID=r.THREAD_ID '
               'JOIN information_schema.innodb_trx h ON w.BLOCKING_ENGINE_TRANSACTION_ID=h.trx_id '
               f'WHERE r.PROCESSLIST_ID={blocked.sid} AND h.trx_mysql_thread_id={holder.sid} '
               "AND d.OBJECT_SCHEMA='cc8' AND d.LOCK_STATUS='WAITING'")
        limit = CLOCK() + 2
        while CLOCK() < limit:
            row = self.db.query(sql)
            if row:
                self.note(self.db, f'{sql} => {blocked.label} waits for {holder.label}: {row}')
                return
            time.sleep(.003)
        raise RuntimeError('No matching wait edge')

    def case(self, title, units, prediction, action, final):
        reset(self.db, units)
        self.log = []
        self.started = CLOCK()
        try:
            self.q(self.db, STATE, f'{units}\t10\t0\t0\t0')
            actual = action()
            self.q(self.db, STATE, '\t'.join(map(str, final)))
            self.q(self.db, BAD, 0)
            self.q(self.db, "SELECT COUNT(*) FROM performance_schema.data_locks WHERE OBJECT_SCHEMA='cc8'", 0)
        except Exception:
            print('FAIL', title, *self.log, sep='\n')
            raise
        duration = elapsed(self.started)
        print(f'PASS {title}: {actual} ({duration:.2f} ms)', flush=True)
        self.results.append(f'| {title} | {prediction} | {actual} | {duration:.2f} | PASS |')
        self.details.extend(['', '### ' + title, '', '~~~text', *self.log, '~~~'])

    def lost(self, safe):
        for conn in (self.a, self.b):
            self.q(conn, BEGIN)
            self.q(conn, READ, 10)
        for conn, qty in ((self.a, 2), (self.b, 3)):
            rhs = f'units-{qty}' if safe else str(10 - qty)
            self.q(conn, f'UPDATE cc8.stock SET units={rhs} WHERE product_id=1')
            self.q(conn, 'COMMIT')
        end = self.q(self.db, READ, 5 if safe else 7)
        return f'10 − 2 − 3, stored {end}'

    def sales(self, safe):
        # Every buyer has made its decision or started before any deduction commits.
        for conn in self.actors:
            self.q(conn, BEGIN)
            if not safe:
                self.q(conn, READ, 2)
        for conn in self.actors:
            self.send(conn, TAKE if safe else 'UPDATE cc8.stock SET units=1 WHERE product_id=1')
        pending = list(self.actors)
        counts = []
        while pending:
            ready = select.select([x.process.stdout for x in pending], [], [], 7)[0]
            require(ready, 'No buyer acquired the stock row')
            conn = next(x for x in pending if x.process.stdout in ready)
            pending.remove(conn)
            affected = self.finish(conn, None if safe else '')
            if safe:
                require(affected in ('0', '1'), 'Expected affected-row count')
                counts.append(int(affected))
                if affected == '0':
                    self.q(conn, 'ROLLBACK')
                    continue
            n = self.actors.index(conn) + 1
            self.q(conn, order(n, n))
            self.q(conn, 'COMMIT')
        if safe:
            require(sorted(counts) == [0, 1, 1], 'Wrong acceptance count')
            return 'ROW_COUNT 1,1,0; two sold, zero left'
        return 'three sold from two, one still shown'

    def pessimistic(self):
        a, b = self.a, self.b
        self.q(a, BEGIN)
        self.q(a, LOCK, 2)
        self.q(b, BEGIN)
        t = CLOCK()
        self.send(b, LOCK)
        self.wait_edge(b, a)
        self.q(a, TAKE, 1)
        self.q(a, order(1, 1))
        self.q(a, 'COMMIT')
        self.finish(b, 1)
        duration = elapsed(t)
        self.q(b, TAKE, 1)
        self.q(b, order(2, 2))
        self.q(b, 'COMMIT')
        return f'B observed 1 after {duration:.2f} ms; final 0'

    def cycle(self, ordered):
        a, b = self.a, self.b
        before = int(self.q(self.db, DEADLOCKS, None))
        self.q(a, BEGIN)
        self.q(b, BEGIN)
        self.q(a, TAKE, 1)
        if ordered:
            self.send(b, TAKE)
            self.wait_edge(b, a)
            self.q(a, DEC2)
            self.q(a, 'COMMIT')
            self.finish(b, 1)
            self.q(b, DEC2)
            self.q(b, 'COMMIT')
            outcome = 'two commits, 8/8'
        else:
            self.q(b, DEC2)
            self.send(a, DEC2)
            self.wait_edge(a, b)
            self.send(b, TAKE)
            ra, rb = self.finish(a, None), self.finish(b, None)
            if ra.startswith('ERROR 1213 ') and rb == '1':
                loser, winner = a, b
            elif rb.startswith('ERROR 1213 ') and ra == '':
                loser, winner = b, a
            else:
                raise RuntimeError('Expected one InnoDB deadlock victim')
            # The victim must already have lost its first decrement before explicit cleanup.
            self.q(loser, STATE, '10\t10\t0\t0\t0')
            self.q(loser, 'ROLLBACK')
            self.q(winner, 'COMMIT')
            outcome = f'1213 victim {loser.label}, {winner.label} committed, 9/9'
        self.q(self.db, DEADLOCKS, before + int(not ordered))
        return outcome

    def timeout(self, retry):
        a, b = self.a, self.b
        self.q(b, 'SET SESSION innodb_lock_wait_timeout=1')
        self.q(a, BEGIN)
        self.q(a, LOCK, 10)
        for attempt in range(1, 4 if retry else 2):
            self.q(b, BEGIN)
            self.q(b, DEC2)
            t = CLOCK()
            self.send(b, TAKE)
            if attempt == 1:
                self.wait_edge(b, a)
            result = self.finish(b, None)
            if result == '1':
                require(attempt == 2, 'Unexpected attempt number')
                self.q(b, 'COMMIT')
                break
            require(result.startswith('ERROR 1205 ') and attempt == 1, 'Expected one real timeout')
            delay = elapsed(t)
            self.q(b, 'SELECT units FROM cc8.stock WHERE product_id=2', 9)
            self.q(b, 'ROLLBACK')
            self.q(a, 'COMMIT')
            self.q(self.db, STATE, '10\t10\t0\t0\t0')
        self.q(b, 'SET SESSION innodb_lock_wait_timeout=5')
        return f'1205 at {delay:.2f} ms; retries={attempt-1}; ' + ('9/9' if retry else '10/10')

    def duplicate(self, conflict):
        a, b = self.a, self.b
        key = 'k2' if conflict else 'k'
        insert = f"INSERT INTO cc8.receipts VALUES (7,'{key}','sku1',1)"
        lookup = f"SELECT payload,order_id FROM cc8.receipts WHERE customer_id=7 AND request_key='{key}'"
        self.q(a, BEGIN)
        self.q(a, TAKE, 1)
        self.q(a, lookup)
        self.q(a, order(1, 7))
        self.q(b, BEGIN)
        if conflict:
            # Disjoint SKU: both carts can do work before the receipt uniqueness check.
            self.q(b, DEC2)
            self.q(b, lookup)
            self.q(b, order(2, 7, 2))
            self.q(a, insert)
            self.send(b, "INSERT INTO cc8.receipts VALUES (7,'k2','sku2',2)")
        else:
            self.q(a, insert)
            self.send(b, LOCK)
        self.wait_edge(b, a)
        self.q(a, 'COMMIT')
        if conflict:
            require(self.finish(b, None).startswith('ERROR 1062 '), 'Expected duplicate receipt')
            self.q(b, 'ROLLBACK')
            self.q(b, BEGIN)
        else:
            self.finish(b, 9)
        payload, original = self.q(b, lookup, 'sku1\t1').split('\t')
        same = payload == ('sku2' if conflict else 'sku1')
        require(same != conflict, 'Wrong receipt decision')
        self.q(b, 'COMMIT')
        self.q(self.db, 'SELECT customer_id FROM cc8.orders WHERE id=1', 7)
        return ('replay order ' + original) if same else '1062, rollback, payload conflict'

    def run(self):
        self.case('A1 Stale assignment', 10, 'lost decrement, 7', lambda: self.lost(False), (7,10,0,0,0))
        self.case('A2 Relative updates', 10, 'both applied, 5', lambda: self.lost(True), (5,10,0,0,0))
        self.case('B Unsafe admission', 2, '3 sales exceed 2 units', lambda: self.sales(False), (1,10,3,3,0))
        self.case('C Lock first', 2, 'B waits then sees 1', self.pessimistic, (0,10,2,2,0))
        self.case('D Conditional', 2, '2 accepted, 1 denied', lambda: self.sales(True), (0,10,2,2,0))
        self.case('E Opposite order', 10, '1 deadlock, 1 commit', lambda: self.cycle(False), (9,9,0,0,0))
        self.case('F Same order', 10, 'wait, 0 deadlocks', lambda: self.cycle(True), (8,8,0,0,0))
        self.case('G Timeout', 10, '1205, full rollback', lambda: self.timeout(False), (10,10,0,0,0))
        self.case('H Bounded retry', 10, '1 retry, 1 commit', lambda: self.timeout(True), (9,9,0,0,0))
        self.case('I1 Same payload', 10, '1 order, 1 replay', lambda: self.duplicate(False), (9,10,1,1,1))
        self.case('I2 Different payload', 10, '1 order, 1 conflict', lambda: self.duplicate(True), (9,10,1,1,1))


def request(conn, strategy, number, customer):
    started = CLOCK()
    try:
        conn.query(BEGIN)
        if strategy == 'lock' and int(conn.query(LOCK)) == 0:
            conn.query('ROLLBACK')
            return 'empty', elapsed(started)
        affected = conn.query(TAKE)
        if affected == '0' and strategy == 'atomic':
            conn.query('ROLLBACK')
            return 'empty', elapsed(started)
        require(affected == '1', 'Unexpected update count')
        conn.query(order(number, customer))
        conn.query('COMMIT')
        return 'sold', elapsed(started)
    except RuntimeError as error:
        conn.query('ROLLBACK')
        for code in ('1213', '1205'):
            if str(error).startswith('ERROR ' + code + ' '):
                return code, elapsed(started)
        raise


def trial(lab, clients, strategy, count, units):
    reset(lab.observer, units)
    n = len(clients)
    gate = threading.Barrier(n, timeout=10)
    samples = []

    def worker(index):
        gate.wait()
        start = CLOCK()
        batch = []
        for number in range(index+1, count+1, n):
            status, latency = request(clients[index], strategy, number, index+1)
            batch.append((number, status, latency))
        return start, CLOCK(), batch

    with ThreadPoolExecutor(max_workers=n) as pool:
        jobs = [pool.submit(worker, i) for i in range(n)]
        runs = [job.result(timeout=120) for job in jobs]
    seconds = max(end for _, end, _ in runs) - min(start for start, _, _ in runs)
    for _, _, batch in runs:
        samples.extend(batch)
    sold = sorted((k, (k-1) % n + 1) for k, status, _ in samples if status == 'sold')
    stored = lab.observer.query('SELECT o.id,o.customer_id FROM cc8.orders o JOIN cc8.items i '
                                'ON i.order_id=o.id WHERE i.product_id=1 ORDER BY o.id')
    actual = [tuple(map(int, line.split())) for line in stored.splitlines()]
    remaining = units - len(sold)
    checks = [len(samples) == count, sold == actual, remaining == 0,
              lab.observer.query(STATE) == f'{remaining}\t10\t{len(sold)}\t{len(sold)}\t0',
              lab.observer.query(BAD) == '0']
    require(all(checks), f'Invariant violation: {checks}')
    return seconds, samples, remaining


def metrics(n, strategy, repeat, runs):
    seconds = sum(r[0] for r in runs)
    samples = [entry for _, batch, _ in runs for entry in batch]
    latency = sorted(x[2] for x in samples)
    codes = [x[1] for x in samples]
    size = len(samples)
    values = [n, strategy, repeat, size, *(codes.count(k) for k in ('sold','empty','1213','1205')),
              f'{seconds:.4f}', f'{size/seconds:.2f}', f'{statistics.median(latency):.3f}',
              f'{latency[math.ceil(.95*size)-1]:.3f}', f'{latency[math.ceil(.99*size)-1]:.3f}',
              runs[-1][2], 0, 'PASS']
    return '| ' + ' | '.join(map(str, values)) + ' |'


def benchmark(lab, clients):
    header = ['| Clients | Strategy | Run | Requests | Sold | Empty | 1213 | 1205 | Seconds | Req/s | Median ms | p95 ms | p99 ms | Left/run | Violations | Result |',
              '|' + '---|' * 16]
    summary, raw = [], []
    for i, n in enumerate((2, 5, 10, 20)):
        groups = {'lock': [], 'atomic': []}
        for strategy in groups:
            trial(lab, clients[:n], strategy, n*2, n)
        for rep in range(REPS):
            sequence = list(groups)
            if (rep + i) % 2:
                sequence.reverse()
            for strategy in sequence:
                result = trial(lab, clients[:n], strategy, ATTEMPTS, STOCK)
                groups[strategy].append(result)
                raw.append(metrics(n, strategy, rep+1, [result]))
        for strategy in groups:
            summary.append(metrics(n, strategy, 'pooled', groups[strategy]))
            print(summary[-1], flush=True)
    return ['## J · Pooled trials', '', *header, *summary, '', '## Individual trials in execution order',
            '', *header, *raw]


def study(lab):
    for i in range(2, 20):
        lab.sessions.append(Session(lab, 'C' if i == 2 else f'worker{i+1}'))
    for conn in lab.sessions:
        configure(lab, conn)
    ids = [conn.sid for conn in lab.sessions]
    require(len(set(ids)) == 21, 'Sessions are not independent')
    config = lab.observer.query(SERVER)
    require(config.split('\t')[1:3] == ['1', '0'], 'Requires deadlock detection and statement timeout rollback')
    for sql in (HERE / 'fixture.sql').read_text().split(';'):
        if sql.strip():
            lab.observer.query(sql)
    schedules = Schedule(lab)
    schedules.run()
    clients = [s for s in lab.sessions if s != lab.observer]
    tables = benchmark(lab, clients)
    return '\n'.join([
        '# Phase 8 · Measured results', '', 'See [method and interpretation](README.md).',
        'Each scenario uses REPEATABLE READ. Time units are milliseconds unless specified.',
        '', '~~~text', SERVER, config,
        'Connection IDs (A, B, Observer, C, then other workers): ' + str(ids),
        '~~~', '', '## A–I · Controlled schedules', '',
        '| Case | Expected | Observed | ms | Verdict |', '|---|---|---|---:|---|',
        *schedules.results, '', *tables, '', '## SQL trace', '',
        'Time from case start. State columns: units 1, units 2, orders, items, receipts. '
        'Only positive wait polls are shown. Each => line is a completion on that session.',
        *schedules.details, ''
    ])


def run():
    require(pwd.getpwuid(os.getuid()).pw_name == 'mysql', 'Run under the Ubuntu mysql OS user')
    with tempfile.TemporaryDirectory(prefix='sqcc8_', dir='/tmp') as root:
        lab = Sandbox(Path(root))
        subprocess.run([*lab.args, '--initialize-insecure'], check=True, timeout=60, **lab.context)
        try:
            lab.start()
            require(lab.observer.query('SHOW DATABASES').splitlines() ==
                    ['information_schema','mysql','performance_schema','sys'], 'Not a fresh server')
            return study(lab)
        finally:
            lab.stop()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--record', action='store_true')
    args = parser.parse_args()
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    result = run()
    if args.record:
        (HERE / 'RESULTS.md').write_text(result, encoding='utf-8')
    print('11 schedules and 24 measured trials passed. Disposable resources removed.')
