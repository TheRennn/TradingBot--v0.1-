"use client";

import { useEffect, useMemo, useState } from "react";
import { Bell, BellRing } from "lucide-react";

import { evaluateAlerts } from "@/lib/api";

const STORAGE_KEY = "rein-trading-notification-permission";
const LAST_EVENT_KEY = "rein-trading-last-alert-event";

export function LocalAlertBridge() {
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return;
    }
    setPermission(Notification.permission);
    setEnabled(localStorage.getItem(STORAGE_KEY) === "enabled");
  }, []);

  useEffect(() => {
    if (!enabled || permission !== "granted") {
      return;
    }

    const poll = async () => {
      try {
        const result = await evaluateAlerts();
        const lastSeen = Number(localStorage.getItem(LAST_EVENT_KEY) ?? "0");
        const nextEvents = result.events.filter((event) => new Date(event.triggered_at).getTime() > lastSeen);
        if (nextEvents.length) {
          for (const event of nextEvents) {
            new Notification(`${event.label} • ${event.trigger_type}`, {
              body: `${event.message} | alvo ${event.target_price}`,
            });
          }
          const latestTimestamp = Math.max(...nextEvents.map((event) => new Date(event.triggered_at).getTime()));
          localStorage.setItem(LAST_EVENT_KEY, String(latestTimestamp));
        }
      } catch {
        return;
      }
    };

    void poll();
    const intervalId = window.setInterval(() => void poll(), 60000);
    return () => window.clearInterval(intervalId);
  }, [enabled, permission]);

  const label = useMemo(() => {
    if (permission === "granted" && enabled) return "Alertas locais ON";
    if (permission === "denied") return "Alertas bloqueados";
    return "Ativar alertas";
  }, [enabled, permission]);

  async function handleEnable() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return;
    }
    const nextPermission = await Notification.requestPermission();
    setPermission(nextPermission);
    if (nextPermission === "granted") {
      localStorage.setItem(STORAGE_KEY, "enabled");
      setEnabled(true);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleEnable()}
      className="button-secondary rounded-full px-3 py-2"
    >
      {enabled && permission === "granted" ? <BellRing className="h-4 w-4 text-cyan-300" /> : <Bell className="h-4 w-4" />}
      {label}
    </button>
  );
}
