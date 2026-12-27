"use client";

import Link from "next/link";
import { ItemForm } from "@/components/ItemForm";

export default function NewItemPage() {
  return (
    <>
      <div className="page-head">
        <h1>New item</h1>
        <Link href="/items/" className="btn">Back to inventory</Link>
      </div>
      <ItemForm submitLabel="Create item" />
    </>
  );
}
