# Kora frontend

Mobile-first Angular application for Kora stock management. It combines the
existing Kora identity flows (sign-up, email verification, sign-in) with a
multi-company inventory workspace covering products, stores, purchases, sales,
stock movements, lot/serial traceability, and management reporting.

- **Framework:** Angular 22 (standalone, signals, Signal Forms, SSR)
- **UI:** Angular Material 22 with a light, minimal theme
- **API:** Kora at `http://localhost:8080` (`/v3/api-docs`)

## Requirements

- Node.js 22+
- [Bun](https://bun.sh/) 1.4+
- The Kora backend running on port `8080`

## Configuration

Runtime configuration is generated from `.env` at build time because Angular
bundles are static.

```bash
cp .env.example .env
```

| Variable       | Meaning                                                                |
| -------------- | ---------------------------------------------------------------------- |
| `API_BASE_URL` | Absolute API origin, for example `https://api.kora.example`.           |
|                | Leave empty to use the same origin; the dev server proxies `/api`.     |
| `NODE_ENV`     | `development` or `production`. `production` is also set by `ng build`. |

After editing `.env`, regenerate the environment file:

```bash
bun run env
```

`prestart`, `prebuild`, and `pretest` run this automatically. The generated file
is `src/environments/environment.ts`; do not edit it by hand.

The development proxy lives in `proxy.conf.json` and forwards `/api/*` to
`http://localhost:8080`. This avoids browser CORS restrictions while the API is
served from a different port.

## Development server

```bash
bun start
```

Open `http://localhost:4200/`. Signed-in users land on `/app/dashboard`;
signed-out visitors are sent to `/login` with a return URL.

| Route            | Purpose                                                       | Access            |
| ---------------- | ------------------------------------------------------------- | ----------------- |
| `/sign-up`       | Create an account and request a verification email            | Guests            |
| `/verify`        | Finish sign-up by entering the email code                     | Guests with email |
| `/login`         | Email + password sign-in                                      | Guests            |
| `/app/dashboard` | Live KPIs, store stock, low-stock attention, finance snapshot | Signed in         |
| `/app/products`  | Catalogue with per-store quantities and tracking mode         | Signed in         |
| `/app/stores`    | Capacity, stock value, and store managers                     | Signed in         |
| `/app/movements` | Traceable ledger of receipts, sales, transfers, returns       | Signed in         |
| `/app/purchases` | Open purchase orders and receiving into stock                 | Signed in         |
| `/app/sales`     | Orders, payment status, and gross margin                      | Signed in         |
| `/app/reports`   | Period reporting, valuation by category, CSV export           | Signed in         |
| `/app/settings`  | Profile, workspace access, and session controls               | Signed in         |

`/account` redirects to `/app/settings` for older links. Verification is part of
the sign-up flow: a successful sign-up routes to `/verify?identifier=…`, and the
guard sends visitors without an identifier back to `/sign-up`. Email links can
deep-link the code with `/verify?identifier=name@example.com&code=123456`; it is
submitted automatically after hydration.

## Stock data

The Kora API currently exposes authentication endpoints only. The inventory
workspace therefore runs on a realistic in-memory demo dataset with two companies
(`Atlas Distribution` and `Verdant Home`), five stores, eighteen products, and
seeded purchases, sales, and movements.

- Recording a movement validates source stock, references, transfers, and
  lot/serial requirements, then updates quantities and the ledger immediately.
- Receiving a purchase order creates receipt movements for every line.
- A local live-sync simulation records a sale every 15 seconds so dashboards
  change without a manual reload. Use the **Live** pill in the top bar to pause.
- Demo state is not persisted; a full reload reseeds it. The data shape mirrors
  the expected API resources so it can be replaced by real endpoints.

## Scripts

```bash
bun start        # dev server with proxy
bun run build    # production build
bun run watch    # development build in watch mode
bun test         # Vitest unit tests
bun run env      # regenerate src/environments/environment.ts
```

## Session handling

- Access and refresh tokens are stored in `localStorage` under `kora.session`.
- The bearer interceptor adds `Authorization: <tokenType> <accessToken>` to API
  requests.
- Signing out always clears local state, even when the API call fails.
- Refreshing rotates the refresh token; the previous token becomes invalid.
- Expired sessions are rejected by the auth guard and routed back to sign-in.

## Accessibility

The interface targets WCAG AA: visible focus rings, semantic landmarks and
headings, labelled controls, `role="alert"` feedback, reduced-motion support,
keyboard-operable dialogs, and touch targets of at least 44 px. Tables use
scoped headers, progress bars expose `aria-valuenow`, and mobile navigation keeps
`aria-current`. Material buttons keep their native ripple.

## Project structure

```
src/app/core/        auth + workspace services, guards, models, demo data, format helpers
src/app/features/    auth pages and the inventory workspace pages
src/app/shared/      app shell, stat card, brand mark, auth layout
scripts/             .env -> environment.ts generator
```
