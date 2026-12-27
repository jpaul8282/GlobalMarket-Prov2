# GlobalMarket Stripe service

A small backend that holds the Stripe **secret key** so it never ships inside the Android app.
It exposes three narrow endpoints and nothing else. It has no npm dependencies.

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/healthz` | none | Liveness check |
| GET | `/v1/balance` | Bearer | Stripe balance (available and pending) |
| GET | `/v1/payouts?limit=1-100` | Bearer | Recent payouts |
| POST | `/v1/payouts` | Bearer + `Idempotency-Key` header | Create a payout |

`POST /v1/payouts` body:

```json
{ "amount": 2500, "currency": "EUR", "method": "standard", "description": "optional, max 200 chars" }
```

`amount` is in the currency's smallest unit (cents). `method` is `standard` or `instant`.
Payouts go to the default payout destination set on the Stripe account.

Errors use one shape: `{ "error": { "code": "...", "message": "..." } }`.

## Configuration

| Variable | Required | Notes |
|---|---|---|
| `STRIPE_SECRET_KEY` | yes | `sk_...` or `rk_...`. The service refuses to start with a publishable (`pk_`) key. |
| `SERVICE_API_TOKEN` | yes | At least 32 characters. The app sends it as `Authorization: Bearer <token>`. |
| `STRIPE_API_BASE` | no | Defaults to `https://api.stripe.com`. Used for testing. |
| `PORT`, `HOST` | no | Default `4000` and `0.0.0.0`. |

## Run locally

```bash
cd stripe-service
cp .env.example .env        # then fill in the values
npm test                    # 11 tests against a mock Stripe
npm start
```

## Deploy

Any host that runs a Docker image works. The image has no build step.

```bash
docker build -t globalmarket-stripe-service .
docker run -p 4000:4000 --env-file .env globalmarket-stripe-service
```

Set `STRIPE_SECRET_KEY` and `SERVICE_API_TOKEN` as secrets in your host's dashboard, not in the repo.
Serve it over HTTPS only. The app must not call it over plain HTTP.

## Known limits (read before going live)

- **The service token is a shared secret.** Anyone who extracts it from the app can call the API.
  Before real money moves, replace it with per-user auth, for example verifying a Firebase ID token
  for the signed-in owner. This is the main open security item.
- No rate limiting or payout caps yet. Add both at the host (proxy) or in code.
- Logs contain method, path, and timing only. Request bodies and keys are never logged.
- The Android app does not call this service yet. Its direct Stripe calls still need to be switched over.
