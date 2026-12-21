# SouqHub - Multi-Tenant eCommerce Platform

**Advanced Database Systems (10636415) - Fall 2026**

**Group 12**
## Project Overview

SouqHub is a multi-tenant eCommerce marketplace that allows multiple merchants to manage independent stores through a shared platform.

The system uses a shared database architecture with backend authorization and tenant-level data isolation.

## Team Members

- Suha - Authentication, Orders, Transactions, Concurrency
- Sally Raslan - Customer Website, Redis, Elasticsearch, Query Performance, Indexing
- Bana - Merchant Dashboard, Products, Inventory, Large-Scale Design, Partitioning, Sharding
- Sally Amjad - Admin Dashboard, Kibana, Backup, Recovery, Replication

## Technology Stack

- Frontend: React, Vite
- Backend: Node.js, Express
- Database: MySQL 8.4, mysql2
- Authentication: JWT, Password Hashing
- Caching and Cart: Redis
- Search: Elasticsearch
- Monitoring: Kibana (integration pending)
- Version Control: Git, GitHub

## Implemented Features

### Authentication and Authorization

- Customer registration and login
- Secure password hashing
- JWT-based authentication
- Current-user verification
- Role-based access control (Customer, Merchant, Admin)
- Merchant store authorization and tenant isolation middleware
- Responsive login and registration pages
- Protected frontend routes
- Session expiration and logout

### Checkout and Orders

- Authenticated customer checkout
- Single-store and multi-store checkout
- Store-specific customer identity mapping
- Server-side price and total calculation
- Transactional order creation and inventory deduction
- Row locking and conditional inventory updates
- Transaction rollback and bounded retry handling
- Duplicate checkout prevention using idempotency keys
- Customer order history with pagination
- Protected customer order details

Checkout currently creates pending orders. Payment processing is not yet implemented.

### Customer Website, Cart and Search

- Home, catalogue, product details, search, cart, checkout, order history and order tracking pages
- Catalogue from MySQL with category, store, currency and price filters
- Shopping cart in Redis, with prices and stock read from MySQL
- Product search in Elasticsearch with typo tolerance and category counts
- Purchased products leave the cart after a confirmed order

## Project Structure

- `frontend/` - React frontend application
- `backend/` - Express REST APIs and backend services
- `database/auth/` - Authentication schema and inspection scripts
- `database/orders/` - Checkout receipts migration
- `docs/` - Technical documentation and API contracts
- `experiments/` - Advanced database experiments
- `docker/` - Container configuration

## Requirements

- Node.js 22+
- npm
- Git
- MySQL 8.4
- Original course `shopdb` schema

Redis is needed for the cart and Elasticsearch 8 for search. The other APIs run without them. Start both with `docker compose -f docker/customer-services.yml up -d`, then run `npm run search:reindex` in `backend/`.

## Database Setup

The original eight course tables are preserved.

Authentication and checkout use a separate database schema named `souqhub_auth`.

For a fresh development environment:

1. Prepare MySQL and load the original course `shopdb` schema.
2. Apply `database/auth/001_auth_schema.sql` using an authorized database administrator.
3. Optionally inspect the authentication schema using `database/auth/002_inspect_auth.sql`.
4. Apply `database/orders/001_checkout_receipts.sql` once.
5. Configure the required database user privileges.
6. Configure the backend environment variables.

The checkout receipt migration is intended for one-time execution.

Additional database design and permission details are available in:

- `docs/AUTH_DESIGN.md`
- `docs/AUTHORIZATION.md`
- `docs/ORDERS_API.md`

## Backend Setup

1. Open a terminal in the `backend/` directory.
2. Install dependencies:

```bash
npm ci
```

3. Copy `.env.example` to `.env`.
4. Configure the MySQL connection and a strong `JWT_SECRET`.
5. Configure the trusted MySQL server public key if required by the database connection setup.
6. Start the backend:

```bash
npm start
```

Backend URL: `http://localhost:5000`

Health Check: `http://localhost:5000/api/health`

## Frontend Setup

1. Open a separate terminal in the `frontend/` directory.
2. Install dependencies:

```bash
npm ci
```

3. Start the development server:

```bash
npm run dev
```

4. Open `http://localhost:5173`.

The authentication API URL can be configured through `VITE_API_BASE_URL`. Its default value is `http://localhost:5000/api`.

Authentication tokens are stored in browser memory. Refreshing the page requires signing in again.

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register customer |
| POST | `/api/auth/login` | User login |
| GET | `/api/auth/me` | Retrieve authenticated user |

### Customer Orders

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/orders` | Create checkout orders |
| GET | `/api/orders/my` | Retrieve customer order history |
| GET | `/api/orders/:id` | Retrieve order details |

Order endpoints require an authenticated customer.

### Catalogue, Search and Cart

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/products` | Browse products |
| GET | `/api/products/filters` | Categories, stores and currencies |
| GET | `/api/products/:id` | Product details |
| GET | `/api/search/products` | Search products |
| GET | `/api/cart` | Customer cart |
| POST | `/api/cart/items` | Add a product |
| PATCH | `/api/cart/items/:id` | Change a quantity |
| DELETE | `/api/cart/items/:id` | Remove a product |
| POST | `/api/cart/purchased` | Remove purchased lines after checkout |

Merchant authorization middleware is available for integration into merchant routes.

## Documentation

- `docs/API_CONTRACTS.md` - Shared API contracts
- `docs/AUTH_DESIGN.md` - Authentication database design
- `docs/AUTH_API.md` - Authentication API documentation
- `docs/AUTHORIZATION.md` - Authorization and tenant isolation
- `docs/AUTH_FRONTEND.md` - Frontend authentication integration
- `docs/ORDERS_API.md` - Checkout and Orders API documentation
- `docs/CUSTOMER_API.md` - Catalogue, search and cart API and setup
- `experiments/query-performance/README.md` - Query performance diagnosis
- `experiments/indexing/README.md` - Indexing experiments

## Current Integration Status

The following components are planned or awaiting team integration:

- Kibana monitoring
- Merchant products and inventory APIs
- Payment processing
- Transaction isolation experiments
- Dedicated concurrency experiments

## Testing

Authentication, authorization, frontend navigation, and transactional checkout have been tested in local and isolated development environments.

Internal test harnesses and disposable database fixtures are maintained locally.

Frontend validation commands:

```bash
npm run lint
npm run build
```

Run these commands from the `frontend/` directory.

## Database and Security Guidelines

- Preserve the original course database schema.
- Enforce tenant and store isolation in backend operations.
- Never trust client-provided tenant or customer identifiers for authorization.
- Use database transactions for checkout and inventory deductions.
- Protect against duplicate checkout submissions and overselling.
- Keep credentials, environment files, keys, and database dumps out of version control.

## Merchant workspace

See the [merchant setup, API and experiment evidence](docs/MERCHANT.md).
