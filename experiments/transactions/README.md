# SouqHub Phase 7 · InnoDB transactions and isolation

**Research question.** When a second checkout changes inventory, what can a
transaction see, and which operations actually make the second session wait?

**Finding.** The repeatable snapshot continued to show 10 units while a
locking read in the same transaction saw 7. An ordinary read gave a stable
view of the past. It did not reserve the three units. This distinction is
central to the [Phase 6 checkout](../../backend/services/checkout.js).

[Measured results and ordered SQL transcripts](RESULTS.md) include expectations,
actual values, the query sequence on each connection, lock observations and
elapsed times. The table in that file is generated from a successful run.
[fixture.sql](fixture.sql) contains all initial DDL and synthetic data.

## Reproduce from Windows

Use Ubuntu WSL with the Ubuntu MySQL 8.0 server and client binaries, a
mysql OS account, Python 3.12, and Performance Schema available. No pip
packages, Node dependencies, development credentials or running database
service are needed. The repository must be readable from WSL. From the
repository root in PowerShell run

~~~powershell
wsl -d Ubuntu -u root -- runuser -u mysql -- python3 -B experiments/transactions/run.py
~~~

The command drops privileges before Python starts. A normal run prints
observations and preserves the submitted evidence. Run twice to compare
outcomes. Append `--record` only to replace RESULTS.md after a successful
run and cleanup. That requires write access to this folder. An unexpected
result stops execution with a FAIL trace and nonzero exit. Never source
the fixture into a development database.

### Safety and synchronization

- [sandbox.py](sandbox.py) creates a fresh private directory in /tmp, starts
  its own foreground mysqld child with no option files, disables TCP and
  MySQL X, and uses a private Unix socket. Passwordless initialization
  is confined to this throwaway directory under the mysql OS user.
  Its client processes use an isolated environment, a fixed socket and
  disabled automatic reconnect. There is no option to target a server.
- Before DDL the runner verifies the child PID, data directory, socket,
  disabled networking, three distinct connection IDs, common UUID and
  system-only schemas. On restart it verifies the original lab UUID.
  Shutdown signals only the child process. The temporary directory is
  removed on normal exit or handled failure. No system service commands
  are issued.
- [run.py](run.py) orchestrates two independent sessions A and B plus an
  autocommit observer. Every scenario sets and reads back its isolation
  level. Setup and reset statements run outside the measured business
  transactions. Each probe checks its baseline, final committed state
  and reset. The durability case intentionally follows the valid purchase.
- SQL completion is the barrier between steps. The CLI uses a constant
  SELECT as a response delimiter, omitted from the traces. ROW_COUNT()
  runs in the same batch as its UPDATE. Expected SQL errors are checked
  by number. The client continues so that the failed transaction can be
  inspected and explicitly resolved.
- For an expected wait, B dispatches asynchronously. The observer polls
  Performance Schema for a waiting request on tx7.probe by B blocked by A.
  A commits only after the matching edge appears. For the nonblocking
  case, B must finish and commit before A releases its range. Sleep only
  spaces readiness or lock polls. Limits include 3 s to observe contention,
  5 s for lock waits, 9 s per client response, 60 s for initialization
  and 25 s each for server startup and clean shutdown.
- Elapsed times use Python's monotonic performance counter. B's request
  interval includes client scheduling, observation, and the blocking
  transaction's commit when applicable. It is not an engine-only wait
  statistic. The release policy makes waits short. These measurements
  demonstrate ordering, not comparative throughput.

## Report discussion

### ACID in a small checkout

A synthetic customer in identity7 and a purchase in tx7 model writes to
two schemas on one InnoDB server. A purchase row combines header and
line information for one product. The experiment uses stronger composite
foreign keys than the course schema to test constraints explicitly. Phase
6 instead validates cross-schema relationships through application joins.

**Atomicity.** The transaction inserted a customer, changed units from
10 to 7 and inserted a purchase for 375 cents. CHECK error 3819 rejected
negative stock. The writer could still see its earlier three changes
while the other connection saw the baseline. Explicit ROLLBACK restored
10 units and no customer or purchase. A failed statement alone did not
undo the transaction. This explains the rollback path in
[transaction.js](../../backend/services/transaction.js).

**Consistency.** A positive total of 374 cents passed the column checks
but failed the application rule of three units at 125 cents. The runner
rolled back. In the successful case error 1452 prevented a switch to an
unknown customer, leaving the prior valid relationship intact. The
runner checked customer and product ownership, 7 + 3 = 10 units and
3 × 125 = 375 cents before commit and again from the observer.

