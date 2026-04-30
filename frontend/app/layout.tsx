import type { Metadata } from "next";

import "./globals.css";
import { NavShell } from "@/components/nav-shell";

export const metadata: Metadata = {
  title: "Rein Trading Dashboard",
  description: "Multi-asset prediction desk for Rein Trading",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <NavShell>{children}</NavShell>
      </body>
    </html>
  );
}
