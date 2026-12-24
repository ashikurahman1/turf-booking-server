# Turf Booking — Server (API)

REST API for a turf (sports ground) booking platform. Players book hourly slots,
turf owners approve and manage their grounds, and an admin oversees the platform.

| | |
|---|---|
| Live site | https://turfbooking-sage.vercel.app |
| Live API | https://turf-booking-server-1ine.onrender.com |
| Client code | https://github.com/ashikurahman1/turf-booking-client |
| Server code | https://github.com/ashikurahman1/turf-booking-server |

**Stack:** Node.js, Express, TypeScript, PostgreSQL, Prisma, Zod, JWT, Stripe (test mode), Google sign-in

## The problem

Most turfs take bookings by phone. A player cannot see which hours are free, and
two teams can be promised the same hour. Here the free hours are on the site, an
hour is paid online, and the database refuses to sell it twice.

## Roles

| Role | Can do |
|---|---|
| USER (player) | Browse turfs, book a slot, pay, cancel and get a refund, see own bookings, review a turf after playing |
| OWNER | Create and manage own turfs; see, approve, complete and cancel bookings on them |
| ADMIN | See all users, change a user's role, block a user, manage sports, see all payments and platform stats |

### Booking status

```
PENDING -> PAID -> APPROVED -> COMPLETED
```

The server moves a booking to `PAID` after it checks with Stripe. The owner (or
admin) approves and completes it. It can become `CANCELLED` before it is
completed; money that was paid goes back.

## Run locally

Needs Node 20+ and a PostgreSQL database (e.g. a free Neon database).

```bash
npm install
cp .env.example .env     # then fill in the real values
npm run prisma:migrate   # create the tables
npm run seed             # add test accounts and sample turfs
npm run dev              # API on http://localhost:5000
```

### Environment variables

| Name | Purpose |
|---|---|
| `DATABASE_URL` | Pooled PostgreSQL connection (used by the app) |
| `DIRECT_URL` | Direct PostgreSQL connection (used by `prisma migrate`) |
| `JWT_SECRET` | Secret for signing login tokens |
| `CLIENT_URL` | Frontend address, for Stripe redirects and CORS |
| `GOOGLE_CLIENT_ID` | Google OAuth client id. Its redirect URI is `<client address>/api/auth/google/return` |
| `STRIPE_SECRET_KEY` | Stripe **test** secret key |

### Test logins (from the seed, live site too)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@turf.test` | `Admin1234` |
| Owner | `owner@turf.test` | `Owner1234` |
| User | `user@turf.test` | `User1234` |

## Deploy (Render)

- Build command: `npm install --include=dev && npm run build && npm run prisma:deploy`
- Start command: `npm start`
- Set every variable from the table above, plus `NODE_ENV=production`.
  `CLIENT_URL` is the address of the deployed client, without a slash at the end.

## API overview

Base path: `/api`. All responses use `{ success, message, data }`.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/google/return`, `/auth/logout`, `GET /auth/me` |
| Categories | `GET /categories`; admin: `POST`, `PATCH /:id`, `DELETE /:id` |
| Turfs | `GET /turfs` (search, filter, sort, pagination), `GET /turfs/:id`, `GET /turfs/mine/list`; owner/admin: `POST`, `PATCH /:id`, `DELETE /:id` |
| Bookings | `GET /bookings/availability`, `POST /bookings`, `GET /bookings/mine`, `GET /bookings/owner`, `PATCH /:id/approve`, `/:id/complete`, `/:id/cancel` |
| Payments | `POST /payments/checkout`, `POST /payments/verify`; admin: `GET /payments` |
| Reviews | `POST /reviews`, `GET /reviews/mine`, `PATCH /:id`, `DELETE /:id` |
| Users (admin) | `GET /users`, `PATCH /:id/role`, `PATCH /:id/block`; any role: `GET /users/stats` |

## Design decisions

1. **Where the login token is stored, and why.** The JWT lives only in an
   **httpOnly cookie**, never in `localStorage` or in a response body. Browser
   JavaScript cannot read it, so a script injected into the page (XSS) cannot
   steal it. `sameSite: lax` stops other websites from sending it with their own
   requests (CSRF). The Next.js client forwards `/api/*` to this server, so the
   browser sees one site and the cookie works even though the two apps are
   deployed on different domains.
   Google sign-in ends in the same cookie: Google posts a signed token to
   `/auth/google/return`, and the server checks it before it logs anyone in.

2. **No double booking.** A slot is `(turf, date, hour)`. Creating a booking runs
   inside a transaction that first checks the slot is free. As a hard safety net,
   a **partial unique index** (`booking_active_slot_unique`) forbids two
   non-cancelled bookings for the same slot at the database level, so even two
   requests racing at the same instant cannot both win.

3. **An unpaid hour is held for 15 minutes.** After that it goes back on sale.
   Before releasing it, the server closes the Stripe page, or keeps the booking
   if Stripe says it was already paid. This runs whenever hours are read or
   booked, so there is no background job (`src/modules/bookings/hold.ts`).

4. **Payment is verified on the server.** The client never tells the server "I
   paid". After Stripe Checkout, the server asks Stripe whether the session is
   really `paid` before the booking becomes `PAID`. Prices are charged in BDT.

5. **Cancelling a paid booking gives the money back.** The server refunds it
   through Stripe first and cancels the booking only after that. A repeated
   request refunds once, because it uses the same Stripe idempotency key.

## Project layout

```
prisma/schema.prisma        the 6 tables
prisma/seed.ts              test accounts + sample turfs
src/server.ts               start the server
src/app.ts                  middleware order + routes
src/middleware/auth.ts      authenticate + requireRole (role-based access)
src/middleware/error.ts     one place that formats every error
src/lib/                    prisma client, jwt helpers, http helpers
src/modules/<feature>/      route + controller + service per feature
```
