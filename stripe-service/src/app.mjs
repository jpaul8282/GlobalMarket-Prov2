// Narrow HTTP API in front of Stripe. The Stripe secret key never leaves this process.
import http from "node:http";
import crypto from "node:crypto";

export const STRIPE_API_VERSION = "2024-06-20";
const MAX_BODY_BYTES = 16 * 1024;
const MAX_IDEMPOTENCY_KEY = 255;

const sha256 = (value) => crypto.createHash("sha256").update(value).digest();

/** Builds the request handler. Throws on unsafe configuration so the service never starts half-configured. */
export function createHandler({
  stripeSecretKey,
  serviceToken,
  stripeApiBase = "https://api.stripe.com",
  fetchImpl = fetch,
  log = () => {},
}) {
  if (!stripeSecretKey || !(stripeSecretKey.startsWith("sk_") || stripeSecretKey.startsWith("rk_"))) {
    throw new Error(
      "STRIPE_SECRET_KEY must be a secret (sk_...) or restricted (rk_...) key. Publishable keys are not accepted.",
    );
  }
  if (!serviceToken || serviceToken.length < 32) {
    throw new Error("SERVICE_API_TOKEN must be set and at least 32 characters long.");
  }
  const expectedTokenHash = sha256(serviceToken);

  const isAuthorized = (req) => {
    const header = req.headers.authorization ?? "";
    if (!header.startsWith("Bearer ")) return false;
    return crypto.timingSafeEqual(sha256(header.slice(7)), expectedTokenHash);
  };

  async function callStripe(method, path, { query, form, idempotencyKey } = {}) {
    const url = new URL(path, stripeApiBase);
    if (query) url.search = new URLSearchParams(query).toString();
    const headers = {
      Authorization: `Bearer ${stripeSecretKey}`,
      "Stripe-Version": STRIPE_API_VERSION,
    };
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
    let body;
    if (form) {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      body = new URLSearchParams(form).toString();
    }
    const res = await fetchImpl(url, { method, headers, body });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }

  const json = (res, status, payload) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(payload));
  };

  const errorBody = (code, message) => ({ error: { code, message } });

  async function readJson(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) throw Object.assign(new Error("Request body too large"), { status: 413 });
      chunks.push(chunk);
    }
    if (chunks.length === 0) return {};
    try {
      return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      throw Object.assign(new Error("Body must be valid JSON"), { status: 400 });
    }
  }

  function validatePayout(body) {
    if (!Number.isSafeInteger(body.amount) || body.amount <= 0) {
      return "amount must be a positive integer in the currency's smallest unit";
    }
    if (typeof body.currency !== "string" || !/^[a-zA-Z]{3}$/.test(body.currency)) {
      return "currency must be a 3-letter ISO code";
    }
    const method = body.method ?? "standard";
    if (method !== "standard" && method !== "instant") return "method must be 'standard' or 'instant'";
    if (body.description !== undefined && (typeof body.description !== "string" || body.description.length > 200)) {
      return "description must be a string of at most 200 characters";
    }
    return null;
  }

  function relay(res, { status, data }) {
    // Pass Stripe's status and error message through; never forward raw request internals.
    if (status >= 400) {
      const e = data?.error ?? {};
      return json(res, status, errorBody(e.code ?? e.type ?? "stripe_error", e.message ?? "Stripe request failed"));
    }
    return json(res, 200, data);
  }

  return async function handle(req, res) {
    const url = new URL(req.url ?? "/", "http://localhost");
    const started = Date.now();
    try {
      if (req.method === "GET" && url.pathname === "/healthz") {
        return json(res, 200, { ok: true });
      }
      if (!url.pathname.startsWith("/v1/")) {
        return json(res, 404, errorBody("not_found", "Unknown route"));
      }
      if (!isAuthorized(req)) {
        return json(res, 401, errorBody("unauthorized", "Missing or invalid service token"));
      }

      if (req.method === "GET" && url.pathname === "/v1/balance") {
        return relay(res, await callStripe("GET", "/v1/balance"));
      }

      if (req.method === "GET" && url.pathname === "/v1/payouts") {
        const limit = Number(url.searchParams.get("limit") ?? 15);
        if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
          return json(res, 400, errorBody("invalid_limit", "limit must be an integer from 1 to 100"));
        }
        return relay(res, await callStripe("GET", "/v1/payouts", { query: { limit: String(limit) } }));
      }

      if (req.method === "POST" && url.pathname === "/v1/payouts") {
        const idempotencyKey = req.headers["idempotency-key"];
        if (typeof idempotencyKey !== "string" || idempotencyKey.length === 0 || idempotencyKey.length > MAX_IDEMPOTENCY_KEY) {
          return json(res, 400, errorBody("idempotency_key_required", "Send an Idempotency-Key header (1-255 characters)"));
        }
        const body = await readJson(req);
        const problem = validatePayout(body);
        if (problem) return json(res, 400, errorBody("invalid_payout", problem));

        const form = {
          amount: String(body.amount),
          currency: body.currency.toLowerCase(),
          method: body.method ?? "standard",
          "metadata[source]": "GlobalMarketPro",
        };
        if (body.description) form.description = body.description;
        return relay(res, await callStripe("POST", "/v1/payouts", { form, idempotencyKey }));
      }

      return json(res, 404, errorBody("not_found", "Unknown route"));
    } catch (err) {
      const status = err.status ?? 500;
      if (status === 500) {
        log("internal_error", { message: err.message });
        return json(res, 500, errorBody("internal_error", "Internal error"));
      }
      return json(res, status, errorBody("bad_request", err.message));
    } finally {
      log("request", { method: req.method, path: url.pathname, ms: Date.now() - started });
    }
  };
}

export function createServer(options) {
  const handler = createHandler(options);
  return http.createServer((req, res) => {
    handler(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { code: "internal_error", message: "Internal error" } }));
    });
  });
}
