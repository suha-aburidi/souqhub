# Phase 8 · Measured results

See [method and interpretation](README.md).
Each scenario uses REPEATABLE READ. Time units are milliseconds unless specified.

~~~text
SELECT VERSION(),@@innodb_deadlock_detect,@@innodb_rollback_on_timeout,@@innodb_flush_log_at_trx_commit,@@sync_binlog,@@log_bin,@@performance_schema
8.0.46-0ubuntu0.24.04.6	1	0	1	1	1	1
Connection IDs (A, B, Observer, C, then other workers): [8, 9, 10, 13, 11, 12, 16, 15, 14, 18, 17, 19, 20, 25, 21, 22, 24, 23, 26, 27, 28]
~~~

## A–I · Controlled schedules

| Case | Expected | Observed | ms | Verdict |
|---|---|---|---:|---|
| A1 Stale assignment | lost decrement, 7 | 10 − 2 − 3, stored 7 | 12.97 | PASS |
| A2 Relative updates | both applied, 5 | 10 − 2 − 3, stored 5 | 11.58 | PASS |
| B Unsafe admission | 3 sales exceed 2 units | three sold from two, one still shown | 20.39 | PASS |
| C Lock first | B waits then sees 1 | B observed 1 after 7.39 ms; final 0 | 15.93 | PASS |
| D Conditional | 2 accepted, 1 denied | ROW_COUNT 1,1,0; two sold, zero left | 12.23 | PASS |
| E Opposite order | 1 deadlock, 1 commit | 1213 victim B, A committed, 9/9 | 13.72 | PASS |
| F Same order | wait, 0 deadlocks | two commits, 8/8 | 15.23 | PASS |
| G Timeout | 1205, full rollback | 1205 at 1004.38 ms; retries=0; 10/10 | 1017.12 | PASS |
| H Bounded retry | 1 retry, 1 commit | 1205 at 1003.97 ms; retries=1; 9/9 | 1034.81 | PASS |
| I1 Same payload | 1 order, 1 replay | replay order 1 | 9.92 | PASS |
| I2 Different payload | 1 order, 1 conflict | 1062, rollback, payload conflict | 17.14 | PASS |

## J · Pooled trials

| Clients | Strategy | Run | Requests | Sold | Empty | 1213 | 1205 | Seconds | Req/s | Median ms | p95 ms | p99 ms | Left/run | Violations | Result |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | lock | pooled | 600 | 450 | 150 | 0 | 0 | 3.5749 | 167.84 | 10.081 | 25.492 | 37.570 | 0 | 0 | PASS |
| 2 | atomic | pooled | 600 | 450 | 150 | 0 | 0 | 2.3114 | 259.58 | 8.133 | 16.197 | 23.959 | 0 | 0 | PASS |
| 5 | lock | pooled | 600 | 450 | 150 | 0 | 0 | 2.2849 | 262.59 | 22.257 | 32.122 | 42.734 | 0 | 0 | PASS |
| 5 | atomic | pooled | 600 | 450 | 150 | 0 | 0 | 2.6423 | 227.07 | 21.702 | 49.220 | 61.643 | 0 | 0 | PASS |
| 10 | lock | pooled | 600 | 450 | 150 | 0 | 0 | 2.9782 | 201.46 | 50.530 | 109.918 | 124.063 | 0 | 0 | PASS |
| 10 | atomic | pooled | 600 | 450 | 150 | 0 | 0 | 2.5406 | 236.16 | 48.699 | 72.143 | 86.969 | 0 | 0 | PASS |
| 20 | lock | pooled | 600 | 450 | 150 | 0 | 0 | 2.6437 | 226.95 | 97.838 | 176.104 | 205.083 | 0 | 0 | PASS |
| 20 | atomic | pooled | 600 | 450 | 150 | 0 | 0 | 2.6538 | 226.10 | 101.167 | 140.529 | 152.432 | 0 | 0 | PASS |

## Individual trials in execution order

