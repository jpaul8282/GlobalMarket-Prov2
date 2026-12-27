# GlobalMarket Inventory (web)

A small full-stack product inventory app built with Next.js 15 (App Router),
React 19, and SQLite (Node's built-in `node:sqlite`, no native dependencies).

## Features

- **Sign up / sign in / sign out** with email and password (scrypt-hashed).
- Server-side sessions in SQLite, stored in an HTTP-only cookie (30 days).
- **Inventory items** with SKU, name, description, stock quantity, unit price,
  and currency (EUR, USD, GBP). Prices are stored as integer cents.
- Pages to **list (with search), create, edit, and delete** items.
- Each user only sees and changes their own items.
- Low-stock highlighting (5 units or fewer).

## Run locally

Requires Node.js 22.5 or newer.

```bash
cd web
npm install
npm run dev        # development server on http://localhost:3000
# or
npm run build && npm run start
```

The database is created automatically at `web/data/app.db`. Set
`DATABASE_PATH` to change the location.

## Project layout

- `app/` – pages and server actions (`actions.ts`)
- `lib/db.ts` – SQLite connection and schema
- `lib/auth.ts` – password hashing, sessions, `requireUser()`
- `lib/items.ts` – item data access (server only)
- `lib/item-shared.ts` – item types, validation, money helpers (client-safe)
- `components/` – client forms for sign-in/up, items, and delete confirmation

## Notes

- Passwords must be at least 8 characters.
- Deleting an item asks for confirmation in the browser.
- This is a starter app: there is no rate limiting on sign-in and no password reset.
