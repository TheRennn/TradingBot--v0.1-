from __future__ import annotations

from typing import Any

import httpx

COINGECKO_IDS = {
    "BTC-USD": "bitcoin",
    "BTC/USDT": "bitcoin",
    "ETH-USD": "ethereum",
}

BINANCE_SYMBOLS = {
    "BTC-USD": "BTCUSDT",
    "BTC/USDT": "BTCUSDT",
    "ETH-USD": "ETHUSDT",
}


class PublicMarketDataService:
    def __init__(self) -> None:
        self.http = httpx.Client(timeout=10.0, follow_redirects=True)

    def build_context(self, symbol: str, asset_class: str) -> dict[str, Any]:
        if asset_class != "crypto":
            return {
                "mode": "public_only",
                "sources": ["yfinance_public", "rss_public"],
                "crypto_snapshot": None,
                "orderbook": None,
            }

        return {
            "mode": "public_only",
            "sources": ["coingecko_public", "binance_public", "rss_public"],
            "crypto_snapshot": self._fetch_coingecko_snapshot(symbol),
            "orderbook": self._fetch_binance_orderbook(symbol),
        }

    def _fetch_coingecko_snapshot(self, symbol: str) -> dict[str, Any] | None:
        coin_id = COINGECKO_IDS.get(symbol)
        if not coin_id:
            return None

        try:
            response = self.http.get(
                "https://api.coingecko.com/api/v3/coins/markets",
                params={
                    "vs_currency": "usd",
                    "ids": coin_id,
                    "price_change_percentage": "24h,7d",
                },
            )
            response.raise_for_status()
            payload = response.json()
            if not payload:
                return None
            coin = payload[0]
            return {
                "name": coin.get("name"),
                "symbol": coin.get("symbol"),
                "market_cap": coin.get("market_cap"),
                "market_cap_rank": coin.get("market_cap_rank"),
                "total_volume": coin.get("total_volume"),
                "price_change_percentage_24h": coin.get("price_change_percentage_24h"),
                "price_change_percentage_7d_in_currency": coin.get("price_change_percentage_7d_in_currency"),
            }
        except Exception:
            return None

    def _fetch_binance_orderbook(self, symbol: str) -> dict[str, Any] | None:
        pair = BINANCE_SYMBOLS.get(symbol)
        if not pair:
            return None

        try:
            ticker_response = self.http.get(
                "https://api.binance.com/api/v3/ticker/bookTicker",
                params={"symbol": pair},
            )
            ticker_response.raise_for_status()
            ticker = ticker_response.json()

            return {
                "symbol": pair,
                "bid_price": float(ticker["bidPrice"]),
                "bid_qty": float(ticker["bidQty"]),
                "ask_price": float(ticker["askPrice"]),
                "ask_qty": float(ticker["askQty"]),
                "spread": round(float(ticker["askPrice"]) - float(ticker["bidPrice"]), 8),
            }
        except Exception:
            return None


public_market_data_service = PublicMarketDataService()