| Clients | Strategy | Run | Requests | Sold | Empty | 1213 | 1205 | Seconds | Req/s | Median ms | p95 ms | p99 ms | Left/run | Violations | Result |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | lock | 1 | 200 | 150 | 50 | 0 | 0 | 0.7537 | 265.35 | 8.303 | 14.610 | 17.429 | 0 | 0 | PASS |
| 2 | atomic | 1 | 200 | 150 | 50 | 0 | 0 | 0.8228 | 243.07 | 8.198 | 16.197 | 28.697 | 0 | 0 | PASS |
| 2 | atomic | 2 | 200 | 150 | 50 | 0 | 0 | 0.6454 | 309.90 | 7.842 | 10.041 | 12.047 | 0 | 0 | PASS |
| 2 | lock | 2 | 200 | 150 | 50 | 0 | 0 | 1.3570 | 147.38 | 14.249 | 24.513 | 38.217 | 0 | 0 | PASS |
| 2 | lock | 3 | 200 | 150 | 50 | 0 | 0 | 1.4641 | 136.60 | 14.006 | 30.688 | 39.692 | 0 | 0 | PASS |
| 2 | atomic | 3 | 200 | 150 | 50 | 0 | 0 | 0.8432 | 237.19 | 8.738 | 19.317 | 23.959 | 0 | 0 | PASS |
| 5 | atomic | 1 | 200 | 150 | 50 | 0 | 0 | 0.6908 | 289.50 | 20.347 | 25.613 | 28.358 | 0 | 0 | PASS |
| 5 | lock | 1 | 200 | 150 | 50 | 0 | 0 | 0.7991 | 250.27 | 23.998 | 30.638 | 41.737 | 0 | 0 | PASS |
| 5 | lock | 2 | 200 | 150 | 50 | 0 | 0 | 0.7526 | 265.76 | 22.099 | 30.672 | 34.700 | 0 | 0 | PASS |
| 5 | atomic | 2 | 200 | 150 | 50 | 0 | 0 | 0.7981 | 250.60 | 23.028 | 32.799 | 41.647 | 0 | 0 | PASS |
| 5 | atomic | 3 | 200 | 150 | 50 | 0 | 0 | 1.1534 | 173.41 | 28.075 | 58.702 | 62.429 | 0 | 0 | PASS |
| 5 | lock | 3 | 200 | 150 | 50 | 0 | 0 | 0.7333 | 272.76 | 20.845 | 35.277 | 43.989 | 0 | 0 | PASS |
| 10 | lock | 1 | 200 | 150 | 50 | 0 | 0 | 0.8059 | 248.17 | 44.200 | 71.423 | 90.622 | 0 | 0 | PASS |
| 10 | atomic | 1 | 200 | 150 | 50 | 0 | 0 | 0.9503 | 210.46 | 55.921 | 83.970 | 88.489 | 0 | 0 | PASS |
| 10 | atomic | 2 | 200 | 150 | 50 | 0 | 0 | 0.7887 | 253.59 | 46.054 | 62.720 | 73.692 | 0 | 0 | PASS |
| 10 | lock | 2 | 200 | 150 | 50 | 0 | 0 | 0.8137 | 245.80 | 50.184 | 57.482 | 58.457 | 0 | 0 | PASS |
| 10 | lock | 3 | 200 | 150 | 50 | 0 | 0 | 1.3587 | 147.20 | 76.842 | 121.327 | 128.543 | 0 | 0 | PASS |
| 10 | atomic | 3 | 200 | 150 | 50 | 0 | 0 | 0.8017 | 249.48 | 48.701 | 59.595 | 65.255 | 0 | 0 | PASS |
| 20 | atomic | 1 | 200 | 150 | 50 | 0 | 0 | 0.9904 | 201.95 | 120.671 | 146.048 | 152.432 | 0 | 0 | PASS |
| 20 | lock | 1 | 200 | 150 | 50 | 0 | 0 | 1.0336 | 193.50 | 110.261 | 201.123 | 209.455 | 0 | 0 | PASS |
| 20 | lock | 2 | 200 | 150 | 50 | 0 | 0 | 0.7664 | 260.95 | 88.102 | 110.658 | 116.078 | 0 | 0 | PASS |
| 20 | atomic | 2 | 200 | 150 | 50 | 0 | 0 | 0.8057 | 248.24 | 87.178 | 128.789 | 131.309 | 0 | 0 | PASS |
| 20 | atomic | 3 | 200 | 150 | 50 | 0 | 0 | 0.8577 | 233.18 | 98.327 | 137.881 | 154.183 | 0 | 0 | PASS |
| 20 | lock | 3 | 200 | 150 | 50 | 0 | 0 | 0.8437 | 237.06 | 96.026 | 145.373 | 151.952 | 0 | 0 | PASS |

## SQL trace

Time from case start. State columns: units 1, units 2, orders, items, receipts. Only positive wait polls are shown. Each => line is a completion on that session.

### A1 Stale assignment