**Isolation.** A changed 10 to 7 without committing. B saw 7 only at
READ UNCOMMITTED, then 10 after rollback. At READ COMMITTED and
REPEATABLE READ it read 10 both times. The uncommitted value was a
dirty read in the first case. No dirty reads occurred in the other two.

**Durability.** A committed a marker in addition to the previously
committed purchase. After clean SIGTERM, exit code 0, and a fresh process
on the same data directory, new connections recovered the marker,
purchase, inventory and valid customer relationship. This demonstrates
persistence through an orderly restart. It does not exercise abrupt
crash recovery, power loss, filesystem failure or backup restoration.

### Ordinary reads versus locking reads

Both snapshot cases started with ID 10 holding 10 units and a range
containing IDs 10 and 30. After A's initial reads, B committed an update
to 7 units and inserted ID 20. B completed before A repeated its queries.

| Observation in A after B committed | READ COMMITTED | REPEATABLE READ |
|---|---|---|
| Ordinary point read | 7, non-repeatable | 10, stable |
| Ordinary range | 10, 20, 30, phantom visible | 10, 30, no visible phantom |
| FOR UPDATE point and range | 7 and all three IDs | 7 and all three IDs |
| Ordinary reads repeated after locking | 7 and all three IDs | 10 and the original two IDs |
| Second session locking the same row | Waited, then read 7 | Waited, then read 7 |
| Insert inside a locked primary-key range | Completed before release | Waited for release |

InnoDB multi-version concurrency control (MVCC) lets a reader use an
earlier row version while a writer proceeds. Here READ COMMITTED obtained
a new view for each ordinary read. Under REPEATABLE READ the first
consistent read established the view reused by later ordinary reads.
The locking reads inspected current records and did not advance that
earlier view. The stable range alone therefore says nothing about whether
B was permitted to insert.

The blocking probes distinguished visibility from exclusion. Both point
lookups observed an exclusive record request (X,REC_NOT_GAP) for key 10.
For the range 10 through 30, the READ COMMITTED insert of 15 completed
before A committed. In the REPEATABLE READ case B's insert of 25 waited
with X,GAP,INSERT_INTENTION against the upper record 30. That evidence
is consistent with next-key protection of the interval preceding 30.
A preliminary run reusing deleted key 20 instead produced a record wait.
Fresh interior keys avoid confusing that observation with a gap wait.
These results apply to this primary-key range and access plan.

### Consequences for Phase 6

1. Checkout spans customer mapping, separate orders per store, line
   inserts, inventory changes and the receipt. They share one connection
   and transaction. A late failure must roll back every store.
2. Product locks in ascending ID order coordinate writers. The relative
   conditional decrement checks available stock and affected rows.
   Reading a repeatable snapshot alone cannot prevent overselling.
3. The first consistent receipt read follows the product locks. This
   placement matters under REPEATABLE READ when a duplicate waits on
   the original cart. The unique per-user key also arbitrates disjoint
   carts. A retry must retain the same key and normalized request.
4. Bounded whole-transaction retries handle recognized contention after
   rollback. An uncertain commit needs receipt reconciliation. A separate
   inventory writer must avoid stale absolute overwrites. See the
   [orders contract](../../docs/ORDERS_API.md).

## Validation record

Two final runs on fresh instances returned 13/13 PASS with identical
logical outcomes. In the repeat, the restart scenario took 2055.51 ms.
B's row requests took 6.04 ms (RC) and 4.00 ms (RR), and range inserts
took 0.53 ms (RC) and 0.98 ms (RR). The full first run is in RESULTS.md.
The earlier lock-mode diagnostic is excluded from these final timings.

The local Phase 2 static, isolated migration and WSL read checks passed.
Separate Phase 3 runs with --phase4 and --phase6 passed, including the
real two-buyer last-unit test and second-store rollback. Phase 5 lint,
production build and browser checks passed. These private regression
tools are separate from this self-contained experiment.

Before and after the run, read-only SHA-256 comparisons matched for each
of the eight original course tables (SHOW CREATE TABLE and all rows in
primary-key order), the schema/table inventory and the ordered contents
of the four authentication tables. No course data is included here.
MySQL 8.4, real deadlocks and sustained contention remain untested here.
