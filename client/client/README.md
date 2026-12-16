# PawConnect client (frontend)

Plain HTML, CSS and ES-module JavaScript. No frameworks, no build step. Serve this folder from the Express server (`express.static('client')`) so `/api/...` calls are same-origin and the HTTP-only session cookie works.

## Pages
index.html (redirects), login.html, register-shelter.html, register-staff.html, forgot-password.html, reset-password.html, dashboard.html (protected placeholder).

## API contract the backend must provide
All bodies are JSON. Errors: `{ "message": "...", "errors": { "<fieldId>": "..." } }`. Field ids match the input ids in the forms.

| Method and path | Body | Success |
|---|---|---|
| GET `/api/csrf-token` | – | `200 { csrfToken }` |
| GET `/api/auth/me` | – | `200 { user: { fullName, email, role, shelter: { name } } }`, `401` if not signed in |
| POST `/api/auth/login` | `email, password, remember` | `200 { user }`; `401` generic "Incorrect email or password."; `403` for deactivated accounts |
| POST `/api/auth/logout` | – | `200` |
| POST `/api/shelters/register` | `shelterName, shelterEmail, shelterPhone, address, city, state, postalCode, adminName, adminEmail, adminPhone, password, confirmPassword` | `201` |
| POST `/api/auth/register-staff` | `fullName, email, phone, password, confirmPassword, invitationToken` | `201 { status: "active" \| "pending" }` |
| POST `/api/auth/forgot-password` | `email` | `200 { message }` (same wording whether or not the email exists) |
| POST `/api/auth/reset-password` | `token, password, confirmPassword` | `200`; `400` for invalid, expired or used token |

Notes for the backend:
- Mutating requests send the header `X-CSRF-Token`. On a stale token respond `403 { code: "CSRF_INVALID" }` and the client fetches a new token and retries once.
- `role` values the dashboard understands: `shelter_admin`, `shelter_staff`.
- Send `Cache-Control: no-store` on `/api/auth/me` and on `dashboard.html`.
- Reset and invitation tokens arrive in the URL (`?token=`). The client removes them from the address bar immediately and uses `Referrer-Policy: no-referrer`.
- Helmet's default CSP allows these pages (no inline scripts or styles are used).

## Not yet verified
Tested only in a headless browser against a mocked API (login success and failure, validation, logout, route guard, token handling, 375px layout). Not tested against a real backend. Lighthouse and screen-reader checks have not been run.
