# Phase 7 measured results

MySQL version, innodb_flush_log_at_trx_commit, sync_binlog, log_bin: 8.0.46-0ubuntu0.24.04.6 / 1 / 1 / 1

State tuple: stock / customers / purchases / cents. Probe starts with IDs 10 and 30.
The B column measures dispatch through completion for the contention probes, including observer work.
Elapsed includes setup checks and reset, excluding initial server creation and final cleanup.

| Scenario | Isolation | Expected | Observed | Elapsed ms | B ms | Result |
|---|---|---|---|---:|---:|---|
| Atomicity | REPEATABLE READ | 3819; rollback restores 10/0/0/0 | 3819; private 7/1/1/375 → 10/0/0/0 | 13.10 | — | PASS |
| Invalid total | REPEATABLE READ | 374 fails the 375-cent rule; no residue | 374 rejected; 10/0/0/0 | 9.83 | — | PASS |
| Consistency | REPEATABLE READ | 1452; 7/1/1/375 valid | 1452; 7/1/1/375 valid | 9.99 | — | PASS |
| Durability | REPEATABLE READ | 50 and 7/1/1/375 retained | 50 and 7/1/1/375 retained | 2230.31 | — | PASS |
| Dirty read | READ UNCOMMITTED | 7 → 10 | 7 → 10 | 6.23 | — | PASS |
| Dirty read | READ COMMITTED | 10 → 10 | 10 → 10 | 6.46 | — | PASS |
| Dirty read | REPEATABLE READ | 10 → 10 | 10 → 10 | 5.83 | — | PASS |
| Snapshot | READ COMMITTED | 7 and 3 IDs; locking 7 and 3 IDs | 7; [10 / 20 / 30]; lock 7 + all 3 | 17.83 | — | PASS |
| Row lock | READ COMMITTED | wait then read 7 | B waited; read 7 | 15.11 | 7.32 | PASS |
| Range lock | READ COMMITTED | finish before A commits | insert before A commit | 11.99 | 0.28 | PASS |
| Snapshot | REPEATABLE READ | 10 and 2 IDs; locking 7 and 3 IDs | 10; [10 / 30]; lock 7 + all 3 | 16.09 | — | PASS |
| Row lock | REPEATABLE READ | wait then read 7 | B waited; read 7 | 11.67 | 4.75 | PASS |
| Range lock | REPEATABLE READ | wait until A commits | B waited; insert succeeded | 12.84 | 0.90 | PASS |

## Session traces

Each line records a completed SQL statement unless marked asynchronous. Rows are separated by / and columns by commas. Only the positive lock poll is shown. Initialization SQL is in fixture.sql. See README.md for interpretation.

### Atomicity — REPEATABLE READ

Undo a cross-schema checkout after a failed CHECK.

