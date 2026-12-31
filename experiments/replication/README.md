# Topic 08 — MySQL Database Replication

Project: SouqHub
Course: Advanced Database Systems
Group: 12
Implemented by: Sally Amjad

## Objective

Demonstrate asynchronous GTID-based replication,
data consistency, read-only protection, and recovery
after temporarily interrupting replication.

## Environment

- MySQL 8.4.13
- Docker isolated internal network
- Primary server ID: 101
- Replica server ID: 102
- GTID mode: ON
- Binary logging: ON
- TLS: Enabled

## Setup

Create the isolated network:

```bash
docker network create --internal souqhub-replication-net
```

Create a local environment file outside the repository
containing MYSQL_ROOT_PASSWORD and a strong password.

Start the primary:

```bash
docker run --name souqhub-repl-primary --env-file replication.env --network souqhub-replication-net -v souqhub-repl-primary-data:/var/lib/mysql -d mysql:8.4 --server-id=101 --log-bin=mysql-bin --gtid-mode=ON --enforce-gtid-consistency=ON
```

Start the replica:

```bash
docker run --name souqhub-repl-replica --env-file replication.env --network souqhub-replication-net -v souqhub-repl-replica-data:/var/lib/mysql -d mysql:8.4 --server-id=102 --log-bin=mysql-bin --relay-log=relay-bin --gtid-mode=ON --enforce-gtid-consistency=ON
```

Replace replication.env with the actual local file path.

On the primary, create a dedicated replication user:

```sql
CREATE USER 'souqhub_repl'@'%'
IDENTIFIED BY 'REPLACE_WITH_SECRET'
REQUIRE SSL;

GRANT REPLICATION SLAVE ON *.*
TO 'souqhub_repl'@'%';
```

Use a randomly generated replication password of no
more than 32 characters. Never commit it to Git.

Configure the replica:

```sql
CHANGE REPLICATION SOURCE TO
    SOURCE_HOST = 'souqhub-repl-primary',
    SOURCE_PORT = 3306,
    SOURCE_USER = 'souqhub_repl',
    SOURCE_PASSWORD = 'REPLACE_WITH_SECRET',
    SOURCE_AUTO_POSITION = 1,
    SOURCE_SSL = 1;

START REPLICA;

SET GLOBAL super_read_only = ON;
```

## Experimental Procedure

1. Execute fixture.sql on the primary.
2. Confirm the replica contains all three products.
3. Stop the replica SQL thread.
4. Execute changes.sql on the primary.
5. Observe stale data on the replica.
6. Start the replica SQL thread.
7. Verify matching records and table checksums.
8. Attempt a write on the read-only replica.
9. Restart the primary and verify replication reconnects.

## Actual Results

| Test | Result |
|---|---|
| Database and table replication | Passed |
| INSERT replication | Passed |
| UPDATE replication | Passed |
| DELETE replication | Passed |
| SQL thread pause and resume | Passed |
| Primary restart and reconnection | Passed |
| Read-only protection | Passed |
| Final replication lag | 0 seconds |
| I/O errors | 0 |
| SQL errors | 0 |
| GTID auto-position | Enabled |

The initial dataset contained Laptop, Mouse, and Keyboard.

After the transaction, both servers contained:

| ID | Product | Stock | Price |
|---:|---|---:|---:|
| 1 | Laptop | 7 | 500.00 |
| 3 | Keyboard | 15 | 40.00 |
| 4 | USB Cable | 30 | 10.00 |

Primary checksum: 3472532733

Replica checksum: 3472532733

A direct INSERT on the read-only replica was rejected
with MySQL error 1290.

After restarting the primary, both replication threads
reported Yes and the replication lag returned to zero.

## Limitations

This is an isolated experiment with synthetic data.

Asynchronous replication can temporarily expose stale
data and does not guarantee zero data loss during failure.

TLS encryption was enabled without certificate identity
verification. Production deployments require verification.

Automatic failover and replica promotion were not tested.

## Conclusion

GTID-based replication successfully synchronized the
database changes between the primary and replica.

Matching checksums demonstrated data consistency after
replication resumed, and read-only protection prevented
direct writes to the replica.