from __future__ import annotations

import numpy as np
import pandas as pd


def compute_technical_indicators(frame: pd.DataFrame) -> pd.DataFrame:
    df = frame.copy()
    close = df["close"]
    high = df["high"]
    low = df["low"]
    volume = df["volume"].replace(0, np.nan).ffill().fillna(1.0)

    df["return_1d"] = close.pct_change()
    df["return_5d"] = close.pct_change(5)
    df["return_21d"] = close.pct_change(21)
    df["sma_10"] = close.rolling(10).mean()
    df["sma_20"] = close.rolling(20).mean()
    df["ema_12"] = close.ewm(span=12, adjust=False).mean()
    df["ema_26"] = close.ewm(span=26, adjust=False).mean()
    df["macd"] = df["ema_12"] - df["ema_26"]
    df["macd_signal"] = df["macd"].ewm(span=9, adjust=False).mean()

    delta = close.diff()
    gain = delta.clip(lower=0).rolling(14).mean()
    loss = (-delta.clip(upper=0)).rolling(14).mean()
    rs = gain / loss.replace(0, np.nan)
    df["rsi_14"] = 100 - (100 / (1 + rs))

    tr_components = pd.concat(
        [(high - low), (high - close.shift()).abs(), (low - close.shift()).abs()], axis=1
    )
    df["atr_14"] = tr_components.max(axis=1).rolling(14).mean()

    rolling_std = close.rolling(20).std()
    df["bb_mid"] = df["sma_20"]
    df["bb_upper"] = df["bb_mid"] + (2 * rolling_std)
    df["bb_lower"] = df["bb_mid"] - (2 * rolling_std)
    df["bb_width"] = (df["bb_upper"] - df["bb_lower"]) / df["bb_mid"].replace(0, np.nan)

    df["stoch_k"] = ((close - low.rolling(14).min()) / (high.rolling(14).max() - low.rolling(14).min())) * 100
    df["stoch_d"] = df["stoch_k"].rolling(3).mean()
    df["vol_zscore"] = (volume - volume.rolling(20).mean()) / volume.rolling(20).std()

    df["trend_strength"] = (df["sma_10"] - df["sma_20"]) / df["sma_20"].replace(0, np.nan)
    df["momentum_score"] = (
        df["return_5d"].fillna(0) * 0.4
        + df["return_21d"].fillna(0) * 0.3
        + ((df["rsi_14"].fillna(50) - 50) / 50) * 0.3
    )

    return df.replace([np.inf, -np.inf], np.nan)


def latest_technical_score(df: pd.DataFrame) -> tuple[float, list[str]]:
    row = df.iloc[-1]
    signals: list[str] = []
    score = 0.0

    if row["rsi_14"] < 35:
        score += 0.2
        signals.append("RSI em zona de sobrevenda")
    elif row["rsi_14"] > 68:
        score -= 0.2
        signals.append("RSI em zona de sobrecompra")

    if row["macd"] > row["macd_signal"]:
        score += 0.2
        signals.append("MACD acima da linha de sinal")
    else:
        score -= 0.15
        signals.append("MACD abaixo da linha de sinal")

    if row["close"] > row["sma_20"]:
        score += 0.15
        signals.append("Preco acima da media de 20 periodos")
    else:
        score -= 0.1
        signals.append("Preco abaixo da media de 20 periodos")

    if row["trend_strength"] > 0:
        score += min(float(row["trend_strength"]) * 4, 0.25)
        signals.append("Tendencia de curto prazo positiva")
    else:
        score += max(float(row["trend_strength"]) * 4, -0.25)
        signals.append("Tendencia de curto prazo enfraquecida")

    return max(min(score, 1.0), -1.0), signals
