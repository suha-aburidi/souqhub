# SouqHub Performance Experiments

## Safety
Run database experiments only on an isolated disposable MySQL copy.
Never run them against the original course database.

## T01 - Query Performance Ranking
Requirements: Python 3, MySQL client and enabled Performance Schema.

python measure.py --socket <socket> --datadir <isolated-datadir> --output <new-output-directory>

The script generates T01.csv, rank.sql and plans.txt.

## Execution Plan Analysis
Run explain.sql on the isolated MySQL copy to inspect query execution plans.

## Index Performance Comparison
Run index-lookup.sql once on the isolated copy.
It compares execution time, rows examined and execution plans with and without the specified index.

## Merchant Dashboard Benchmark
Requirements: Node.js, playwright-core, Google Chrome and a local development server.

Configure MERCHANT_EMAIL and MERCHANT_PASSWORD using local test credentials.
MERCHANT_URL defaults to http://127.0.0.1:5178.

node measure.cjs 5

Run this command from experiments/merchant-dashboard.
Results are written to dashboard-rerun.json.

## Merchant Tests
See backend/tests/merchant-orders.md and docs/MERCHANT.md.

## Repository Policy
Do not commit credentials, database dumps, generated datasets or benchmark output files.
