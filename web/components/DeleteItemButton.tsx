"use client";

import { useRouter } from "next/navigation";
import { getStore } from "@/lib/session";

export function DeleteItemButton({ id, name, onDeleted }: { id: number; name: string; onDeleted?: () => void }) {
  const router = useRouter();
  return (
    <button
      className="btn btn-small btn-danger"
      type="button"
      onClick={() => {
        if (!window.confirm(`Delete "${name}"? This cannot be undone.`)) return;
        getStore().deleteItem(id);
        if (onDeleted) onDeleted();
        else router.push("/items/");
      }}
    >
      Delete
    </button>
  );
}
