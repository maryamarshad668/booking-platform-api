# Booking Platform API

A REST API for managing services and customer bookings, built with **NestJS**, **TypeScript**, **PostgreSQL**, and **TypeORM**.

Businesses (authenticated staff) can create and manage the services they offer. Customers can book those services without needing an account.

---

## Project Overview

The API is split into three domains:

- **Auth** — register/login for staff users, backed by short-lived JWT access tokens plus long-lived refresh tokens (with rotation and logout support).
- **Services** — CRUD for the things a business offers (title, description, duration, price, isActive). Requires a valid JWT.
- **Bookings** — customers reserve a service for a date/time. No authentication required. Bookings carry a status (`PENDING`, `CONFIRMED`, `CANCELLED`, `COMPLETED`) and enforce a set of business rules (see below).

### Business rules enforced

- A booking must reference an existing, real service (404 if not).
- `bookingDate`/`bookingTime` cannot be in the past (400).
- A `CANCELLED` booking can never be moved to `COMPLETED` (or back to `CONFIRMED`) — enforced via an explicit status-transition guard in `BookingsService`.
- Only authenticated users can create/update/delete services; listing/viewing bookings and creating a booking is public.
- **Bonus:** duplicate bookings for the same `serviceId` + `bookingDate` + `bookingTime` are rejected with `409 Conflict` (unless the existing one was cancelled).

---

## Tech Stack

| Concern            | Choice                                   |
|---------------------|-------------------------------------------|
| Framework           | NestJS 10 + TypeScript                    |
| Database            | PostgreSQL                                |
| ORM                 | TypeORM (migration-based, no auto-sync)   |
| Auth                | JWT via `@nestjs/jwt` + Passport           |
| Validation          | `class-validator` / `class-transformer`   |
| Docs                | Swagger (OpenAPI) + Postman collection    |
| Testing             | Jest (unit tests on service layer)        |

---

## Project Structure

```
src/
├── auth/                # register/login, JWT strategy & guard
│   ├── dto/
│   ├── strategies/
│   ├── guards/
│   └── decorators/
├── users/                # User entity + service (used only internally by auth)
├── services/              # Service entity, DTOs, controller, service
│   ├── dto/
│   └── entities/
├── bookings/               # Booking entity, DTOs, controller, service
│   ├── dto/
│   ├── entities/
│   └── enums/
├── common/
│   └── filters/           # global exception filter -> consistent error shape
├── config/
│   └── typeorm.config.ts  # shared DataSource config (app + CLI migrations)
├── app.module.ts
└── main.ts                 # bootstrap: pipes, filters, Swagger, CORS
migrations/                  # TypeORM migration files
```

---

## Installation Steps

### Prerequisites
- Node.js 18+
- PostgreSQL 14+ (or Docker)

### 1. Clone and install dependencies
```bash
git clone <repo-url>
cd booking-platform-api
npm install
```