~~~text
    0.004 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
    0.353 ms Observer> => 10	10	0	0	0
    0.363 ms A> START TRANSACTION
    0.597 ms A> => OK
    0.618 ms A> SELECT units FROM cc8.stock WHERE product_id=1
    0.937 ms A> => 10
    0.942 ms B> START TRANSACTION
    1.158 ms B> => OK
    1.163 ms B> SELECT units FROM cc8.stock WHERE product_id=1
    1.492 ms B> => 10
    1.499 ms A> UPDATE cc8.stock SET units=8 WHERE product_id=1
    1.868 ms A> => OK
    1.872 ms A> COMMIT
    6.550 ms A> => OK
    6.568 ms B> UPDATE cc8.stock SET units=7 WHERE product_id=1
    7.126 ms B> => OK
    7.134 ms B> COMMIT
   11.000 ms B> => OK
   11.009 ms Observer> SELECT units FROM cc8.stock WHERE product_id=1
   11.316 ms Observer> => 7
   11.327 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
   11.705 ms Observer> => 7	10	0	0	0
   11.708 ms Observer> SELECT COUNT(*) FROM cc8.orders o LEFT JOIN cc8.items i ON o.id=i.order_id WHERE i.order_id IS NULL OR o.total_cents<>125*i.qty OR i.qty<>1
   12.015 ms Observer> => 0
   12.019 ms Observer> SELECT COUNT(*) FROM performance_schema.data_locks WHERE OBJECT_SCHEMA='cc8'
   12.958 ms Observer> => 0
~~~

### A2 Relative updates

~~~text
    0.005 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
    0.394 ms Observer> => 10	10	0	0	0
    0.404 ms A> START TRANSACTION
    0.653 ms A> => OK
    0.659 ms A> SELECT units FROM cc8.stock WHERE product_id=1
    0.956 ms A> => 10
    0.961 ms B> START TRANSACTION
    1.215 ms B> => OK
    1.218 ms B> SELECT units FROM cc8.stock WHERE product_id=1
    1.445 ms B> => 10
    1.449 ms A> UPDATE cc8.stock SET units=units-2 WHERE product_id=1
    1.890 ms A> => OK
    1.895 ms A> COMMIT
    6.108 ms A> => OK
    6.117 ms B> UPDATE cc8.stock SET units=units-3 WHERE product_id=1
    6.453 ms B> => OK
    6.458 ms B> COMMIT
   10.202 ms B> => OK
   10.210 ms Observer> SELECT units FROM cc8.stock WHERE product_id=1
   10.525 ms Observer> => 5
   10.535 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
   10.889 ms Observer> => 5	10	0	0	0
   10.895 ms Observer> SELECT COUNT(*) FROM cc8.orders o LEFT JOIN cc8.items i ON o.id=i.order_id WHERE i.order_id IS NULL OR o.total_cents<>125*i.qty OR i.qty<>1
   11.208 ms Observer> => 0
   11.212 ms Observer> SELECT COUNT(*) FROM performance_schema.data_locks WHERE OBJECT_SCHEMA='cc8'
   11.575 ms Observer> => 0
~~~

### B Unsafe admission

~~~text
    0.002 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
    0.442 ms Observer> => 2	10	0	0	0
    0.457 ms A> START TRANSACTION
    0.698 ms A> => OK
    0.704 ms A> SELECT units FROM cc8.stock WHERE product_id=1
    0.996 ms A> => 2
    1.002 ms B> START TRANSACTION
    1.306 ms B> => OK
    1.312 ms B> SELECT units FROM cc8.stock WHERE product_id=1
    1.585 ms B> => 2
    1.590 ms C> START TRANSACTION
    1.873 ms C> => OK
    1.878 ms C> SELECT units FROM cc8.stock WHERE product_id=1
    2.311 ms C> => 2
    2.317 ms A> UPDATE cc8.stock SET units=1 WHERE product_id=1
    2.333 ms B> UPDATE cc8.stock SET units=1 WHERE product_id=1
    2.346 ms C> UPDATE cc8.stock SET units=1 WHERE product_id=1
    2.728 ms A> => OK
    2.739 ms A> INSERT INTO cc8.orders VALUES (1,1,125); INSERT INTO cc8.items VALUES (1,1,1)
    3.274 ms A> => OK
    3.282 ms A> COMMIT
    8.897 ms A> => OK
    8.932 ms B> => OK
    8.937 ms B> INSERT INTO cc8.orders VALUES (2,2,125); INSERT INTO cc8.items VALUES (2,1,1)
    9.602 ms B> => OK
    9.610 ms B> COMMIT
   12.865 ms B> => OK
   12.883 ms C> => OK
   12.887 ms C> INSERT INTO cc8.orders VALUES (3,3,125); INSERT INTO cc8.items VALUES (3,1,1)
   13.377 ms C> => OK
   13.382 ms C> COMMIT
   16.480 ms C> => OK
   16.497 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
   19.143 ms Observer> => 1	10	3	3	0
   19.154 ms Observer> SELECT COUNT(*) FROM cc8.orders o LEFT JOIN cc8.items i ON o.id=i.order_id WHERE i.order_id IS NULL OR o.total_cents<>125*i.qty OR i.qty<>1
   19.878 ms Observer> => 0
   19.891 ms Observer> SELECT COUNT(*) FROM performance_schema.data_locks WHERE OBJECT_SCHEMA='cc8'
   20.387 ms Observer> => 0
