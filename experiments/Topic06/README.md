# SouqHub • T06 • Group 12 • Bana

## Rebuild on a fresh Ubuntu 24.04 account only

This directory contains no order data. Requires Python 3.10+, MySQL server/client 8.0.46 as tested, the course scale 0.2 shopdb on Ubuntu TCP 127.0.0.1:3306 and local SELECT access as app. Run as an ordinary user from this folder in the Ubuntu terminal, without sudo. The bootstrap refuses to replace an existing directory.

```bash
python3 lab.py prepare
python3 lab.py load
python3 benchmark.py
python3 lab.py stop
```

Enter the course MySQL password privately at load time. The export is read-only, selects seven columns, and the temporary TSV is removed after import. The new server uses a private 0700 directory, no TCP, no MySQL X, and a local socket with an unpassworded lab root. Keep this for a private single-user disposable experiment only. Stop after use. Never point a production client at it. Do not execute the DDL or load SQL manually on the course server.

## Audit trail

- 01_schema.sql and 02_load.sql describe the controlled layouts and data load.
- results/structure.txt contains actual DDL, index metadata and allocation bytes at measurement time.
- results/validation.txt records counts, distinct IDs, checksum-like sum and complete row comparison. The seven original columns exclude customer identifiers. The numeric sum mixes currencies only for equality checking.
- results/Q1.txt to Q4.txt contain identical result checks and original plans. Round 0 is excluded. runs.csv contains the 48 timed observations. comparison.csv shows medians. Percentage reduction = 100 × (plain − monthly) / plain. Negative reduction means slowdown.

- Monthly ranges run from Sep 2024 to Sep 2026. p_before and p_future are catch-all partitions. Split p_future before new months accumulate. The ordinary table deliberately shares the composite key, so this is not a direct measurement of migrating the course schema.
