"use client";

import Link from "next/link";
import { startTransition, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { type WatchlistItem, createWatchlistItem, deleteWatchlistItem, symbolToPath } from "@/lib/api";
import { asPercent, asPnLClass } from "@/lib/format";
import { SignalBadge } from "@/components/signal-badge";

export function WatchlistManager({ initialItems }: { initialItems: WatchlistItem[] }) {
  const [items, setItems] = useState(initialItems);
  const [form, setForm] = useState({ symbol: "", label: "", description: "" });
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.symbol.trim()) return;
    setIsSaving(true);
    try {
      const created = await createWatchlistItem({
        symbol: form.symbol,
        label: form.label || undefined,
        description: form.description || undefined,
      });
      setItems((current) => [
        {
          ...created,
          analysis: null,
        },
        ...current.filter((item) => item.symbol !== created.symbol),
      ]);
      setForm({ symbol: "", label: "", description: "" });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleRemove(symbol: string) {
    await deleteWatchlistItem(symbol);
    startTransition(() => {
      setItems((current) => current.filter((item) => item.symbol !== symbol));
    });
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="grid gap-3 rounded-[28px] surface p-4 xl:grid-cols-[1fr_1fr_1.4fr_auto]">
        <input
          value={form.symbol}
          onChange={(event) => setForm((current) => ({ ...current, symbol: event.target.value.toUpperCase() }))}
          placeholder="AAPL / BTC-USD / EURUSD=X"
          className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none placeholder:text-muted"
        />
        <input
          value={form.label}
          onChange={(event) => setForm((current) => ({ ...current, label: event.target.value }))}
          placeholder="Nome opcional"
          className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none placeholder:text-muted"
        />
        <input
          value={form.description}
          onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
          placeholder="Descricao curta"
          className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={isSaving}
          className="button-primary inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm"
        >
          <Plus className="h-4 w-4" />
          {isSaving ? "Salvando" : "Adicionar"}
        </button>
      </form>

      <div className="overflow-hidden rounded-[28px] surface">
        <table className="min-w-full text-sm">
          <thead className="border-b border-white/10 bg-[rgba(255,255,255,0.03)] text-left text-muted">
            <tr>
              <th className="px-4 py-3">Symbol</th>
              <th className="px-4 py-3">Classe</th>
              <th className="px-4 py-3">Retorno</th>
              <th className="px-4 py-3">Signal</th>
              <th className="px-4 py-3">Acoes</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.symbol} className="border-b border-white/6 text-slate-300">
                <td className="px-4 py-3">
                  <Link href={`/markets/${symbolToPath(item.symbol)}`} className="font-medium text-white hover:text-accent">
                    {item.label}
                  </Link>
                  <div className="text-xs text-muted">{item.symbol}</div>
                </td>
                <td className="px-4 py-3">{item.asset_class}</td>
                <td className={`px-4 py-3 ${item.analysis ? asPnLClass(item.analysis.expected_return) : "text-slate-400"}`}>
                  {item.analysis ? asPercent(item.analysis.expected_return) : "carregando"}
                </td>
                <td className="px-4 py-3">{item.analysis ? <SignalBadge signal={item.analysis.signal} /> : "-"}</td>
                <td className="px-4 py-3">
                  {!item.is_default ? (
                    <button
                      type="button"
                      onClick={() => void handleRemove(item.symbol)}
                      className="button-secondary inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remover
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500">Default</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
