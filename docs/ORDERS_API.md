# SouqHub - Checkout and Orders API

All paths use the existing [API](API_CONTRACTS.md) and require
`Authorization: Bearer <accessToken>`. The server applies
[authenticate and authorizeRoles('customer')](AUTHORIZATION.md).
Use the authenticated customer across all participating stores. There
is no X-Store-Id requirement on these routes.

## POST /api/orders

Send Content-Type application/json and Idempotency-Key with a fresh
random UUID per intended purchase. Keep the same key across retries.
Accepted keys contain 16–80 case-sensitive ASCII letters, digits, underscores
or hyphens. The key must be unique within the user's purchase history.

```json
{
  "shippingCountry": "PS",
  "shippingCity": "Hebron",
  "items": [
    { "productId": "41", "quantity": 2 },
    { "productId": "82", "quantity": 1 }
  ]
}
```

- Required shippingCountry is two ASCII letters, normalized to uppercase.
  This checks format only. Optional shippingCity must trim to 1–80
  characters if supplied. One destination applies to the entire checkout.
- Send 1–100 distinct product IDs and positive integer quantities (1–65535).
  Use positive decimal strings for BIGINT IDs. Safe integer JSON numbers
  are also accepted. Do not send prices, discounts, stock, role, customer,
  tenant or store IDs. Unknown JSON fields and repeated products fail.
  Body limit is 16 KiB. Each store order can contain up to 65535 units and
  a total up to 9999999999.99 in its own currency.
- The order uses the locked MySQL prices at checkout. There is no price
  guarantee between viewing the cart and submitting. The Phase 6 policy
  is zero shipping fees and discounts, web channel, pending status.
  This reserves inventory immediately. No payment, authorization,
  cancellation or automatic restock is performed.

Example 201 response for products in two stores

```json
{
  "replayed": false,
  "orders": [
    {
      "id": "101", "orderNumber": "84b035a0910a4478214baad2",
      "storeId": 10, "status": "pending", "currency": "USD",
      "subtotal": "20.22", "shippingFee": "0.00", "discount": "0.00",
      "total": "20.22", "itemCount": 2, "createdAt": "2026-12-19T12:30:00"
    },
    {
      "id": "102", "orderNumber": "194da259efc0990a7416a88b",
      "storeId": 20, "status": "pending", "currency": "EUR",
      "subtotal": "3.00", "shippingFee": "0.00", "discount": "0.00",
      "total": "3.00", "itemCount": 1, "createdAt": "2026-12-19T12:30:00"
    }
  ]
}
```

Orders are returned by ascending store ID. Money uses two-place decimal
strings. Do not sum different currencies. itemCount is the sum of units.
New timestamps use UTC and are returned as MySQL wall time without an
offset. Use the string id for API lookups. orderNumber is a random
24-character display reference without a course uniqueness constraint.

A committed replay returns 200 and replayed true with the same order IDs
and their current owned summaries, even when checkout exhausted stock.
Product order, numeric vs string IDs and normalized country/city are
canonicalized before hashing. Changing the normalized request with a
committed key yields 409. Different keys mean separate purchase intents.
Failed transactions do not retain a receipt. If the client loses the
response or receives CHECKOUT_UNCONFIRMED, retry the identical payload
and key. A new key can create another purchase.

## GET /api/orders/my

Use `?limit=20` (1–50, default 20) and pass the previous nextBefore
as `?limit=20&before=101` for the next page. Results are ordered by
descending order ID, with an exclusive cursor. The response is 200 with
an orders array of the summaries above and nextBefore as a string or null
on the last page. An empty history returns `{"orders":[],"nextBefore":null}`.

## GET /api/orders/:id

Supply the order ID as a positive unsigned decimal string. The 200
response wraps a single summary in order, plus shippingCity (nullable),
shippingCountry and items. Each item contains the recorded purchase
values, for example

```json
{"productId":"41","quantity":2,"unitPrice":"10.11","lineTotal":"20.22"}
```

History, detail and receipt replays join the user's customer link to its
customer row, store and tenant, and match the order on all three IDs.
Lines match both order and tenant. A missing or foreign order returns
the same 404. The customer link is authoritative. Never create a link
to an existing record based on email alone, since that would expose
its previous orders.

## Errors

Use `error.code`, for example `{"error":{"code":"INSUFFICIENT_STOCK"}}`.

