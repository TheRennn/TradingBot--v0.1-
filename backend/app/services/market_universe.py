from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class AssetDefinition:
    symbol: str
    label: str
    asset_class: str
    provider: str
    description: str


WATCHLIST: dict[str, AssetDefinition] = {
    "AAPL": AssetDefinition("AAPL", "Apple", "equity", "yfinance", "US large cap"),
    "MSFT": AssetDefinition("MSFT", "Microsoft", "equity", "yfinance", "US megacap software"),
    "NVDA": AssetDefinition("NVDA", "NVIDIA", "equity", "yfinance", "AI semiconductors"),
    "BTC-USD": AssetDefinition("BTC-USD", "Bitcoin", "crypto", "yfinance", "Store of value proxy"),
    "ETH-USD": AssetDefinition("ETH-USD", "Ethereum", "crypto", "yfinance", "Smart contract layer"),
    "BTC/USDT": AssetDefinition("BTC/USDT", "Bitcoin USDT", "crypto", "ccxt", "Binance spot pair"),
    "EURUSD=X": AssetDefinition("EURUSD=X", "EUR/USD", "forex", "yfinance", "Major FX pair"),
    "JPY=X": AssetDefinition("JPY=X", "USD/JPY", "forex", "yfinance", "Major FX pair"),
    "GC=F": AssetDefinition("GC=F", "Gold Futures", "commodity", "yfinance", "Precious metals"),
    "CL=F": AssetDefinition("CL=F", "WTI Crude", "commodity", "yfinance", "Energy benchmark"),
    "^GSPC": AssetDefinition("^GSPC", "S&P 500", "index", "yfinance", "US equities benchmark"),
    "^IXIC": AssetDefinition("^IXIC", "Nasdaq Composite", "index", "yfinance", "Growth benchmark"),
    "^GDAXI": AssetDefinition("^GDAXI", "DAX", "index", "yfinance", "Germany equity benchmark"),
}


def infer_asset_definition(
    symbol: str,
    label: str | None = None,
    asset_class: str | None = None,
    provider: str | None = None,
    description: str | None = None,
) -> AssetDefinition:
    normalized_symbol = symbol.upper()
    existing = WATCHLIST.get(normalized_symbol)
    if existing:
        return existing

    resolved_provider = provider or ("ccxt" if "/" in normalized_symbol else "yfinance")
    if asset_class:
        resolved_asset_class = asset_class
    elif "/" in normalized_symbol or "-USD" in normalized_symbol:
        resolved_asset_class = "crypto"
    elif "=X" in normalized_symbol:
        resolved_asset_class = "forex"
    elif "=F" in normalized_symbol:
        resolved_asset_class = "commodity"
    elif normalized_symbol.startswith("^"):
        resolved_asset_class = "index"
    else:
        resolved_asset_class = "equity"

    return AssetDefinition(
        symbol=normalized_symbol,
        label=label or normalized_symbol,
        asset_class=resolved_asset_class,
        provider=resolved_provider,
        description=description or "Custom watchlist asset",
    )