~~~

### C Lock first

~~~text
    0.002 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
    0.378 ms Observer> => 2	10	0	0	0
    0.393 ms A> START TRANSACTION
    0.647 ms A> => OK
    0.650 ms A> SELECT units FROM cc8.stock WHERE product_id=1 FOR UPDATE
    0.960 ms A> => 2
    0.965 ms B> START TRANSACTION
    1.155 ms B> => OK
    1.158 ms B> SELECT units FROM cc8.stock WHERE product_id=1 FOR UPDATE
    3.940 ms Observer> SELECT d.OBJECT_NAME,d.LOCK_MODE,d.LOCK_DATA FROM performance_schema.data_lock_waits w JOIN performance_schema.data_locks d ON w.REQUESTING_ENGINE_LOCK_ID=d.ENGINE_LOCK_ID JOIN performance_schema.threads r ON w.REQUESTING_THREAD_ID=r.THREAD_ID JOIN information_schema.innodb_trx h ON w.BLOCKING_ENGINE_TRANSACTION_ID=h.trx_id WHERE r.PROCESSLIST_ID=9 AND h.trx_mysql_thread_id=8 AND d.OBJECT_SCHEMA='cc8' AND d.LOCK_STATUS='WAITING' => B waits for A: stock	X,REC_NOT_GAP	1
    3.947 ms A> UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()
    4.335 ms A> => 1
    4.341 ms A> INSERT INTO cc8.orders VALUES (1,1,125); INSERT INTO cc8.items VALUES (1,1,1)
    4.852 ms A> => OK
    4.870 ms A> COMMIT
    8.517 ms A> => OK
    8.542 ms B> => 1
    8.546 ms B> UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()
    9.082 ms B> => 1
    9.091 ms B> INSERT INTO cc8.orders VALUES (2,2,125); INSERT INTO cc8.items VALUES (2,1,1)
    9.650 ms B> => OK
    9.657 ms B> COMMIT
   13.343 ms B> => OK
   13.362 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
   14.419 ms Observer> => 0	10	2	2	0
   14.440 ms Observer> SELECT COUNT(*) FROM cc8.orders o LEFT JOIN cc8.items i ON o.id=i.order_id WHERE i.order_id IS NULL OR o.total_cents<>125*i.qty OR i.qty<>1
   15.543 ms Observer> => 0
   15.549 ms Observer> SELECT COUNT(*) FROM performance_schema.data_locks WHERE OBJECT_SCHEMA='cc8'
   15.926 ms Observer> => 0
~~~

### D Conditional

~~~text
    0.003 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
    0.330 ms Observer> => 2	10	0	0	0
    0.341 ms A> START TRANSACTION
    0.602 ms A> => OK
    0.608 ms B> START TRANSACTION
    0.821 ms B> => OK
    0.824 ms C> START TRANSACTION
    1.016 ms C> => OK
    1.020 ms A> UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()
    1.035 ms B> UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()
    1.048 ms C> UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()
    1.421 ms A> => 1
    1.431 ms A> INSERT INTO cc8.orders VALUES (1,1,125); INSERT INTO cc8.items VALUES (1,1,1)
    1.874 ms A> => OK
    1.879 ms A> COMMIT
    5.142 ms A> => OK
    5.164 ms B> => 1
    5.170 ms B> INSERT INTO cc8.orders VALUES (2,2,125); INSERT INTO cc8.items VALUES (2,1,1)
    5.687 ms B> => OK
    5.693 ms B> COMMIT
   10.381 ms B> => OK
   10.440 ms C> => 0
   10.446 ms C> ROLLBACK
   10.620 ms C> => OK
   10.632 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
   11.458 ms Observer> => 0	10	2	2	0
   11.465 ms Observer> SELECT COUNT(*) FROM cc8.orders o LEFT JOIN cc8.items i ON o.id=i.order_id WHERE i.order_id IS NULL OR o.total_cents<>125*i.qty OR i.qty<>1
   11.855 ms Observer> => 0
   11.858 ms Observer> SELECT COUNT(*) FROM performance_schema.data_locks WHERE OBJECT_SCHEMA='cc8'
   12.227 ms Observer> => 0
