import { getSentiment } from "@/lib/api";
import { asPercent } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function SentimentPage() {
  const board = await getSentiment();

  return (
    <div className="space-y-6">
      <section className="rounded-[28px] surface-strong p-6 shadow-panel">
        <p className="text-xs uppercase tracking-[0.16em] text-accent/80">Research Layer</p>
        <h2 className="mt-1 font-display text-3xl text-white">X sentiment and macro tape</h2>
        <p className="mt-2 text-sm text-muted">
          Macro regime: <span className="text-accent-warm">{board.macro.regime}</span> · Composite score{" "}
          <span className="text-accent">{asPercent(board.macro.score)}</span>
        </p>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <article className="rounded-[28px] surface p-6 shadow-panel">
          <h3 className="font-display text-2xl text-white">Asset sentiment clusters</h3>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {board.assets.map((item) => (
              <div key={item.symbol} className="rounded-[24px] surface-soft p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-white">{item.label}</p>
                    <p className="text-sm text-muted">
                      {item.symbol} · {item.asset_class}
                    </p>
                  </div>
                  <div className="text-right text-sm text-accent">{item.trend}</div>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[18px] surface-soft p-3">
                    <p className="text-xs uppercase tracking-[0.14em] text-muted">X Score</p>
                    <p className="mt-2 text-lg text-white">{asPercent(item.sentiment_score)}</p>
                  </div>
                  <div className="rounded-[18px] surface-soft p-3">
                    <p className="text-xs uppercase tracking-[0.14em] text-muted">Macro Score</p>
                    <p className="mt-2 text-lg text-white">{asPercent(item.macro_score)}</p>
                  </div>
                </div>
                <p className="mt-3 text-sm text-muted">Keywords: {item.keywords.join(", ")}</p>
              </div>
            ))}
          </div>
        </article>

        <article className="rounded-[28px] surface p-6 shadow-panel">
          <h3 className="font-display text-2xl text-white">Macro headlines</h3>
          <div className="mt-4 space-y-3">
            {board.macro.items.map((item) => (
              <a
                key={`${item.source}-${item.title}`}
                href={item.link}
                target="_blank"
                rel="noreferrer"
                className="block rounded-[20px] surface-soft px-4 py-3 transition hover:border-accent/40 hover:bg-accent-soft"
              >
                <p className="font-medium text-white">{item.title}</p>
                <p className="mt-1 text-sm text-slate-300">{item.summary}</p>
                <p className="mt-2 text-xs uppercase tracking-[0.14em] text-slate-400">
                  {item.source} · {item.published}
                </p>
              </a>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
