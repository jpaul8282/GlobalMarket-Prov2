// Integration tests for the data layer and server actions.
// Compiles lib/ and app/actions.ts with tsc, then exercises them against a temporary SQLite database.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const buildDir = path.join(root, ".test-build");
const tsc = path.join(root, "node_modules", "typescript", "bin", "tsc");

// 1. Compile
fs.rmSync(buildDir, { recursive: true, force: true });
execFileSync(process.execPath, [tsc, "-p", path.join(root, "tests", "tsconfig.json")], { stdio: "inherit" });

// 2. Temporary database
const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), "gm-test-"));
process.env.DATABASE_PATH = path.join(dbDir, "test.db");

// 3. Stub Next.js runtime modules and resolve "@/..." imports to the compiled output
class RedirectSignal extends Error {
  constructor(url) { super("NEXT_REDIRECT"); this.url = url; }
}
const cookieJar = new Map();
const stubs = {
  "next/navigation": { redirect: (url) => { throw new RedirectSignal(url); }, notFound: () => { throw new Error("NEXT_NOT_FOUND"); } },
  "next/cache": { revalidatePath: () => {} },
  "next/headers": {
    cookies: async () => ({
      get: (name) => (cookieJar.has(name) ? { value: cookieJar.get(name) } : undefined),
      set: (name, value) => cookieJar.set(name, value),
      delete: (name) => cookieJar.delete(name),
    }),
  },
};
const Module = (await import("node:module")).default;
const originalLoad = Module._load;
Module._load = function (request, ...rest) {
  if (Object.hasOwn(stubs, request)) return stubs[request];
  if (request.startsWith("@/")) return originalLoad.call(this, path.join(buildDir, request.slice(2)), ...rest);
  return originalLoad.call(this, request, ...rest);
};

const require = createRequire(import.meta.url);
const lib = {
  db: require(path.join(buildDir, "lib", "db.js")),
  auth: require(path.join(buildDir, "lib", "auth.js")),
  items: require(path.join(buildDir, "lib", "items.js")),
  shared: require(path.join(buildDir, "lib", "item-shared.js")),
};
const actions = require(path.join(buildDir, "app", "actions.js"));

