# Phase 4 authorization for Merchant Products and Inventory

Use the existing paths in [API_CONTRACTS.md](API_CONTRACTS.md). The
`:id` in a product URL identifies the product. Select one store per
request with `X-Store-Id`. A merchant with multiple grants can switch
stores using the same valid [Phase 3 access token](AUTH_API.md).

```http
Authorization: Bearer <accessToken>
X-Store-Id: 20
```

Send exactly one positive decimal store ID from 1 to 4294967295, without
leading zeros, signs, decimals or lists. There is no default, even for a
single-store merchant. A client needs a known permitted ID. Store listing
and grant provisioning are separate work. If a proxy or browser CORS
allowlist is used, allow Authorization and X-Store-Id.

## Express integration

From a file under backend/routes, put the guards before the handlers on a
merchant-only Express router. These are CommonJS named exports.

```js
const {
  authenticate, authorizeRoles, requireMerchantStore
} = require('../middleware/authorization');

router.use(authenticate, authorizeRoles('merchant'), requireMerchantStore);
// Register merchant routes after applying authorization middleware.
```

For other routers use `router.use(authenticate, authorizeRoles('admin'))`
or `router.use(authenticate, authorizeRoles('customer'))`. Multiple
arguments such as `authorizeRoles('customer', 'admin')` allow either role.
Empty or unknown role lists fail at route setup. No role inherits access.
The store guard also enforces merchant role itself. Always authenticate
first. No application endpoints are mounted by importing the module.

1. `authenticate` calls the Phase 3 service's `current` on every request.
   It verifies the Bearer token and looks up the active account. The frozen
   `req.auth` contains only userId (decimal string) and role (database value).
2. `authorizeRoles(...roles)` checks the verified role. Client-supplied
   identity objects and token claims cannot replace the database role.
3. `requireMerchantStore` matches this active merchant's explicit grant
   against shopdb.stores by both store and tenant, and checks that the
   tenant exists. It replaces req.auth with a frozen object using the
   database IDs (numbers). A revoked grant fails on the next request.

Example after successful store authorization

```js
req.auth = { userId: "12", role: "merchant", tenantId: 5, storeId: 20 };
```

This example shows the shape. Handlers must only read it. Ignore client
userId, role, tenantId and storeId fields for authorization. Reject such
fields in resource input validators and never spread raw request bodies
into SQL updates.

## Required resource isolation

The guards verify store access. Bana's queries must still enforce resource
ownership. Bind both IDs from req.auth in every read, aggregate and write.
For a single object, use a predicate like the following, with validated
resource ID and parameters in the order shown.

```sql
WHERE id = ? AND tenant_id = ? AND store_id = ?
```

```js
const params = [resourceId, req.auth.tenantId, req.auth.storeId];
```

Use the verified pair for inserts as well. Scope joins and any caches by
both IDs. Return the same 404 for an absent or out-of-scope resource. A
grant for one store gives no rights to another store in the same tenant.
The request check is a snapshot. If a write requires protection against
concurrent grant revocation, recheck access within the write transaction.

## Error contract

Read `error.code` as in Phase 3. For example `{"error":{"code":"NOT_FOUND"}}`.
All 401 responses include a Bearer challenge. Authentication runs before
role and store checks.

| HTTP | Code | Meaning |
|---|---|---|
| 401 | UNAUTHORIZED | Missing or rejected JWT, missing account or no verified identity |
| 403 | ACCOUNT_DISABLED | Account disabled since login |
| 403 | FORBIDDEN | Role is outside the allowlist |
| 400 | INVALID_STORE_ID | Missing or malformed header |
| 404 | NOT_FOUND | Unknown store, missing or revoked grant, mismatched ownership or missing tenant |
| 500 | INTERNAL_ERROR | Unexpected configuration or database error |

## Verification

The authorization middleware has been validated through isolated
integration tests covering:

- JWT verification and current account status.
- Role-based access restrictions.
- Merchant store authorization.
- Multi-store merchant permissions.
- Cross-tenant and cross-store isolation.
- Revoked merchant grants.
- Invalid or missing store identifiers.
- Concurrent requests with separate authorization contexts.

Internal test harnesses and temporary database fixtures are maintained
locally and are not included in the repository.

Merchant product and inventory handlers must independently enforce
resource-level tenant and store restrictions using the trusted
`req.auth` context.

Required database read permissions include:

- `souqhub_auth.users`
- `souqhub_auth.merchant_store_access`
- `shopdb.stores`
- `shopdb.tenants`