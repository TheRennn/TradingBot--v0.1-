import { AlertsPanel } from "@/components/alerts-panel";
import { PaperTradingPanel } from "@/components/paper-trading-panel";
import { getAlerts, getPaperPortfolio } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function SignalsPage() {
  const [alerts, portfolio] = await Promise.all([getAlerts(), getPaperPortfolio()]);

  return (
    <div className="space-y-6">
      <section className="rounded-[28px] surface p-6 shadow-panel">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-accent/80">Execution Center</p>
            <h2 className="mt-1 font-display text-3xl text-white">Alertas e paper trading</h2>
          </div>
          <p className="text-sm text-muted">Controle de entradas, saídas e histórico operacional com foco no essencial.</p>
        </div>
      </section>
      <AlertsPanel initialAlerts={alerts.alerts} initialEvents={alerts.events} />
      <PaperTradingPanel initialPortfolio={portfolio} />
    </div>
  );
}
