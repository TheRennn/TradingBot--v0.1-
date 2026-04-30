export function asPercent(value: number) {
  return `${(value * 100).toFixed(2)}%`;
}

export function asNumber(value: number) {
  return Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

export function asCompactNumber(value: number) {
  return Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

export function asDateTime(value: string) {
  return new Date(value).toLocaleString("pt-BR");
}

export function asPnLClass(value: number) {
  if (value > 0) return "text-emerald-300";
  if (value < 0) return "text-rose-300";
  return "text-slate-200";
}

export function asSignalClass(signal: string) {
  if (signal.includes("BUY")) return "text-emerald-300";
  if (signal.includes("SELL")) return "text-rose-300";
  return "text-slate-200";
}
