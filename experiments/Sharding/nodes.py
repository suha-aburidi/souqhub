"""Private Ubuntu sockets only. Baseline is the existing T06 copy."""
import os, subprocess as sp, sys, filecmp
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
os.umask(0o077)
ROOT=Path(__file__).resolve().parent
BASE=Path.home()/'souqhub-t06-lab'
HOME=Path.home()/'souqhub-shards'
NODES=[HOME/'s0',HOME/'s1',BASE]
def route(tenant):
    if type(tenant) is not int or tenant<=0: raise ValueError('Invalid tenant')
    return tenant%2
def guard(d):
    marker='owner-t06' if d==BASE else 'owner-shard'
    if d.resolve()!=d or not (d/marker).is_file() or d.stat().st_mode & 0o077:
        raise RuntimeError('Missing or unsafe private lab folder: '+str(d))
def client(d,tool='mysql'):
    guard(d)
    return [tool,'--no-defaults','--protocol=SOCKET','--socket='+str(d/'mysql.sock'),'-uroot']
def sql(d,text):
    return sp.run(client(d)+['--batch','--raw','-N','--local-infile'],input=text,text=True,
                  check=True,cwd=d,stdout=sp.PIPE).stdout.strip()
def start(d):
    guard(d)
    if not (d/'mysql.sock').exists():
        sp.run(['mysqld','--no-defaults','--datadir='+str(d/'data'),'--socket='+str(d/'mysql.sock'),
          '--pid-file='+str(d/'server.pid'),'--log-error='+str(d/'server.log'),
          '--skip-networking','--mysqlx=OFF','--skip-log-bin','--secure-file-priv=NULL',
          '--local-infile=ON','--innodb-buffer-pool-size='+('512M' if d==BASE else '256M'),
          '--daemonize'],cwd=d,check=True)
    assert sql(d,'SELECT @@datadir;').rstrip('/')==str(d/'data')
def start_all():
    with ThreadPoolExecutor(3) as pool: list(pool.map(start,NODES))
def stop(d):
    if (d/'mysql.sock').exists():
        sp.run(client(d,'mysqladmin')+['shutdown'],check=True)
def export(d,query,path):
    with path.open('xb') as out:
        sp.run(client(d)+['--batch','--raw','--quick','-N','-e','START TRANSACTION READ ONLY; '+query+'; COMMIT;'],stdout=out,check=True)
def build(i):
    d=NODES[i]
    d.mkdir(mode=0o700)
    (d/'owner-shard').touch()
    sp.run(['mysqld','--no-defaults','--initialize-insecure','--datadir='+str(d/'data'),
            '--log-error='+str(d/'server.log')],check=True,cwd=d)
    start(d)
    first,second=d/'subset.tsv',d/'loaded.tsv'
    try:
        export(BASE,f'SELECT * FROM t06_bana.orders_plain WHERE MOD(tenant_id,2)={i} ORDER BY id,created_at',first)
        result=sql(d,(ROOT/'schema.sql').read_text())
        assert result.splitlines()[0]=='0' and result.endswith('OK'),result
        export(d,'SELECT * FROM shard_lab.orders_plain ORDER BY id,created_at',second)
        assert filecmp.cmp(first,second,shallow=False)
        print('Shard',i,'byte-identical ordered rows',first.stat().st_size,flush=True)
        (d/'verified').write_text('Ordered seven-column export equals source subset byte for byte. No load warnings.')
    finally:
        first.unlink(missing_ok=True)
        second.unlink(missing_ok=True)
if __name__=='__main__':
    if sys.argv[1]=='prepare':
        start(BASE)
        assert sql(BASE,'SELECT COUNT(*) FROM t06_bana.orders_plain;')=='1200000'
        HOME.mkdir(mode=0o700)
        with ThreadPoolExecutor(2) as pool: list(pool.map(build,range(2)))
    elif sys.argv[1]=='start': start_all()
    elif sys.argv[1]=='stop':
        with ThreadPoolExecutor(3) as pool: list(pool.map(stop,NODES))
    else: raise ValueError('prepare / start / stop')
