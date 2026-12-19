"""Private WSL InnoDB server and independent, bounded mysql CLI sessions."""
import os
import pwd
import select
import subprocess as sp
import tempfile
import time
from pathlib import Path


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


class Session:
    def __init__(self, lab, label):
        self.label = label
        self.process = sp.Popen(
            ['mysql', *lab.client, '--batch', '--raw', '--skip-column-names',
             '--unbuffered', '--force', '--skip-reconnect'],
            stdin=sp.PIPE, stdout=sp.PIPE, stderr=sp.STDOUT, **lab.context)
        self.pending = False

    def send(self, sql):
        require(not self.pending, 'Session already busy')
        self.pending = True
        self.process.stdin.write((sql + ";\nSELECT 'tx7_end';\n").encode())
        self.process.stdin.flush()

    def receive(self):
        limit = time.monotonic() + 9
        buf = b''
        while not buf.endswith(b'tx7_end\n'):
            ready = select.select([self.process.stdout], [], [], max(0, limit - time.monotonic()))[0]
            require(ready, 'Client response deadline exceeded')
            chunk = os.read(self.process.stdout.fileno(), 65536)
            require(chunk, 'mysql session ended unexpectedly')
            buf += chunk
        self.pending = False
        return buf[:-len(b'tx7_end\n')].decode().strip()

    def query(self, sql):
        self.send(sql)
        result = self.receive()
        require('ERROR ' not in result, result)
        return result

    def close(self):
        self.process.stdin.close()
        try:
            self.process.wait(timeout=2)
        except sp.TimeoutExpired:
            self.process.kill()
            self.process.wait(timeout=3)
        self.process.stdout.close()


class Sandbox:
    def __init__(self, root):
        self.data = root / 'data'
        self.socket = root / 'lab.sock'
        self.pid = root / 'lab.pid'
        self.client = ['--no-defaults', '--protocol=SOCKET', '--socket=' + str(self.socket),
                       '--connect-timeout=2', '--user=root']
        self.context = dict(cwd=root, env={'PATH': '/usr/sbin:/usr/bin:/bin', 'HOME': str(root),
                                            'MYSQL_TEST_LOGIN_FILE': str(root / 'no-login-file')})
        self.args = ['/usr/sbin/mysqld', '--no-defaults', '--datadir=' + str(self.data),
                     '--socket=' + str(self.socket), '--pid-file=' + str(self.pid),
                     '--skip-networking', '--mysqlx=OFF', '--secure-file-priv=NULL',
                     '--log-error=' + str(root / 'lab.log'), '--performance-schema=ON']
        self.sessions = []
        self.server = None
        self.uuid = None

    def start(self):
        self.server = sp.Popen(self.args, **self.context)
        deadline = time.monotonic() + 25
        while time.monotonic() < deadline:
            require(self.server.poll() is None, 'Disposable mysqld failed to start')
            if self.socket.is_socket() and self.pid.exists():
                ping = sp.run(['mysqladmin', *self.client, 'ping'], capture_output=True,
                              timeout=4, **self.context)
                if ping.returncode == 0:
                    break
            time.sleep(.05)
        else:
            raise TimeoutError('Startup deadline exceeded')
        require(int(self.pid.read_text()) == self.server.pid, 'Unexpected server PID')
        for label in ('A', 'B', 'Observer'):
            session = Session(self, label)
            self.sessions.append(session)
            result = session.query('SELECT @@datadir,@@socket,@@skip_networking,@@server_uuid,CONNECTION_ID()')
            data, socket, private, uuid, sid = result.split('\t')
            require(Path(data) == self.data and Path(socket) == self.socket and private == '1',
                    'Refusing non-disposable endpoint')
            if self.uuid is None:
                self.uuid = uuid
            require(self.uuid == uuid, 'Unexpected instance identity')
            session.sid = int(sid)
            session.query('SET SESSION innodb_lock_wait_timeout=5')
            session.query('SET SESSION lock_wait_timeout=5')
        require(len({s.sid for s in self.sessions}) == 3, 'Sessions must be distinct')
        self.a, self.b, self.observer = self.sessions

    def stop(self):
        for session in self.sessions:
            session.close()
        self.sessions.clear()
        if self.server and self.server.poll() is None:
            # Signal only the foreground child we created. MySQL handles SIGTERM as clean shutdown.
            self.server.terminate()
            try:
                code = self.server.wait(timeout=25)
            except sp.TimeoutExpired:
                self.server.kill()
                self.server.wait(timeout=5)
                raise
            require(code == 0, 'Unclean server exit')
        self.server = None


def run_disposable(callback):
    require(pwd.getpwuid(os.getuid()).pw_name == 'mysql', 'Run as the Ubuntu mysql OS user')
    with tempfile.TemporaryDirectory(prefix='sqtx7_', dir='/tmp') as tmp:
        lab = Sandbox(Path(tmp))
        sp.run([*lab.args, '--initialize-insecure'], timeout=60, check=True, **lab.context)
        try:
            lab.start()
            require(lab.observer.query('SHOW DATABASES').splitlines() ==
                    ['information_schema', 'mysql', 'performance_schema', 'sys'], 'Not a fresh server')
            fixture = Path(__file__).with_name('fixture.sql').read_text()
            for statement in fixture.split(';'):
                if statement.strip():
                    lab.observer.query(statement)
            return callback(lab)
        finally:
            lab.stop()
