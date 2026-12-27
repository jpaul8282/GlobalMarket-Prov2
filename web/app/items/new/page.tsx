import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createItemAction } from "@/app/actions";
import { ItemForm } from "@/components/ItemForm";

export default async function NewItemPage() {
  await requireUser();
  return (
    <>
      <div className="page-head">
        <h1>New item</h1>
        <Link href="/items" className="btn">Back to inventory</Link>
      </div>
      <ItemForm action={createItemAction} submitLabel="Create item" />
    </>
  );
}
