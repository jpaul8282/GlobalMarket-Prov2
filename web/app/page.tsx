"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getStore } from "@/lib/session";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    router.replace(getStore().currentUser() ? "/items/" : "/login/");
  }, [router]);
  return <p className="hint">Loading…</p>;
}