~~~text
01 A> SELECT CONNECTION_ID()  =>  8
02 A> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
03 A> SELECT @@transaction_isolation  =>  REPEATABLE-READ
04 B> SELECT CONNECTION_ID()  =>  9
05 B> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
06 B> SELECT @@transaction_isolation  =>  REPEATABLE-READ
07 Observer> SELECT CONNECTION_ID()  =>  10
08 Observer> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
09 Observer> SELECT @@transaction_isolation  =>  REPEATABLE-READ
10 Observer> SELECT units,(SELECT COUNT(*) FROM identity7.customers),(SELECT COUNT(*) FROM tx7.purchases),(SELECT COALESCE(SUM(total),0) FROM tx7.purchases) FROM tx7.stock WHERE product_id=1  =>  10, 0, 0, 0
11 A> START TRANSACTION  =>  OK
12 A> INSERT INTO identity7.customers VALUES (7,10)  =>  OK
13 A> UPDATE tx7.stock SET units=units-3 WHERE product_id=1 AND units>=3; SELECT ROW_COUNT()  =>  1
14 A> INSERT INTO tx7.purchases VALUES (1,7,10,1,3,375)  =>  OK
15 A> SELECT units,(SELECT COUNT(*) FROM identity7.customers),(SELECT COUNT(*) FROM tx7.purchases),(SELECT COALESCE(SUM(total),0) FROM tx7.purchases) FROM tx7.stock WHERE product_id=1  =>  7, 1, 1, 375
16 A> UPDATE tx7.stock SET units=-1 WHERE product_id=1  =>  ERROR 3819 (HY000) at line 23: Check constraint 'stock_chk_1' is violated.
17 A> SELECT units,(SELECT COUNT(*) FROM identity7.customers),(SELECT COUNT(*) FROM tx7.purchases),(SELECT COALESCE(SUM(total),0) FROM tx7.purchases) FROM tx7.stock WHERE product_id=1  =>  7, 1, 1, 375
18 B> SELECT units,(SELECT COUNT(*) FROM identity7.customers),(SELECT COUNT(*) FROM tx7.purchases),(SELECT COALESCE(SUM(total),0) FROM tx7.purchases) FROM tx7.stock WHERE product_id=1  =>  10, 0, 0, 0
19 A> ROLLBACK  =>  OK
20 Observer> SELECT units,(SELECT COUNT(*) FROM identity7.customers),(SELECT COUNT(*) FROM tx7.purchases),(SELECT COALESCE(SUM(total),0) FROM tx7.purchases) FROM tx7.stock WHERE product_id=1  =>  10, 0, 0, 0
~~~

### Invalid total — REPEATABLE READ

Reject a positive but mispriced purchase in application logic.

~~~text
01 A> SELECT CONNECTION_ID()  =>  8
02 A> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
03 A> SELECT @@transaction_isolation  =>  REPEATABLE-READ
04 B> SELECT CONNECTION_ID()  =>  9
05 B> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
06 B> SELECT @@transaction_isolation  =>  REPEATABLE-READ
07 Observer> SELECT CONNECTION_ID()  =>  10
08 Observer> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
09 Observer> SELECT @@transaction_isolation  =>  REPEATABLE-READ
10 Observer> SELECT units,(SELECT COUNT(*) FROM identity7.customers),(SELECT COUNT(*) FROM tx7.purchases),(SELECT COALESCE(SUM(total),0) FROM tx7.purchases) FROM tx7.stock WHERE product_id=1  =>  10, 0, 0, 0
11 A> START TRANSACTION  =>  OK
12 A> INSERT INTO identity7.customers VALUES (7,10)  =>  OK
13 A> UPDATE tx7.stock SET units=units-3 WHERE product_id=1 AND units>=3; SELECT ROW_COUNT()  =>  1
14 A> INSERT INTO tx7.purchases VALUES (1,7,10,1,3,374)  =>  OK
15 A> SELECT units,(SELECT COUNT(*) FROM identity7.customers),(SELECT COUNT(*) FROM tx7.purchases),(SELECT COALESCE(SUM(total),0) FROM tx7.purchases) FROM tx7.stock WHERE product_id=1  =>  7, 1, 1, 374
16 A> SELECT COUNT(*) FROM tx7.purchases p JOIN tx7.stock s USING(product_id,store_id) JOIN identity7.customers c USING(customer_id,store_id) WHERE p.total=p.qty*s.cents AND s.units+p.qty=10  =>  0
17 A> ROLLBACK  =>  OK
18 Observer> SELECT units,(SELECT COUNT(*) FROM identity7.customers),(SELECT COUNT(*) FROM tx7.purchases),(SELECT COALESCE(SUM(total),0) FROM tx7.purchases) FROM tx7.stock WHERE product_id=1  =>  10, 0, 0, 0
~~~

### Consistency — REPEATABLE READ

Reject an orphan, then commit a valid relationship and inventory balance.

