export function SignalBadge({ signal }: { signal: string }) {
  const tone =
    signal === "STRONG_BUY"
      ? "bg-emerald-400/20 text-emerald-200"
      : signal === "BUY"
        ? "bg-emerald-300/10 text-emerald-100"
        : signal === "STRONG_SELL"
          ? "bg-rose-400/20 text-rose-200"
          : signal === "SELL"
            ? "bg-rose-300/10 text-rose-100"
            : "bg-slate-300/10 text-slate-100";

  return <span className={`rounded-md px-2.5 py-1 text-xs font-semibold tracking-[0.14em] ${tone}`}>{signal}</span>;
}
