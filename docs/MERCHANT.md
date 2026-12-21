# Merchant workspace — Group 12

The merchant route is /merchant. Follow the [authentication setup](AUTH_API.md) and [authorization design](AUTHORIZATION.md). Use an active merchant account with an explicit merchant_store_access row for each permitted tenant and store. Ordinary registration creates a customer. Never place test logins, token dumps, database copies or environment files in Git.

Start the application from the [project README](../README.md). The frontend environment variable VITE_API_BASE_URL must point to the same API as authentication and checkout, including the /api suffix. The default is http://localhost:5000/api. Restart Vite after changing it. Follow the [customer service setup](CUSTOMER_API.md) for Redis and Elasticsearch. The app uses MySQL as the source of truth. The optional performance index is separate from app startup.

## API and isolation

All paths below follow /api/merchant. Bearer authentication and the merchant role are required. GET /stores lists authorized stores before selection. Every other route requires X-Store-Id. Middleware verifies the selection and supplies the authorized tenant and store. Queries use both values. A store selection is not proof of ownership. Request fields cannot override this scope.

| Method and route | Behavior |
| --- | --- |
| GET /dashboard | Store currency, daily sales and order counts, active and low-stock counts, up to six alerts |
| GET or PATCH /store | Read or change name, slug and currency. Currency changes do not convert prices. Coordinate a catalogue reindex if changing currency. |
| GET /products | Page, limit up to 100, status and text search using q |
| POST /products | Create an active product with title, sku, category, price and stock_qty |
| PATCH /products/:id | Edit descriptive fields and price |
| PATCH /products/:id/status | Boolean is_active |
| PATCH /products/:id/stock | Signed integer delta, or stock_qty with expected_stock_qty. Conflicts return 409. |
| GET /orders and GET /orders/:id | Filtered, paginated list and scoped order details |
| PATCH /orders/:id/status | Compare expected_status with current status before moving to the next state |
| GET /sales | Sales, refunds, average paid order, daily series, status counts and best sellers. CSV export uses the returned daily rows. |

A committed product create, edit or status change invokes syncProduct. A failed sync is logged and requires a subsequent reindex. There is no durable retry queue. Stock is read from MySQL. Stock changes are conditional updates. Cancelling a pending order currently changes its status only and does not release reserved stock. Allowed transitions are pending to cancelled, paid to fulfilled, fulfilled to shipped and shipped to delivered.

## Manual verification

Exercise the middleware separately with a test login. Confirm a denied store cannot read orders or adjust stock. Check the affected records before and after. Show one order from the buyer and merchant views and compare the quantity with MySQL. Keep credentials off screen.

## Evidence

- [Dashboard measurement, plan and optional index](../experiments/merchant-dashboard/README.md)
- [T03 row counts and tenant distribution](../experiments/Topic03/README.md)
- [T06 partitioning](../experiments/Topic06/README.md)
- [T06 sharding proof of concept](../experiments/Sharding/README.md)

The experiment datasets differ. Do not combine the lab row counts with the dashboard timings. Full-scale performance must be measured separately.
