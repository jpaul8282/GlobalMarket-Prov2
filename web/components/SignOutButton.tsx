"use client";

import { useRouter } from "next/navigation";
import { getStore } from "@/lib/session";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      className="btn btn-small"
      type="button"
      onClick={() => {
        getStore().signOut();
        router.replace("/login/");
      }}
    >
      Sign out
    </button>
  );
}
