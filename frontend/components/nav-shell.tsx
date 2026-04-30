import Link from "next/link";
import { Activity, Globe2, LayoutDashboard, MessageSquareText, Radar } from "lucide-react";

import { LocalAlertBridge } from "@/components/local-alert-bridge";

const navItems = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/markets", label: "Markets", icon: Globe2 },
  { href: "/signals", label: "Signals", icon: Radar },
  { href: "/sentiment", label: "Sentiment", icon: MessageSquareText },
];

export function NavShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid-shell min-h-screen">
      <div className="mx-auto flex min-h-screen w-full max-w-[1600px] flex-col px-4 py-5 lg:px-5">
        <header className="mb-5 rounded-[32px] surface-strong px-5 py-6">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-accent/80">
                <Activity className="h-4 w-4" />
                Rein Trading Desk
              </div>
              <h1 className="font-display text-4xl text-white">Rein Market Workstation</h1>
              <p className="max-w-2xl text-sm text-muted">
                Previsao multi-horizonte, leitura didatica e monitoramento em um painel escuro minimalista.
              </p>
            </div>
            <nav className="flex flex-wrap gap-2">
              {navItems.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="button-secondary inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm text-slate-200 transition hover:border-accent/40 hover:bg-accent-soft hover:text-white"
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </Link>
              ))}
              <LocalAlertBridge />
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
