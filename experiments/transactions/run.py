"""Run with Ubuntu Python 3 as mysql. No connection arguments or project credentials."""
import argparse
import time
from pathlib import Path

from sandbox import require, run_disposable

RC, RR, RU = 'READ COMMITTED', 'REPEATABLE READ', 'READ UNCOMMITTED'
STATE = ('SELECT units,(SELECT COUNT(*) FROM identity7.customers),'
         '(SELECT COUNT(*) FROM tx7.purchases),'
         '(SELECT COALESCE(SUM(total),0) FROM tx7.purchases) FROM tx7.stock WHERE product_id=1')
VALID = ('SELECT COUNT(*) FROM tx7.purchases p JOIN tx7.stock s USING(product_id,store_id) '
         'JOIN identity7.customers c USING(customer_id,store_id) '
         'WHERE p.total=p.qty*s.cents AND s.units+p.qty=10')
ROW = 'SELECT units FROM tx7.probe WHERE id=10'
RANGE = 'SELECT id FROM tx7.probe WHERE id BETWEEN 10 AND 30 ORDER BY id'
BASE = 'SELECT id,units FROM tx7.probe ORDER BY id'
INITIAL = '10\t10\n30\t30'
CHANGE = 'UPDATE tx7.probe SET units=7 WHERE id=10'
INSERT = 'INSERT INTO tx7.probe VALUES (20,20)'


def ms(start):
    return (time.perf_counter() - start) * 1000


