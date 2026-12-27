# GlobalMarket Inventory (web)

A product inventory app built as a **static site** (Next.js static export) for GitHub Pages.
There is no server and no database. All data lives in the browser.

## What it does

- Sign up, sign in, and sign out. Passwords are hashed with PBKDF2 (SHA-256, 210k iterations).
- Items per account: SKU, name, description, stock quantity, unit price (stored in cents), and currency (EUR, USD, GBP).
- Pages to list (with search), create, edit, and delete items.
- Each account sees only its own items.
- Low-stock highlighting (5 units or fewer).

## Important limits

This is a client-side app. Read this before using it for real business data.

- **Not secure sign-in.** Anyone who can use the browser profile can read the data and the password hashes.
  Sign-in here is a convenience gate, not access control.
- **Data stays in one browser.** Nothing syncs across devices or browsers. Clearing site data deletes everything.
- **No backups.** Export is not implemented.

If you need shared data or real accounts, you need a backend. The earlier server version
(Next.js + SQLite) is in the git history before the static-site change.

## Run locally

Requires Node.js 22 or newer.

```bash
cd web
npm install
npm run dev              # http://localhost:3000 (development)
npm test                 # store and item-rule tests
npm run build            # static export to web/out
```

To preview the static build locally:

```bash
npm run build && cd out && python3 -m http.server 3000
```

## Deploy to GitHub Pages

The workflow `.github/workflows/pages.yml` builds and deploys on every push to `main`.
One-time setup in the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

The build uses `NEXT_PUBLIC_BASE_PATH=/<repo-name>`, so the site lives at
`https://<user>.github.io/<repo-name>/`.

## Project layout

- `app/` – pages (`/`, `/login/`, `/items/`, `/items/new/`, `/items/edit/?id=N`)
- `lib/store.ts` – data store, with a pluggable backend (localStorage in the browser, memory in tests)
- `lib/session.ts` – the single browser store instance
- `lib/item-shared.ts` – item types, validation, and money helpers
- `components/` – forms and buttons
- `tests/store.test.mjs` – tests for the store and item rules
