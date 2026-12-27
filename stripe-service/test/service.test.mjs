import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createServer, STRIPE_API_VERSION } from "../src/app.mjs";

const SECRET = "sk_test_" + "a".repeat(24);
const SERVICE_TOKEN = "t".repeat(40);

// Mock Stripe: records requests and returns canned responses based on path and method.
let stripeLog = [];
let stripeNext = null; // optional override: { status, body }
const stripeMock = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    stripeLog.push({ method: req.method, url: req.url, headers: req.headers, body: raw });
    if (stripeNext) {
      const next = stripeNext;
      stripeNext = null;
      res.writeHead(next.status, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(next.body));
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.url.startsWith("/v1/balance")) {
      return res.end(JSON.stringify({ object: "balance", available: [{ amount: 12500, currency: "eur" }], pending: [] }));
    }
    if (req.url.startsWith("/v1/payouts") && req.method === "GET") {
      return res.end(JSON.stringify({ object: "list", data: [], has_more: false }));
    }
    return res.end(JSON.stringify({ id: "po_123", object: "payout", amount: 2500, currency: "eur", status: "pending" }));
  });
});

let base;
let server;

before(async () => {
  await new Promise((r) => stripeMock.listen(0, "127.0.0.1", r));
  const stripeBase = `http://127.0.0.1:${stripeMock.address().port}`;
  server = createServer({
    stripeSecretKey: SECRET,
    serviceToken: SERVICE_TOKEN,
    stripeApiBase: stripeBase,
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((r) => server.close(r));
  await new Promise((r) => stripeMock.close(r));
});

const auth = { Authorization: `Bearer ${SERVICE_TOKEN}` };

test("refuses to start with a publishable key or a short service token", () => {
  assert.throws(() => createServer({ stripeSecretKey: "pk_test_x", serviceToken: SERVICE_TOKEN }), /Publishable keys/);
  assert.throws(() => createServer({ stripeSecretKey: SECRET, serviceToken: "short" }), /at least 32/);
  assert.throws(() => createServer({ stripeSecretKey: undefined, serviceToken: SERVICE_TOKEN }), /STRIPE_SECRET_KEY/);
});

test("health check needs no token", async () => {
  const r = await fetch(`${base}/healthz`);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true });
});

test("v1 routes reject missing or wrong tokens", async () => {
  assert.equal((await fetch(`${base}/v1/balance`)).status, 401);
  assert.equal((await fetch(`${base}/v1/balance`, { headers: { Authorization: "Bearer nope" } })).status, 401);
  assert.equal((await fetch(`${base}/v1/balance`, { headers: { Authorization: "Basic abc" } })).status, 401);
});

test("balance is forwarded with the secret key and pinned API version", async () => {
  stripeLog = [];
  const r = await fetch(`${base}/v1/balance`, { headers: auth });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.available[0].amount, 12500);
  const sent = stripeLog.at(-1);
  assert.equal(sent.headers.authorization, `Bearer ${SECRET}`);
  assert.equal(sent.headers["stripe-version"], STRIPE_API_VERSION);
  assert.equal(JSON.stringify(body).includes(SECRET), false, "secret key must not leak to the client");
});

test("payout list validates limit and forwards it", async () => {
  assert.equal((await fetch(`${base}/v1/payouts?limit=0`, { headers: auth })).status, 400);
  assert.equal((await fetch(`${base}/v1/payouts?limit=500`, { headers: auth })).status, 400);
  stripeLog = [];
  assert.equal((await fetch(`${base}/v1/payouts?limit=5`, { headers: auth })).status, 200);
  assert.match(stripeLog.at(-1).url, /limit=5/);
});

test("creating a payout requires an Idempotency-Key", async () => {
  const r = await fetch(`${base}/v1/payouts`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ amount: 2500, currency: "EUR" }),
  });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error.code, "idempotency_key_required");
});

test("payout input is validated before reaching Stripe", async () => {
  const post = (payload) =>
    fetch(`${base}/v1/payouts`, {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json", "Idempotency-Key": "k-1" },
      body: JSON.stringify(payload),
    });
  stripeLog = [];
  for (const bad of [
    { amount: 0, currency: "EUR" },
    { amount: 12.5, currency: "EUR" },
    { amount: "100", currency: "EUR" },
    { amount: 100, currency: "EURO" },
    { amount: 100, currency: "EUR", method: "overnight" },
    { amount: 100, currency: "EUR", description: "x".repeat(201) },
  ]) {
    const r = await post(bad);
    assert.equal(r.status, 400, JSON.stringify(bad));
  }
  assert.equal(stripeLog.length, 0, "no invalid payout may reach Stripe");
});

test("valid payout is sent as form data with idempotency and metadata", async () => {
  stripeLog = [];
  const r = await fetch(`${base}/v1/payouts`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json", "Idempotency-Key": "payout-abc-1" },
    body: JSON.stringify({ amount: 2500, currency: "EUR", method: "instant", description: "Week 52" }),
  });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).id, "po_123");
  const sent = stripeLog.at(-1);
  assert.equal(sent.method, "POST");
  assert.equal(sent.headers["idempotency-key"], "payout-abc-1");
  assert.equal(sent.headers["content-type"], "application/x-www-form-urlencoded");
  const form = new URLSearchParams(sent.body);
  assert.equal(form.get("amount"), "2500");
  assert.equal(form.get("currency"), "eur");
  assert.equal(form.get("method"), "instant");
  assert.equal(form.get("description"), "Week 52");
  assert.equal(form.get("metadata[source]"), "GlobalMarketPro");
});

test("Stripe errors are passed through without internals", async () => {
  stripeNext = { status: 402, body: { error: { type: "invalid_request_error", code: "balance_insufficient", message: "Not enough funds" } } };
  const r = await fetch(`${base}/v1/payouts`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json", "Idempotency-Key": "payout-abc-2" },
    body: JSON.stringify({ amount: 99999999, currency: "EUR" }),
  });
  assert.equal(r.status, 402);
  const body = await r.json();
  assert.deepEqual(body, { error: { code: "balance_insufficient", message: "Not enough funds" } });
});

test("oversized and malformed bodies are rejected", async () => {
  const big = await fetch(`${base}/v1/payouts`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json", "Idempotency-Key": "k-big" },
    body: JSON.stringify({ amount: 1, currency: "EUR", description: "x".repeat(20000) }),
  });
  assert.equal(big.status, 413);
  const junk = await fetch(`${base}/v1/payouts`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json", "Idempotency-Key": "k-junk" },
    body: "{not json",
  });
  assert.equal(junk.status, 400);
});

test("unknown routes return 404", async () => {
  assert.equal((await fetch(`${base}/nope`)).status, 404);
  assert.equal((await fetch(`${base}/v1/charges`, { headers: auth })).status, 404);
});
