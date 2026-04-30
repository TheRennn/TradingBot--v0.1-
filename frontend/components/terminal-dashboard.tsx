"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Activity, ArrowRightLeft, BookOpenCheck, CandlestickChart, ShieldAlert, Siren, Sparkles } from "lucide-react";

import { AlertsPanel } from "@/components/alerts-panel";
import { PaperTradingPanel } from "@/components/paper-trading-panel";
import { SignalBadge } from "@/components/signal-badge";
import { TradingViewTerminalChart } from "@/components/tradingview-terminal-chart";
import { type AlertEvent, type AlertRule, type AssetAnalysis, type PaperPortfolio, type WatchlistItem, getAsset } from "@/lib/api";
import { asCompactNumber, asNumber, asPercent, asPnLClass } from "@/lib/format";

export function TerminalDashboard({
  watchlist,
  initialFocus,
  alerts,
  alertEvents,
  portfolio,
}: {
  watchlist: WatchlistItem[];
  initialFocus: AssetAnalysis;
  alerts: AlertRule[];
  alertEvents: AlertEvent[];
  portfolio: PaperPortfolio;
}) {
  const [selectedSymbol, setSelectedSymbol] = useState(initialFocus.symbol);
  const [focus, setFocus] = useState(initialFocus);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const selected = watchlist.find((item) => item.symbol === selectedSymbol);
    if (!selected) return;
    setLoading(true);
    void getAsset(selected.symbol, true)
      .then((next) => setFocus(next))
      .finally(() => setLoading(false));
  }, [selectedSymbol, watchlist]);

  return (
    <div className="grid gap-4 xl:grid-cols-[270px_minmax(0,1fr)_380px]">
      <aside className="space-y-4">
        <section className="overflow-hidden rounded-[28px] surface">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-muted">Watchlist</p>
              <h2 className="mt-1 font-display text-lg text-white">Book monitorado</h2>
            </div>
            <Link href="/markets" className="text-xs text-accent">Editar</Link>
          </div>
          <div className="divide-y divide-white/6">
            {watchlist.map((item) => (
              <button
                key={item.symbol}
                type="button"
                onClick={() => setSelectedSymbol(item.symbol)}
                className={`flex w-full items-center justify-between px-4 py-3 text-left transition ${
                  selectedSymbol === item.symbol ? "bg-accent-soft" : "hover:bg-white/[0.03]"
                }`}
              >
                <div>
                  <p className="text-sm text-white">{item.symbol}</p>
                  <p className="text-xs text-slate-500">{item.label}</p>
                </div>
                <div className={`text-xs ${item.analysis ? asPnLClass(item.analysis.expected_return) : "text-slate-500"}`}>
                  {item.analysis ? asPercent(item.analysis.expected_return) : "--"}
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-[28px] surface p-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" />
            <h3 className="font-display text-lg text-white">Radar</h3>
          </div>
          <div className="mt-4 grid gap-3">
            <div className="rounded-[22px] surface-soft p-3">
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Signal</p>
              <div className="mt-2"><SignalBadge signal={focus.signal} /></div>
            </div>
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">Conviccao: {focus.conviction_score.toFixed(2)}</div>
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">Sentimento: {asPercent(focus.sentiment_score)}</div>
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">Macro: {asPercent(focus.macro_score)}</div>
          </div>
        </section>
      </aside>

      <section className="space-y-4">
        <div className="rounded-[28px] surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-muted">Trading terminal</p>
              <h2 className="mt-1 font-display text-2xl text-white">{focus.label}</h2>
              <p className="mt-1 text-sm text-muted">{focus.description}</p>
            </div>
            <div className="flex items-center gap-3">
              <SignalBadge signal={focus.signal} />
              <Link href={`/markets/${encodeURIComponent(focus.symbol)}`} className="button-secondary rounded-full px-3 py-2 text-sm">
                Abrir desk
              </Link>
            </div>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-4">
            <div className="rounded-[22px] surface-soft p-3">
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Ultimo</p>
              <p className="mt-2 text-xl text-white">{asNumber(focus.last_price)}</p>
            </div>
            <div className="rounded-[22px] surface-soft p-3">
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">1 dia</p>
              <p className="mt-2 text-xl text-white">{asNumber(focus.prediction_horizons.one_day.predicted_price)}</p>
            </div>
            <div className="rounded-[22px] surface-soft p-3">
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">1 mes</p>
              <p className="mt-2 text-xl text-white">{asNumber(focus.prediction_horizons.one_month.predicted_price)}</p>
            </div>
            <div className="rounded-[22px] surface-soft p-3">
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Status</p>
              <p className="mt-2 text-sm text-muted">{loading ? "Atualizando..." : "Sincronizado"}</p>
            </div>
          </div>

          <div className="mt-4 rounded-[28px] surface-soft p-2">
            <TradingViewTerminalChart
              view="live"
              dailyCandles={focus.price_history}
              liveCandles={focus.realtime?.candles ?? focus.price_history}
              projectedPath={focus.realtime?.projected_path ?? []}
              orderPlan={focus.order_plan}
            />
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
          <article className="rounded-[28px] surface p-4">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="h-4 w-4 text-accent" />
              <h3 className="font-display text-lg text-white">Entradas e saídas</h3>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">
                Entrada: {asNumber(focus.order_plan.entry_zone_low)} - {asNumber(focus.order_plan.entry_zone_high)}
              </div>
              <div className="rounded-[22px] surface-soft p-3 text-sm text-rose-200">
                Stop: {asNumber(focus.order_plan.stop_loss)}
              </div>
              <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">
                Saída intraday: {asNumber(focus.order_plan.take_profit_intraday)}
              </div>
              <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">
                Saída 1 dia: {asNumber(focus.order_plan.take_profit_day)}
              </div>
            </div>
          </article>

          <article className="rounded-[28px] surface p-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-accent" />
              <h3 className="font-display text-lg text-white">Tese rápida</h3>
            </div>
            <div className="mt-4 space-y-2">
              {focus.rationale.slice(0, 4).map((reason) => (
                <div key={reason} className="rounded-[22px] surface-soft px-3 py-2 text-sm text-muted">
                  {reason}
                </div>
              ))}
            </div>
          </article>
        </div>
      </section>

      <aside className="space-y-4">
        <section className="rounded-[28px] surface p-4">
          <div className="flex items-center gap-2">
            <Siren className="h-4 w-4 text-accent" />
            <h3 className="font-display text-lg text-white">Alertas locais</h3>
          </div>
          <div className="mt-4 text-sm text-muted">
            {alerts.length} regras ativas · {alertEvents.length} disparos recentes
          </div>
          <div className="mt-4 space-y-2">
            {alerts.slice(0, 4).map((alert) => (
              <div key={alert.id} className="rounded-[22px] surface-soft px-3 py-2 text-sm text-muted">
                {alert.symbol} · {alert.trigger_type} · {asNumber(alert.target_price)}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-[28px] surface p-4">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="h-4 w-4 text-accent" />
            <h3 className="font-display text-lg text-white">Paper book</h3>
          </div>
          <div className="mt-4 grid gap-3">
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">
              Abertas: {portfolio.summary.open_positions}
            </div>
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">
              Exposicao: {asCompactNumber(portfolio.summary.open_exposure)}
            </div>
            <div className={`rounded-[22px] surface-soft p-3 text-sm ${asPnLClass(portfolio.summary.realized_pnl)}`}>
              PnL realizado: {asNumber(portfolio.summary.realized_pnl)}
            </div>
            <div className={`rounded-[22px] surface-soft p-3 text-sm ${asPnLClass(portfolio.summary.unrealized_pnl)}`}>
              PnL aberto: {asNumber(portfolio.summary.unrealized_pnl)}
            </div>
          </div>
        </section>

        <section className="rounded-[28px] surface p-4">
          <div className="flex items-center gap-2">
            <CandlestickChart className="h-4 w-4 text-accent" />
            <h3 className="font-display text-lg text-white">Ações rápidas</h3>
          </div>
          <div className="mt-4 grid gap-2">
            <Link href="/signals" className="button-secondary rounded-full px-3 py-2 text-sm">
              Abrir central de sinais
            </Link>
            <Link href={`/markets/${encodeURIComponent(focus.symbol)}`} className="button-secondary rounded-full px-3 py-2 text-sm">
              Operar este ativo
            </Link>
          </div>
        </section>
      </aside>
    </div>
  );
}
