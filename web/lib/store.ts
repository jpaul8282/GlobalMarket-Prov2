// Client-side data store for the static (GitHub Pages) build.
// Data lives in one JSON document in the browser's storage. Passwords are hashed with PBKDF2.
// This is NOT server-side security: anyone with access to the browser profile can read the data.
import { parseItemForm, type Item, type ItemInput, type ItemValues } from "./item-shared";

export type CurrentUser = { id: number; email: string; name: string };

type StoredUser = CurrentUser & { salt: string; passwordHash: string };
type StoredItem = Item & { userId: number };

export type StoreData = {
  version: 1;
  nextUserId: number;
  nextItemId: number;
  users: StoredUser[];
  items: StoredItem[];
  sessionUserId: number | null;
};

export interface StoreBackend {
  load(): StoreData | null;
  save(data: StoreData): void;
}

const EMPTY: StoreData = {
  version: 1,
  nextUserId: 1,
  nextItemId: 1,
  users: [],
  items: [],
  sessionUserId: null,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PBKDF2_ITERATIONS = 210_000;

function toBase64(bytes: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}

async function derive(password: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return toBase64(bits);
}

async function hashPassword(password: string): Promise<{ salt: string; passwordHash: string }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: toBase64(salt.buffer), passwordHash: await derive(password, salt) };
}

async function verifyPassword(password: string, user: StoredUser): Promise<boolean> {
  return (await derive(password, fromBase64(user.salt))) === user.passwordHash;
}

export class Store {
  private data: StoreData;

  constructor(private readonly backend: StoreBackend) {
    this.data = backend.load() ?? structuredClone(EMPTY);
  }

  private persist(): void {
    this.backend.save(this.data);
  }

  currentUser(): CurrentUser | null {
    const id = this.data.sessionUserId;
    const user = id === null ? undefined : this.data.users.find((u) => u.id === id);
    return user ? { id: user.id, email: user.email, name: user.name } : null;
  }

  async signUp(name: string, email: string, password: string): Promise<{ error?: string; email?: string; name?: string }> {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const base = { name: cleanName, email: cleanEmail };
    if (!cleanName || cleanName.length > 100) return { ...base, error: "Enter your name (100 characters or fewer)." };
    if (!EMAIL_RE.test(cleanEmail)) return { ...base, error: "Enter a valid email address." };
    if (password.length < 8) return { ...base, error: "Password must be at least 8 characters." };
    if (this.data.users.some((u) => u.email === cleanEmail)) {
      return { ...base, error: "An account with this email already exists." };
    }

    const { salt, passwordHash } = await hashPassword(password);
    const user: StoredUser = { id: this.data.nextUserId++, email: cleanEmail, name: cleanName, salt, passwordHash };
    this.data.users.push(user);
    this.data.sessionUserId = user.id;
    this.persist();
    return {};
  }

  async signIn(email: string, password: string): Promise<{ error?: string; email?: string }> {
    const cleanEmail = email.trim().toLowerCase();
    const user = this.data.users.find((u) => u.email === cleanEmail);
    if (!user || !(await verifyPassword(password, user))) {
      return { error: "Incorrect email or password.", email: cleanEmail };
    }
    this.data.sessionUserId = user.id;
    this.persist();
    return {};
  }

  signOut(): void {
    this.data.sessionUserId = null;
    this.persist();
  }

  listItems(search: string): Item[] {
    const userId = this.data.sessionUserId;
    const term = search.trim().toLowerCase();
    return this.data.items
      .filter((i) => i.userId === userId)
      .filter((i) => !term || i.name.toLowerCase().includes(term) || i.sku.toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
      .map(toItem);
  }

  getItem(id: number): Item | null {
    const row = this.ownedItem(id);
    return row ? toItem(row) : null;
  }

  createItem(input: ItemInput): { error?: string } {
    const userId = this.requireSession();
    if (this.skuTaken(userId, input.sku)) return { error: "You already have an item with this SKU." };
    this.data.items.push({
      id: this.data.nextItemId++,
      userId,
      ...input,
      updated_at: today(),
    });
    this.persist();
    return {};
  }

  updateItem(id: number, input: ItemInput): { error?: string; notFound?: boolean } {
    const row = this.ownedItem(id);
    if (!row) return { notFound: true };
    if (this.skuTaken(row.userId, input.sku, id)) return { error: "You already have an item with this SKU." };
    Object.assign(row, input, { updated_at: today() });
    this.persist();
    return {};
  }

  deleteItem(id: number): boolean {
    const row = this.ownedItem(id);
    if (!row) return false;
    this.data.items = this.data.items.filter((i) => i !== row);
    this.persist();
    return true;
  }

  private requireSession(): number {
    if (this.data.sessionUserId === null) throw new Error("Not signed in");
    return this.data.sessionUserId;
  }

  private ownedItem(id: number): StoredItem | undefined {
    return this.data.items.find((i) => i.id === id && i.userId === this.data.sessionUserId);
  }

  private skuTaken(userId: number, sku: string, exceptId?: number): boolean {
    return this.data.items.some((i) => i.userId === userId && i.sku === sku && i.id !== exceptId);
  }
}

function toItem(row: StoredItem): Item {
  const { userId: _userId, ...item } = row;
  return item;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Browser backend backed by localStorage. Safe to construct only in the browser. */
export function localStorageBackend(key = "gm-inventory-v1"): StoreBackend {
  return {
    load() {
      const raw = window.localStorage.getItem(key);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw) as StoreData;
        return parsed.version === 1 ? parsed : null;
      } catch {
        return null;
      }
    },
    save(data) {
      window.localStorage.setItem(key, JSON.stringify(data));
    },
  };
}

export type { Item, ItemInput, ItemValues };
export { parseItemForm };
