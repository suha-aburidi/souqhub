# SouqHub T06 bonus | Bana | Group 12

## Rebuild only on a fresh Ubuntu account

Requires Python 3.10+, MySQL 8.0.46 server and command-line clients as tested, and the 1.2M-order scale 0.2 lab on local TCP 3306. From Ubuntu, run the following as a regular user in this directory. Only the initial baseline load reads shopdb. Enter the local app password privately when prompted. If the earlier T06 copy already exists, skip both baseline commands. If both shards already exist, also skip nodes.py prepare.

    python3 baseline/lab.py prepare
    python3 baseline/lab.py load
    python3 nodes.py prepare
    python3 benchmark.py fresh01
    python3 nodes.py stop

No production connection or user-facing API is included. MySQL data directories live under ~/souqhub-t06-lab and ~/souqhub-shards/{s0,s1}. Each socket is inside a mode 0700 folder with a local lab root without a password, no TCP and no MySQL X. Use exclusively on a private lab account and stop after use. Do not execute schema.sql manually against the course database. No exported order rows are included in the archive.

## Method and evidence

- nodes.py exports the ordered seven-column projection by tenant parity, loads one subset per server, rejects warnings and byte-compares each re-export with its source subset. Temporary files are removed. All benchmark sessions are read-only.
- benchmark.py verifies matching table definitions, distinct UUIDs, combined InnoDB buffer pool size, all tenant counts and zero overlap. Modulo determines placement, not authorization. Tenant queries always filter by tenant ID. Cross-tenant currency aggregation is an offline admin benchmark only.
- results/nodes.json and routing.csv record layout and placement. Q1.txt through Q6.txt contain SQL, EXPLAIN, EXPLAIN ANALYZE and partial results.
- Per case, six measured pairs after a warm-up pair and plan checks. Order alternates. Python wall time covers dispatch, local mysql client I/O, a result boundary marker, fetch and any merge. Persistent clients exclude startup and connection setup. Separate EXPLAIN ANALYZE runs show plan shape and are not the source of these medians.
- Results are grouped by original currency, using Decimal to merge shard totals. All order statuses count. These totals are not net revenue. The experiment uses immutable copies, no distributed writes, replica failover or simulated WAN. Limiting combined InnoDB buffer pools does not equalize all process overhead. SQL lacks a tenant-only index on both layouts. Test a tenant-leading index separately before recommending sharding for production.
