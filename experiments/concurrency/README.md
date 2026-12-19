# Phase 8 · Concurrency and checkout under contention

Can concurrent customers consume the same inventory twice? This lab separates stock admission, transaction recovery and request identity. [Recorded evidence](RESULTS.md) includes SQL in issue and completion order, observed wait edges, timings, expected outcomes and individual trials. PASS for an unsafe control means the predicted anomaly occurred.

## Reproduce from the project root

Use Ubuntu WSL with the mysql OS account, Python 3, MySQL 8.0 server and command-line clients, Performance Schema and the adjacent [Phase 7 sandbox](../transactions/sandbox.py). No application configuration or running database service is needed.

~~~powershell
wsl -d Ubuntu -u root -- runuser -u mysql -- python3 -B experiments/concurrency/run.py
~~~

Append `--record` to replace RESULTS.md after a complete successful run. The default prints a summary and preserves the recorded run. Failures exit nonzero. Retain the terminal trace on failure. Session IDs, victim selection, completion order and timings can change.

The launcher drops OS privileges before initialization. A fresh private /tmp/sqcc8_* directory contains the server data, socket, log and PID. Initialization uses --initialize-insecure only inside this private directory. TCP, MySQL X and option files are disabled. The sandbox checks the process identity. Each connection verifies the data path, socket, server UUID and disabled networking. Only the four system schemas may exist before loading [fixture.sql](fixture.sql). No user or grant statements are required. Cleanup closes clients and stops the child server before temporary directory removal. Normal exceptions and handled termination unwind this scope. Forced process death or host failure can bypass cleanup.

Twenty persistent workers and a separate observer have distinct connection IDs. All use REPEATABLE READ and explicit transactions with autocommit enabled between transactions. At idle boundaries the observer truncates only the three synthetic dependent tables with foreign key checks temporarily disabled in its own session, restores checks and resets both stock rows. This avoids reusing delete-marked records from prior trials. Worker constraints stay enabled. Initial counts are verified before each run.

The observer matches the requesting connection in performance_schema.data_lock_waits to a waiting data_locks record and resolves the blocking transaction through information_schema.innodb_trx. Polling pauses 3 ms between misses with a two-second search budget. Completion and confirmed waits control release. Session lock limits are five seconds except G/H. Client reads have a nine-second deadline. Times use Python's monotonic performance counter and include observation and scheduling overhead. Trace timestamps mark submission and client collection, not internal engine timestamps. An empty SELECT result appears as OK. Only positive observer polls are printed.

## Hypotheses and interpretation

| Case | Question and predicted mechanism |
|---|---|
| A | Can a nonlocking read preserve another writer's deduction? Both transactions read 10 before either writes. A assigns 8 and commits. B assigns its earlier calculation of 7, losing A's deduction. Relative arithmetic should instead use the current row and finish at 5. |
| B | Can nonnegative stock coexist with overselling? Three open buyers each read 2 and all submit the stale assignment of 1 before any commits. Each records a sale. The CHECK constraint alone cannot enforce conservation. |
| C | Does a locking read serialize admission? A holds product 1. B's locking read must wait for A's purchase and see the newly committed 1. B then consumes the last unit. |
| D | Does a conditional write enforce capacity? The same three buyers race for two units. Exactly two updates should affect one row. A zero count must roll back without an order. |
| E | Can reversed acquisition create a cycle? A holds 1, B holds 2, A waits for 2, then B requests 1. Expect one 1213, one increment of lock_deadlocks and one surviving pair of deductions. Verify the victim sees its first change undone before cleanup. |
| F | Does a common order break this cycle? Both request 1 then 2. B queues at 1 without holding 2. Expect both commits and no deadlock counter change. Other resources and access paths can still deadlock. |
| G | What survives a one-second lock timeout? B changes 2 before waiting for A's 1. With innodb_rollback_on_timeout off, B should still see its change after 1205. Explicit rollback must restore both rows. |
| H | Can a whole transaction be retried safely? Repeat G, verify rollback, release A and restart from BEGIN within a three-attempt ceiling. The controlled schedule expects exactly one retry and one committed pair. |
| I | Can the same customer and key purchase twice? For overlapping carts B waits on stock before its first consistent read and should replay order 1. For disjoint carts both see no receipt and create provisional orders. B waits on the receipt primary key, receives 1062 after A commits, rolls back, then reads the winning payload in a fresh transaction. A mismatch means conflict. Both schedules require one order owned by customer 7, one item, one receipt and one deduction. |
| J | Does eliminating a locking round trip improve throughput? Both strategies should preserve inventory. The shorter path may reduce lock duration, but queueing, flush costs and client scheduling can dominate. Compare every level and the spread across repetitions. |