class Study:
    def __init__(self, lab):
        self.lab = lab
        self.results = []
        self.trace = []

    def log(self, actor, action, value='OK'):
        self.trace.append(f'{len(self.trace)+1:02} {actor}> {action}  =>  {value}')

    def query(self, who, sql, expected='', error=None):
        conn = getattr(self.lab, who)
        conn.send(sql)
        value = conn.receive()
        shown = value.replace('\n', ' / ').replace('\t', ', ') or 'OK'
        self.log(conn.label, sql, shown)
        if error:
            require(value.startswith(f'ERROR {error} '), f'Expected error {error}, got {shown}')
        else:
            require(value == expected, f'{sql}: expected {expected!r}, got {shown}')
        return shown

    def run(self, title, level, objective, expected, scenario):
        self.trace = []
        self.wait = None
        started = time.perf_counter()
        try:
            for who in ('a', 'b', 'observer'):
                self.query(who, 'SELECT CONNECTION_ID()', str(getattr(self.lab, who).sid))
                self.query(who, 'SET SESSION TRANSACTION ISOLATION LEVEL ' + level)
                self.query(who, 'SELECT @@transaction_isolation', level.replace(' ', '-'))
            observed = scenario(level)
        except Exception as exc:
            print('FAIL', title, level, exc, *self.trace, sep='\n')
            raise
        elapsed = ms(started)
        wait = '—' if self.wait is None else f'{self.wait:.2f}'
        print(f'PASS {title} [{level}] {observed} | {elapsed:.2f} ms | B request ms: {wait}')
        self.results.append((title, level, objective, expected, observed, elapsed, wait, self.trace))

    def purchase(self, total=375):
        q = self.query
        q('a', 'START TRANSACTION')
        q('a', 'INSERT INTO identity7.customers VALUES (7,10)')
        q('a', 'UPDATE tx7.stock SET units=units-3 WHERE product_id=1 AND units>=3; SELECT ROW_COUNT()', '1')
        q('a', f'INSERT INTO tx7.purchases VALUES (1,7,10,1,3,{total})')
        q('a', STATE, f'7\t1\t1\t{total}')

    def atomicity(self, level):
        q = self.query
        q('observer', STATE, '10\t0\t0\t0')
        self.purchase()
        q('a', 'UPDATE tx7.stock SET units=-1 WHERE product_id=1', error=3819)
        q('a', STATE, '7\t1\t1\t375')
        q('b', STATE, '10\t0\t0\t0')
        q('a', 'ROLLBACK')
        q('observer', STATE, '10\t0\t0\t0')
        return '3819; private 7/1/1/375 → 10/0/0/0'

    def inconsistent(self, level):
        q = self.query
        q('observer', STATE, '10\t0\t0\t0')
        self.purchase(374)
        q('a', VALID, '0')
        q('a', 'ROLLBACK')
        q('observer', STATE, '10\t0\t0\t0')
        return '374 rejected; 10/0/0/0'

    def consistency(self, level):
        q = self.query
        q('observer', STATE, '10\t0\t0\t0')
        self.purchase()
        q('a', 'UPDATE tx7.purchases SET customer_id=99 WHERE id=1', error=1452)
        q('a', VALID, '1')
        q('a', 'COMMIT')
        q('observer', STATE, '7\t1\t1\t375')
        q('observer', VALID, '1')
        return '1452; 7/1/1/375 valid'

    def durability(self, level):
        q = self.query
        q('observer', STATE, '7\t1\t1\t375')
        q('observer', BASE, INITIAL)
        q('a', 'START TRANSACTION')
        q('a', 'INSERT INTO tx7.probe VALUES (50,50)')
        q('a', 'COMMIT')
        marker = 'SELECT units FROM tx7.probe WHERE id=50'
        q('observer', marker, '50')
        self.lab.stop()
        self.log('OS', 'SIGTERM private child and wait', 'exit 0')
        self.lab.start()
        self.log('OS', 'start new process with same directory', 'same UUID, private socket verified')
        q('observer', 'SET SESSION TRANSACTION ISOLATION LEVEL ' + level)
        q('observer', marker, '50')
        q('observer', STATE, '7\t1\t1\t375')
        q('observer', VALID, '1')
        q('observer', 'DELETE FROM tx7.probe WHERE id=50')
        q('observer', BASE, INITIAL)
        return '50 and 7/1/1/375 retained'

    def reset(self, expected):
        self.query('observer', BASE, expected)
        self.query('observer', 'DELETE FROM tx7.probe WHERE id IN (15,20,25)')
        self.query('observer', 'UPDATE tx7.probe SET units=10 WHERE id=10')
        self.query('observer', BASE, INITIAL)

    def dirty(self, level):
        q = self.query
        q('observer', BASE, INITIAL)
        q('a', 'START TRANSACTION')
        q('a', CHANGE)
        q('a', ROW, '7')
        q('b', 'START TRANSACTION')
        first = q('b', ROW, '7' if level == RU else '10')
        q('a', 'ROLLBACK')
        second = q('b', ROW, '10')
        q('b', 'COMMIT')
        q('observer', BASE, INITIAL)
        return f'{first} → {second}'

    def snapshot(self, level):
        q = self.query
        q('observer', BASE, INITIAL)
        q('a', 'START TRANSACTION')
        q('a', ROW, '10')
        q('a', RANGE, '10\n30')
        q('b', 'START TRANSACTION')
        q('b', CHANGE)
        q('b', INSERT)
        q('b', 'COMMIT')
        point = '7' if level == RC else '10'
        ids = '10\n20\n30' if level == RC else '10\n30'
        value = q('a', ROW, point)
        selected = q('a', RANGE, ids)
        current = q('a', ROW + ' FOR UPDATE', '7')
        q('a', RANGE + ' FOR UPDATE', '10\n20\n30')
        q('a', ROW, point)
        q('a', RANGE, ids)
        q('a', 'COMMIT')
        self.reset('10\t7\n20\t20\n30\t30')
        return f'{value}; [{selected}]; lock {current} + all 3'

    def blocking(self, level, gap=False):
        q = self.query
        q('observer', BASE, INITIAL)
        q('a', 'START TRANSACTION')
        if gap:
            # Fresh keys avoid duplicate checks against old delete-marked records.
            key = 15 if level == RC else 25
            q('a', RANGE + ' FOR UPDATE', '10\n30')
            statement = f'INSERT INTO tx7.probe VALUES ({key},{key})'
        else:
            q('a', ROW + ' FOR UPDATE', '10')
            q('a', CHANGE)
            statement = ROW + ' FOR UPDATE'
        q('b', 'START TRANSACTION')
        self.log('B', statement, 'sent asynchronously')
        start = time.perf_counter()
        self.lab.b.send(statement)
        if gap and level == RC:
            require(self.lab.b.receive() == '', 'Insert did not finish before A committed')
            self.wait = ms(start)
            self.log('B', 'insert completed before A released locks', f'{self.wait:.2f} ms')
            q('b', 'COMMIT')
            q('a', RANGE + ' FOR UPDATE', f'10\n{key}\n30')
            q('a', 'COMMIT')
            observed = 'insert before A commit'
        else:
            check = (
                'SELECT d.LOCK_MODE,d.LOCK_DATA FROM performance_schema.data_lock_waits w '
                'JOIN performance_schema.data_locks d ON d.ENGINE_LOCK_ID=w.REQUESTING_ENGINE_LOCK_ID '
                'JOIN performance_schema.threads r ON r.THREAD_ID=w.REQUESTING_THREAD_ID '
                'JOIN performance_schema.threads h ON h.THREAD_ID=w.BLOCKING_THREAD_ID '
                f'WHERE r.PROCESSLIST_ID={self.lab.b.sid} AND h.PROCESSLIST_ID={self.lab.a.sid} '
                "AND d.OBJECT_SCHEMA='tx7' AND d.OBJECT_NAME='probe' AND d.LOCK_STATUS='WAITING'")
            while True:
                waits = self.lab.observer.query(check)
                if waits:
                    break
                require(ms(start) < 3000, 'B → A wait not observed within 3 s')
                time.sleep(.005)
            self.log('Observer', check, f'{waits} after {ms(start):.2f} ms')
            if gap:
                require('INSERT_INTENTION' in waits, 'Range insert waited for a different reason')
            q('a', 'COMMIT')
            result = self.lab.b.receive()
            self.wait = ms(start)
            self.log('B', 'completed after A commit', f'{result or "OK"} in {self.wait:.2f} ms')
            require(result == ('' if gap else '7'), 'Unexpected blocked statement result')
            q('b', 'COMMIT')
            observed = 'B waited; ' + ('insert succeeded' if gap else 'read 7')
        self.reset(f'10\t10\n{key}\t{key}\n30\t30' if gap else '10\t7\n30\t30')
        return observed