~~~text
01 A> SELECT CONNECTION_ID()  =>  8
02 A> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
03 A> SELECT @@transaction_isolation  =>  REPEATABLE-READ
04 B> SELECT CONNECTION_ID()  =>  9
05 B> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
06 B> SELECT @@transaction_isolation  =>  REPEATABLE-READ
07 Observer> SELECT CONNECTION_ID()  =>  10
08 Observer> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
09 Observer> SELECT @@transaction_isolation  =>  REPEATABLE-READ
10 Observer> SELECT units,(SELECT COUNT(*) FROM identity7.customers),(SELECT COUNT(*) FROM tx7.purchases),(SELECT COALESCE(SUM(total),0) FROM tx7.purchases) FROM tx7.stock WHERE product_id=1  =>  10, 0, 0, 0
11 A> START TRANSACTION  =>  OK
12 A> INSERT INTO identity7.customers VALUES (7,10)  =>  OK
13 A> UPDATE tx7.stock SET units=units-3 WHERE product_id=1 AND units>=3; SELECT ROW_COUNT()  =>  1
14 A> INSERT INTO tx7.purchases VALUES (1,7,10,1,3,375)  =>  OK
15 A> SELECT units,(SELECT COUNT(*) FROM identity7.customers),(SELECT COUNT(*) FROM tx7.purchases),(SELECT COALESCE(SUM(total),0) FROM tx7.purchases) FROM tx7.stock WHERE product_id=1  =>  7, 1, 1, 375
16 A> UPDATE tx7.purchases SET customer_id=99 WHERE id=1  =>  ERROR 1452 (23000) at line 65: Cannot add or update a child row: a foreign key constraint fails (`tx7`.`purchases`, CONSTRAINT `purchases_ibfk_1` FOREIGN KEY (`customer_id`, `store_id`) REFERENCES `identity7`.`customers` (`customer_id`, `store_id`))
17 A> SELECT COUNT(*) FROM tx7.purchases p JOIN tx7.stock s USING(product_id,store_id) JOIN identity7.customers c USING(customer_id,store_id) WHERE p.total=p.qty*s.cents AND s.units+p.qty=10  =>  1
18 A> COMMIT  =>  OK
19 Observer> SELECT units,(SELECT COUNT(*) FROM identity7.customers),(SELECT COUNT(*) FROM tx7.purchases),(SELECT COALESCE(SUM(total),0) FROM tx7.purchases) FROM tx7.stock WHERE product_id=1  =>  7, 1, 1, 375
20 Observer> SELECT COUNT(*) FROM tx7.purchases p JOIN tx7.stock s USING(product_id,store_id) JOIN identity7.customers c USING(customer_id,store_id) WHERE p.total=p.qty*s.cents AND s.units+p.qty=10  =>  1
~~~

### Durability — REPEATABLE READ

Check the committed purchase and a new marker across clean restart.

~~~text
01 A> SELECT CONNECTION_ID()  =>  8
02 A> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
03 A> SELECT @@transaction_isolation  =>  REPEATABLE-READ
04 B> SELECT CONNECTION_ID()  =>  9
05 B> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
06 B> SELECT @@transaction_isolation  =>  REPEATABLE-READ
07 Observer> SELECT CONNECTION_ID()  =>  10
08 Observer> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
09 Observer> SELECT @@transaction_isolation  =>  REPEATABLE-READ
10 Observer> SELECT units,(SELECT COUNT(*) FROM identity7.customers),(SELECT COUNT(*) FROM tx7.purchases),(SELECT COALESCE(SUM(total),0) FROM tx7.purchases) FROM tx7.stock WHERE product_id=1  =>  7, 1, 1, 375
11 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
12 A> START TRANSACTION  =>  OK
13 A> INSERT INTO tx7.probe VALUES (50,50)  =>  OK
14 A> COMMIT  =>  OK
15 Observer> SELECT units FROM tx7.probe WHERE id=50  =>  50
16 OS> SIGTERM private child and wait  =>  exit 0
17 OS> start new process with same directory  =>  same UUID, private socket verified
18 Observer> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
19 Observer> SELECT units FROM tx7.probe WHERE id=50  =>  50
20 Observer> SELECT units,(SELECT COUNT(*) FROM identity7.customers),(SELECT COUNT(*) FROM tx7.purchases),(SELECT COALESCE(SUM(total),0) FROM tx7.purchases) FROM tx7.stock WHERE product_id=1  =>  7, 1, 1, 375
21 Observer> SELECT COUNT(*) FROM tx7.purchases p JOIN tx7.stock s USING(product_id,store_id) JOIN identity7.customers c USING(customer_id,store_id) WHERE p.total=p.qty*s.cents AND s.units+p.qty=10  =>  1
22 Observer> DELETE FROM tx7.probe WHERE id=50  =>  OK
23 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
~~~

