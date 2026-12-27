"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SignOutButton } from "@/components/SignOutButton";
import { getStore } from "@/lib/session";
import type { CurrentUser } from "@/lib/store";

export default function ItemsLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);

  // Client-side guard: the static site has no server to check sessions.
  useEffect(() => {
    const current = getStore().currentUser();
    if (!current) {
      router.replace("/login/");
    } else {
      setUser(current);
    }
  }, [router]);

  if (!user) return <p className="container hint">Loading…</p>;

  return (
    <>
      <header className="topbar">
        <Link href="/items/" className="brand">GlobalMarket Inventory</Link>
        <div className="btn-group">
          <span className="hint">{user.name}</span>
          <SignOutButton />
        </div>
      </header>
      <main className="container">{children}</main>
    </>
  );
}
