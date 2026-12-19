
# SouqHub - Authentication Database Design

## Overview

SouqHub uses a shared MySQL database architecture for its multi-tenant eCommerce platform.

The original eight course tables remain in `shopdb`. Authentication and application-specific identity relationships are maintained separately in `souqhub_auth` on the same MySQL instance.

This design preserves the original course schema while supporting role-based authentication, store authorization and customer identity mapping.

## Database Structure

### Original Course Database

The `shopdb` database contains:

- tenants
- stores
- products
- customers
- orders
- order_items
- payments
- events

These tables are preserved without structural modifications.

### Authentication Database

The `souqhub_auth` database contains four application-owned tables:

| Table | Purpose |
|-------|---------|
| users | Global login identities, password hashes, roles and account status |
| merchant_store_access | Merchant permissions for specific stores and tenants |
| customer_store_links | Mapping of global customer accounts to store-specific customer records |
| checkout_receipts | Idempotency records for preventing duplicate checkout submissions |

The first three tables are defined in `database/auth/001_auth_schema.sql`.

The checkout receipt table is defined in `database/orders/001_checkout_receipts.sql`.

## User Accounts

The `users` table stores:

- Unique user identifier
- First and last name
- Normalized email address
- Password hash
- User role
- Account status
- Creation and update timestamps

Supported roles:

- customer
- merchant
- admin

Supported account statuses:

- active
- disabled

Email addresses are normalized before registration and login.

Passwords are protected using Node.js `crypto.scrypt` with a unique random salt.

Plaintext passwords, JWT signing secrets and administrator credentials are not stored in SQL migrations.

## Registration and Login

The authentication backend provides:

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`

Public registration is restricted to customer accounts.

Clients cannot select merchant or administrator roles during registration.

Login returns an authenticated user identity and a short-lived JWT access token.

The `/me` endpoint verifies the access token and retrieves the current account identity and status.

Merchant and administrator account provisioning is not implemented in the public registration workflow.

## Role-Based Authorization

Authorization is enforced by the backend rather than trusting frontend routes or client-supplied identifiers.

The authorization middleware supports:

- Authentication of JWT access tokens
- Verification of the current account role and status
- Customer-only and merchant-only API access
- Merchant store selection and permission verification

Merchant requests use the `X-Store-Id` header.

The backend checks that the authenticated merchant has permission to access the selected store and validates the associated tenant relationship.

Trusted store and tenant context is established by the backend.

Frontend route protection provides navigation control but does not replace backend authorization.

## Merchant Store Relationships

The `merchant_store_access` table connects merchant users to authorized store and tenant identifiers.

A merchant may be authorized for multiple stores.

Role-aware database constraints prevent a customer account from receiving merchant-specific access records.

Merchant operations must validate store ownership and apply tenant and store restrictions to resource-level database queries.

## Customer Store Relationships

The original course `shopdb.customers` table contains store-specific customer records rather than global login identities.

The `customer_store_links` table connects a global authenticated customer to the appropriate customer record for each store.

During checkout, the backend:

1. Verifies the authenticated customer.
2. Identifies the stores associated with the selected products.
3. Resolves or creates store-specific customer records.
4. Creates or reuses verified customer-store mappings.
5. Uses the correct customer identity when creating each order.

Mapping creation is performed within the checkout database transaction.

Existing customer records are not automatically claimed based only on matching email addresses.

The checkout implementation also validates the course schema's customer name-length limits before creating a store-specific record.

## Cross-Database Integrity

The authentication and course databases are hosted on the same MySQL instance.

Foreign keys within `souqhub_auth` enforce supported user-role and relationship constraints.

Cross-database store, tenant and customer relationships are additionally verified by application queries.

The checkout service validates these relationships within its transactional operations.

All participating transactional tables use InnoDB.

## Checkout Integration

The customer checkout API creates orders in the original `shopdb` tables.

Each order belongs to one store.

When a checkout contains products from multiple stores, the backend creates separate orders within a single database transaction.

The transaction includes:

- Customer identity and mapping verification
- Product and store validation
- Inventory locking and deduction
- Order creation
- Order item insertion
- Checkout receipt insertion

If a required operation fails before commit, the transaction is rolled back.

The `checkout_receipts` table records checkout request identity and resulting order identifiers to support idempotent retries.

Additional details are documented in `docs/ORDERS_API.md`.

## Database Security

The backend uses a limited-privilege database account.

Required authentication database access includes:

| Table | Runtime Permissions |
|-------|---------------------|
| users | SELECT and limited INSERT columns for customer registration |
| merchant_store_access | SELECT |
| customer_store_links | SELECT and limited INSERT columns |
| checkout_receipts | SELECT and INSERT |

The application also requires the appropriate SELECT, INSERT and UPDATE permissions on the original course tables for its implemented operations.

Runtime database accounts do not require schema administration privileges.

Schema migrations and privilege grants must be performed using an appropriately authorized database administrator.

The local environment configuration is maintained outside version control.

The database connection can use a trusted MySQL server RSA public key for authentication when required by the local server configuration.

Machine-specific keys, credentials and environment files must not be committed.

## Database Migrations

For a fresh approved development environment:

1. Prepare MySQL and the original `shopdb` schema.
2. Apply `database/auth/001_auth_schema.sql`.
3. Inspect the authentication tables using `database/auth/002_inspect_auth.sql`.
4. Apply `database/orders/001_checkout_receipts.sql` once.
5. Configure the required application database grants.
6. Configure the local backend environment.

The checkout receipts migration is not intended to be rerun blindly against an existing installation.

The original course schema must not be modified without authorization.

## Known Limitations

- Merchant and administrator account provisioning requires a trusted workflow.
- Authentication names support up to 100 characters, while the original course customer table limits store-specific names to 60 characters. Checkout rejects incompatible new customer records rather than truncating them.
- Frontend access tokens are stored in memory and are cleared by page refresh.
- Server-side JWT revocation and refresh tokens are not implemented.
- Redis cart synchronization remains a separate integration task.
- Cross-database identity relationships require application-level validation.
- Compatibility testing against the course-required MySQL 8.4 remains outstanding.

## Related Documentation

- `docs/API_CONTRACTS.md`
- `docs/AUTH_API.md`
- `docs/AUTHORIZATION.md`
- `docs/AUTH_FRONTEND.md`
- `docs/ORDERS_API.md`
