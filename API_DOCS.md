# NearCraft Hyperlocal Platform — REST & WebSocket API Documentation

Base URL: `/api` (Authentication via `Authorization: Bearer <HMAC_SESSION_TOKEN>`)

## 1. Authentication & Profile
- `POST /api/auth/register` — Register Customer or Business Owner with mobile/email, password (`scrypt`), area/PIN code, and DPDP consent flags.
- `POST /api/auth/login` — Authenticate using mobile number or email + password.
- `POST /api/auth/demo` — Preview session for non-privileged `customer` or `owner` personas.
- `GET /api/auth/admin-status` — Checks whether first-run Admin setup is required or `ADMIN_BOOTSTRAP_PASSCODE` is active.
- `POST /api/auth/admin-claim` — One-time bootstrap claim for the Platform Administrator credential.
- `POST /api/auth/admin-login` — Authenticate Administrator via passcode.
- `GET /api/auth/me` — Retrieve authenticated user profile.
- `PATCH /api/auth/profile` — Update user contact, default PIN/address, coordinates, and DPDP marketing consent.

## 2. Hyperlocal Discovery & Geolocation
- `GET /api/platform-config` — Retrieve live platform branding, convenience fee, GST %, max search radius, and DPDP compliance notice.
- `GET /api/categories` — List active categories with verified business counts.
- `GET /api/areas` — List known neighborhoods, cities, PIN codes, and centroids.
- `GET /api/geocode?q=<area|pincode>` — Resolve locality or Indian PIN code to lat/lng coordinates.
- `GET /api/businesses?lat&lng&radiusKm&q&categoryId&area&pincode&openNow&minRating&sort` — Search verified businesses using Haversine distance calculation, radius filtering, and active sponsored/featured prioritization.
- `GET /api/businesses/:id` — Retrieve business details, gallery, products/services catalog, active coupons, and published reviews.

## 3. Customer Commerce, Reviews, Favorites & Messaging
- `GET /api/favorites` & `POST /api/favorites/:businessId` — List or toggle saved favorite businesses.
- `POST /api/reviews` — Submit a verified 1–5 star rating and review (updates storefront aggregate rating atomically; blocks self-reviews and logs fraud alerts).
- `POST /api/coupons/validate` — Validate coupon code against business, expiry, usage limits, and minimum order amount.
- `POST /api/orders` — Create product order or service booking with server-computed subtotal, coupon discount, platform fee, GST, and commission split.
- `POST /api/payments/create-order` — Create a Razorpay REST API order (when `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET` are set) or signed Sandbox Gateway order.
- `POST /api/payments/verify` — Verify HMAC-SHA256 payment signature, mark payment captured, confirm order, and trigger WebSocket alerts.
- `GET /api/orders/my` & `PATCH /api/orders/:id/cancel` — List customer orders/bookings and cancel eligible orders.
- `GET /api/conversations`, `GET /api/conversations/:businessId/messages`, `POST /api/conversations/:businessId/messages` — Direct customer-to-business messaging persisted in SQLite and pushed over WebSocket.
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all` — Persistent notification feed.
- `POST /api/uploads` — Authenticated multipart image upload (`jpg/png/webp`, max 5MB) saved to `/uploads/`.

## 4. Business Owner Dashboard (`/api/owner/*`)
- `GET /api/owner/dashboard` — Storefronts, gross/net payout KPIs, 14-day sales series, orders, catalog, coupons, reviews, ads, and inbox.
- `POST /api/owner/businesses` & `PATCH /api/owner/businesses/:id` — Register new storefront with GSTIN/FSSAI/Udyam ID or update profile/hours/open status.
- `POST /api/owner/businesses/:id/items`, `PATCH /api/owner/items/:itemId`, `DELETE /api/owner/items/:itemId` — Product & service catalog CRUD.
- `PATCH /api/owner/orders/:id/status` — Progress order (`confirmed`, `preparing`, `ready`, `completed`, `cancelled`) with instant WebSocket push to customer.
- `POST /api/owner/businesses/:id/coupons`, `PATCH /api/owner/coupons/:couponId` — Create and toggle coupons.
- `POST /api/owner/reviews/:reviewId/reply` — Reply to customer reviews.
- `POST /api/owner/subscription/upgrade` — Activate `starter`, `growth`, or `spotlight` plan.
- `POST /api/owner/ads` — Submit sponsored local ad campaign.

## 5. Admin Governance (`/api/admin/*`)
- `GET /api/admin/overview` — Platform GMV, commissions, MRR, ad pool, users, businesses, orders, ads, reviews, fraud alerts, settings, and backups.
- `PATCH /api/admin/users/:id/status` — Suspend or reactivate user accounts.
- `PATCH /api/admin/businesses/:id/verify` — Approve/reject/suspend business verification and toggle featured placement.
- `POST /api/admin/categories`, `PATCH /api/admin/categories/:id` — Manage categories and category commission overrides.
- `PATCH /api/admin/monetization` — Configure global commission %, platform fee, GST %, plan pricing, and ad minimum budget.
- `PATCH /api/admin/ads/:id`, `PATCH /api/admin/reviews/:id`, `PATCH /api/admin/fraud-alerts/:id` — Moderate ads, reviews, and automated fraud signals.
- `PATCH /api/admin/settings` — Update platform branding, grievance contact, max radius, and DPDP compliance notice.
- `POST /api/admin/backup` & `GET /api/admin/backups/:filename` — Create and verify SQLite database snapshots.

## 6. WebSocket Protocol (`/ws`)
- Connect with `/ws?token=<BEARER_TOKEN>`.
- Server emits JSON events: `connected`, `notification:new`, `chat:message`, and `order:updated`.
