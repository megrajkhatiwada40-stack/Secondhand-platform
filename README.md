# Hamro Naya Bazar — Secondhand Marketplace

A production-quality secondhand marketplace where customers buy and sell used
goods. The backend is a REST API built with **Node.js**, **Express 4**,
**PostgreSQL**, **Prisma**, **Zod**, **JWT authentication**, **Socket.IO** and a
modular route → controller → service architecture. The frontend is a
**React 19 + Vite + Tailwind CSS** single-page app.

## Features

- **Authentication & accounts** — email/password registration, versioned JWT
  access tokens (15 min) and rotating refresh tokens (7 days, hashed in DB,
  reuse detection revokes the whole token family), httpOnly refresh cookie plus
  body fallback, immediate access-token revocation on logout/password
  change/suspension, account lockout after 5 failed logins for 15 minutes,
  logout / logout-all, profile updates and password changes.
- **Roles & permissions** — `USER` (customer), `SALESPERSON`, `ADMIN`. Customers
  become salespeople by submitting a seller application with verification
  documents; admins approve, reject, suspend and reactivate them. Suspended
  users cannot log in or use the API.
- **Public catalog** — active categories (nested tree), approved products with
  full-text search, filters (category tree, price, condition, location, etc.),
  sorting, pagination, view counts and approved reviews with rating summary.
- **Seller tools** — product CRUD, image uploads (Cloudinary), stock management,
  submit-for-moderation workflow, seller order fulfillment, stats, dashboard
  and earnings.
- **Shopping** — persistent cart (merge-safe add, stock validation, live
  availability flags, free-delivery threshold), wishlist, multiple addresses
  with default promotion, and multi-seller checkout that splits the cart into
  one order per seller.
- **Orders** — full lifecycle state machine with optimistic stock reservation,
  idempotency keys for checkout, commission calculation, COD and online
  payment methods, cancellation, returns within a configurable window, and
  dispute handling.
- **Payments & refunds** — pluggable payment provider abstraction (`cod` and a
  sandbox provider), online payment session initiation/reuse, HMAC-SHA256
  signed webhooks with replay protection, automatic COD settlement on
  delivery, and an admin refund workflow (partial and full refunds, refund
  state transitions, crash-safe processing leases with stale recovery,
  idempotent provider retries, payment/order status updates).
- **Reviews** — verified-purchase reviews with admin moderation and automatic
  product rating recalculation.
- **Messaging** — buyer ↔ seller conversations with unread counts, read
  receipts and notifications.
- **Reports** — users can report products, salespeople, orders or other users;
  admins triage, resolve or dismiss reports.
- **Notifications & realtime** — persisted in-app notifications (single and
  bulk creation) plus Socket.IO events (`notification:new`, `message:new`,
  `message:read`, etc.), with customer notification inbox UI.
- **Admin** — platform statistics, dynamic settings (commission, delivery fee,
  free-delivery threshold, return window, maintenance mode, etc.),
  announcements by audience, audit logs and moderation queues.
- **API quality** — Zod validation on params/query/body, consistent success and
  error envelopes, request IDs, rate limiting, security headers, CORS, and
  Swagger/OpenAPI documentation.

## Tech Stack

| Layer | Tools |
| --- | --- |
| Runtime | Node.js >= 20.19 (ES Modules) |
| Web | Express 4, helmet, cors, morgan, cookie-parser, express-rate-limit |
| Database | PostgreSQL + Prisma ORM 6 |
| Validation | Zod |
| Auth | jsonwebtoken, bcryptjs |
| Uploads | multer + Cloudinary |
| Realtime | Socket.IO |
| API docs | swagger-jsdoc + swagger-ui-express |
| Frontend | React 19, Vite 7, React Router 7, Zustand, Axios, React Hook Form, Zod 4, Tailwind CSS |
| Tests | Vitest + Supertest (backend), Vitest + Testing Library + jsdom (frontend) |

## Getting Started

### Prerequisites

- Node.js >= 20.19
- PostgreSQL 14+ (local or remote)
- npm

### 1. Install dependencies

```bash
npm install
```

### 2. Create databases

Create a development database and a separate test database (the test suite
deletes test-database data and refuses to run against the development DB):

```bash
createdb hamro_naya_bazar
createdb hamro_naya_bazar_test
```

### 3. Configure environment

```bash
cp .env.example .env
```

