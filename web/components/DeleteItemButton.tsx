"use client";

import { deleteItemAction } from "@/app/actions";

export function DeleteItemButton({ id, name }: { id: number; name: string }) {
  return (
    <form
      action={deleteItemAction.bind(null, id)}
      className="inline"
      onSubmit={(e) => {
        if (!window.confirm(`Delete "${name}"? This cannot be undone.`)) e.preventDefault();
      }}
    >
      <button className="btn btn-small btn-danger" type="submit">Delete</button>
    </form>
  );
}
