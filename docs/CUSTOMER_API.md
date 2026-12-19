# SouqHub - Catalogue, Search and Cart

Owner: Sally Raslan. Errors use the shared envelope, `{"error":{"code":"..."}}`.
IDs are decimal strings and money is a two-place decimal string, as in the
[Orders API](ORDERS_API.md).

## Setup

1. Run `npm ci` in `backend/`.
2. Start Redis 7 and Elasticsearch 8, for example with
   `docker compose -f docker/customer-services.yml up -d`.
3. Set `REDIS_URL` and `ELASTICSEARCH_URL` in `backend/.env` (see `.env.example`).
4. Build the search index once with `npm run search:reindex`.

No database change is needed. The existing `app` grants are enough.

The API starts without Redis or Elasticsearch. Then only the cart answers 503
`CART_UNAVAILABLE` and only search answers 503 `SEARCH_UNAVAILABLE`.

## Product

```json
{
  "id": "11942", "sku": "SKU-194-00008", "title": "Modern Recycled Football",
  "category": "Sports", "price": "69.31", "currency": "ILS",
  "stock": 443, "inStock": true, "createdAt": "2024-09-01T00:00:00",
  "store": { "id": 194, "name": "Mcclure Ward and Lee EU Sho", "slug": "mcclure-ward-and-lee-eu-sho-194" }
}
```

Only active products are returned, and only when the product and its store have the same tenant.
The course schema has no image or description column, so neither is in the response.

## Catalogue (public, MySQL)

| Request | Answer |
|---|---|
| `GET /api/products` | `{products, nextCursor}` |
| `GET /api/products?ids=41,82` | `{products, nextCursor: null}`, up to 100 ids. Missing and inactive ids are left out. |
| `GET /api/products/:id` | `{product}`, or 404 `NOT_FOUND` |
| `GET /api/products/filters` | `{categories, stores, currencies}` for the filter lists |

Filters: `category`, `storeId`, `currency`, `minPrice`, `maxPrice`, `limit` (1 to 60, default 24),
`sort` (`newest`, `price_asc`, `price_desc`). For the next page, send the same filters with
`cursor=<nextCursor>`.

Stores use ten currencies. Price filters and price sorting therefore need `currency` or
`storeId`. Without one, the answer is 400 `INVALID_INPUT`. Unknown parameters also give 400.

## Search (public, Elasticsearch)

`GET /api/search/products?q=yoga` takes the same filters, plus `page`. `sort` is `relevance`,
`price_asc` or `price_desc`.

```json
{ "products": [], "total": 205, "page": 1, "limit": 24, "hasMore": true,
  "facets": { "categories": [{ "name": "Sports", "products": 205 }] } }
```

It finds whole words, word beginnings (`yog`), small typos (`yogga`), categories and exact SKUs.

Elasticsearch decides the ranking. The products themselves are then read from MySQL. A product
that was just deactivated never appears, and price and stock are always current, even when the
index is behind. `total` and the filters come from the index, so they can be off until it catches up.

### For Bana: keeping the index up to date

After the MySQL transaction of a create, edit or status change has **committed**:

```js
const { syncProduct } = require('../services/search.service');
await syncProduct(productId);
```

- It reads the row itself, then adds, updates or removes the document. Pass only the id.
- It returns `false` on failure and never throws. A search outage must not fail a saved change.
- Stock changes do not need it, because stock is not in the index.
- `npm run search:reindex` repairs anything missed. Searches keep working during the rebuild. Run it
  when no products are being edited: a change made during the rebuild can be missed.

## Cart (customer only, Redis)

All routes need `Authorization: Bearer <token>` of a customer. The cart belongs to the user in the
token. `:id` is the product id. Every answer is the whole cart.

| Request | Body |
|---|---|
| `GET /api/cart` | |
| `POST /api/cart/items` | `{"productId":"41","quantity":2}`. Adds to the quantity already there. `quantity` defaults to 1. |
| `PATCH /api/cart/items/:id` | `{"quantity":3}`. Sets the quantity. |
| `DELETE /api/cart/items/:id` | |
| `POST /api/cart/purchased` | `{"items":[{"productId":"41","revision":"7"}]}`. After checkout, see below. |

```json
{ "cart": {
  "items": [{ "productId": "41", "quantity": 2, "revision": "7", "product": {}, "lineTotal": "20.22", "issue": null }],
  "itemCount": 2,
  "subtotals": [{ "currency": "USD", "amount": "20.22" }],
  "readyForCheckout": true
} }
```

`issue` is `PRODUCT_UNAVAILABLE` (then `product` is null), `INSUFFICIENT_STOCK` or null.

| HTTP | Code | Meaning |
|---|---|---|
| 401, 403 | `UNAUTHORIZED`, `FORBIDDEN`, `ACCOUNT_DISABLED` | From the shared middleware |
| 404 | `NOT_FOUND` | The product is not in the cart |
| 409 | `INSUFFICIENT_STOCK` | With `available`, the quantity in stock |
| 409 | `PRODUCT_UNAVAILABLE`, `CART_FULL` | Inactive or missing product, more than 100 products |
| 503 | `CART_UNAVAILABLE` | Redis cannot be reached |

### Redis design

One hash per customer, `souqhub:cart:<userId>`. Each field is a product id with the value
`quantity:revision`. It expires 30 days after the last change. Titles, prices and stock are not
stored. They are read from MySQL on every request.

Changes run as Lua scripts. Redis runs a script without interruption, so two tabs adding at the same
time cannot lose an update. The stock check in the cart is a convenience. The binding check is the one in
the checkout transaction.

### Checkout

The browser follows the steps in the [Orders API](ORDERS_API.md#redis-cart-integration):

1. It sends the cart to `POST /api/orders` with a new `Idempotency-Key`. The key and body are kept in
   `sessionStorage` until there is a definite answer.
2. After 201 or 200 it calls `POST /api/cart/purchased` with the revisions it sent. A line is removed
   only if its revision is unchanged, so a product edited in another tab stays in the cart.
3. If the answer is lost, the customer gets "Check again", which sends the same key and body. The order
   cannot be placed twice.

If the browser closes between steps 1 and 2, the order is safe but the products stay in the cart.

## Pages

`/`, `/products`, `/products/:id`, `/search`, `/cart`, `/checkout`, `/orders`, `/orders/:id`. The last
four need a customer. Code is in `frontend/src/pages/customer`, `frontend/src/components/customer` and
`frontend/src/services/customerApi.js`. The navigation bar in `CustomerNavbar.jsx` is shown on every
page, including login, merchant and admin.

## Tests

They create users and orders and switch products off and on. Use a disposable database with the course
schema, the auth schema and the receipts table, never the course database.

```bash
SOUQHUB_TEST=1 npm test
```

In PowerShell: `$env:SOUQHUB_TEST=1; npm test`
