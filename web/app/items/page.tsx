import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listItems } from "@/lib/items";
import { formatMoney } from "@/lib/item-shared";
import { DeleteItemButton } from "@/components/DeleteItemButton";

export const dynamic = "force-dynamic";

const LOW_STOCK = 5;

export default async function ItemsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const user = await requireUser();
  const { q = "" } = await searchParams;
  const search = q.trim();
  const items = listItems(user.id, search);

  return (
    <>
      <div className="page-head">
        <h1>Inventory</h1>
        <Link href="/items/new" className="btn btn-primary">+ New item</Link>
      </div>

      <form className="toolbar" action="/items" method="get">
        <input name="q" type="search" placeholder="Search by name or SKU" defaultValue={search} />
        <button className="btn" type="submit">Search</button>
        {search && <Link href="/items" className="btn">Clear</Link>}
      </form>

      <div className="card table-wrap">
        {items.length === 0 ? (
          <p className="empty">
            {search ? `No items match “${search}”.` : "No items yet. Create your first one."}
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
                    <Link href={`/items/${item.id}/edit`}>{item.name}</Link>
                    {item.description && <div className="desc">{item.description}</div>}
                  </td>
                  <td className={`num ${item.quantity <= LOW_STOCK ? "low" : ""}`}>
                    {item.quantity}
                    {item.quantity <= LOW_STOCK && <div className="hint">Low stock</div>}
                  </td>
                  <td className="num">{formatMoney(item.unit_price_cents, item.currency)}</td>
                  <td className="hint">{item.updated_at.slice(0, 10)}</td>
                  <td>
                    <div className="btn-group">
                      <Link href={`/items/${item.id}/edit`} className="btn btn-small">Edit</Link>
                      <DeleteItemButton id={item.id} name={item.name} />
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