~~~

### E Opposite order

~~~text
    0.002 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
    0.351 ms Observer> => 10	10	0	0	0
    0.387 ms Observer> SELECT COUNT FROM information_schema.innodb_metrics WHERE NAME='lock_deadlocks' AND STATUS='enabled'
    1.456 ms Observer> => 0
    1.466 ms A> START TRANSACTION
    1.739 ms A> => OK
    1.744 ms B> START TRANSACTION
    2.075 ms B> => OK
    2.081 ms A> UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()
    2.583 ms A> => 1
    2.589 ms B> UPDATE cc8.stock SET units=units-1 WHERE product_id=2
    2.951 ms B> => OK
    2.957 ms A> UPDATE cc8.stock SET units=units-1 WHERE product_id=2
    3.755 ms Observer> SELECT d.OBJECT_NAME,d.LOCK_MODE,d.LOCK_DATA FROM performance_schema.data_lock_waits w JOIN performance_schema.data_locks d ON w.REQUESTING_ENGINE_LOCK_ID=d.ENGINE_LOCK_ID JOIN performance_schema.threads r ON w.REQUESTING_THREAD_ID=r.THREAD_ID JOIN information_schema.innodb_trx h ON w.BLOCKING_ENGINE_TRANSACTION_ID=h.trx_id WHERE r.PROCESSLIST_ID=8 AND h.trx_mysql_thread_id=9 AND d.OBJECT_SCHEMA='cc8' AND d.LOCK_STATUS='WAITING' => A waits for B: stock	X,REC_NOT_GAP	2
    3.772 ms B> UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()
    4.273 ms A> => OK
    6.728 ms B> => ERROR 1213 (40001) at line 63: Deadlock found when trying to get lock; try restarting transaction
-1
    6.734 ms B> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
    8.303 ms B> => 10	10	0	0	0
    8.309 ms B> ROLLBACK
    8.483 ms B> => OK
    8.487 ms A> COMMIT
   11.789 ms A> => OK
   11.801 ms Observer> SELECT COUNT FROM information_schema.innodb_metrics WHERE NAME='lock_deadlocks' AND STATUS='enabled'
   12.554 ms Observer> => 1
   12.565 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
   12.979 ms Observer> => 9	9	0	0	0
   12.985 ms Observer> SELECT COUNT(*) FROM cc8.orders o LEFT JOIN cc8.items i ON o.id=i.order_id WHERE i.order_id IS NULL OR o.total_cents<>125*i.qty OR i.qty<>1
   13.304 ms Observer> => 0
   13.309 ms Observer> SELECT COUNT(*) FROM performance_schema.data_locks WHERE OBJECT_SCHEMA='cc8'
   13.715 ms Observer> => 0
~~~

### F Same order