## J · Measurement protocol

One hot product starts with 150 units. Each of 2, 5, 10 and 20 customers owns one thread and session. A barrier releases all workers. Customer i takes request numbers i, i+n, … through 200. Each submits the next request immediately after completion. For each level and strategy a discarded warm-up runs 2n attempts against n units. Three measured repetitions per strategy alternate which strategy goes first across repetitions and levels. Resets, startup, thread creation and validation are outside the timed workload.

~~~sql
START TRANSACTION;
-- lock strategy only, roll back immediately if empty
SELECT units FROM cc8.stock WHERE product_id=1 FOR UPDATE;
-- both strategies, roll back on zero affected rows
UPDATE cc8.stock SET units=units-1 WHERE product_id=1 AND units>=1;
SELECT ROW_COUNT();
-- representative successful request 1
INSERT INTO cc8.orders VALUES (1,1,125);
INSERT INTO cc8.items VALUES (1,1,1);
COMMIT;
~~~

Atomic starts directly with the conditional update. Both strategies acquire InnoDB locks. Each request records success, empty stock, 1213 or 1205 without benchmark retries. Unexpected errors abort. Trial time spans earliest worker start to last finish. Pooled throughput divides all attempts by summed trial seconds. Latencies cover BEGIN through COMMIT or ROLLBACK, including rejections. Median uses the two middle observations for even samples. p95 and p99 use nearest rank on sorted individual durations. Rates use unrounded times.

Each measured trial must exhaust stock, conserve units, leave SKU 2 at 10 and have exactly the successful request IDs and customer IDs joined to SKU 1. Counts must agree across orders and items, with one unit and 125 cents per order and no receipts. Any failed assertion stops publication. Zero violations describes those checks only.

The recorded atomic strategy led at 2 and 10 clients. Lock-first led at 5, and the two rates were close at 20. Median latency rose substantially as clients queued. Three trials per cell and 600 pooled observations give limited tail precision. Closed-loop clients slow their arrivals under contention. The rejection mix, shared WSL host, Python, CLI pipes, SQL parsing and durable commits all influence timing. These numbers cannot predict HTTP capacity or establish a universal winner.

### Independent repeat

A second invocation without `--record` passed all 11 schedules and 24 measured trials on a fresh instance. The following pooled console readings are separate from RESULTS.md. Every row again yielded 450 purchases and 150 empty responses across three trials, with no 1213, 1205, remaining units or invariant failures. The throughput ranking reversed at every level, so the first run's ranking did not reproduce.

| Clients | Strategy | Req/s | Median ms | p95 ms | p99 ms |
|---:|---|---:|---:|---:|---:|
| 2 | lock | 243.64 | 9.348 | 14.301 | 17.908 |
| 2 | atomic | 236.35 | 8.892 | 15.818 | 18.931 |
| 5 | lock | 218.07 | 25.935 | 43.665 | 51.623 |
| 5 | atomic | 239.57 | 22.851 | 37.219 | 42.421 |
| 10 | lock | 255.07 | 43.962 | 64.897 | 72.000 |
| 10 | atomic | 250.49 | 45.467 | 66.685 | 77.944 |
| 20 | lock | 270.50 | 88.044 | 113.400 | 122.274 |
| 20 | atomic | 290.01 | 83.275 | 94.516 | 114.684 |

## Relation to SouqHub

[Checkout](../../backend/services/checkout.js) checks the authenticated account, locks products and validates store and tenant joins. It checks receipts after locking reads, groups by store, resolves scoped customer links and writes orders, items, conditional stock changes and the receipt in one transaction. This makes a failed store capable of rolling back the whole cart. A–F exercise the inventory mechanisms. I models the unique user/key race with short payload labels and one order ID. Production compares a request digest and returns owned order summaries or HTTP 409 IDEMPOTENCY_CONFLICT.

[Transaction handling](../../backend/services/transaction.js) rolls back before retrying 1205, 1213 or marked races, with jitter and at most three attempts. H controls lock release directly. Exhaustion in the service yields CHECKOUT_BUSY. A lost commit acknowledgment yields CHECKOUT_UNCONFIRMED. After an uncertain response the client should repeat the same key and payload so a committed receipt can be found. Starting over with a new key risks a second purchase.

The lab uses synthetic identities and two inventory rows. It omits tenant authorization, multiple stores, HTTP, cart integration and actual service execution. J also omits receipts and account lookups. The separate API regression tests cover customer ownership and store boundaries. An inventory lock by itself establishes no authorization.