### Dirty read — READ UNCOMMITTED

Read before and after A rolls back.

~~~text
01 A> SELECT CONNECTION_ID()  =>  8
02 A> SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED  =>  OK
03 A> SELECT @@transaction_isolation  =>  READ-UNCOMMITTED
04 B> SELECT CONNECTION_ID()  =>  9
05 B> SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED  =>  OK
06 B> SELECT @@transaction_isolation  =>  READ-UNCOMMITTED
07 Observer> SELECT CONNECTION_ID()  =>  10
08 Observer> SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED  =>  OK
09 Observer> SELECT @@transaction_isolation  =>  READ-UNCOMMITTED
10 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
11 A> START TRANSACTION  =>  OK
12 A> UPDATE tx7.probe SET units=7 WHERE id=10  =>  OK
13 A> SELECT units FROM tx7.probe WHERE id=10  =>  7
14 B> START TRANSACTION  =>  OK
15 B> SELECT units FROM tx7.probe WHERE id=10  =>  7
16 A> ROLLBACK  =>  OK
17 B> SELECT units FROM tx7.probe WHERE id=10  =>  10
18 B> COMMIT  =>  OK
19 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
~~~

### Dirty read — READ COMMITTED

Read before and after A rolls back.

~~~text
01 A> SELECT CONNECTION_ID()  =>  8
02 A> SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED  =>  OK
03 A> SELECT @@transaction_isolation  =>  READ-COMMITTED
04 B> SELECT CONNECTION_ID()  =>  9
05 B> SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED  =>  OK
06 B> SELECT @@transaction_isolation  =>  READ-COMMITTED
07 Observer> SELECT CONNECTION_ID()  =>  10
08 Observer> SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED  =>  OK
09 Observer> SELECT @@transaction_isolation  =>  READ-COMMITTED
10 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
11 A> START TRANSACTION  =>  OK
12 A> UPDATE tx7.probe SET units=7 WHERE id=10  =>  OK
13 A> SELECT units FROM tx7.probe WHERE id=10  =>  7
14 B> START TRANSACTION  =>  OK
15 B> SELECT units FROM tx7.probe WHERE id=10  =>  10
16 A> ROLLBACK  =>  OK
17 B> SELECT units FROM tx7.probe WHERE id=10  =>  10
18 B> COMMIT  =>  OK
19 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
~~~

### Dirty read — REPEATABLE READ

Read before and after A rolls back.

~~~text
01 A> SELECT CONNECTION_ID()  =>  8
02 A> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
03 A> SELECT @@transaction_isolation  =>  REPEATABLE-READ
04 B> SELECT CONNECTION_ID()  =>  9
05 B> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
06 B> SELECT @@transaction_isolation  =>  REPEATABLE-READ
07 Observer> SELECT CONNECTION_ID()  =>  10
08 Observer> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
09 Observer> SELECT @@transaction_isolation  =>  REPEATABLE-READ
10 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
11 A> START TRANSACTION  =>  OK
12 A> UPDATE tx7.probe SET units=7 WHERE id=10  =>  OK
13 A> SELECT units FROM tx7.probe WHERE id=10  =>  7
14 B> START TRANSACTION  =>  OK
15 B> SELECT units FROM tx7.probe WHERE id=10  =>  10
16 A> ROLLBACK  =>  OK
17 B> SELECT units FROM tx7.probe WHERE id=10  =>  10
18 B> COMMIT  =>  OK
19 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
~~~

### Snapshot — READ COMMITTED

Compare point and range reads after B commits an update and insert.

