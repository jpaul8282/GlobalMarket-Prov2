import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { SignOutButton } from "@/components/SignOutButton";

export default async function ItemsLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <header className="topbar">
        <Link href="/items" className="brand">GlobalMarket Inventory</Link>
        <div className="btn-group">
          <span className="hint">{user.name}</span>
          <SignOutButton />
        </div>
      </header>
      <main className="container">{children}</main>
    </>
  );
}
