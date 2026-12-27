"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { DeleteItemButton } from "@/components/DeleteItemButton";
import { ItemForm } from "@/components/ItemForm";
import type { Item } from "@/lib/item-shared";
import { getStore } from "@/lib/session";

function EditItem() {
  const params = useSearchParams();
  const id = Number(params.get("id"));
  const validId = Number.isInteger(id) && id > 0;
  const [item, setItem] = useState<Item | null | undefined>(undefined);

  useEffect(() => {
    setItem(validId ? getStore().getItem(id) : null);
  }, [id, validId]);

  if (item === undefined) return <p className="hint">Loading…</p>;

  if (!item) {
    return (
      <div className="card">
        <h1>Item not found</h1>
        <p className="hint">This item doesn’t exist, or it belongs to another account.</p>
        <Link href="/items/" className="btn btn-primary">Back to inventory</Link>
      </div>
    );
  }

  return (
    <>
      <div className="page-head">
        <h1>Edit “{item.name}”</h1>
        <div className="btn-group">
          <Link href="/items/" className="btn">Back to inventory</Link>
          <DeleteItemButton id={item.id} name={item.name} />
        </div>
      </div>
      <ItemForm item={item} submitLabel="Save changes" />
    </>
  );
}

export default function EditItemPage() {
  return (
    <Suspense fallback={<p className="hint">Loading…</p>}>
      <EditItem />
    </Suspense>
  );
}