~~~text
01 A> SELECT CONNECTION_ID()  =>  8
02 A> SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED  =>  OK
03 A> SELECT @@transaction_isolation  =>  READ-COMMITTED
04 B> SELECT CONNECTION_ID()  =>  9
05 B> SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED  =>  OK
06 B> SELECT @@transaction_isolation  =>  READ-COMMITTED
07 Observer> SELECT CONNECTION_ID()  =>  10
08 Observer> SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED  =>  OK
09 Observer> SELECT @@transaction_isolation  =>  READ-COMMITTED
10 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
11 A> START TRANSACTION  =>  OK
12 A> SELECT units FROM tx7.probe WHERE id=10  =>  10
13 A> SELECT id FROM tx7.probe WHERE id BETWEEN 10 AND 30 ORDER BY id  =>  10 / 30
14 B> START TRANSACTION  =>  OK
15 B> UPDATE tx7.probe SET units=7 WHERE id=10  =>  OK
16 B> INSERT INTO tx7.probe VALUES (20,20)  =>  OK
17 B> COMMIT  =>  OK
18 A> SELECT units FROM tx7.probe WHERE id=10  =>  7
19 A> SELECT id FROM tx7.probe WHERE id BETWEEN 10 AND 30 ORDER BY id  =>  10 / 20 / 30
20 A> SELECT units FROM tx7.probe WHERE id=10 FOR UPDATE  =>  7
21 A> SELECT id FROM tx7.probe WHERE id BETWEEN 10 AND 30 ORDER BY id FOR UPDATE  =>  10 / 20 / 30
22 A> SELECT units FROM tx7.probe WHERE id=10  =>  7
23 A> SELECT id FROM tx7.probe WHERE id BETWEEN 10 AND 30 ORDER BY id  =>  10 / 20 / 30
24 A> COMMIT  =>  OK
25 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 7 / 20, 20 / 30, 30
26 Observer> DELETE FROM tx7.probe WHERE id IN (15,20,25)  =>  OK
27 Observer> UPDATE tx7.probe SET units=10 WHERE id=10  =>  OK
28 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
~~~

### Row lock — READ COMMITTED

Observe B waiting on a single locked primary key.

~~~text
01 A> SELECT CONNECTION_ID()  =>  8
02 A> SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED  =>  OK
03 A> SELECT @@transaction_isolation  =>  READ-COMMITTED
04 B> SELECT CONNECTION_ID()  =>  9
05 B> SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED  =>  OK
06 B> SELECT @@transaction_isolation  =>  READ-COMMITTED
07 Observer> SELECT CONNECTION_ID()  =>  10
08 Observer> SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED  =>  OK
09 Observer> SELECT @@transaction_isolation  =>  READ-COMMITTED
10 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
11 A> START TRANSACTION  =>  OK
12 A> SELECT units FROM tx7.probe WHERE id=10 FOR UPDATE  =>  10
13 A> UPDATE tx7.probe SET units=7 WHERE id=10  =>  OK
14 B> START TRANSACTION  =>  OK
15 B> SELECT units FROM tx7.probe WHERE id=10 FOR UPDATE  =>  sent asynchronously
16 Observer> SELECT d.LOCK_MODE,d.LOCK_DATA FROM performance_schema.data_lock_waits w JOIN performance_schema.data_locks d ON d.ENGINE_LOCK_ID=w.REQUESTING_ENGINE_LOCK_ID JOIN performance_schema.threads r ON r.THREAD_ID=w.REQUESTING_THREAD_ID JOIN performance_schema.threads h ON h.THREAD_ID=w.BLOCKING_THREAD_ID WHERE r.PROCESSLIST_ID=9 AND h.PROCESSLIST_ID=8 AND d.OBJECT_SCHEMA='tx7' AND d.OBJECT_NAME='probe' AND d.LOCK_STATUS='WAITING'  =>  X,REC_NOT_GAP	10 after 4.46 ms
17 A> COMMIT  =>  OK
18 B> completed after A commit  =>  7 in 7.32 ms
19 B> COMMIT  =>  OK
20 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 7 / 30, 30
21 Observer> DELETE FROM tx7.probe WHERE id IN (15,20,25)  =>  OK
22 Observer> UPDATE tx7.probe SET units=10 WHERE id=10  =>  OK
23 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
~~~

