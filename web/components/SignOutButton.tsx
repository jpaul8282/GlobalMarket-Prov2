"use client";

import { signOut } from "@/app/actions";

export function SignOutButton() {
  return (
    <form action={signOut} className="inline">
      <button className="btn btn-small" type="submit">Sign out</button>
    </form>
  );
}
