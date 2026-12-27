"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { ItemState } from "@/app/actions";
import { CURRENCIES, centsToInput, type Item, type ItemValues } from "@/lib/item-shared";

type Props = {
  action: (prev: ItemState, formData: FormData) => Promise<ItemState>;
  item?: Item;
  submitLabel: string;
};

export function ItemForm({ action, item, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState<ItemState, FormData>(action, {});

  // After a failed submit the server returns the user's values; otherwise use the saved item.
  const v: ItemValues = state.values ?? {
    sku: item?.sku ?? "",
    name: item?.name ?? "",
    description: item?.description ?? "",
    quantity: item ? String(item.quantity) : "0",
    unit_price: item ? centsToInput(item.unit_price_cents) : "0.00",
    currency: item?.currency ?? "EUR",
  };

  return (
    <form action={formAction} className="stack card">
      {state.error && <div className="alert" role="alert">{state.error}</div>}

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
        <Link href="/items" className="btn">Cancel</Link>
      </div>
    </form>
  );
}
