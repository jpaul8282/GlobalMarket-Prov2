import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getItem } from "@/lib/items";
import { updateItemAction } from "@/app/actions";
import { ItemForm } from "@/components/ItemForm";
import { DeleteItemButton } from "@/components/DeleteItemButton";

export const dynamic = "force-dynamic";

export default async function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const item = getItem(user.id, id);
  if (!item) notFound();

  return (
    <>
      <div className="page-head">
        <h1>Edit “{item.name}”</h1>
        <div className="btn-group">
          <Link href="/items" className="btn">Back to inventory</Link>
          <DeleteItemButton id={item.id} name={item.name} />
        </div>
      </div>
      <ItemForm
        action={updateItemAction.bind(null, item.id)}
        item={item}
        submitLabel="Save changes"
      />
    </>
  );
}
