import { WatchlistManager } from "@/components/watchlist-manager";
import { getTradingWatchlist } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function MarketsPage() {
  const watchlist = await getTradingWatchlist();

  return (
    <section className="space-y-4 rounded-[28px] surface p-6 shadow-panel">
      <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-accent/80">Market Coverage</p>
          <h2 className="mt-1 font-display text-3xl text-white">Cross-asset watchlist</h2>
        </div>
        <p className="max-w-md text-sm text-muted">
          Adicione e remova ativos com um painel limpo e foco total no ativo selecionado.
        </p>
      </div>
      <WatchlistManager initialItems={watchlist.items} />
    </section>
  );
}