| HTTP | Code | Meaning |
| --- | --- | --- |
| 400 | INVALID_INPUT, INVALID_IDEMPOTENCY_KEY, ORDER_LIMIT_EXCEEDED | Correct the request or reduce the order |
| 401 | UNAUTHORIZED | Missing or invalid session |
| 403 | FORBIDDEN, ACCOUNT_DISABLED | Wrong role or disabled account |
| 404 | NOT_FOUND | Missing or unowned order, or unknown route |
| 409 | PRODUCT_UNAVAILABLE, INSUFFICIENT_STOCK | Refresh availability and review the cart |
| 409 | CUSTOMER_LINK_CONFLICT | Inconsistent link or unverified existing store email requires reconciliation |
| 409 | CUSTOMER_NAME_TOO_LONG | New store customer requires each name to fit 60 characters |
| 409 | IDEMPOTENCY_CONFLICT | Key is already committed for a different request |
| 413 | BODY_TOO_LARGE | Reduce request size |
| 500 | INTERNAL_ERROR | Unexpected server failure |
| 503 | CHECKOUT_BUSY, CHECKOUT_UNCONFIRMED | Retry the same payload and key with backoff |

## Transaction and inventory rules

One pooled connection runs one InnoDB transaction spanning shopdb and
souqhub_auth per attempt. Local MySQL uses REPEATABLE READ. The transaction
rechecks the active customer under a shared lock. Product rows lock for
update in ascending product ID order, with shared store and tenant locks.
The first consistent receipt read follows these locks so a concurrent
identical request sees the winner. Each product must exist, be active,
match the store's tenant, have a nonnegative price and have sufficient
stock. The service converts DECIMAL strings to BigInt cents.

Process stores in ascending ID order. Lock and validate an existing link
or create the customer with the verified account's email and names and
the initial shipping country. Existing profiles are never overwritten.
The order, conditional relative stock decrements, lines, new mappings and
receipt commit together. The composite receipt key arbitrates competing
different carts. An error rolls back every participating store. This
prevents partial purchases but a slow or unavailable store delays all
participants. ID gaps after rollback are normal.

Deadlocks (1213), lock timeouts (1205) and recognized creation races retry
the whole transaction at most twice after rollback and short jitter.
The server lock wait timeout still applies to each attempt. Uncertain
commit or rollback discards the connection. Never clear a cart on an
ambiguous outcome. Inventory writers must use atomic deltas or lock
before reading and writing. A separate writer issuing an unconditional
absolute value from a stale screen can overwrite stock after commit.

## Redis Cart Integration

Only the shared cart paths are documented. No Redis client, storage
format or version API is assumed. Phase 6 accepts an explicit item
snapshot and never reads or clears Redis.

1. Capture the authenticated user's cart snapshot and its version or
   per-line revisions, and retain the checkout key with this snapshot.
2. Submit only product IDs, quantities and shipping fields. Future
   server-side cart code can pass the same normalized data to checkout.
3. Once MySQL commit is confirmed (201 or successful 200 replay), perform
   an atomic compare-and-clear against the same user and snapshot version.
   Preserve new additions and edited lines. Never blindly delete a cart.
4. Deduplicate cleanup by user and key. On Redis failure, retry cleanup
   separately. If the database outcome is uncertain, first recover the
   receipt by replaying the original checkout. Crash-safe automatic cleanup
   would need coordinated reconciliation or an outbox in a later phase.

## Database Setup and Verification

Apply database/orders/001_checkout_receipts.sql once after Phase 2 on
an authorized development server. This table stores user ID, binary key,
SHA-256 request digest and JSON order IDs. Retain it for the retry lifetime.
It cascades on account deletion. The verified local runtime already had
shopdb SELECT, INSERT, UPDATE and DELETE. Checkout uses reads plus INSERT
on customers, orders and order_items and UPDATE of product stock. It uses
SELECT on auth users and links, INSERT on the four mapping columns
(user_id, tenant_id, store_id, customer_id), and SELECT/INSERT on receipts.
No additional course permissions or DDL rights are required.


### Verification

The checkout implementation has been validated using isolated
integration tests covering:

- Successful single-store and multi-store checkout.
- Server-calculated prices and totals.
- Customer-store identity mapping.
- Inventory availability and atomic stock deduction.
- Complete transaction rollback.
- Duplicate checkout protection.
- Customer order ownership and pagination.
- Concurrent purchases without overselling.
- Concurrent inventory adjustments.
- Transaction retry and lock timeout handling.

Internal test harnesses and disposable database fixtures are
maintained locally and are not included in the repository.

The original course database tables and records must be preserved
during development and testing.
