import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GlobalMarket Inventory",
  description: "Manage your product inventory across currencies.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