### Range lock — READ COMMITTED

Test an insert inside a locked primary-key range.

~~~text
01 A> SELECT CONNECTION_ID()  =>  8
02 A> SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED  =>  OK
03 A> SELECT @@transaction_isolation  =>  READ-COMMITTED
04 B> SELECT CONNECTION_ID()  =>  9
05 B> SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED  =>  OK
06 B> SELECT @@transaction_isolation  =>  READ-COMMITTED
07 Observer> SELECT CONNECTION_ID()  =>  10
08 Observer> SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED  =>  OK
09 Observer> SELECT @@transaction_isolation  =>  READ-COMMITTED
10 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
11 A> START TRANSACTION  =>  OK
12 A> SELECT id FROM tx7.probe WHERE id BETWEEN 10 AND 30 ORDER BY id FOR UPDATE  =>  10 / 30
13 B> START TRANSACTION  =>  OK
14 B> INSERT INTO tx7.probe VALUES (15,15)  =>  sent asynchronously
15 B> insert completed before A released locks  =>  0.28 ms
16 B> COMMIT  =>  OK
17 A> SELECT id FROM tx7.probe WHERE id BETWEEN 10 AND 30 ORDER BY id FOR UPDATE  =>  10 / 15 / 30
18 A> COMMIT  =>  OK
19 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 15, 15 / 30, 30
20 Observer> DELETE FROM tx7.probe WHERE id IN (15,20,25)  =>  OK
21 Observer> UPDATE tx7.probe SET units=10 WHERE id=10  =>  OK
22 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
~~~

### Snapshot — REPEATABLE READ

Compare point and range reads after B commits an update and insert.

~~~text
01 A> SELECT CONNECTION_ID()  =>  8
02 A> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
03 A> SELECT @@transaction_isolation  =>  REPEATABLE-READ
04 B> SELECT CONNECTION_ID()  =>  9
05 B> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
06 B> SELECT @@transaction_isolation  =>  REPEATABLE-READ
07 Observer> SELECT CONNECTION_ID()  =>  10
08 Observer> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
09 Observer> SELECT @@transaction_isolation  =>  REPEATABLE-READ
10 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
11 A> START TRANSACTION  =>  OK
12 A> SELECT units FROM tx7.probe WHERE id=10  =>  10
13 A> SELECT id FROM tx7.probe WHERE id BETWEEN 10 AND 30 ORDER BY id  =>  10 / 30
14 B> START TRANSACTION  =>  OK
15 B> UPDATE tx7.probe SET units=7 WHERE id=10  =>  OK
16 B> INSERT INTO tx7.probe VALUES (20,20)  =>  OK
17 B> COMMIT  =>  OK
18 A> SELECT units FROM tx7.probe WHERE id=10  =>  10
19 A> SELECT id FROM tx7.probe WHERE id BETWEEN 10 AND 30 ORDER BY id  =>  10 / 30
20 A> SELECT units FROM tx7.probe WHERE id=10 FOR UPDATE  =>  7
21 A> SELECT id FROM tx7.probe WHERE id BETWEEN 10 AND 30 ORDER BY id FOR UPDATE  =>  10 / 20 / 30
22 A> SELECT units FROM tx7.probe WHERE id=10  =>  10
23 A> SELECT id FROM tx7.probe WHERE id BETWEEN 10 AND 30 ORDER BY id  =>  10 / 30
24 A> COMMIT  =>  OK
25 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 7 / 20, 20 / 30, 30
26 Observer> DELETE FROM tx7.probe WHERE id IN (15,20,25)  =>  OK
27 Observer> UPDATE tx7.probe SET units=10 WHERE id=10  =>  OK
28 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
~~~

### Row lock — REPEATABLE READ

Observe B waiting on a single locked primary key.