def execute(lab):
    version = lab.observer.query('SELECT VERSION(),@@innodb_flush_log_at_trx_commit,@@sync_binlog,@@log_bin')
    print('Server, flush policy, sync_binlog, log_bin:', version)
    s = Study(lab)
    s.run('Atomicity', RR, 'Undo a cross-schema checkout after a failed CHECK.',
          '3819; rollback restores 10/0/0/0', s.atomicity)
    s.run('Invalid total', RR, 'Reject a positive but mispriced purchase in application logic.',
          '374 fails the 375-cent rule; no residue', s.inconsistent)
    s.run('Consistency', RR, 'Reject an orphan, then commit a valid relationship and inventory balance.',
          '1452; 7/1/1/375 valid', s.consistency)
    s.run('Durability', RR, 'Check the committed purchase and a new marker across clean restart.',
          '50 and 7/1/1/375 retained', s.durability)
    for level in (RU, RC, RR):
        s.run('Dirty read', level, 'Read before and after A rolls back.',
              '7 → 10' if level == RU else '10 → 10', s.dirty)
    for level in (RC, RR):
        s.run('Snapshot', level, 'Compare point and range reads after B commits an update and insert.',
              ('7 and 3 IDs' if level == RC else '10 and 2 IDs') + '; locking 7 and 3 IDs', s.snapshot)
        s.run('Row lock', level, 'Observe B waiting on a single locked primary key.',
              'wait then read 7', s.blocking)
        s.run('Range lock', level, 'Test an insert inside a locked primary-key range.',
              'finish before A commits' if level == RC else 'wait until A commits',
              lambda iso: s.blocking(iso, gap=True))
    return version, s.results


def report(version, results):
    lines = ['# Phase 7 measured results', '',
             'MySQL version, innodb_flush_log_at_trx_commit, sync_binlog, log_bin: '
             + version.replace('\t', ' / '), '',
             'State tuple: stock / customers / purchases / cents. Probe starts with IDs 10 and 30.',
             'The B column measures dispatch through completion for the contention probes, including observer work.',
             'Elapsed includes setup checks and reset, excluding initial server creation and final cleanup.', '',
             '| Scenario | Isolation | Expected | Observed | Elapsed ms | B ms | Result |',
             '|---|---|---|---|---:|---:|---|']
    for title, level, _, expectation, actual, elapsed, wait, _ in results:
        lines.append(f'| {title} | {level} | {expectation} | {actual} | {elapsed:.2f} | {wait} | PASS |')
    lines += ['', '## Session traces', '',
              'Each line records a completed SQL statement unless marked asynchronous. '
              'Rows are separated by / and columns by commas. Only the positive lock poll is shown. '
              'Initialization SQL is in fixture.sql. See README.md for interpretation.']
    for title, level, objective, _, _, _, _, trace in results:
        lines += ['', f'### {title} — {level}', '', objective, '', '~~~text', *trace, '~~~']
    return '\n'.join(lines) + '\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--record', action='store_true', help='replace RESULTS.md only on success')
    args = parser.parse_args()
    version, results = run_disposable(execute)
    if args.record:
        Path(__file__).with_name('RESULTS.md').write_text(report(version, results), encoding='utf-8')
    print(f'{len(results)} PASS; disposable directory removed')
