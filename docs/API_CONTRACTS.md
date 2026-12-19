
# SouqHub — API Contracts
Group 12 | Advanced Database Systems

Base URL: http://localhost:5000/api

## 1. Authentication — Suha

POST /auth/register
POST /auth/login
GET  /auth/me

## 2. Customer & Catalog — Sally Raslan

GET    /products
GET    /products/:id
GET    /search/products

GET    /cart
POST   /cart/items
PATCH  /cart/items/:id
DELETE /cart/items/:id

Added during implementation:

GET    /products/filters
POST   /cart/purchased

Formats and errors: [CUSTOMER_API.md](CUSTOMER_API.md)

## 3. Orders & Checkout — Suha

POST /orders
GET  /orders/my
GET  /orders/:id

## 4. Merchant — Bana

GET   /merchant/store
PATCH /merchant/store

GET   /merchant/products
POST  /merchant/products
PATCH /merchant/products/:id
PATCH /merchant/products/:id/status
PATCH /merchant/products/:id/stock

GET   /merchant/orders
PATCH /merchant/orders/:id/status
GET   /merchant/sales

## 5. Admin — Sally Amjad

GET   /admin/dashboard
GET   /admin/merchants
GET   /admin/merchants/:id
PATCH /admin/merchants/:id/status
GET   /admin/orders/summary
GET   /admin/system/health

## 6. Shared Rules

- All endpoints return JSON.
- Authentication uses JWT.
- Protected endpoints require Authorization: Bearer <token>.
- Roles: customer, merchant, admin.
- All merchant queries must enforce tenant isolation.
- The backend must never trust a merchant-supplied tenant_id.
- MySQL is the source of truth for products, stock, and orders.
- Redis is used for carts and sessions.
- Elasticsearch is used for product search.
- Kibana is used for monitoring.
- API implementations must follow the course database schema.
- Passwords and secrets must not be committed to Git.
