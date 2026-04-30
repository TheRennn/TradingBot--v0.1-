import { TerminalDashboard } from "@/components/terminal-dashboard";
import { getAlerts, getAsset, getPaperPortfolio, getTradingWatchlist } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const watchlistResponse = await getTradingWatchlist();
  const focusSymbol = watchlistResponse.items[0]?.symbol ?? "AAPL";
  const [focus, alerts, portfolio] = await Promise.all([
    getAsset(focusSymbol, true),
    getAlerts(),
    getPaperPortfolio(),
  ]);

  return (
    <TerminalDashboard
      watchlist={watchlistResponse.items}
      initialFocus={focus}
      alerts={alerts.alerts}
      alertEvents={alerts.events}
      portfolio={portfolio}
    />
  );
}
