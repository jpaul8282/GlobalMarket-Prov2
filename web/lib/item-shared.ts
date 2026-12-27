// Client-safe item types and validation (no database access).

export const CURRENCIES = ["EUR", "USD", "GBP"] as const;

export type Item = {
  id: number;
  sku: string;
  name: string;
  description: string;
  quantity: number;
  unit_price_cents: number;
  currency: string;
  updated_at: string;
};

export type ItemValues = {
  sku: string;
  name: string;
  description: string;
  quantity: string;
  unit_price: string;
  currency: string;
};

export type ItemInput = {
  sku: string;
  name: string;
  description: string;
  quantity: number;
  unit_price_cents: number;
  currency: string;
};

export type ParseResult =
  | { ok: true; data: ItemInput; values: ItemValues }
  | { ok: false; error: string; values: ItemValues };

/** Converts "12.5" or "12.50" into integer cents without floating-point error. */
function parseMoneyToCents(raw: string): number | null {
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const [whole, frac = ""] = raw.split(".");
  return Number(whole) * 100 + Number((frac + "00").slice(0, 2));
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function formatMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat("en-IE", { style: "currency", currency }).format(cents / 100);
}

export function parseItemForm(formData: FormData): ParseResult {
  const get = (key: string) => String(formData.get(key) ?? "").trim();
  const values: ItemValues = {
    sku: get("sku"),
    name: get("name"),
    description: get("description"),
    quantity: get("quantity"),
    unit_price: get("unit_price"),
    currency: get("currency"),
  };

  const fail = (error: string) => ({ ok: false as const, error, values });

  if (!values.sku) return fail("SKU is required.");
  if (values.sku.length > 64) return fail("SKU must be 64 characters or fewer.");
  if (!values.name) return fail("Name is required.");
  if (values.name.length > 200) return fail("Name must be 200 characters or fewer.");
  if (values.description.length > 2000) return fail("Description must be 2000 characters or fewer.");

  if (!/^\d+$/.test(values.quantity) || Number(values.quantity) > 1_000_000_000) {
    return fail("Quantity must be a whole number of 0 or more.");
  }

  const cents = parseMoneyToCents(values.unit_price);
  if (cents === null) return fail("Unit price must be a number with up to 2 decimals.");

  if (!(CURRENCIES as readonly string[]).includes(values.currency)) {
    return fail("Choose a supported currency.");
  }

  return {
    ok: true,
    values,
    data: {
      sku: values.sku,
      name: values.name,
      description: values.description,
      quantity: Number(values.quantity),
      unit_price_cents: cents,
      currency: values.currency,
    },
  };
}