const formOf = (fields) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
// Server actions redirect on success; capture the target URL.
async function redirectOf(promise) {
  try { await promise; return null; } catch (e) { if (e instanceof RedirectSignal) return e.url; throw e; }
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

// ---- Data layer ----
test("password hashing round-trips and rejects wrong passwords", async () => {
  const hash = await lib.auth.hashPassword("correct horse");
  assert.equal(await lib.auth.verifyPassword("correct horse", hash), true);
  assert.equal(await lib.auth.verifyPassword("wrong", hash), false);
  assert.equal(await lib.auth.verifyPassword("x", "scrypt$00$00"), false);
});

test("item validation and money parsing", () => {
  const base = { sku: "TSH-1", name: "T-shirt", description: "Cotton", quantity: "12", unit_price: "19.9", currency: "USD" };
  assert.equal(lib.shared.parseItemForm(formOf({ ...base, unit_price: "1.234" })).ok, false);
  assert.equal(lib.shared.parseItemForm(formOf({ ...base, quantity: "-1" })).ok, false);
  assert.equal(lib.shared.parseItemForm(formOf({ ...base, currency: "XXX" })).ok, false);
  assert.equal(lib.shared.parseItemForm(formOf({ ...base, sku: "" })).ok, false);
  const ok = lib.shared.parseItemForm(formOf(base));
  assert.equal(ok.ok, true);
  assert.equal(ok.data.unit_price_cents, 1990);
  assert.equal(lib.shared.parseItemForm(formOf({ ...base, unit_price: "0.05" })).data.unit_price_cents, 5);
});

test("items: create, search, duplicate SKU, update, delete, and per-user isolation", async () => {
  const d = lib.db.db();
  const hash = await lib.auth.hashPassword("pw-long-enough");
  const u1 = Number(d.prepare("INSERT INTO users (email,name,password_hash) VALUES (?,?,?)").run("a@example.test", "A", hash).lastInsertRowid);
  const u2 = Number(d.prepare("INSERT INTO users (email,name,password_hash) VALUES (?,?,?)").run("b@example.test", "B", hash).lastInsertRowid);
  const input = { sku: "TSH-1", name: "T-shirt", description: "", quantity: 12, unit_price_cents: 1990, currency: "USD" };

  assert.deepEqual(lib.items.createItem(u1, input), {});
  assert.ok(lib.items.createItem(u1, input).error, "duplicate SKU rejected for same user");
  assert.deepEqual(lib.items.createItem(u2, input), {}, "same SKU allowed for another user");

  const list = lib.items.listItems(u1, "");
  assert.equal(list.length, 1);
  assert.equal(lib.items.listItems(u1, "shirt").length, 1);
  assert.equal(lib.items.listItems(u1, "nomatch").length, 0);
  assert.equal(lib.items.listItems(u1, "%").length, 0, "LIKE wildcards are escaped");

  const id = list[0].id;
  assert.equal(lib.items.getItem(u2, id), null, "other user cannot read");
  assert.deepEqual(lib.items.updateItem(u1, id, { ...input, name: "Long sleeve", quantity: 3 }), {});
  assert.equal(lib.items.getItem(u1, id).name, "Long sleeve");
  assert.equal(lib.items.updateItem(u2, id, input).notFound, true, "cannot edit another user's item");

  assert.equal(lib.items.deleteItem(u2, id), false, "cannot delete another user's item");
  assert.equal(lib.items.deleteItem(u1, id), true);
  assert.equal(lib.items.getItem(u1, id), null);
  assert.equal(lib.items.listItems(u2, "").length, 1, "other user's item untouched");
});

// ---- Server actions (through the compiled actions module) ----
test("sign-up validates input, sets a session, and rejects duplicates", async () => {
  let r = await actions.signUp({}, formOf({ name: "Ann", email: "ANN@example.test", password: "short" }));
  assert.match(r.error, /at least 8/);
  assert.equal(await redirectOf(actions.signUp({}, formOf({ name: "Ann", email: "ann@example.test", password: "longenough" }))), "/items");
  assert.ok(cookieJar.has("gm_session"), "session cookie set");
  r = await actions.signUp({}, formOf({ name: "Ann 2", email: "ann@example.test", password: "longenough" }));
  assert.match(r.error, /already exists/);
});

test("sign-in and sign-out", async () => {
  assert.equal(await redirectOf(actions.signOut()), "/login");
  assert.equal(cookieJar.has("gm_session"), false);
  assert.match((await actions.signIn({}, formOf({ email: "ann@example.test", password: "wrongpass" }))).error, /Incorrect/);
  assert.match((await actions.signIn({}, formOf({ email: "nobody@example.test", password: "wrongpass" }))).error, /Incorrect/);
  assert.equal(await redirectOf(actions.signIn({}, formOf({ email: "ANN@example.test", password: "longenough" }))), "/items");
});

test("item actions: create, update, delete, and redirect to sign-in when signed out", async () => {
  const good = { sku: "SKU-1", name: "Widget", description: "d", quantity: "5", unit_price: "9.99", currency: "EUR" };
  assert.match((await actions.createItemAction({}, formOf({ ...good, quantity: "x" }))).error, /Quantity/);
  assert.equal(await redirectOf(actions.createItemAction({}, formOf(good))), "/items");
  const dup = await actions.createItemAction({}, formOf(good));
  assert.match(dup.error, /already have an item/);
  assert.equal(dup.values.sku, "SKU-1", "submitted values are kept on error");

  const uid = Number(lib.db.db().prepare("SELECT id FROM users WHERE email = ?").get("ann@example.test").id);
  const item = lib.items.listItems(uid, "")[0];
  assert.equal(await redirectOf(actions.updateItemAction(item.id, {}, formOf({ ...good, name: "Widget v2", quantity: "0", unit_price: "10" }))), "/items");
  assert.equal(lib.items.listItems(uid, "")[0].unit_price_cents, 1000);
  assert.equal(await redirectOf(actions.deleteItemAction(item.id)), "/items");
  assert.equal(lib.items.listItems(uid, "").length, 0);

  cookieJar.clear();
  assert.equal(await redirectOf(actions.createItemAction({}, formOf(good))), "/login");
});

// ---- Run ----
let failed = 0;
try {
  for (const t of tests) {
    try {
      await t.fn();
      console.log(`PASS ${t.name}`);
    } catch (err) {
      failed++;
      console.error(`FAIL ${t.name}\n  ${err && err.stack ? err.stack.split("\n").slice(0, 3).join("\n  ") : err}`);
    }
  }
} finally {
  fs.rmSync(dbDir, { recursive: true, force: true });
}
console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exit(failed === 0 ? 0 : 1);
