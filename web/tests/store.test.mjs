// Tests for the client-side store and item rules. Compiles lib/ with tsc, then runs against an in-memory backend.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const buildDir = path.join(root, ".test-build");
const tsc = path.join(root, "node_modules", "typescript", "bin", "tsc");

fs.rmSync(buildDir, { recursive: true, force: true });
execFileSync(process.execPath, [tsc, "-p", path.join(root, "tests", "tsconfig.json")], { stdio: "inherit" });

const require = createRequire(import.meta.url);
const { Store } = require(path.join(buildDir, "lib", "store.js"));
const shared = require(path.join(buildDir, "lib", "item-shared.js"));

function memoryBackend(initial = null) {
  let saved = initial ? structuredClone(initial) : null;
  return {
    load: () => (saved ? structuredClone(saved) : null),
    save: (data) => { saved = structuredClone(data); },
    peek: () => saved,
  };
}

const formOf = (fields) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};

const input = (overrides = {}) => ({
  sku: "TSH-1",
  name: "T-shirt",
  description: "",
  quantity: 12,
  unit_price_cents: 1990,
  currency: "EUR",
  ...overrides,
});

test("item form parsing: validation and money to cents", () => {
  const base = { sku: "TSH-1", name: "T-shirt", description: "", quantity: "12", unit_price: "19.9", currency: "EUR" };
  assert.equal(shared.parseItemForm(formOf({ ...base, unit_price: "1.234" })).ok, false);
  assert.equal(shared.parseItemForm(formOf({ ...base, quantity: "-1" })).ok, false);
  assert.equal(shared.parseItemForm(formOf({ ...base, currency: "XXX" })).ok, false);
  assert.equal(shared.parseItemForm(formOf({ ...base, sku: "" })).ok, false);
  const ok = shared.parseItemForm(formOf(base));
  assert.equal(ok.ok, true);
  assert.equal(ok.data.unit_price_cents, 1990);
  assert.equal(shared.parseItemForm(formOf({ ...base, unit_price: "0.05" })).data.unit_price_cents, 5);
});

test("sign-up validates input and signs the user in", async () => {
  const store = new Store(memoryBackend());
  assert.match((await store.signUp("Ann", "ann@example.test", "short")).error, /at least 8/);
  assert.match((await store.signUp("Ann", "not-an-email", "longenough")).error, /valid email/);
  assert.deepEqual(await store.signUp("Ann", "ANN@example.test", "longenough"), {});
  assert.equal(store.currentUser().email, "ann@example.test");
  assert.match((await store.signUp("Ann 2", "ann@example.test", "longenough")).error, /already exists/);
});

test("sign-in checks the password and sign-out clears the session", async () => {
  const backend = memoryBackend();
  const store = new Store(backend);
  await store.signUp("Ann", "ann@example.test", "longenough");
  store.signOut();
  assert.equal(store.currentUser(), null);
  assert.match((await store.signIn("ann@example.test", "wrongpass")).error, /Incorrect/);
  assert.match((await store.signIn("nobody@example.test", "longenough")).error, /Incorrect/);
  assert.deepEqual(await store.signIn("ANN@example.test", "longenough"), {});
  assert.equal(store.currentUser().name, "Ann");
});

test("passwords are stored as salted hashes, never in plain text", async () => {
  const backend = memoryBackend();
  const store = new Store(backend);
  await store.signUp("Ann", "ann@example.test", "longenough");
  const raw = JSON.stringify(backend.peek());
  assert.equal(raw.includes("longenough"), false);
  assert.ok(backend.peek().users[0].passwordHash.length > 20);
});

test("items: create, search, duplicate SKU, update, delete", async () => {
  const store = new Store(memoryBackend());
  await store.signUp("Ann", "ann@example.test", "longenough");

  assert.deepEqual(store.createItem(input()), {});
  assert.match(store.createItem(input()).error, /already have an item/);
  assert.equal(store.listItems("").length, 1);
  assert.equal(store.listItems("shirt").length, 1);
  assert.equal(store.listItems("TSH-1").length, 1, "search matches SKU");
  assert.equal(store.listItems("nomatch").length, 0);

  const id = store.listItems("")[0].id;
  assert.deepEqual(store.updateItem(id, input({ name: "Long sleeve", quantity: 3 })), {});
  assert.equal(store.getItem(id).name, "Long sleeve");
  assert.equal(store.getItem(id).quantity, 3);

  assert.equal(store.deleteItem(id), true);
  assert.equal(store.getItem(id), null);
  assert.equal(store.deleteItem(id), false);
});

test("items belong to the signed-in user only", async () => {
  const backend = memoryBackend();
  const store = new Store(backend);
  await store.signUp("Ann", "ann@example.test", "longenough");
  store.createItem(input());
  const annId = store.listItems("")[0].id;

  store.signOut();
  await store.signUp("Bob", "bob@example.test", "longenough");
  assert.equal(store.listItems("").length, 0, "Bob sees no items from Ann");
  assert.equal(store.getItem(annId), null);
  assert.equal(store.updateItem(annId, input({ name: "hacked" })).notFound, true);
  assert.equal(store.deleteItem(annId), false);
  assert.deepEqual(store.createItem(input()), {}, "same SKU is fine for a different user");

  store.signOut();
  await store.signIn("ann@example.test", "longenough");
  assert.equal(store.listItems("").length, 1, "Ann's item is still there");
  assert.equal(store.listItems("")[0].name, "T-shirt");
});

test("data survives a reload from the same backend", async () => {
  const backend = memoryBackend();
  const first = new Store(backend);
  await first.signUp("Ann", "ann@example.test", "longenough");
  first.createItem(input());

  const reloaded = new Store(backend);
  assert.equal(reloaded.currentUser().email, "ann@example.test");
  assert.equal(reloaded.listItems("").length, 1);
});

test("signed-out users cannot create items", () => {
  const store = new Store(memoryBackend());
  assert.throws(() => store.createItem(input()), /Not signed in/);
});