~~~text
    0.017 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
    0.424 ms Observer> => 10	10	0	0	0
    0.436 ms Observer> SELECT COUNT FROM information_schema.innodb_metrics WHERE NAME='lock_deadlocks' AND STATUS='enabled'
    1.178 ms Observer> => 1
    1.185 ms A> START TRANSACTION
    1.461 ms A> => OK
    1.467 ms B> START TRANSACTION
    1.702 ms B> => OK
    1.707 ms A> UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()
    2.156 ms A> => 1
    2.162 ms B> UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()
    2.939 ms Observer> SELECT d.OBJECT_NAME,d.LOCK_MODE,d.LOCK_DATA FROM performance_schema.data_lock_waits w JOIN performance_schema.data_locks d ON w.REQUESTING_ENGINE_LOCK_ID=d.ENGINE_LOCK_ID JOIN performance_schema.threads r ON w.REQUESTING_THREAD_ID=r.THREAD_ID JOIN information_schema.innodb_trx h ON w.BLOCKING_ENGINE_TRANSACTION_ID=h.trx_id WHERE r.PROCESSLIST_ID=9 AND h.trx_mysql_thread_id=8 AND d.OBJECT_SCHEMA='cc8' AND d.LOCK_STATUS='WAITING' => B waits for A: stock	X,REC_NOT_GAP	1
    2.944 ms A> UPDATE cc8.stock SET units=units-1 WHERE product_id=2
    3.237 ms A> => OK
    3.242 ms A> COMMIT
    7.070 ms A> => OK
    7.891 ms B> => 1
    7.899 ms B> UPDATE cc8.stock SET units=units-1 WHERE product_id=2
    8.249 ms B> => OK
    8.253 ms B> COMMIT
   13.304 ms B> => OK
   13.320 ms Observer> SELECT COUNT FROM information_schema.innodb_metrics WHERE NAME='lock_deadlocks' AND STATUS='enabled'
   13.947 ms Observer> => 1
   13.990 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
   14.440 ms Observer> => 8	8	0	0	0
   14.446 ms Observer> SELECT COUNT(*) FROM cc8.orders o LEFT JOIN cc8.items i ON o.id=i.order_id WHERE i.order_id IS NULL OR o.total_cents<>125*i.qty OR i.qty<>1
   14.792 ms Observer> => 0
   14.798 ms Observer> SELECT COUNT(*) FROM performance_schema.data_locks WHERE OBJECT_SCHEMA='cc8'
   15.220 ms Observer> => 0
~~~

### G Timeout

~~~text
    0.002 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
    0.452 ms Observer> => 10	10	0	0	0
    0.481 ms B> SET SESSION innodb_lock_wait_timeout=1
    0.714 ms B> => OK
    0.720 ms A> START TRANSACTION
    0.969 ms A> => OK
    0.974 ms A> SELECT units FROM cc8.stock WHERE product_id=1 FOR UPDATE
    1.234 ms A> => 10
    1.259 ms B> START TRANSACTION
    1.432 ms B> => OK
    1.434 ms B> UPDATE cc8.stock SET units=units-1 WHERE product_id=2
    1.765 ms B> => OK
    1.770 ms B> UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()
    2.559 ms Observer> SELECT d.OBJECT_NAME,d.LOCK_MODE,d.LOCK_DATA FROM performance_schema.data_lock_waits w JOIN performance_schema.data_locks d ON w.REQUESTING_ENGINE_LOCK_ID=d.ENGINE_LOCK_ID JOIN performance_schema.threads r ON w.REQUESTING_THREAD_ID=r.THREAD_ID JOIN information_schema.innodb_trx h ON w.BLOCKING_ENGINE_TRANSACTION_ID=h.trx_id WHERE r.PROCESSLIST_ID=9 AND h.trx_mysql_thread_id=8 AND d.OBJECT_SCHEMA='cc8' AND d.LOCK_STATUS='WAITING' => B waits for A: stock	X,REC_NOT_GAP	1
 1006.042 ms B> => ERROR 1205 (HY000) at line 83: Lock wait timeout exceeded; try restarting transaction
-1
 1006.155 ms B> SELECT units FROM cc8.stock WHERE product_id=2
 1007.658 ms B> => 9
 1007.667 ms B> ROLLBACK
 1009.774 ms B> => OK
 1009.780 ms A> COMMIT
 1010.214 ms A> => OK
 1010.220 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
 1011.502 ms Observer> => 10	10	0	0	0
 1011.524 ms B> SET SESSION innodb_lock_wait_timeout=5
 1012.526 ms B> => OK
 1012.691 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
 1014.119 ms Observer> => 10	10	0	0	0
 1014.137 ms Observer> SELECT COUNT(*) FROM cc8.orders o LEFT JOIN cc8.items i ON o.id=i.order_id WHERE i.order_id IS NULL OR o.total_cents<>125*i.qty OR i.qty<>1
 1015.453 ms Observer> => 0
 1015.469 ms Observer> SELECT COUNT(*) FROM performance_schema.data_locks WHERE OBJECT_SCHEMA='cc8'
 1017.108 ms Observer> => 0
~~~

### H Bounded retry

