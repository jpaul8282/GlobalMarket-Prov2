"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CURRENCIES, centsToInput, parseItemForm, type Item, type ItemValues } from "@/lib/item-shared";
import { getStore } from "@/lib/session";

type Props = { item?: Item; submitLabel: string };

export function ItemForm({ item, submitLabel }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<ItemValues | null>(null);
  const [pending, setPending] = useState(false);

  // After a failed submit, keep the user's values; otherwise use the saved item.
  const v: ItemValues = values ?? {
    sku: item?.sku ?? "",
    name: item?.name ?? "",
    description: item?.description ?? "",
    quantity: item ? String(item.quantity) : "0",
    unit_price: item ? centsToInput(item.unit_price_cents) : "0.00",
    currency: item?.currency ?? "EUR",
  };

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = parseItemForm(new FormData(e.currentTarget));
    if (!parsed.ok) {
      setError(parsed.error);
      setValues(parsed.values);
      return;
    }
    setPending(true);
    const store = getStore();
    const result: { error?: string; notFound?: boolean } = item
      ? store.updateItem(item.id, parsed.data)
      : store.createItem(parsed.data);
    if (result.error || result.notFound) {
      setPending(false);
      setError(result.error ?? "This item no longer exists.");
      setValues(parsed.values);
      return;
    }
    router.push("/items/");
  }

  return (
    <form onSubmit={onSubmit} className="stack card" key={item?.id ?? "new"}>
      {error && <div className="alert" role="alert">{error}</div>}

      <div className="row">
        <label>
          SKU
          <input name="sku" required maxLength={64} defaultValue={v.sku} placeholder="e.g. TSHIRT-BLK-M" />
        </label>
        <label>
          Name
          <input name="name" required maxLength={200} defaultValue={v.name} />
        </label>
      </div>

      <label>
        Description
        <textarea name="description" maxLength={2000} defaultValue={v.description} />
      </label>

      <div className="row-3">
        <label>
          Quantity in stock
          <input name="quantity" type="number" inputMode="numeric" min={0} step={1} required defaultValue={v.quantity} />
        </label>
        <label>
          Unit price
          <input name="unit_price" inputMode="decimal" required defaultValue={v.unit_price} placeholder="0.00" />
        </label>
        <label>
          Currency
          <select name="currency" defaultValue={v.currency}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="btn-group">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </button>
        <Link href="/items/" className="btn">Cancel</Link>
      </div>
    </form>
  );
}
