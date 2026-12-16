# PawConnect

Digital adoption interest queue for animal-shelter floor staff. Node/Express + MongoDB API, vanilla JS (ES modules) frontend served from `client/`.

## Run
1. `npm install`
2. Copy `.env.example` to `.env`; set `MONGODB_URI` and a `SESSION_SECRET` of 32+ characters.
3. `npm run dev`, then open http://localhost:3000 (not Live Server).
4. `npm test` needs a local MongoDB (set `MONGODB_URI_TEST` to override).

## Pages
Register shelter, log in, forgot/reset password, staff registration (invite link), then:
- `dashboard.html`: totals by status, recent requests, account info, staff invitations (admins)
- `queue.html`: search, status filter, date sort, add request, request details, status changes, internal notes
- `staff.html`: staff list with roles
- `activity.html`: recent changes and who made them

## API (all require sign-in; changes need the `X-CSRF-Token` header)
| Method and path | Purpose |
|---|---|
| GET `/api/interests?q=&status=&sort=newest\|oldest&page=` | List requests for your shelter |
| GET `/api/interests/stats` | Totals and the 5 most recent |
| POST `/api/interests` | Add a request |
| GET `/api/interests/:id` | Details with staff notes |
| PATCH `/api/interests/:id/status` | `pending`, `approved`, `rejected` (approve/reject: admin only) |
| POST `/api/interests/:id/notes` | Add an internal note |
| GET `/api/staff` | Staff in your shelter |
| GET `/api/activity` | 50 most recent changes |

## Edge cases handled
Loading spinners on every request, "No data found" empty states, "Unable to connect" errors with a Try again button, 20 s request timeout, offline banner, duplicate submits blocked, form data kept when a request fails, invalid fields highlighted in red, angle brackets and control characters stripped before text reaches state or the database, `[Analytics] User interacted with PawConnect` logged on create, status change, note and invitation.

## To confirm with the client
Status rules (only admins approve/reject), the animal types list, and whether offline editing with later sync is wanted. Lighthouse and screen-reader checks still need a real run in Chrome.
