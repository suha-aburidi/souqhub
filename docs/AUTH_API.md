# SouqHub - Authentication API

Ensure that MySQL is running and the required authentication schema
has been configured. Start the backend using `npm start` from the
`backend/` directory.
Install locked backend dependencies with `npm ci` on a fresh checkout.
Use the Phase 2 environment and trusted server public key described in
AUTH_DESIGN.md. Set JWT_SECRET in the ignored backend/.env to a unique,
cryptographically random secret of at least 32 bytes. Rotation invalidates
all current tokens. Never put this secret in frontend code.

Base URL for local development is http://localhost:5000/api/auth.
Send application/json for POST requests. Use HTTPS outside local development.
Responses use Cache-Control: no-store. Keep access tokens in memory and out
of URLs, analytics and logs. Clear the token on logout or a rejected /me.
There is no refresh or server-side logout endpoint.

## Requests and successful responses

| Method and path | Input | Success |
|---|---|---|
| POST /register | firstName, lastName, email, password | 201 with {user}. Log in separately. |
| POST /login | email, password | 200 with {user, accessToken, tokenType, expiresIn} |
| GET /me | Authorization header with Bearer followed by a space and the token | 200 with {user} |

All request fields are required strings. Extra fields including role, status
and tenant identifiers are rejected. The JSON body limit is 8 KiB.
Names are trimmed, nonblank and at most 100 Unicode code points each.
Use a conventional ASCII email with a dotted domain, up to 190 characters
and a local part of up to 64. Email is trimmed and lowercased. Passwords
are case-sensitive, preserved exactly, nonblank and at most 512 UTF-8 bytes.
Registration requires at least 12 Unicode code points.

Example registration response

```json
{"user":{"id":"42","firstName":"Amina","lastName":"Test","email":"amina@example.invalid","role":"customer","status":"active"}}
```

Treat IDs as decimal strings. Public registration always creates a customer.
Login returns tokenType "Bearer" and expiresIn 900 seconds. The HS256 JWT
uses the user ID as sub, issuer souqhub and audience souqhub-api. /me
checks the token and rereads the account, including its current status.
No store links, grants or tenant authorization decisions are returned.

## Errors

Read the stable code at `error.code`, for example
`{"error":{"code":"INVALID_CREDENTIALS"}}`.

| HTTP | Code | Client behavior |
|---|---|---|
| 400 | INVALID_INPUT | Correct missing, invalid or unexpected fields or malformed JSON. |
| 401 | INVALID_CREDENTIALS | Show the same login failure for unknown email and incorrect password. |
| 401 | UNAUTHORIZED | Missing, rejected or expired token, or missing account. Sign in again. |
| 403 | ACCOUNT_DISABLED | Stop the session. Login reports this only after password verification. |
| 404 | NOT_FOUND | Check the path and method. |
| 409 | EMAIL_IN_USE | Offer login. Registration discloses that the address is taken. |
| 413 | BODY_TOO_LARGE | Reduce the payload. |
| 503 | AUTH_BUSY | Back off before retrying. Two scrypt operations per process can run at once. |
| 500 | INTERNAL_ERROR | Show a generic failure. Check backend configuration and database availability. |

## Storage and verification

The Phase 2 pool uses qualified souqhub_auth.users queries. The runtime
account needs existing SELECT plus INSERT on first_name, last_name, email,
password_hash and role only. The database unique key resolves duplicate
registration races. Password format scrypt-v1 uses a random 16-byte salt,
N=131072, r=8, p=1 and a 64-byte derived key. Comparison is constant-time.

## Verification

The authentication API has been validated using isolated local
integration tests covering registration, login, JWT verification,
password hashing, duplicate email handling, account status and
role restrictions.

Internal test harnesses and disposable database fixtures are
maintained locally and are not included in the repository.

For a running backend, the health endpoint is available at:

`GET http://localhost:5000/api/health`

See `AUTH_DESIGN.md` for database setup and authorization design,
and `AUTH_FRONTEND.md` for frontend authentication integration.