~~~text
    0.029 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
    0.637 ms Observer> => 10	10	0	0	0
    0.655 ms B> SET SESSION innodb_lock_wait_timeout=1
    1.179 ms B> => OK
    1.190 ms A> START TRANSACTION
    2.008 ms A> => OK
    2.020 ms A> SELECT units FROM cc8.stock WHERE product_id=1 FOR UPDATE
    2.762 ms A> => 10
    2.806 ms B> START TRANSACTION
    3.153 ms B> => OK
    3.167 ms B> UPDATE cc8.stock SET units=units-1 WHERE product_id=2
    3.797 ms B> => OK
    3.802 ms B> UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()
    4.614 ms Observer> SELECT d.OBJECT_NAME,d.LOCK_MODE,d.LOCK_DATA FROM performance_schema.data_lock_waits w JOIN performance_schema.data_locks d ON w.REQUESTING_ENGINE_LOCK_ID=d.ENGINE_LOCK_ID JOIN performance_schema.threads r ON w.REQUESTING_THREAD_ID=r.THREAD_ID JOIN information_schema.innodb_trx h ON w.BLOCKING_ENGINE_TRANSACTION_ID=h.trx_id WHERE r.PROCESSLIST_ID=9 AND h.trx_mysql_thread_id=8 AND d.OBJECT_SCHEMA='cc8' AND d.LOCK_STATUS='WAITING' => B waits for A: stock	X,REC_NOT_GAP	1
 1007.726 ms B> => ERROR 1205 (HY000) at line 97: Lock wait timeout exceeded; try restarting transaction
-1
 1007.774 ms B> SELECT units FROM cc8.stock WHERE product_id=2
 1009.040 ms B> => 9
 1009.071 ms B> ROLLBACK
 1015.254 ms B> => OK
 1015.276 ms A> COMMIT
 1016.560 ms A> => OK
 1016.579 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
 1019.208 ms Observer> => 10	10	0	0	0
 1019.297 ms B> START TRANSACTION
 1020.042 ms B> => OK
 1020.057 ms B> UPDATE cc8.stock SET units=units-1 WHERE product_id=2
 1022.051 ms B> => OK
 1022.091 ms B> UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()
 1022.954 ms B> => 1
 1022.959 ms B> COMMIT
 1028.893 ms B> => OK
 1028.909 ms B> SET SESSION innodb_lock_wait_timeout=5
 1029.809 ms B> => OK
 1029.920 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
 1031.608 ms Observer> => 9	9	0	0	0
 1031.640 ms Observer> SELECT COUNT(*) FROM cc8.orders o LEFT JOIN cc8.items i ON o.id=i.order_id WHERE i.order_id IS NULL OR o.total_cents<>125*i.qty OR i.qty<>1
 1033.452 ms Observer> => 0
 1033.477 ms Observer> SELECT COUNT(*) FROM performance_schema.data_locks WHERE OBJECT_SCHEMA='cc8'
 1034.792 ms Observer> => 0
~~~

### I1 Same payload

~~~text
    0.002 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
    0.380 ms Observer> => 10	10	0	0	0
    0.391 ms A> START TRANSACTION
    0.649 ms A> => OK
    0.655 ms A> UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()
    1.102 ms A> => 1
    1.107 ms A> SELECT payload,order_id FROM cc8.receipts WHERE customer_id=7 AND request_key='k'
    1.396 ms A> => OK
    1.402 ms A> INSERT INTO cc8.orders VALUES (1,7,125); INSERT INTO cc8.items VALUES (1,1,1)
    1.860 ms A> => OK
    1.864 ms B> START TRANSACTION
    2.131 ms B> => OK
    2.138 ms A> INSERT INTO cc8.receipts VALUES (7,'k','sku1',1)
    2.487 ms A> => OK
    2.497 ms B> SELECT units FROM cc8.stock WHERE product_id=1 FOR UPDATE
    4.285 ms Observer> SELECT d.OBJECT_NAME,d.LOCK_MODE,d.LOCK_DATA FROM performance_schema.data_lock_waits w JOIN performance_schema.data_locks d ON w.REQUESTING_ENGINE_LOCK_ID=d.ENGINE_LOCK_ID JOIN performance_schema.threads r ON w.REQUESTING_THREAD_ID=r.THREAD_ID JOIN information_schema.innodb_trx h ON w.BLOCKING_ENGINE_TRANSACTION_ID=h.trx_id WHERE r.PROCESSLIST_ID=9 AND h.trx_mysql_thread_id=8 AND d.OBJECT_SCHEMA='cc8' AND d.LOCK_STATUS='WAITING' => B waits for A: stock	X,REC_NOT_GAP	1
    4.292 ms A> COMMIT
    7.189 ms A> => OK
    7.227 ms B> => 9
    7.230 ms B> SELECT payload,order_id FROM cc8.receipts WHERE customer_id=7 AND request_key='k'
    7.582 ms B> => sku1	1
    7.591 ms B> COMMIT
    7.786 ms B> => OK
    7.790 ms Observer> SELECT customer_id FROM cc8.orders WHERE id=1
    8.082 ms Observer> => 7
    8.090 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
    9.164 ms Observer> => 9	10	1	1	1
    9.169 ms Observer> SELECT COUNT(*) FROM cc8.orders o LEFT JOIN cc8.items i ON o.id=i.order_id WHERE i.order_id IS NULL OR o.total_cents<>125*i.qty OR i.qty<>1
    9.510 ms Observer> => 0
    9.515 ms Observer> SELECT COUNT(*) FROM performance_schema.data_locks WHERE OBJECT_SCHEMA='cc8'
    9.917 ms Observer> => 0
