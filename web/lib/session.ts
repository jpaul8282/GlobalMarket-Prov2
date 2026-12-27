"use client";

import { Store, localStorageBackend } from "./store";

let instance: Store | null = null;

/** Returns the browser store. Only call from effects or event handlers (never during static prerender). */
export function getStore(): Store {
  if (!instance) instance = new Store(localStorageBackend());
  return instance;
}