~~~text
01 A> SELECT CONNECTION_ID()  =>  8
02 A> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
03 A> SELECT @@transaction_isolation  =>  REPEATABLE-READ
04 B> SELECT CONNECTION_ID()  =>  9
05 B> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
06 B> SELECT @@transaction_isolation  =>  REPEATABLE-READ
07 Observer> SELECT CONNECTION_ID()  =>  10
08 Observer> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
09 Observer> SELECT @@transaction_isolation  =>  REPEATABLE-READ
10 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
11 A> START TRANSACTION  =>  OK
12 A> SELECT units FROM tx7.probe WHERE id=10 FOR UPDATE  =>  10
13 A> UPDATE tx7.probe SET units=7 WHERE id=10  =>  OK
14 B> START TRANSACTION  =>  OK
15 B> SELECT units FROM tx7.probe WHERE id=10 FOR UPDATE  =>  sent asynchronously
16 Observer> SELECT d.LOCK_MODE,d.LOCK_DATA FROM performance_schema.data_lock_waits w JOIN performance_schema.data_locks d ON d.ENGINE_LOCK_ID=w.REQUESTING_ENGINE_LOCK_ID JOIN performance_schema.threads r ON r.THREAD_ID=w.REQUESTING_THREAD_ID JOIN performance_schema.threads h ON h.THREAD_ID=w.BLOCKING_THREAD_ID WHERE r.PROCESSLIST_ID=9 AND h.PROCESSLIST_ID=8 AND d.OBJECT_SCHEMA='tx7' AND d.OBJECT_NAME='probe' AND d.LOCK_STATUS='WAITING'  =>  X,REC_NOT_GAP	10 after 0.61 ms
17 A> COMMIT  =>  OK
18 B> completed after A commit  =>  7 in 4.75 ms
19 B> COMMIT  =>  OK
20 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 7 / 30, 30
21 Observer> DELETE FROM tx7.probe WHERE id IN (15,20,25)  =>  OK
22 Observer> UPDATE tx7.probe SET units=10 WHERE id=10  =>  OK
23 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
~~~

### Range lock — REPEATABLE READ

Test an insert inside a locked primary-key range.

~~~text
01 A> SELECT CONNECTION_ID()  =>  8
02 A> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
03 A> SELECT @@transaction_isolation  =>  REPEATABLE-READ
04 B> SELECT CONNECTION_ID()  =>  9
05 B> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
06 B> SELECT @@transaction_isolation  =>  REPEATABLE-READ
07 Observer> SELECT CONNECTION_ID()  =>  10
08 Observer> SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ  =>  OK
09 Observer> SELECT @@transaction_isolation  =>  REPEATABLE-READ
10 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
11 A> START TRANSACTION  =>  OK
12 A> SELECT id FROM tx7.probe WHERE id BETWEEN 10 AND 30 ORDER BY id FOR UPDATE  =>  10 / 30
13 B> START TRANSACTION  =>  OK
14 B> INSERT INTO tx7.probe VALUES (25,25)  =>  sent asynchronously
15 Observer> SELECT d.LOCK_MODE,d.LOCK_DATA FROM performance_schema.data_lock_waits w JOIN performance_schema.data_locks d ON d.ENGINE_LOCK_ID=w.REQUESTING_ENGINE_LOCK_ID JOIN performance_schema.threads r ON r.THREAD_ID=w.REQUESTING_THREAD_ID JOIN performance_schema.threads h ON h.THREAD_ID=w.BLOCKING_THREAD_ID WHERE r.PROCESSLIST_ID=9 AND h.PROCESSLIST_ID=8 AND d.OBJECT_SCHEMA='tx7' AND d.OBJECT_NAME='probe' AND d.LOCK_STATUS='WAITING'  =>  X,GAP,INSERT_INTENTION	30 after 0.62 ms
16 A> COMMIT  =>  OK
17 B> completed after A commit  =>  OK in 0.90 ms
18 B> COMMIT  =>  OK
19 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 25, 25 / 30, 30
20 Observer> DELETE FROM tx7.probe WHERE id IN (15,20,25)  =>  OK
21 Observer> UPDATE tx7.probe SET units=10 WHERE id=10  =>  OK
22 Observer> SELECT id,units FROM tx7.probe ORDER BY id  =>  10, 10 / 30, 30
~~~
