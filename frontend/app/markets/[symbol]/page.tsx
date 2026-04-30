import { notFound } from "next/navigation";

import { AssetWorkstation } from "@/components/asset-workstation";
import { getAlerts, getAsset, getBacktest, getPaperPortfolio, pathToSymbol } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function MarketDetailPage({ params }: { params: { symbol: string } }) {
  const rawSymbol = params.symbol;
  const symbol = pathToSymbol(rawSymbol);

  try {
    const [asset, backtest, alerts, portfolio] = await Promise.all([
      getAsset(symbol, true),
      getBacktest(symbol),
      getAlerts(),
      getPaperPortfolio(),
    ]);
    return (
      <AssetWorkstation
        initialAsset={asset}
        initialBacktest={backtest}
        initialAlerts={alerts.alerts}
        initialAlertEvents={alerts.events}
        initialPortfolio={portfolio}
      />
    );
  } catch {
    notFound();
  }
}
