"use client";

import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { DeleteItemButton } from "@/components/DeleteItemButton";
import { formatMoney, type Item } from "@/lib/item-shared";
import { getStore } from "@/lib/session";

const LOW_STOCK = 5;

function InventoryList() {
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const [search, setSearch] = useState(q);
  const [items, setItems] = useState<Item[]>([]);

  const refresh = () => setItems(getStore().listItems(q));

  useEffect(() => {
    refresh();
    setSearch(q);
  }, [q]);

  return (
    <>
      <div className="page-head">
        <h1>Inventory</h1>
        <Link href="/items/new/" className="btn btn-primary">+ New item</Link>
      </div>

      <form
        className="toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          router.push(search.trim() ? `/items/?q=${encodeURIComponent(search.trim())}` : "/items/");
        }}
      >
        <input type="search" placeholder="Search by name or SKU" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="btn" type="submit">Search</button>
        {q && <Link href="/items/" className="btn">Clear</Link>}
      </form>

      <div className="card table-wrap">
        {items.length === 0 ? (
          <p className="empty">
            {q ? `No items match “${q}”.` : "No items yet. Create your first one."}
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Name</th>
                <th className="num">Stock</th>
                <th className="num">Unit price</th>
                <th>Updated</th>
                <th><span className="hint">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td><code>{item.sku}</code></td>
                  <td>
                    <Link href={`/items/edit/?id=${item.id}`}>{item.name}</Link>
                    {item.description && <div className="desc">{item.description}</div>}
                  </td>
                  <td className={`num ${item.quantity <= LOW_STOCK ? "low" : ""}`}>
                    {item.quantity}
                    {item.quantity <= LOW_STOCK && <div className="hint">Low stock</div>}
                  </td>
                  <td className="num">{formatMoney(item.unit_price_cents, item.currency)}</td>
                  <td className="hint">{item.updated_at}</td>
                  <td>
                    <div className="btn-group">
                      <Link href={`/items/edit/?id=${item.id}`} className="btn btn-small">Edit</Link>
                      <DeleteItemButton id={item.id} name={item.name} onDeleted={refresh} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="hint">{items.length} item{items.length === 1 ? "" : "s"}</p>
    </>
  );
}

export default function ItemsPage() {
  return (
    <Suspense fallback={<p className="hint">Loading…</p>}>
      <InventoryList />
    </Suspense>
  );
}
