"""Ubuntu 24.04. Standalone local T06 instance. Run from the extracted folder."""
from pathlib import Path
import os, subprocess as sp, sys
ROOT=Path(__file__).resolve().parent
HOME=Path.home()/'souqhub-t06-lab'
SOCK=HOME/'mysql.sock'
DATA=HOME/'data'
os.umask(0o077)
def call(args,**kw):
    return sp.run(args,check=True,**kw)
def guard():
    if HOME.is_symlink() or not (HOME/'owner-t06').is_file() or HOME.stat().st_mode & 0o077:
        raise RuntimeError('Expected a private T06 directory')
def mysql(sql):
    guard()
    return call(['mysql','--no-defaults','--protocol=SOCKET','--socket='+str(SOCK),'-uroot',
                 '--local-infile','--batch','--raw','--skip-column-names'],cwd=HOME,
                input=sql,text=True,stdout=sp.PIPE).stdout
def start():
    guard()
    if not SOCK.exists():
        call(['mysqld','--no-defaults','--datadir='+str(DATA),'--socket='+str(SOCK),
          '--pid-file='+str(HOME/'server.pid'),'--log-error='+str(HOME/'server.log'),
          '--skip-networking','--mysqlx=OFF','--skip-log-bin','--secure-file-priv=NULL',
          '--local-infile=ON','--innodb-buffer-pool-size=512M','--daemonize'],cwd=HOME)
    assert mysql('SELECT @@datadir;').strip().rstrip('/')==str(DATA)
def prepare():
    HOME.mkdir(mode=0o700)
    (HOME/'owner-t06').touch()
    call(['mysqld','--no-defaults','--initialize-insecure','--datadir='+str(DATA),
          '--log-error='+str(HOME/'server.log')],cwd=HOME)
    start()
    mysql((ROOT/'01_schema.sql').read_text())
def load():
    start()
    assert mysql('SELECT COUNT(*) FROM t06_bana.orders_plain;').strip()=='0'
    source=['mysql','--no-defaults','--host=127.0.0.1','-uapp','--password','--quick','--batch','--raw',
            '--skip-column-names','shopdb','-e',
            'START TRANSACTION READ ONLY; SELECT id,tenant_id,store_id,created_at,status,currency,total FROM orders ORDER BY id; COMMIT;']
    fds=()
    if not sys.stdin.isatty():
        source.remove('--password')
        source.remove('--no-defaults')
        fd=os.memfd_create('mysql-options')
        os.fchmod(fd,0o600)
        os.write(fd,sys.stdin.buffer.read())
        os.lseek(fd,0,0)
        fds=(fd,)
        source.insert(1,'--defaults-file=/proc/self/fd/'+str(fd))
    tmp=HOME/'orders.tsv'
    try:
        with tmp.open('xb') as f:
            call(source,stdout=f,pass_fds=fds)
        with tmp.open('rb') as f:
            n=sum(1 for _ in f)
        print('Exported rows',n,flush=True)
        if n!=1200000: raise RuntimeError('Expected scale 0.2 lab')
        result=mysql((ROOT/'02_load.sql').read_text())
        print(result,flush=True)
        if result.splitlines()[0]!='0': raise RuntimeError('Load warnings')
    finally:
        tmp.unlink(missing_ok=True)
if __name__=='__main__':
    mode=sys.argv[1]
    if mode=='prepare': prepare()
    elif mode=='load': load()
    elif mode=='start': start()
    elif mode=='stop':
        guard()
        call(['mysqladmin','--no-defaults','--protocol=SOCKET','--socket='+str(SOCK),'-uroot','shutdown'])
    else: raise ValueError('Use prepare, load, start or stop')