### 2. Configure environment variables
```bash
cp .env.example .env
```
See [Environment Variables](#environment-variables) below for what to fill in.

### 3. Database setup
Create the database (skip if using Docker, see below):
```bash
createdb booking_platform
# or: psql -c "CREATE DATABASE booking_platform;"
```

### 4. Run migrations
```bash
npm run migration:run
```

### 5. Run the application
```bash
npm run start:dev   # watch mode
# or
npm run build && npm run start:prod
```

The API is now available at `http://localhost:3000`, with Swagger docs at `http://localhost:3000/api/docs`.

---

## Running with Docker

A `docker-compose.yml` is included, spinning up both Postgres and the API. Migrations run automatically on container start (see `docker-entrypoint.sh`).

```bash
docker compose up --build
```

The API will be available at `http://localhost:3000`. Environment variables can be overridden by exporting them or editing `docker-compose.yml`.

---

## Environment Variables

| Variable         | Description                                   | Example                   |
|------------------|------------------------------------------------|----------------------------|
| `PORT`           | Port the app listens on                        | `3000`                     |
| `NODE_ENV`       | Environment                                     | `development`              |
| `DB_HOST`        | Postgres host                                   | `localhost`                |
| `DB_PORT`        | Postgres port                                   | `5432`                     |
| `DB_USERNAME`    | Postgres username                               | `postgres`                 |
| `DB_PASSWORD`    | Postgres password                               | `postgres`                 |
| `DB_NAME`        | Database name                                   | `booking_platform`         |
| `DB_LOGGING`     | Log SQL queries (`true`/`false`)                | `false`                    |
| `JWT_SECRET`     | Secret used to sign access tokens — **change in prod** | (long random string)       |
| `JWT_EXPIRES_IN` | Access token lifetime                           | `15m`                       |
| `JWT_REFRESH_SECRET` | Secret used to sign refresh tokens — **must differ from `JWT_SECRET`** | (different long random string) |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token lifetime                  | `7d`                        |

See `.env.example` for a ready-to-copy template.

---

## Running Migrations

Migrations live in `/migrations` and are the only sanctioned way to change the schema — `synchronize` is hard-disabled everywhere, including in tests, to keep schema changes reviewable.

```bash
# generate a new migration from entity changes
npm run migration:generate migrations/SomeDescriptiveName

# apply all pending migrations
npm run migration:run

# revert the last migration
npm run migration:revert
```

---

## API Documentation

- **Swagger UI**: once running, visit `http://localhost:3000/api/docs` for a fully interactive spec (try-it-out included, JWT auth supported via the "Authorize" button).
- **Postman**: import [`postman_collection.json`](./postman_collection.json). It's organized into `Auth`, `Services`, and `Bookings` folders and auto-captures the JWT/serviceId/bookingId into collection variables as you run requests top-to-bottom.

### Auth: access + refresh tokens

- `POST /auth/register` and `POST /auth/login` return both an `accessToken` (short-lived, default 15 min) and a `refreshToken` (long-lived, default 7 days).
- Use the `accessToken` as `Authorization: Bearer <token>` for protected routes (i.e. all of `/services/*`).
- When the access token expires, call `POST /auth/refresh` with `{ "refreshToken": "..." }` to get a brand new pair — no need to log in again with a password.
- Each refresh **rotates** the refresh token (issues a new one, invalidates the old), and the server only ever stores a bcrypt hash of the current refresh token — never the raw value — mirroring how passwords are handled.
- `POST /auth/logout` (requires a valid access token) clears the stored refresh token hash, so any refresh token issued before logout stops working immediately.

### Endpoint summary

| Method | Path                     | Auth required | Description                        |
|--------|--------------------------|:--------------:|-------------------------------------|
| POST   | `/auth/register`         | No             | Register a staff user, returns access + refresh tokens |
| POST   | `/auth/login`            | No             | Log in, returns access + refresh tokens |
| POST   | `/auth/refresh`          | No (needs refresh token) | Exchange a refresh token for a new token pair |
| POST   | `/auth/logout`           | Yes             | Invalidate the current refresh token |
| POST   | `/services`              | Yes            | Create a service                    |
| GET    | `/services`              | Yes            | List services (paginated/searchable/filterable) |
| GET    | `/services/:id`          | Yes            | Get a service                       |
| PATCH  | `/services/:id`          | Yes            | Update a service                    |
| DELETE | `/services/:id`          | Yes            | Delete a service                    |
| POST   | `/bookings`              | No             | Create a booking                    |
| GET    | `/bookings`              | No             | List bookings (paginated/searchable/filterable) |
| GET    | `/bookings/:id`          | No             | Get a booking                       |
| PATCH  | `/bookings/:id/status`   | No             | Update booking status               |
| PATCH  | `/bookings/:id/cancel`   | No             | Cancel a booking                    |

---

## Testing

```bash
npm test          # unit tests
npm run test:cov  # with coverage
```

Unit tests cover the business-logic-heavy service layer: `AuthService` (password hashing, duplicate email, wrong credentials), `ServicesService` (not-found handling, decimal price conversion), and `BookingsService` (past-date rejection, missing service, duplicate-slot rejection, and every forbidden status transition).

---

## Assumptions Made

- "Authenticated users" means any registered user — there's no admin/staff role distinction, since the brief didn't call for one.
- `price` is stored as a Postgres `decimal(10,2)` (mapped to a string by TypeORM) rather than a float, to avoid rounding errors with money.
- `bookingDate`/`bookingTime` are stored as separate `date`/`time` columns rather than a single timestamp, matching the two distinct fields in the given Booking model.
- The "cancelled bookings cannot be marked as completed" rule was generalized slightly: cancelled and completed bookings are both treated as terminal states, so neither can transition to the other, and completed → cancelled is also blocked. Everything else (e.g. `PENDING → CONFIRMED → COMPLETED`, or straight to `CANCELLED` from any non-terminal state) is allowed.
- Duplicate-booking prevention only blocks an active (non-cancelled) booking occupying the same service/date/time slot — a previously cancelled slot can be re-booked.

## Future Improvements

- Role-based access control (e.g. distinguishing "staff" from "admin").
- Rate limiting on the public booking endpoints to deter abuse.
- E2E tests exercising the full HTTP layer against a real (test) database, in addition to the current service-level unit tests.
- Soft-deletes for services so historical bookings retain their service details even after a service is removed.
