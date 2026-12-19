# SouqHub - Frontend Authentication

Start the backend from the `backend/` directory using `npm start`, and the frontend
from frontend with `npm run dev`. Ubuntu MySQL must be running. Follow
[the authentication API setup](AUTH_API.md) for backend-only secrets.
The auth client defaults to http://localhost:5000/api. Set the public Vite
variable VITE_API_BASE_URL to an API root ending in /api before starting or
building for another environment. Use HTTPS outside local development.
Never put JWT signing keys or database credentials in frontend settings.

## User flow

- /register sends firstName, lastName, email and password. After success
  it opens /login with a confirmation. Registration does not issue a token.
- /login checks the returned Bearer token with GET /api/auth/me. Only the
  active account returned by /me establishes a session. Customer, merchant
  and admin redirect to /products, /merchant and /admin respectively.
- The public products route stays public. ProtectedRoute sends signed-out
  visitors to /login and redirects a wrong-role user to their own landing
  page. Login and registration also redirect an existing session.
- The navigation shows the verified first name and Log out. Form requests
  time out after 12 seconds and are cancelled when leaving the form.
  A timed-out registration may already have succeeded. Try signing in.

## Session and integration boundaries

AuthProvider holds the access token in React memory only. There is no
localStorage, sessionStorage, cookie or URL copy. Reloading, closing the tab
or opening another tab requires signing in again. This reduces persistent
exposure. Active page scripts can still read memory, so prevent XSS and
never log tokens. Logout discards local state. The API has no revocation
or refresh endpoint and an issued token can remain valid until expiry.

The client uses expiresIn capped at 900 seconds from the start of login,
with additional checks on focus and visibility changes. The server is
authoritative. The client checks /me at login and does not poll for account
changes. From components under AuthProvider, import useAuth from
frontend/src/auth/session.js to read user, accessToken and logout.
Future API clients should send the Bearer token only to the trusted API,
clear the session on a rejected token or disabled account, and handle
ordinary permission denials separately.

Use ProtectedRoute from frontend/src/auth/AuthProvider.jsx with role="merchant"
or role="admin" around route elements. These guards control navigation
only. Enforce permissions and tenant ownership on the server for every
operation. See [Phase 4](AUTHORIZATION.md) for X-Store-Id and scoped queries.


## Validation

The frontend authentication implementation has been validated through
local browser automation and backend integration tests.

The verified scenarios include:

- Customer registration and login.
- JWT verification through `/api/auth/me`.
- Customer, merchant and administrator redirects.
- Protected routes and wrong-role access handling.
- Form validation and API error messages.
- Automatic session expiration and logout.
- Responsive layouts for desktop and mobile.
- Session clearing after browser refresh.

Internal browser test harnesses and temporary testing dependencies are
maintained locally and are not included in the repository.

### Frontend Checks

From the `frontend/` directory, run:

```bash
npm run lint
npm run build
```

Both commands validate the current frontend source without requiring
the internal browser test harness.
