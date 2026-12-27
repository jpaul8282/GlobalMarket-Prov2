import { db } from "./db";
import type { Item, ItemInput } from "./item-shared";

export type { Item, ItemInput } from "./item-shared";

/** node:sqlite returns null-prototype objects, which Next cannot pass to client components. */
function toPlainItem(row: Record<string, unknown>): Item {
  return { ...row } as unknown as Item;
}

export function listItems(userId: number, search: string): Item[] {
  const term = `%${search.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  return db()
    .prepare(
      `SELECT id, sku, name, description, quantity, unit_price_cents, currency, updated_at
         FROM items
        WHERE user_id = ?
          AND (? = '' OR name LIKE ? ESCAPE '\\' OR sku LIKE ? ESCAPE '\\')
        ORDER BY name COLLATE NOCASE`,
    )
    .all(userId, search, term, term)
    .map(toPlainItem);
}

export function getItem(userId: number, id: number): Item | null {
  const row = db()
    .prepare(
      `SELECT id, sku, name, description, quantity, unit_price_cents, currency, updated_at
         FROM items WHERE id = ? AND user_id = ?`,
    )
    .get(id, userId);
  return row ? toPlainItem(row) : null;
}

/** True when another item of this user already uses the SKU (ignoring `exceptId`). */
function skuTaken(userId: number, sku: string, exceptId?: number): boolean {
  const row = db()
    .prepare("SELECT id FROM items WHERE user_id = ? AND sku = ? AND id != ?")
    .get(userId, sku, exceptId ?? -1);
  return row !== undefined;
}

export function createItem(userId: number, input: ItemInput): { error?: string } {
  if (skuTaken(userId, input.sku)) return { error: "You already have an item with this SKU." };
  db()
    .prepare(
      `INSERT INTO items (user_id, sku, name, description, quantity, unit_price_cents, currency)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(userId, input.sku, input.name, input.description, input.quantity, input.unit_price_cents, input.currency);
  return {};
}

export function updateItem(userId: number, id: number, input: ItemInput): { error?: string; notFound?: boolean } {
  if (!getItem(userId, id)) return { notFound: true };
  if (skuTaken(userId, input.sku, id)) return { error: "You already have an item with this SKU." };
  db()
    .prepare(
      `UPDATE items
          SET sku = ?, name = ?, description = ?, quantity = ?, unit_price_cents = ?,
              currency = ?, updated_at = datetime('now')
        WHERE id = ? AND user_id = ?`,
    )
    .run(input.sku, input.name, input.description, input.quantity, input.unit_price_cents, input.currency, id, userId);
  return {};
}

export function deleteItem(userId: number, id: number): boolean {
  const result = db().prepare("DELETE FROM items WHERE id = ? AND user_id = ?").run(id, userId);
  return Number(result.changes) > 0;
}
