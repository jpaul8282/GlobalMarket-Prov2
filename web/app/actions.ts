"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import {
  createSession,
  destroySession,
  hashPassword,
  requireUser,
  verifyPassword,
} from "@/lib/auth";
import { createItem, deleteItem, updateItem } from "@/lib/items";
import { parseItemForm, type ItemValues } from "@/lib/item-shared";

export type AuthState = { error?: string; email?: string; name?: string };
export type ItemState = { error?: string; values?: ItemValues };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// A valid-format hash of a random value, used only for timing-equalising comparisons.
const DUMMY_HASH =
  "scrypt$00000000000000000000000000000000$" + "00".repeat(64);

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password.", email };

  const user = db()
    .prepare("SELECT id, password_hash FROM users WHERE email = ?")
    .get(email) as { id: number; password_hash: string } | undefined;

  if (!user) {
    // Run a dummy check so response timing does not reveal whether the email exists.
    await verifyPassword(password, DUMMY_HASH);
    return { error: "Incorrect email or password.", email };
  }
  if (!(await verifyPassword(password, user.password_hash))) {
    return { error: "Incorrect email or password.", email };
  }

  await createSession(user.id);
  redirect("/items");
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const base = { name, email };

  if (!name || name.length > 100) return { ...base, error: "Enter your name (100 characters or fewer)." };
  if (!EMAIL_RE.test(email)) return { ...base, error: "Enter a valid email address." };
  if (password.length < 8) return { ...base, error: "Password must be at least 8 characters." };

  const exists = db().prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (exists) return { ...base, error: "An account with this email already exists." };

  const info = db()
    .prepare("INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)")
    .run(email, name, await hashPassword(password));

  await createSession(Number(info.lastInsertRowid));
  redirect("/items");
}

export async function signOut(): Promise<void> {
  await destroySession();
  redirect("/login");
}

export async function createItemAction(_prev: ItemState, formData: FormData): Promise<ItemState> {
  const user = await requireUser();
  const parsed = parseItemForm(formData);
  if (!parsed.ok) return { error: parsed.error, values: parsed.values };

  const result = createItem(user.id, parsed.data);
  if (result.error) return { error: result.error, values: parsed.values };

  revalidatePath("/items");
  redirect("/items");
}

export async function updateItemAction(
  id: number,
  _prev: ItemState,
  formData: FormData,
): Promise<ItemState> {
  const user = await requireUser();
  const parsed = parseItemForm(formData);
  if (!parsed.ok) return { error: parsed.error, values: parsed.values };

  const result = updateItem(user.id, id, parsed.data);
  if (result.notFound) redirect("/items");
  if (result.error) return { error: result.error, values: parsed.values };

  revalidatePath("/items");
  redirect("/items");
}

export async function deleteItemAction(id: number): Promise<void> {
  const user = await requireUser();
  deleteItem(user.id, id);
  revalidatePath("/items");
  redirect("/items");
}
