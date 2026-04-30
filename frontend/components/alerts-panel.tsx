"use client";

import { startTransition, useState } from "react";
import { Bell, Plus, Trash2 } from "lucide-react";

import { type AlertEvent, type AlertRule, createAlert, deleteAlert } from "@/lib/api";
import { asDateTime, asNumber } from "@/lib/format";

export function AlertsPanel({
  initialAlerts,
  initialEvents,
  symbol,
  label,
  suggestedPrice,
}: {
  initialAlerts: AlertRule[];
  initialEvents: AlertEvent[];
  symbol?: string;
  label?: string;
  suggestedPrice?: number;
}) {
  const [alerts, setAlerts] = useState(initialAlerts);
  const [events] = useState(initialEvents);
  const [form, setForm] = useState({
    symbol: symbol ?? "",
    label: label ?? "",
    direction: "LONG",
    trigger_type: "entry_zone",
    target_price: suggestedPrice ?? 0,
    note: "",
  });

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const created = await createAlert(form);
    startTransition(() => {
      setAlerts((current) => [created, ...current]);
    });
  }

  async function handleDelete(alertId: number) {
    await deleteAlert(alertId);
    startTransition(() => {
      setAlerts((current) => current.filter((item) => item.id !== alertId));
    });
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="grid gap-3 rounded-[28px] surface p-4 xl:grid-cols-6">
        <input value={form.symbol} onChange={(e) => setForm((c) => ({ ...c, symbol: e.target.value.toUpperCase() }))} placeholder="Symbol" className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none placeholder:text-muted" />
        <input value={form.label} onChange={(e) => setForm((c) => ({ ...c, label: e.target.value }))} placeholder="Label" className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none placeholder:text-muted" />
        <select value={form.direction} onChange={(e) => setForm((c) => ({ ...c, direction: e.target.value }))} className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none">
          <option value="LONG">LONG</option>
          <option value="SHORT">SHORT</option>
        </select>
        <select value={form.trigger_type} onChange={(e) => setForm((c) => ({ ...c, trigger_type: e.target.value }))} className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none">
          <option value="entry_zone">Entry zone</option>
          <option value="price_above">Price above</option>
          <option value="price_below">Price below</option>
          <option value="take_profit">Take profit</option>
          <option value="stop_loss">Stop loss</option>
        </select>
        <input value={form.target_price} onChange={(e) => setForm((c) => ({ ...c, target_price: Number(e.target.value) }))} type="number" step="0.0001" placeholder="Target price" className="rounded-xl border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-2 text-sm text-white outline-none placeholder:text-muted" />
        <button type="submit" className="button-primary inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm">
          <Plus className="h-4 w-4" />
          Criar alerta
        </button>
      </form>

      <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-[28px] surface-soft">
          <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3 text-sm text-muted">
            <Bell className="h-4 w-4 text-accent" />
            Alertas ativos
          </div>
          <div className="divide-y divide-white/6">
            {alerts.map((alert) => (
              <div key={alert.id} className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm text-white">
                    {alert.label} · {alert.trigger_type}
                  </p>
                  <p className="text-xs text-muted">
                    {alert.symbol} · alvo {asNumber(alert.target_price)}
                  </p>
                </div>
                <button type="button" onClick={() => void handleDelete(alert.id)} className="button-secondary rounded-full px-3 py-1.5 text-xs">
                  <Trash2 className="h-3.5 w-3.5" />
                  Remover
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[28px] surface-soft">
          <div className="border-b border-white/10 px-4 py-3 text-sm text-muted">Ultimos disparos</div>
          <div className="divide-y divide-white/6">
            {events.length ? (
              events.map((event) => (
                <div key={`${event.id}-${event.triggered_at}`} className="px-4 py-3">
                  <p className="text-sm text-white">{event.message}</p>
                  <p className="mt-1 text-xs text-slate-500">{asDateTime(event.triggered_at)}</p>
                </div>
              ))
            ) : (
              <div className="px-4 py-6 text-sm text-slate-500">Nenhum disparo recente.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