~~~

### I2 Different payload

~~~text
    0.002 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
    0.392 ms Observer> => 10	10	0	0	0
    0.402 ms A> START TRANSACTION
    0.635 ms A> => OK
    0.639 ms A> UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1; SELECT ROW_COUNT()
    1.125 ms A> => 1
    1.130 ms A> SELECT payload,order_id FROM cc8.receipts WHERE customer_id=7 AND request_key='k2'
    1.445 ms A> => OK
    1.453 ms A> INSERT INTO cc8.orders VALUES (1,7,125); INSERT INTO cc8.items VALUES (1,1,1)
    1.899 ms A> => OK
    1.904 ms B> START TRANSACTION
    2.139 ms B> => OK
    2.144 ms B> UPDATE cc8.stock SET units=units-1 WHERE product_id=2
    2.482 ms B> => OK
    2.487 ms B> SELECT payload,order_id FROM cc8.receipts WHERE customer_id=7 AND request_key='k2'
    2.795 ms B> => OK
    2.802 ms B> INSERT INTO cc8.orders VALUES (2,7,125); INSERT INTO cc8.items VALUES (2,2,1)
    3.794 ms B> => OK
    3.813 ms A> INSERT INTO cc8.receipts VALUES (7,'k2','sku1',1)
    4.954 ms A> => OK
    4.973 ms B> INSERT INTO cc8.receipts VALUES (7,'k2','sku2',2)
    7.695 ms Observer> SELECT d.OBJECT_NAME,d.LOCK_MODE,d.LOCK_DATA FROM performance_schema.data_lock_waits w JOIN performance_schema.data_locks d ON w.REQUESTING_ENGINE_LOCK_ID=d.ENGINE_LOCK_ID JOIN performance_schema.threads r ON w.REQUESTING_THREAD_ID=r.THREAD_ID JOIN information_schema.innodb_trx h ON w.BLOCKING_ENGINE_TRANSACTION_ID=h.trx_id WHERE r.PROCESSLIST_ID=9 AND h.trx_mysql_thread_id=8 AND d.OBJECT_SCHEMA='cc8' AND d.LOCK_STATUS='WAITING' => B waits for A: receipts	S,REC_NOT_GAP	7, 0x6B32
    7.782 ms A> COMMIT
   12.470 ms A> => OK
   12.564 ms B> => ERROR 1062 (23000) at line 129: Duplicate entry '7-k2' for key 'receipts.PRIMARY'
   12.570 ms B> ROLLBACK
   14.414 ms B> => OK
   14.419 ms B> START TRANSACTION
   14.607 ms B> => OK
   14.611 ms B> SELECT payload,order_id FROM cc8.receipts WHERE customer_id=7 AND request_key='k2'
   14.888 ms B> => sku1	1
   14.896 ms B> COMMIT
   15.093 ms B> => OK
   15.098 ms Observer> SELECT customer_id FROM cc8.orders WHERE id=1
   15.383 ms Observer> => 7
   15.390 ms Observer> SELECT (SELECT units FROM cc8.stock WHERE product_id=1),(SELECT units FROM cc8.stock WHERE product_id=2),(SELECT COUNT(*) FROM cc8.orders),(SELECT COUNT(*) FROM cc8.items),(SELECT COUNT(*) FROM cc8.receipts)
   16.255 ms Observer> => 9	10	1	1	1
   16.260 ms Observer> SELECT COUNT(*) FROM cc8.orders o LEFT JOIN cc8.items i ON o.id=i.order_id WHERE i.order_id IS NULL OR o.total_cents<>125*i.qty OR i.qty<>1
   16.728 ms Observer> => 0
   16.734 ms Observer> SELECT COUNT(*) FROM performance_schema.data_locks WHERE OBJECT_SCHEMA='cc8'
   17.112 ms Observer> => 0
~~~
