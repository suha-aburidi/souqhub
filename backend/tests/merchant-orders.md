# Merchant orders and sales

All routes use /api/merchant and require a verified merchant and store. The tests inject identities inside the test application only. The application mounts the authentication and merchant store middleware in backend/app.js.

- GET /orders accepts page, limit (max 100), status, q (order number, customer or city), from, to and currency. Results are newest first. IDs are strings.
- GET /orders/:id returns customer name, delivery destination and order items at their recorded prices.
- PATCH /orders/:id/status accepts {"expected_status":"paid","status":"fulfilled"}. Allowed transitions are pending → cancelled and paid → fulfilled → shipped → delivered. This endpoint updates status only. Coordinate reservation release on cancellation with checkout before live use.
- GET /sales accepts inclusive from and to dates (YYYY-MM-DD) and currency. Default currency is the store currency. Sales sum order totals after discounts and shipping for paid, fulfilled, shipped and delivered orders. Refunds use the entire refunded order total by order creation date. No payment reconciliation or partial refunds. Best sellers rank by units.

## Reproduce

From backend, run the [merchant test command](../../docs/MERCHANT.md#verification). For integration tests, use a fresh disposable MySQL instance only. Load tests/disposable.sql once and configure DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME=souqhub_disposable_test in the test process before running that command. The suite writes fixtures and requires a fresh database each run. Never load fixtures into the course database.

For read-only checks point the backend environment at Ubuntu shopdb and run node scripts/checkMerchantSales.js. Verify the connection first if Windows also runs MySQL on port 3306.

## Initial lab measurement

One run through a local Windows to WSL bridge. Times measure service calls, not HTTP or browser latency. List time includes page 1 (20 rows), count and first order details. Reports cover all dates.

|Store|Orders|Sales ILS|Refunds ILS|List + details ms|Sales ms|
|---|---:|---:|---:|---:|---:|
|181|464|40404.13|955.54|445|505|
|1|144061|20495085.98|692053.99|3155|8637|

Both stores matched the independent aggregate check. Repeat on the full dataset before making performance claims. Investigate store 1 with EXPLAIN ANALYZE and repeated measurements before and after changes on an isolated copy.
