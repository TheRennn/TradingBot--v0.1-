"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, AlarmClockCheck, ArrowDownRight, ArrowUpRight, BookOpenText, CalendarClock, RefreshCw } from "lucide-react";

import { AlertsPanel } from "@/components/alerts-panel";
import { BacktestChart } from "@/components/backtest-chart";
import { PaperTradingPanel } from "@/components/paper-trading-panel";
import { SignalBadge } from "@/components/signal-badge";
import { TradingViewTerminalChart } from "@/components/tradingview-terminal-chart";
import { type AlertEvent, type AlertRule, type AssetAnalysis, type BacktestResult, type PaperPortfolio, getAsset } from "@/lib/api";
import { asNumber, asPercent } from "@/lib/format";

type ChartView = "live" | "day" | "month";

export function AssetWorkstation({
  initialAsset,
  initialBacktest,
  initialAlerts,
  initialAlertEvents,
  initialPortfolio,
}: {
  initialAsset: AssetAnalysis;
  initialBacktest: BacktestResult;
  initialAlerts: AlertRule[];
  initialAlertEvents: AlertEvent[];
  initialPortfolio: PaperPortfolio;
}) {
  const [asset, setAsset] = useState(initialAsset);
  const [refreshSeconds, setRefreshSeconds] = useState(initialAsset.realtime?.refresh_seconds_default ?? 60);
  const [chartView, setChartView] = useState<ChartView>("live");
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    setAsset(initialAsset);
  }, [initialAsset]);

  useEffect(() => {
    if (refreshSeconds <= 0) return;
    const intervalId = window.setInterval(() => {
      void refreshAsset();
    }, refreshSeconds * 1000);
    return () => window.clearInterval(intervalId);
  }, [asset.symbol, refreshSeconds]);

  async function refreshAsset() {
    try {
      setIsRefreshing(true);
      const nextAsset = await getAsset(asset.symbol, true, true);
      setAsset(nextAsset);
    } finally {
      setIsRefreshing(false);
    }
  }

  const liveCandles = asset.realtime?.candles ?? asset.prediction_horizons.minute_to_minute?.candles ?? [];
  const projectedPath = asset.realtime?.projected_path ?? asset.prediction_horizons.minute_to_minute?.path ?? [];

  const predictionCards = useMemo(
    () => [
      {
        title: "Predicao 1 minuto",
        data: asset.prediction_horizons.minute_to_minute,
        icon: Activity,
      },
      {
        title: "Predicao 1 dia",
        data: asset.prediction_horizons.one_day,
        icon: CalendarClock,
      },
      {
        title: "Predicao 1 mes",
        data: asset.prediction_horizons.one_month,
        icon: AlarmClockCheck,
      },
    ],
    [asset],
  );

  return (
    <div className="space-y-6">
      <section className="grid gap-6 xl:grid-cols-[1.45fr_0.8fr]">
        <article className="rounded-[28px] surface p-5 shadow-[0_20px_70px_rgba(0,0,0,0.35)]">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.22em] text-muted">{asset.asset_class}</p>
              <h2 className="mt-1 font-display text-3xl text-white">{asset.label}</h2>
              <p className="mt-2 max-w-2xl text-sm text-muted">{asset.description}</p>
            </div>
            <div className="flex flex-col items-end gap-3">
              <SignalBadge signal={asset.signal} />
              <div className="flex items-center gap-2">
                {(["live", "day", "month"] as ChartView[]).map((view) => (
                  <button
                    key={view}
                    type="button"
                    onClick={() => setChartView(view)}
                    className={`rounded-full border px-3 py-1.5 text-xs uppercase tracking-[0.18em] transition ${
                      chartView === view
                        ? "border-accent/40 bg-accent-soft text-white"
                        : "border-white/10 bg-[rgba(255,255,255,0.02)] text-muted hover:border-white/20 hover:text-white"
                    }`}
                  >
                    {view === "live" ? "Tempo real" : view === "day" ? "1 dia" : "1 mes"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Ultimo preco</p>
                <p className="mt-1 text-2xl text-white">{asNumber(asset.last_price)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Alvo principal</p>
                <p className="mt-1 text-2xl text-white">{asNumber(asset.predicted_price)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Retorno esperado</p>
                <p className="mt-1 text-2xl text-accent">{asPercent(asset.expected_return)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Confianca</p>
                <p className="mt-1 text-2xl text-white">{asPercent(asset.confidence)}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                value={String(refreshSeconds)}
                onChange={(event) => setRefreshSeconds(Number(event.target.value))}
                className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none"
              >
                <option value="0">Sem auto refresh</option>
                {asset.chart_preferences.refresh_options_seconds.map((seconds) => (
                  <option key={seconds} value={seconds}>
                    Atualizar {seconds}s
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void refreshAsset()}
                className="button-secondary inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm"
              >
                <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
                Atualizar
              </button>
            </div>
          </div>

          <div className="mt-4 rounded-[28px] surface-soft p-3">
            <TradingViewTerminalChart
              view={chartView}
              dailyCandles={asset.price_history}
              liveCandles={liveCandles}
              projectedPath={projectedPath}
              orderPlan={asset.order_plan}
            />
          </div>
        </article>

        <aside className="space-y-4">
          <article className="rounded-[28px] surface p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-muted">Execucao</p>
                <h3 className="mt-1 font-display text-xl text-white">Plano de ordem</h3>
              </div>
              <div className={`rounded-full px-3 py-1 text-xs ${asset.order_plan.open_now ? "bg-emerald-500/12 text-emerald-200" : "bg-slate-500/12 text-slate-300"}`}>
                {asset.order_plan.open_now ? "Pode abrir" : "Aguardar"}
              </div>
            </div>
            <div className="mt-4 grid gap-3">
              <div className="rounded-[22px] surface-soft p-3">
                <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Direcao</p>
                <p className="mt-2 text-lg text-white">{asset.order_plan.trade_direction}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[22px] surface-soft p-3">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Abrir entre</p>
                  <p className="mt-2 text-sm text-white">
                    {asNumber(asset.order_plan.entry_zone_low)} - {asNumber(asset.order_plan.entry_zone_high)}
                  </p>
                </div>
                <div className="rounded-[22px] surface-soft p-3">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Stop</p>
                  <p className="mt-2 text-sm text-rose-200">{asNumber(asset.order_plan.stop_loss)}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-[22px] surface-soft p-3">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Fechar intraday</p>
                  <p className="mt-2 text-sm text-white">{asNumber(asset.order_plan.take_profit_intraday)}</p>
                </div>
                <div className="rounded-[22px] surface-soft p-3">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Fechar 1 dia</p>
                  <p className="mt-2 text-sm text-white">{asNumber(asset.order_plan.take_profit_day)}</p>
                </div>
                <div className="rounded-[22px] surface-soft p-3">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Fechar 1 mes</p>
                  <p className="mt-2 text-sm text-white">{asNumber(asset.order_plan.take_profit_month)}</p>
                </div>
              </div>
            </div>
          </article>

          <article className="rounded-[28px] surface p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-muted">Fluxo ao vivo</p>
                <h3 className="mt-1 font-display text-xl text-white">Tempo real</h3>
              </div>
              <Activity className="h-4 w-4 text-accent" />
            </div>
            {asset.realtime ? (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-[22px] surface-soft p-3">
                    <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Last</p>
                    <p className="mt-2 text-white">{asNumber(asset.realtime.last_trade_price)}</p>
                  </div>
                  <div className="rounded-[22px] surface-soft p-3">
                    <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Bid</p>
                    <p className="mt-2 text-white">{asNumber(asset.realtime.bid_price)}</p>
                  </div>
                  <div className="rounded-[22px] surface-soft p-3">
                    <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Ask</p>
                    <p className="mt-2 text-white">{asNumber(asset.realtime.ask_price)}</p>
                  </div>
                </div>
                <div className="rounded-[22px] surface-soft p-3">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Spread e update</p>
                  <p className="mt-2 text-sm text-muted">
                    Spread {asset.realtime.spread.toFixed(6)} · ultima leitura {new Date(asset.realtime.last_timestamp).toLocaleString("pt-BR")}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted">Fluxo intraday indisponivel para este ativo agora.</p>
            )}
          </article>
        </aside>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        {predictionCards.map(({ title, data, icon: Icon }) => (
          <article key={title} className="rounded-[28px] surface p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-muted">{title}</p>
                <h3 className="mt-1 font-display text-xl text-white">{data?.label ?? "Sem leitura"}</h3>
              </div>
              <Icon className="h-4 w-4 text-accent" />
            </div>
            {data ? (
              <>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-[22px] surface-soft p-3">
                    <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Preco alvo</p>
                    <p className="mt-2 text-white">{asNumber(data.predicted_price)}</p>
                  </div>
                  <div className="rounded-[22px] surface-soft p-3">
                    <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Retorno</p>
                    <p className={`mt-2 ${data.expected_return >= 0 ? "text-emerald-200" : "text-rose-200"}`}>{asPercent(data.expected_return)}</p>
                  </div>
                  <div className="rounded-[22px] surface-soft p-3">
                    <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Confianca</p>
                    <p className="mt-2 text-white">{asPercent(data.confidence)}</p>
                  </div>
                </div>
                <p className="mt-4 text-sm text-muted">{data.summary}</p>
              </>
            ) : (
              <p className="mt-4 text-sm text-muted">Sem projecao intraday neste momento.</p>
            )}
          </article>
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        <article className="rounded-[28px] surface p-4">
          <div className="flex items-center gap-2">
            <BookOpenText className="h-4 w-4 text-accent" />
            <h3 className="font-display text-xl text-white">Leitura didatica</h3>
          </div>
          <div className="mt-4 space-y-3">
            {asset.didactic_guide.map((step) => (
              <div key={step.title} className="rounded-[22px] surface-soft p-4">
                <p className="font-medium text-white">{step.title}</p>
                <p className="mt-2 text-sm text-muted">{step.body}</p>
              </div>
            ))}
          </div>
        </article>

        <article className="rounded-[28px] surface p-4">
          <div className="flex items-center gap-2">
            {asset.order_plan.trade_direction === "SHORT" ? (
              <ArrowDownRight className="h-4 w-4 text-rose-300" />
            ) : (
              <ArrowUpRight className="h-4 w-4 text-emerald-300" />
            )}
            <h3 className="font-display text-xl text-white">Checklist de execucao</h3>
          </div>
          <div className="mt-4 space-y-3">
            {asset.order_plan.reasoning.map((reason) => (
              <div key={reason} className="rounded-[22px] surface-soft px-4 py-3 text-sm text-muted">
                {reason}
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="rounded-[22px] surface-soft p-3">
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Abrir entre</p>
              <p className="mt-2 text-sm text-white">
                {new Date(asset.order_plan.open_window_start).toLocaleString("pt-BR")} - {new Date(asset.order_plan.open_window_end).toLocaleString("pt-BR")}
              </p>
            </div>
            <div className="rounded-[22px] surface-soft p-3">
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Fechar intraday ate</p>
              <p className="mt-2 text-sm text-white">{new Date(asset.order_plan.close_window_intraday).toLocaleString("pt-BR")}</p>
            </div>
            <div className="rounded-[22px] surface-soft p-3">
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Fechar 1 dia ate</p>
              <p className="mt-2 text-sm text-white">{new Date(asset.order_plan.close_window_day).toLocaleString("pt-BR")}</p>
            </div>
            <div className="rounded-[22px] surface-soft p-3">
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Fechar 1 mes ate</p>
              <p className="mt-2 text-sm text-white">{new Date(asset.order_plan.close_window_month).toLocaleString("pt-BR")}</p>
            </div>
          </div>
        </article>
      </section>

      <section className="rounded-[28px] surface p-4">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Backtest visual</p>
            <h3 className="mt-1 font-display text-2xl text-white">Walk-forward em velas</h3>
          </div>
          <div className="grid grid-cols-2 gap-3 text-right sm:grid-cols-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Retorno</p>
              <p className="mt-1 text-sm text-white">{asPercent(initialBacktest.summary.total_return)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Win rate</p>
              <p className="mt-1 text-sm text-white">{asPercent(initialBacktest.summary.win_rate)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Trades</p>
              <p className="mt-1 text-sm text-white">{initialBacktest.summary.trade_count}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Max DD</p>
              <p className="mt-1 text-sm text-rose-200">{asPercent(initialBacktest.summary.max_drawdown)}</p>
            </div>
          </div>
        </div>
        <div className="mt-4 rounded-[28px] surface-soft p-2">
          <BacktestChart backtest={initialBacktest} />
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1fr_1fr_1fr]">
        <article className="rounded-[28px] surface p-4">
          <h3 className="font-display text-xl text-white">Drivers do modelo</h3>
          <div className="mt-4 space-y-3">
            {asset.feature_importance.slice(0, 6).map((feature) => (
              <div key={`${feature.model}-${feature.feature}`} className="rounded-[22px] surface-soft px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-white">{feature.feature}</p>
                    <p className="text-[11px] uppercase tracking-[0.18em] text-muted">{feature.model}</p>
                  </div>
                  <p className="text-sm text-accent">{feature.importance.toFixed(4)}</p>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="rounded-[28px] surface p-4">
          <h3 className="font-display text-xl text-white">Contexto e sentimento</h3>
          <div className="mt-4 space-y-3">
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">
              Tendencia no X: <span className="text-accent">{asset.research.x_sentiment.trend}</span>
            </div>
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">
              Regime macro: <span className="text-accent-warm">{asset.research.macro.regime}</span>
            </div>
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">
              Keywords: {asset.research.x_sentiment.keywords.join(", ")}
            </div>
            {asset.research.x_sentiment.sample_posts.slice(0, 2).map((post, index) => (
              <div key={`${post.text}-${index}`} className="rounded-[22px] surface-soft p-3 text-sm text-muted">
                {post.text}
              </div>
            ))}
          </div>
        </article>

        <article className="rounded-[28px] surface p-4">
          <h3 className="font-display text-xl text-white">Fontes do painel</h3>
          <div className="mt-4 space-y-3">
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">Preco: {asset.data_sources.prices}</div>
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">Macro: {asset.data_sources.macro}</div>
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">X: {asset.research.x_sentiment.mode}</div>
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">
              Atualizado em {new Date(asset.generated_at).toLocaleString("pt-BR")}
            </div>
          </div>
        </article>
      </section>

      <PaperTradingPanel
        initialPortfolio={initialPortfolio}
        defaultTicket={{
          symbol: asset.symbol,
          label: asset.label,
          side: asset.order_plan.trade_direction === "SHORT" ? "SHORT" : "LONG",
          entry_price: asset.order_plan.entry_zone_high,
          stop_loss: asset.order_plan.stop_loss,
          take_profit: asset.order_plan.take_profit_intraday,
        }}
      />

      <AlertsPanel
        initialAlerts={initialAlerts}
        initialEvents={initialAlertEvents}
        symbol={asset.symbol}
        label={asset.label}
        suggestedPrice={asset.order_plan.entry_zone_high}
      />
    </div>
  );
}