Edit `.env` with your database URLs, long random JWT secrets, webhook secret,
Cloudinary credentials (optional) and payment provider. See
[Environment Variables](#environment-variables).

### 4. Generate the Prisma client, migrate and seed

```bash
npm run prisma:generate
npx prisma migrate deploy   # apply committed migrations
npm run db:seed             # idempotent seed data
```

For local schema changes during development use `npm run prisma:migrate`.

### 5. Run the server

```bash
npm run dev    # watch mode
# or
npm start
```

- API base URL: `http://localhost:4000/api/v1`
- Health check: `http://localhost:4000/health`
- Swagger UI: `http://localhost:4000/docs`
- OpenAPI JSON: `http://localhost:4000/openapi.json`

### 6. Run the frontend

Keep the backend running, then in a second terminal:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`. Use `localhost`, not `127.0.0.1`, because the
backend CORS allowlist includes `http://localhost:5173`. In development Vite
proxies `/api` to `http://localhost:4000`; set `VITE_API_URL` only when the API
is served from a different origin.

### Seeded Accounts

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@hamronayabazar.local` | `SEED_ADMIN_PASSWORD` (default `Admin@12345`) |
| Customer | `customer@hamronayabazar.local` | `Customer@12345` |
| Approved salesperson | `seller@hamronayabazar.local` | `Seller@12345` |
| Pending salesperson | `pending.seller@hamronayabazar.local` | `Seller@12345` |

The seed also creates categories, sample approved products and platform
settings. It is safe to run repeatedly.

## Frontend

The React app lives in `frontend/` and implements the Phase 1 auth foundation,
the Phase 2 public marketplace and customer shopping experience, the Phase 3
customer account, checkout, orders, messaging and notification flows, the
Phase 4 salesperson workspace and the Phase 5 admin dashboard against the real
backend contracts.

**Phase 1 — authentication and account shell**

- **Auth flows** — customer registration, salesperson application with
  verification documents, login, session bootstrap, logout and logout-all.
- **Session handling** — the access token is kept in memory only. Axios
  injects it, rotates the httpOnly refresh cookie once on a `401` and retries;
  refresh failures, revoked sessions and suspended accounts clear local state.
- **Role-aware routing** — `/account` (all authenticated users), `/seller`
  (`SALESPERSON`), and `/admin` (`ADMIN`), with role-based home redirects and
  redirects for authenticated users visiting `/login` or `/register`.
- **Profile management** — editable name, phone and avatar URL; password change
  that revokes all sessions and returns to login; session revocation controls.
- **Salesperson profile** — application status banner, editable store details
  and save/resubmit for `DRAFT` and `REJECTED` profiles.

**Phase 2 — public marketplace and customer shopping**

- **Public pages** — homepage (`/`), all products with search/filters/sorting/
  pagination (`/products`), categories (`/categories`, `/categories/:slug`),
  product detail (`/products/:id`), and public salesperson profiles
  (`/salespeople/:id`).
- **Product detail** — image gallery, pricing/discount/condition details,
  seller card, specs/description, approved reviews with rating summary,
  related products, and pending/error/404 states.
- **Customer wishlist and cart** — `/wishlist` and `/cart` are guarded for
  `USER` accounts. Wishlist supports save/remove and add-to-cart; cart groups
  items by seller, updates quantities, removes/clears items, and renders
  server-computed stock/availability issues, subtotals, delivery and totals.
  Unavailable products cannot be added or purchased. Wishlist/cart responses
  are guarded against stale requests after logout or account switches.
- **Seller contact and reporting** — customer accounts can start or continue a
  conversation from product/seller pages (`POST /conversations`, then
  `POST /conversations/:id/messages`); authenticated users can report product
  listings with validated reason/details (`POST /reports`). Dialogs trap focus
  reliably and handle API errors inline/toasts.
- **Marketplace shell** — responsive public header/footer, mobile navigation,
  shared UI primitives, safe image fallback, accessible pagination, toasts and
  empty/loading/error states. `/account`, `/seller`, and `/admin` retain the
  existing Phase 1 shell.
- **Public settings** — cart and checkout read server-owned delivery,
  free-delivery, return-window and online-payment availability from
  `GET /settings/public` instead of duplicating backend defaults.

**Phase 3 — customer account, checkout, orders, messaging and notifications**

- **Customer dashboard** — `/account` overview with order stats, recent orders,
  unread notifications/messages cues and quick links to account sections.
- **Addresses** — create, edit, delete and set the default shipping address
  with validation and inline API error handling.
- **Checkout and payments** — address selection, per-seller order summary with
  server-computed delivery/totals, idempotency-key reuse on retry, COD, and
  online payment gating from public settings. Online checkout redirects to the
  hosted sandbox page and returns to the order with success/failure feedback;
  failed payments can be retried without duplicating orders.
- **Orders** — paginated order list with URL-synced search and status/payment
  filters, plus order detail with status timeline, payment summary, delivery
  address, price breakdown, seller info and eligibility-aware actions:
  cancel, confirm delivery, request return, open dispute and retry online
  payment.
- **Reviews** — customers can review eligible delivered order items; approved
  and pending-moderation states appear on the order detail and public product
  page.
- **Messaging** — responsive conversation inbox and thread with unread counts,
  read receipts, live `message:new` delivery, seller contact integration and
  validated message composition.
- **Notifications** — persisted inbox with unread indicator, single/mark-all
  read, contextual links to orders and conversations, and realtime
  `notification:new` updates.
- **Responsive account UI** — the account shell and customer pages are usable
  at mobile widths with no horizontal overflow, including the mobile
  conversation list/thread switch.
- **Scope** — Phase 3 is customer-facing; seller product/order management UI
  and admin moderation UI remain later phases.

**Phase 4 — salesperson dashboard**

- **Seller workspace** — role-guarded `/seller` layout with responsive
  navigation for Overview, Products, Orders, Earnings, Messages, Notifications
  and Profile. Pending and rejected sellers get clear approval notices and
  cannot access product or order management until approved.
- **Dashboard** — seller identity and approval state, product and order
  metrics, earnings summary, recent orders and quick actions (add product,
  manage products, view all orders).
- **Products** — searchable/filterable product list with moderation status,
  rejection feedback and stock; combined create/edit form with Zod validation
  and image URL lists; stock/availability updates; submit for moderation;
  archive. Editing approved content re-enters moderation, and backend stock and
  status rules remain authoritative.
- **Orders** — searchable/filterable seller orders and order detail with
  customer/address/payment breakdown, status timeline and eligibility-aware
  actions: confirm, process, ready for shipment, ship, out for delivery,
  deliver, cancel pending orders and approve/reject return requests. Payment
  and commission fields are read-only.
- **Earnings** — delivered/pending sales, platform commission, net earnings,
  order status counts and recent earning transactions, with an explicit note
  that seller payout requests are not available in the current API.
- **Messaging and notifications** — seller inbox/thread and notification
  inbox reuse the shared messaging/notification APIs while keeping links and
  navigation inside `/seller`. Existing account and marketplace shells show
  “Seller dashboard” for salesperson accounts.
- **Profile** — seller store details and application resubmission for editable
  statuses, with validation and submit feedback.
- **Responsive and tested** — seller pages are usable at mobile widths without
  horizontal overflow and are covered by component tests, backend RBAC tests
  and real-browser verification.
- **Scope** — Phase 4 is seller-facing; admin moderation UI remains a later
  phase.

**Phase 5 — admin dashboard**

- **Admin workspace** — role-guarded `/admin` shell with responsive navigation
  for Overview, Users, Sellers, Products, Orders, Refunds, Categories, Reviews,
  Reports, Analytics, Settings, Notifications and Audit logs. Non-admin users
  are redirected and backend admin RBAC remains authoritative.
- **Overview** — platform counts and value totals, pending seller/product/
  refund/report queues, recent orders and quick links into moderation areas.
- **Users and sellers** — searchable/filterable user directory and detail with
  account status, order/review context and suspend/reactivate controls;
  searchable/filterable seller directory and detail with verification
  documents, application status and approve/reject/suspend/reactivate actions.
- **Product moderation** — searchable/filterable product list, detail view and
  moderation actions: approve, reject, hide, restore and remove (with
  confirmation and reasons). Statuses and visibility effects come from the
  existing product moderation APIs.
- **Orders and refunds** — searchable/filterable orders with detail view,
  status timeline, payment/refund summaries, note fields, guarded status
  transitions from the backend state machine and partial/full refund creation.
  Refund queue supports status filtering and approve/reject/process actions
  with validation, refresh after mutations and terminal-state action guards.
- **Categories** — category list with active/inactive and parent/sort data;
  create/edit (name, slug, parent, sort order, image URL, description),
  activate/deactivate and delete. Nested category/parent options and backend
  validation errors are preserved.
- **Reviews and reports** — review moderation queue with approve/reject actions
  and required rejection reasons; report queue filtered by target type with
  status updates and required resolution notes for resolved/dismissed reports.
  Product reports link to admin product details for moderation.
- **Analytics** — all-time totals from `GET /admin/stats` combined with
  explicitly labeled latest-100 sample data from `/admin/orders`,
  `/admin/products` and `/admin/salespeople` for recent order counts, product
  status mix, top-viewed products and seller performance. No dedicated admin
  analytics endpoint was invented.
- **Settings and announcements** — typed platform-setting editor driven by the
  `setting` API (`commission_rate`, `delivery_fee`, `free_delivery_threshold`,
  `return_window_days`, `platform_name`, `support_email`,
  `maintenance_mode`), saving through `PATCH /admin/settings/:key` with
  validation; announcement composer with title, body and `ALL`/`USER`/
  `SALESPERSON` audience sends through `POST /admin/announcements`.
- **Notifications and audit logs** — admin notification inbox reuses the
  existing notification API with admin-scoped links and mark-read/mark-all-read
  behavior. Audit log table supports action filtering and expandable metadata
  details, with actor/action/entity display from existing audit responses.
- **UI quality** — shared admin UI primitives provide loading skeletons, empty
  states, error/retry panels, toasts, dialogs, badges, pagination and
  responsive tables/cards; desktop and 390×844 mobile layouts avoid horizontal
  document overflow.
- **Scope and limitations** — Phase 5 reuses only existing APIs. Recent/top
  analytics sections are capped by the latest-100 list queries; reports reuse
  `/admin/reports` target-type filtering rather than a dedicated reported-
  products endpoint; admin order pages refresh manually because existing
  realtime order events target buyers/sellers; no bulk moderation or category
  image upload API exists, so category images use URL input.

## Testing

Tests use Vitest + Supertest against a real PostgreSQL test database.

```bash
# Ensure the test database exists and .env has TEST_DATABASE_URL pointing to it
npm test
# watch mode
npm run test:watch
```

How the test setup works:

- `tests/env.js` loads `.env`, then overrides with `.env.test`, forces
  `NODE_ENV=test` and points `DATABASE_URL` at `TEST_DATABASE_URL`. If
  `TEST_DATABASE_URL` is missing or equals the development database URL it
  throws.
- `tests/global-setup.js` applies migrations (`prisma migrate deploy`) to the
  test database once before the run.
- Each test resets and re-seeds the test database (`tests/setup.js`,
  `tests/helpers/db.js`) for isolation.
- Rate limiting is skipped in tests.

Test suites (88 tests across 12 files):

| File | Coverage |
| --- | --- |
| `tests/auth.test.js` | Registration, concurrent duplicate registration, login, tokens, cookies, refresh rotation/reuse, lockout, suspension, profile, immediate token-version revocation on logout/logout-all/password change |
| `tests/rbac.test.js` | Role enforcement on all route groups, salesperson approval/rejection/suspension/reactivation, admin user management, revoked access tokens after suspension |
| `tests/products.test.js` | Product lifecycle/moderation, validation, ownership, stock, delete, filters/sort/pagination, public visibility, category deactivation/restoration, public salesperson listing counts, views |
| `tests/cart-wishlist.test.js` | Cart operations/totals/stock issues, concurrent add serialization, wishlist, category-gated cart/wishlist/checkout, address book |
| `tests/checkout-orders.test.js` | Multi-seller checkout, idempotency/recovery, concurrency, COD lifecycle, cancellation/restock races, returns, disputes, refund auto-creation |
| `tests/payments.test.js` | Online payment sessions/concurrency, signed sandbox webhooks, failures/retries, paid delivery guard, concurrent admin refunds, provider-call race protection, stale `PROCESSING` recovery and lease fencing with idempotent retries |
| `tests/reviews.test.js` | Verified-purchase reviews, moderation, rating recalculation |
| `tests/messaging-notifications.test.js` | Conversations, messages, unread/read state, notifications inbox |
| `tests/reports-admin.test.js` | Abuse reports, admin categories, stats, settings, announcements, audit logs |
| `tests/notifications.test.js` | Bulk notification persistence and realtime payload emission |
| `tests/phase3-support.test.js` | Public delivery/return/payment settings, hosted sandbox payment success/failure and provider gating |
| `tests/validation.test.js` | Health, 404s, request IDs, malformed JSON, payload limits, validation errors, CORS, uploads |

Frontend tests use Vitest, Testing Library and jsdom:

```bash
cd frontend
npm run test:run
npm run build
```

The current suite covers Phase 1 schema validation, Axios refresh/retry/
revocation behavior, auth-store state transitions and login page interactions;
Phase 2 marketplace helpers, URL/query handling, wishlist/cart store
concurrency guards, public catalog pages, product detail (gallery, reviews,
quantity/stock, contact/report modals), wishlist and cart UI; Phase 3
customer dashboard, addresses, checkout, order list/detail actions, reviews,
messaging, notifications and URL filter state; Phase 4 seller workspace
(dashboard, approval gates, product form/list, stock/submission, orders,
earnings, profile, messaging and role-aware notification links); and Phase 5
admin pages, role-aware routing/navigation, admin helpers and schemas,
analytics composition, moderation flows, settings, announcements, reports,
notifications and audit log UI (18 files, 195 tests).

Phase 4 was also verified in a real browser against the running backend and
PostgreSQL database: seller login and dashboard, product create/stock/submit,
admin API approval, COD checkout and full seller order fulfillment, earnings,
messages/notifications/profile, pending-seller gating, and mobile 390×844
pages with no horizontal overflow. Temporary E2E orders, products,
notifications, addresses and tokens were removed and product counters restored
after verification.

Phase 5 was verified in a real browser against the running API and seeded
PostgreSQL data: admin login/overview, user search and suspend/reactivate,
seller search/filter and application approval with commission, product
approve/hide/restore/remove, order search/detail and status transition, refund
creation/approve/reject validation, category create/edit/deactivate/activate/
delete, review approve/reject reasons, report resolution validation, analytics
totals and performance rows, setting persistence, announcement delivery to the
admin notification inbox and mark-read, audit log filtering and metadata
disclosure, plus all 13 admin routes at 390×844 with no document-level
horizontal overflow. Temporary E2E users, application, category, products,
orders, refunds, reviews, report, notifications, audit entries, refresh tokens
and format settings were removed/restored, and baseline row counts and IDs
were verified afterward.

## Environment Variables

| Variable | Description |
| --- | --- |
| `NODE_ENV` | `development` \| `production` \| `test` |
| `PORT` | HTTP port (default `4000`) |
| `API_PREFIX` | API mount path (default `/api/v1`) |
| `DATABASE_URL` | PostgreSQL connection string |
| `TEST_DATABASE_URL` | Separate test database connection string |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | Long random secrets |
| `JWT_ACCESS_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN` | Token lifetimes (`15m` / `7d`) |
| `BCRYPT_ROUNDS` | Password hashing cost (default `12`) |
| `CORS_ORIGINS` | Comma-separated allowed browser origins |
| `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `COOKIE_DOMAIN` | Refresh cookie attributes |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX` | Rate limits |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER` | Image uploads (blank disables uploads with `503 UPLOADS_NOT_CONFIGURED`) |
| `PAYMENT_PROVIDER` | `cod` or `sandbox` |
| `PAYMENT_WEBHOOK_SECRET` | HMAC-SHA256 secret for sandbox webhooks |
| `PAYMENT_SANDBOX_BASE_URL` | Base URL used to build sandbox redirect URLs |
| `REFUND_PROCESSING_TIMEOUT_MS` | Age after which an abandoned `PROCESSING` refund claim may be recovered (default `300000` = 5 min) |
| `COMMISSION_RATE` | Default platform commission (0–1) |
| `DELIVERY_FEE` | Flat delivery fee per seller order |
| `FREE_DELIVERY_THRESHOLD` | Subtotal at/above which delivery is free |
| `RETURN_WINDOW_DAYS` | Days after delivery in which a return can be requested |
| `SEED_ADMIN_PASSWORD` | Password for the seeded admin account |
| `VITE_API_URL` | Frontend API base URL (default `/api/v1`, proxied by Vite to port `4000`) |

Settings such as commission rate, delivery fee, free-delivery threshold,
return window and maintenance mode can also be changed at runtime through
`PATCH /api/v1/admin/settings/:key` (database values override env defaults).

## Project Structure

```
prisma/
  schema.prisma          # Data model
  migrations/            # Committed migrations
  seed.js                # Idempotent seed script
src/
  app.js                 # Express app factory (testable)
  server.js              # HTTP + Socket.IO bootstrap
  config/                # env, prisma, cloudinary, swagger
  constants/enums.js     # Shared enums
  middleware/            # auth, rbac, validate, error, rateLimit, upload, requestContext
  validators/            # Zod schemas per resource
  routes/                # Express routers + OpenAPI annotations
  controllers/           # HTTP request/response mapping
  services/              # Business logic and transactions
  payments/              # Payment provider abstraction (cod, sandbox)
  sockets/               # Socket.IO auth and emit helpers
  utils/                 # ApiError, response helpers, pagination, pricing, tokens, slug, password
tests/
  env.js, setup.js, global-setup.js, helpers.js, helpers/db.js
  *.test.js
frontend/
  src/
    components/          # layouts, routing guards, marketplace, customer/seller/admin workspace components, account forms, UI primitives
    lib/                 # Axios client, token manager, schemas, errors, marketplace, seller and admin helpers
    pages/               # auth, customer, seller and admin dashboard/workspace pages, marketplace
    services/            # auth, seller, marketplace, customer and admin API calls
    store/               # Zustand auth, wishlist/cart and notification stores
    test/                # Vitest + Testing Library tests and fixtures
```

## API Overview

All API routes are prefixed with `/api/v1` unless noted. Authenticated routes
expect `Authorization: Bearer <accessToken>`.

### Authentication — `/auth`

| Method | Path | Description |
| --- | --- | --- |
| POST | `/auth/register` | Register a customer |
| POST | `/auth/register/salesperson` | Register a salesperson applicant with documents |
| POST | `/auth/login` | Login (sets refresh cookie, returns access + refresh tokens) |
| POST | `/auth/refresh` | Rotate refresh token (body or cookie) |
| POST | `/auth/logout` | Revoke the refresh token and invalidate access tokens immediately |
| POST | `/auth/logout-all` | Revoke all sessions and invalidate access tokens immediately |
| GET / PATCH | `/auth/me` | Get / update profile |
| PATCH | `/auth/me/password` | Change password (revokes all sessions and access tokens) |

### Public Catalog

| Method | Path | Description |
| --- | --- | --- |
| GET | `/categories`, `/categories/:idOrSlug` | Active category tree / detail |
| GET | `/products`, `/products/:id` | Approved products list (filters, sorting, pagination) / detail |
| GET | `/products/:id/reviews` | Approved reviews + rating summary |
| GET | `/salespeople/:id` | Public salesperson profile |
| GET | `/settings/public` | Public platform settings (delivery/return/payment availability) |

### Customer

| Area | Endpoints |
| --- | --- |
| Addresses | `GET/POST /users/me/addresses`, `PATCH/DELETE /users/me/addresses/:id` |
| Cart | `GET/DELETE /cart`, `POST /cart/items`, `PATCH/DELETE /cart/items/:id`, `POST /cart/checkout` |
| Wishlist | `GET /wishlist`, `POST /wishlist/items`, `DELETE /wishlist/items/:productId` |
| Orders | `GET /orders`, `GET /orders/:id`, `POST /orders/:id/cancel`, `POST /orders/:id/confirm-delivery`, `POST /orders/:id/return`, `POST /orders/:id/dispute`, `POST /orders/:id/payments/online`, `GET /orders/:id/payments` |
| Reviews | `POST /reviews` |
| Messaging | `GET/POST /conversations`, `GET /conversations/:id`, `GET/POST /conversations/:id/messages`, `PATCH /conversations/:id/read` |
| Notifications | `GET /notifications`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read` |
| Reports | `POST /reports`, `GET /reports/mine` |

### Seller — `/seller`

| Method | Path | Description |
| --- | --- | --- |
| GET / PATCH | `/seller/profile` | View / update salesperson profile |
| POST | `/seller/profile/submit` | Submit (or resubmit) application for approval |
| GET | `/seller/dashboard`, `/seller/earnings` | Dashboard and earnings summary |
| GET / POST | `/seller/products` | List / create products |
| GET / PATCH / DELETE | `/seller/products/:id` | Manage a product (approved content edits re-enter moderation) |
| POST | `/seller/products/:id/submit` | Submit draft/rejected product for moderation |
| PATCH | `/seller/products/:id/stock` | Adjust stock |
| GET | `/seller/products/:id/stats` | Product performance |
| GET | `/seller/orders`, `/seller/orders/:id` | Seller orders |
| PATCH | `/seller/orders/:id/status` | Advance fulfillment status |

### Uploads — `POST /uploads/images` (approved salespeople and admins, `images` multipart field, up to 8 images ≤ 5 MB each)

### Payments Webhook — `POST /payments/webhook/:provider`

Sandbox webhooks must include `x-webhook-signature`: hex HMAC-SHA256 of the
raw request body using `PAYMENT_WEBHOOK_SECRET`. Events are idempotent by
`eventId`.

### Sandbox Hosted Checkout Page — `/pay/:reference`

When `PAYMENT_PROVIDER=sandbox`, `GET /pay/:reference` renders a local hosted
payment page with success and failure form actions. Successful payment settles
through the same signed webhook flow; the customer is redirected back to the
order detail page. This browser page is served outside the `/api/v1` prefix.

### Admin — `/admin` (ADMIN only)

| Area | Endpoints |
| --- | --- |
| Users | `GET /admin/users`, `GET /admin/users/:id`, `PATCH /admin/users/:id/status` |
| Salespeople | `GET /admin/salespeople`, `GET /admin/salespeople/:id`, `PATCH .../approve`, `.../reject`, `.../suspend`, `.../reactivate` |
| Products | `GET /admin/products`, `GET /admin/products/:id`, `PATCH .../approve`, `.../reject`, `.../hide`, `.../unhide`, `DELETE /admin/products/:id` |
| Categories | `GET/POST /admin/categories`, `PATCH/DELETE /admin/categories/:id` |
| Orders | `GET /admin/orders`, `GET /admin/orders/:id`, `PATCH /admin/orders/:id/status` |
| Refunds | `POST /admin/orders/:id/refunds`, `GET /admin/refunds`, `PATCH /admin/refunds/:id` |
| Reviews | `GET /admin/reviews`, `PATCH /admin/reviews/:id` |
| Reports | `GET /admin/reports`, `PATCH /admin/reports/:id` |
| Platform | `GET /admin/stats`, `GET /admin/settings`, `PATCH /admin/settings/:key`, `POST /admin/announcements`, `GET /admin/audit-logs` |

See Swagger at `/docs` for request/response schemas and full details.

## API Conventions

### Response envelope

Success:

```json
{ "success": true, "message": "Products retrieved", "data": [], "meta": { "page": 1 } }
```

Error:

```json
{
  "success": false,
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "details": [{ "path": "body.email", "message": "Invalid email" }],
  "requestId": "…"
}
```

- `requestId` is returned in the `X-Request-Id` response header (and inside
  error bodies). A valid incoming `X-Request-Id` header is echoed back;
  otherwise a UUID is generated.
- Validation failures return `422 VALIDATION_ERROR`; auth failures `401`;
  forbidden `403`; missing resources `404`; state conflicts `409`; business
  rule violations `422`.
- Checkout idempotency: send `idempotencyKey` in the body or an
  `Idempotency-Key` header (≥ 8 characters). Replaying the same key after a
  successful checkout returns the original orders (`200`); reusing a key for a
  different cart returns `409 IDEMPOTENCY_KEY_REUSED`. Keys stuck incomplete
  for more than two minutes (for example after a process crash) are reclaimed
  on retry.

## Domain Rules

### Orders & fulfillment

- Checkout locks the cart, validates stock/availability, creates one order per
  seller sharing a `checkoutGroupId`, reserves stock (status `SOLD` at zero)
  and clears the cart atomically.
- COD orders create a `PENDING` payment and are marked `PAID` on delivery.
  Online orders must be paid before delivery (`409 PAYMENT_REQUIRED`).
- Normal flow: `PENDING → CONFIRMED → PROCESSING → READY_FOR_SHIPMENT →
  SHIPPED → OUT_FOR_DELIVERY → DELIVERED`.
- Customers can cancel `PENDING`/`CONFIRMED` orders; sellers can cancel
  `PENDING` orders. Cancellation restores stock and creates a `PENDING` refund
  when payment was captured.
- Customers can confirm delivery from `SHIPPED`/`OUT_FOR_DELIVERY`.
- Returns are allowed within `RETURN_WINDOW_DAYS` of delivery:
  `DELIVERED → RETURN_REQUESTED → RETURNED` (restocks and auto-creates a refund
  when paid). Customers can also open a dispute from active orders.
- Commission is computed on the product subtotal; delivery is free at or above
  `FREE_DELIVERY_THRESHOLD`.

### Payments & refunds

- `POST /orders/:id/payments/online` creates a sandbox payment session
  (`201`, returns `redirectUrl` and `providerReference`) or reuses an existing
  pending session (`200`); a concurrent initiation gets
  `409 PAYMENT_INITIATION_IN_PROGRESS`.
- Webhook statuses handled: `PAID`, `FAILED`, `PENDING`. Duplicate `eventId`s
  and events for already-finalized payments are acknowledged without side
  effects; amount mismatches return `400 PAYMENT_AMOUNT_MISMATCH`.
- Refunds are created per paid order as `PENDING` (full or partial, amount ≤
  unrefunded paid amount). Concurrent refund creation is serialized per order.
  Admin transitions: `PENDING → APPROVED/REJECTED`;
  `PENDING|APPROVED → PROCESSING → PROCESSED`. `PROCESSING` is an internal
  transient claim while the provider call runs, so concurrent approval,
  rejection or processing gets `409 REFUND_PROCESSING` (and stale leaves stay
  blocked until their lease expires; `REFUND_PROCESSING_TIMEOUT_MS`, default 5
  minutes). A crashed worker's expired claim can be recovered by retrying
  `PATCH /admin/refunds/:id` with `status: PROCESSED`. Every provider attempt
  reuses the same `refund.id` as its idempotency key so retries cannot create a
  second payout, and a fencing token prevents a superseded worker from
  finalizing or releasing the recovered refund. Failed provider calls release
  the claim back to `PENDING`/`APPROVED`. `PROCESSED`/`REJECTED` are final
  (`409 REFUND_FINALIZED`). Processing updates payment status to
  `PARTIALLY_REFUNDED` or `REFUNDED` and generates a deterministic, retry-safe
  provider reference (`CODR-…` for COD, `SBXREF-…` for sandbox).

### Accounts & tokens

- Access tokens carry a per-user token version, checked alongside the existing
  per-request account lookup (no extra database query). Logout revokes the
  current refresh token and immediately invalidates existing access tokens
  (also disconnecting active sockets); other devices can refresh their
  still-active sessions to obtain a new token version. `logout-all`, password
  changes and account suspension revoke all refresh tokens and immediately
  invalidate every access token (`401 TOKEN_REVOKED`). Suspended accounts stay
  blocked after reactivation until they sign in again, and Socket.IO handshakes
  enforce the same token version.

### Product moderation

- New products start as `DRAFT`; sellers submit them for `PENDING` review.
  Submitting requires at least one image; approval requires stock and images.
- Admins approve or reject with a reason. Approved products with content edits
  (title, description, price, images, etc.) automatically return to `PENDING`.
  Availability-only changes keep `APPROVED`.
- Unavailable (`availability=false`) products remain directly accessible via
  `GET /products/:id` but are excluded from default public listings and cannot
  be purchased.
- Hidden or deleted products disappear from public listings and carts.
- Deactivating a category hides its approved products from public listings,
  public product detail, public salesperson listing counts, cart availability,
  wishlist availability and checkout without changing product status.
  Filtering or browsing by an inactive category returns no products.
  Reactivating the category restores visibility and purchasability for
  products that are still approved and available.

## Socket.IO

Connect with `auth: { token: accessToken }`. Active users join their personal
room and receive events such as `notification:new`, `message:new`,
`message:sent` and `message:read`. Revoked tokens are rejected at handshake,
and logout/password-change/suspension disconnect the user's active sockets.

## Notes

- Cloudinary uploads require valid credentials; without them upload endpoints
  respond `503 UPLOADS_NOT_CONFIGURED`.
- The sandbox payment provider is a local simulation and makes no external
  network calls.
- Prisma's `package.json#prisma` seed config still works in Prisma 6 but logs a
  deprecation warning pointing to `prisma.config.ts` for Prisma 7.
