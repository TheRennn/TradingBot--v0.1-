"use client";

import { startTransition, useMemo, useState } from "react";
import { BookOpenCheck, PlusCircle, XCircle } from "lucide-react";

import { closePaperTrade, openPaperTrade, type PaperPortfolio } from "@/lib/api";
import { asDateTime, asNumber, asPnLClass } from "@/lib/format";

export function PaperTradingPanel({
  initialPortfolio,
  defaultTicket,
}: {
  initialPortfolio: PaperPortfolio;
  defaultTicket?: {
    symbol: string;
    label: string;
    side: string;
    entry_price: number;
    stop_loss: number;
    take_profit: number;
  };
}) {
  const [portfolio, setPortfolio] = useState(initialPortfolio);
  const [form, setForm] = useState({
    symbol: defaultTicket?.symbol ?? "",
    label: defaultTicket?.label ?? "",
    side: defaultTicket?.side ?? "LONG",
    quantity: 1,
    entry_price: defaultTicket?.entry_price ?? 0,
    stop_loss: defaultTicket?.stop_loss ?? 0,
    take_profit: defaultTicket?.take_profit ?? 0,
    notes: "",
  });

  const openTrades = useMemo(() => portfolio.trades.filter((trade) => trade.status === "OPEN"), [portfolio.trades]);

  async function handleOpen(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trade = await openPaperTrade(form);
    startTransition(() => {
      setPortfolio((current) => ({
        ...current,
        summary: {
          ...current.summary,
          open_positions: current.summary.open_positions + 1,
          open_exposure: current.summary.open_exposure + trade.entry_price * trade.quantity,
        },
        trades: [trade, ...current.trades],
      }));
    });
  }

  async function handleClose(tradeId: number, exitPrice: number) {
    const trade = await closePaperTrade(tradeId, { exit_price: exitPrice });
    startTransition(() => {
      setPortfolio((current) => ({
        ...current,
        trades: current.trades.map((item) => (item.id === trade.id ? trade : item)),
      }));
    });
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleOpen} className="grid gap-3 rounded-[28px] surface p-4 xl:grid-cols-7">
        <input value={form.symbol} onChange={(e) => setForm((c) => ({ ...c, symbol: e.target.value.toUpperCase() }))} placeholder="Symbol" className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none placeholder:text-muted" />
        <select value={form.side} onChange={(e) => setForm((c) => ({ ...c, side: e.target.value }))} className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none">
          <option value="LONG">LONG</option>
          <option value="SHORT">SHORT</option>
        </select>
        <input value={form.quantity} onChange={(e) => setForm((c) => ({ ...c, quantity: Number(e.target.value) }))} type="number" step="0.01" placeholder="Quantidade" className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none" />
        <input value={form.entry_price} onChange={(e) => setForm((c) => ({ ...c, entry_price: Number(e.target.value) }))} type="number" step="0.0001" placeholder="Entry" className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none" />
        <input value={form.stop_loss} onChange={(e) => setForm((c) => ({ ...c, stop_loss: Number(e.target.value) }))} type="number" step="0.0001" placeholder="Stop" className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none" />
        <input value={form.take_profit} onChange={(e) => setForm((c) => ({ ...c, take_profit: Number(e.target.value) }))} type="number" step="0.0001" placeholder="Take profit" className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none" />
        <button type="submit" className="button-primary inline-flex items-center justify-center gap-2 rounded-full px-3 py-2 text-sm">
          <PlusCircle className="h-4 w-4" />
          Abrir paper
        </button>
      </form>

      <div className="grid gap-4 xl:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-[28px] surface p-4">
          <div className="flex items-center gap-2 text-sm text-muted">
            <BookOpenCheck className="h-4 w-4 text-accent" />
            Resumo da carteira
          </div>
          <div className="mt-4 grid gap-3">
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">Posicoes abertas: {portfolio.summary.open_positions}</div>
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">Posicoes fechadas: {portfolio.summary.closed_positions}</div>
            <div className="rounded-[22px] surface-soft p-3 text-sm text-muted">Exposicao: {asNumber(portfolio.summary.open_exposure)}</div>
            <div className={`rounded-[22px] surface-soft p-3 text-sm ${asPnLClass(portfolio.summary.realized_pnl)}`}>PnL realizado: {asNumber(portfolio.summary.realized_pnl)}</div>
            <div className={`rounded-[22px] surface-soft p-3 text-sm ${asPnLClass(portfolio.summary.unrealized_pnl)}`}>PnL aberto: {asNumber(portfolio.summary.unrealized_pnl)}</div>
          </div>
        </div>

        <div className="overflow-hidden rounded-[28px] surface">
          <div className="border-b border-white/10 px-4 py-3 text-sm text-muted">Historico de operacoes</div>
          <div className="divide-y divide-white/6">
            {portfolio.trades.map((trade) => (
              <div key={trade.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="text-sm text-white">
                    {trade.label} · {trade.side} · {trade.status}
                  </p>
                  <p className="text-xs text-slate-500">
                    Entry {asNumber(trade.entry_price)} · Qty {trade.quantity} · {asDateTime(trade.opened_at)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className={`text-sm ${asPnLClass(trade.status === "OPEN" ? trade.unrealized_pnl ?? 0 : trade.realized_pnl ?? 0)}`}>
                    {trade.status === "OPEN" ? asNumber(trade.unrealized_pnl ?? 0) : asNumber(trade.realized_pnl ?? 0)}
                  </div>
                  {trade.status === "OPEN" ? (
                    <button type="button" onClick={() => void handleClose(trade.id, trade.current_price)} className="button-secondary inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs">
                      <XCircle className="h-3.5 w-3.5" />
                      Fechar
                    </button>
                  ) : (
                    <span className="text-xs text-muted">{trade.closed_at ? asDateTime(trade.closed_at) : ""}</span>
                  )}
                </div>
              </div>
            ))}
            {!portfolio.trades.length && <div className="px-4 py-6 text-sm text-slate-500">Nenhuma operacao paper ainda.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
