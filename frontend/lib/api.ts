const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000/api/v1";

const SYMBOL_PATH_ESCAPED_SLASH = "__SLASH__";

export function symbolToPath(symbol: string) {
  return encodeURIComponent(symbol.replace(/\//g, SYMBOL_PATH_ESCAPED_SLASH));
}

export function pathToSymbol(pathSegment: string) {
  return decodeURIComponent(pathSegment).replace(new RegExp(SYMBOL_PATH_ESCAPED_SLASH, "g"), "/");
}

export type AssetAnalysis = {
  symbol: string;
  label: string;
  asset_class: string;
  provider: string;
  description: string;
  last_price: number;
  predicted_price: number;
  expected_return: number;
  confidence: number;
  signal: string;
  technical_score: number;
  sentiment_score: number;
  macro_score: number;
  conviction_score: number;
  rationale: string[];
  model_scores: Record<string, number>;
  feature_importance: Array<{ model: string; feature: string; importance: number }>;
  diagnostics: Record<string, unknown>;
  research: {
    macro: {
      score: number;
      regime: string;
      items: Array<{ source: string; title: string; summary: string; link: string; published: string; sentiment: number }>;
    };
    x_sentiment: {
      source: string;
      mode: string;
      score: number;
      trend: string;
      keywords: string[];
      sample_posts: Array<{ text: string; sentiment: number; created_at?: string; engagement?: number }>;
    };
    combined_score: number;
  };
  prediction_horizons: {
    minute_to_minute: null | {
      label: string;
      unit: string;
      horizon_periods: number;
      predicted_price: number;
      expected_return: number;
      confidence: number;
      summary: string;
      path: Array<{ timestamp: string; value: number }>;
      candles: Array<{ timestamp: string; open: number; high: number; low: number; close: number; volume: number }>;
      last_timestamp: string;
    };
    one_day: {
      label: string;
      unit: string;
      horizon_periods: number;
      predicted_price: number;
      expected_return: number;
      confidence: number;
      model_scores: Record<string, number>;
      summary: string;
    };
    one_month: {
      label: string;
      unit: string;
      horizon_periods: number;
      predicted_price: number;
      expected_return: number;
      confidence: number;
      model_scores: Record<string, number>;
      summary: string;
    };
  };
  order_plan: {
    trade_direction: string;
    open_now: boolean;
    open_window_start: string;
    open_window_end: string;
    close_window_intraday: string;
    close_window_day: string;
    close_window_month: string;
    entry_zone_low: number;
    entry_zone_high: number;
    stop_loss: number;
    take_profit_intraday: number;
    take_profit_day: number;
    take_profit_month: number;
    reasoning: string[];
  };
  didactic_guide: Array<{ title: string; body: string }>;
  chart_preferences: {
    default_view: string;
    views: string[];
    refresh_options_seconds: number[];
  };
  market_context: {
    mode: string;
    sources: string[];
    crypto_snapshot: null | {
      name: string;
      symbol: string;
      market_cap: number | null;
      market_cap_rank: number | null;
      total_volume: number | null;
      price_change_percentage_24h: number | null;
      price_change_percentage_7d_in_currency: number | null;
    };
    orderbook: null | {
      symbol: string;
      bid_price: number;
      bid_qty: number;
      ask_price: number;
      ask_qty: number;
      spread: number;
    };
  };
  data_sources: {
    prices: string;
    macro: string;
    x_sentiment: string;
    crypto_context: string[];
  };
  realtime: null | {
    refresh_seconds_default: number;
    available_refresh_seconds: number[];
    last_trade_price: number;
    bid_price: number;
    ask_price: number;
    spread: number;
    last_timestamp: string;
    candles: Array<{ timestamp: string; open: number; high: number; low: number; close: number; volume: number }>;
    projected_path: Array<{ timestamp: string; value: number }>;
    entry_zone_low: number;
    entry_zone_high: number;
    stop_loss: number;
    take_profit_intraday: number;
  };
  price_history: Array<{ timestamp: string; open: number; high: number; low: number; close: number; volume: number }>;
  generated_at: string;
};

export type WatchlistItem = {
  id: number;
  symbol: string;
  label: string;
  asset_class: string;
  provider: string;
  description: string;
  is_default: boolean;
  analysis: AssetAnalysis | null;
};

export type BacktestResult = {
  symbol: string;
  summary: {
    starting_capital: number;
    ending_capital: number;
    total_return: number;
    trade_count: number;
    win_rate: number;
    profit_factor: number;
    max_drawdown: number;
  };
  equity_curve: Array<{ time: string; equity: number }>;
  trades: Array<{ type: string; time: string; price: number; side: string; pnl?: number; reason?: string }>;
  candles: Array<{ timestamp: string; open: number; high: number; low: number; close: number; volume: number }>;
};

export type AlertRule = {
  id: number;
  symbol: string;
  label: string;
  direction: string;
  trigger_type: string;
  target_price: number;
  note: string;
  is_active: boolean;
  last_triggered_at: string | null;
  created_at: string;
};

export type AlertEvent = {
  id: number;
  symbol: string;
  label: string;
  message: string;
  last_price: number;
  target_price: number;
  trigger_type: string;
  direction: string;
  triggered_at: string;
};

export type PaperTrade = {
  id: number;
  symbol: string;
  label: string;
  side: string;
  quantity: number;
  entry_price: number;
  current_price: number;
  stop_loss: number;
  take_profit: number;
  status: string;
  opened_at: string;
  closed_at: string | null;
  exit_price: number | null;
  realized_pnl: number | null;
  unrealized_pnl: number | null;
  notes: string;
};

export type PaperPortfolio = {
  summary: {
    open_positions: number;
    closed_positions: number;
    open_exposure: number;
    realized_pnl: number;
    unrealized_pnl: number;
  };
  trades: PaperTrade[];
  timestamp: string;
};

async function fetcher<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${path}`);
  }
  return response.json();
}

async function mutation<T>(path: string, options: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  });
  if (!response.ok) {
    throw new Error(`Failed to mutate ${path}`);
  }
  return response.json();
}

export async function getOverview() {
  return fetcher<{
    timestamp: string;
    summary: {
      tracked_assets: number;
      bullish_signals: number;
      bearish_signals: number;
      average_expected_return: number;
      average_confidence: number;
    };
    top_opportunities: AssetAnalysis[];
    highest_risk: AssetAnalysis[];
    market_cards: AssetAnalysis[];
  }>("/analytics/overview");
}

export async function getMarkets() {
  return fetcher<AssetAnalysis[]>("/analytics/markets");
}

export async function getSignals() {
  return fetcher<{ signals: AssetAnalysis[]; latest_snapshot_count: number }>("/analytics/signals?limit=12");
}

export async function getSentiment() {
  return fetcher<{
    timestamp: string;
    macro: {
      score: number;
      regime: string;
      items: Array<{ source: string; title: string; summary: string; link: string; published: string; sentiment: number }>;
    };
    assets: Array<{
      symbol: string;
      label: string;
      asset_class: string;
      sentiment_score: number;
      macro_score: number;
      trend: string;
      keywords: string[];
      sample_posts: Array<{ text: string; sentiment: number }>;
    }>;
  }>("/analytics/sentiment");
}

export async function getAsset(symbol: string, includeIntraday = false, forceRefresh = false) {
  return fetcher<AssetAnalysis>(`/analytics/asset?symbol=${encodeURIComponent(symbol)}&include_intraday=${includeIntraday}&force_refresh=${forceRefresh}`);
}

export async function getBacktest(symbol: string) {
  return fetcher<BacktestResult>(`/trading/backtest?symbol=${encodeURIComponent(symbol)}`);
}

export async function getTradingWatchlist() {
  return fetcher<{ items: WatchlistItem[] }>("/trading/watchlist");
}

export async function createWatchlistItem(payload: {
  symbol: string;
  label?: string;
  asset_class?: string;
  provider?: string;
  description?: string;
}) {
  return mutation<WatchlistItem>("/trading/watchlist", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function deleteWatchlistItem(symbol: string) {
  return mutation<{ status: string; symbol: string }>(`/trading/watchlist?symbol=${encodeURIComponent(symbol)}`, {
    method: "DELETE",
    body: JSON.stringify({}),
  });
}

export async function getAlerts() {
  return fetcher<{ alerts: AlertRule[]; events: AlertEvent[]; timestamp: string }>("/trading/alerts");
}

export async function evaluateAlerts() {
  return fetcher<{ events: AlertEvent[]; timestamp: string }>("/trading/alerts/evaluate");
}

export async function createAlert(payload: {
  symbol: string;
  label: string;
  direction: string;
  trigger_type: string;
  target_price: number;
  note?: string;
}) {
  return mutation<AlertRule>("/trading/alerts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function deleteAlert(alertId: number) {
  return mutation<{ status: string; alert_id: number }>(`/trading/alerts/${alertId}`, {
    method: "DELETE",
    body: JSON.stringify({}),
  });
}

export async function getPaperPortfolio() {
  return fetcher<PaperPortfolio>("/trading/paper");
}

export async function openPaperTrade(payload: {
  symbol: string;
  label: string;
  side: string;
  quantity: number;
  entry_price: number;
  stop_loss: number;
  take_profit: number;
  notes?: string;
}) {
  return mutation<PaperTrade>("/trading/paper/open", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function closePaperTrade(tradeId: number, payload: { exit_price: number; notes?: string }) {
  return mutation<PaperTrade>(`/trading/paper/${tradeId}/close`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
