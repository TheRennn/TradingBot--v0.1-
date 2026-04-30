from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

import numpy as np
import ccxt
import pandas as pd
import yfinance as yf
from fastapi import HTTPException

from app.core.config import settings
from app.db.session import SessionLocal
from app.models.entities import PredictionSnapshot
from app.models.entities import WatchlistEntry
from app.services.market_universe import AssetDefinition, WATCHLIST, infer_asset_definition
from app.services.modeling import model_service
from app.services.public_market_data import public_market_data_service
from app.services.research import research_service
from app.services.technical import compute_technical_indicators, latest_technical_score


class AnalyticsService:
    def __init__(self) -> None:
        self.cache: dict[str, tuple[datetime, dict[str, Any]]] = {}

    def _resolve_asset(self, symbol: str) -> AssetDefinition | None:
        normalized = symbol.upper()
        if normalized in WATCHLIST:
            return WATCHLIST[normalized]

        with SessionLocal() as session:
            entry = session.query(WatchlistEntry).filter(WatchlistEntry.symbol == normalized, WatchlistEntry.is_active.is_(True)).first()

        if entry is None:
            return None

        return infer_asset_definition(
            symbol=entry.symbol,
            label=entry.label,
            asset_class=entry.asset_class,
            provider=entry.provider,
            description=entry.description,
        )

    def analyze_asset(
        self,
        symbol: str,
        horizon_days: int | None = None,
        include_intraday: bool = False,
        force_refresh: bool = False,
    ) -> dict[str, Any]:
        asset = self._resolve_asset(symbol)
        if asset is None:
            raise HTTPException(status_code=404, detail=f"Asset {symbol} is not configured in the watchlist.")

        horizon = horizon_days or settings.forecast_horizon_days
        cache_key = f"{symbol}:{horizon}:{include_intraday}"
        now = datetime.now(UTC)
        cache_ttl = settings.realtime_cache_ttl_seconds if include_intraday else settings.cache_ttl_seconds

        if cache_key in self.cache:
            cached_at, payload = self.cache[cache_key]
            if not force_refresh and (now - cached_at).total_seconds() <= cache_ttl:
                return payload

        history = self._fetch_market_history(asset=asset, interval="1d", lookback_points=settings.history_window)
        research = research_service.build_research_packet(symbol=asset.symbol, label=asset.label)
        market_context = public_market_data_service.build_context(asset.symbol, asset.asset_class)

        history["sentiment_score"] = research["x_sentiment"]["score"]
        history["macro_score"] = research["macro"]["score"]
        enriched = compute_technical_indicators(history)

        model_result = model_service.train_and_predict(enriched, horizon_days=horizon)
        technical_score, technical_reasons = latest_technical_score(enriched)
        last_row = enriched.iloc[-1]
        last_price = float(last_row["close"])
        atr_value = float(last_row.get("atr_14", np.nan))
        atr_value = atr_value if np.isfinite(atr_value) and atr_value > 0 else max(last_price * 0.018, 0.01)
        expected_return = float(model_result.prediction_return)
        predicted_price = float(last_price * (1 + expected_return))

        if include_intraday:
            prediction_horizons = self._build_prediction_horizons(
                enriched=enriched,
                research=research,
                include_intraday=include_intraday,
                asset=asset,
            )
            intraday_packet = prediction_horizons["minute_to_minute"]
        else:
            prediction_horizons = self._build_summary_horizons(
                last_price=last_price,
                expected_return=expected_return,
                confidence=model_result.confidence,
                primary_horizon=horizon,
            )
            intraday_packet = None
        conviction = (expected_return * 3.2) + (technical_score * 0.35) + (research["combined_score"] * 0.3)
        if intraday_packet is not None:
            conviction += intraday_packet["expected_return"] * 1.8
        signal = self._signal_from_score(conviction, model_result.confidence)
        order_plan = self._build_order_plan(
            signal=signal,
            last_price=last_price,
            atr_value=atr_value,
            one_day_prediction=prediction_horizons["one_day"],
            one_month_prediction=prediction_horizons["one_month"],
            intraday_prediction=intraday_packet,
            now=now,
        )

        rationale = [
            *technical_reasons[:3],
            f"Predicao de 1 dia aponta retorno de {prediction_horizons['one_day']['expected_return'] * 100:.2f}%",
            f"Predicao de 1 mes aponta retorno de {prediction_horizons['one_month']['expected_return'] * 100:.2f}%",
            f"Sentimento agregado em {research['x_sentiment']['trend']}",
            f"Regime macro classificado como {research['macro']['regime']}",
            f"Ensemble ativo com {len(model_result.model_scores)} modelos",
        ]

        payload = {
            "symbol": asset.symbol,
            "label": asset.label,
            "asset_class": asset.asset_class,
            "provider": asset.provider,
            "description": asset.description,
            "last_price": round(last_price, 4),
            "predicted_price": round(predicted_price, 4),
            "expected_return": round(expected_return, 4),
            "confidence": round(model_result.confidence, 4),
            "signal": signal,
            "technical_score": round(technical_score, 4),
            "sentiment_score": round(research["x_sentiment"]["score"], 4),
            "macro_score": round(research["macro"]["score"], 4),
            "conviction_score": round(conviction, 4),
            "rationale": rationale,
            "model_scores": model_result.model_scores,
            "feature_importance": model_result.feature_importance,
            "diagnostics": model_result.diagnostics,
            "research": research,
            "market_context": market_context,
            "prediction_horizons": prediction_horizons,
            "order_plan": order_plan,
            "didactic_guide": self._build_didactic_guide(signal),
            "chart_preferences": {
                "default_view": "live" if include_intraday else "day",
                "views": ["live", "day", "month"],
                "refresh_options_seconds": [15, 30, 60, 300],
            },
            "data_sources": {
                "prices": asset.provider,
                "macro": "rss_public",
                "x_sentiment": research["x_sentiment"]["source"],
                "crypto_context": market_context["sources"],
            },
            "price_history": self._serialize_price_history(enriched.tail(120)),
            "realtime": self._build_realtime_payload(
                order_plan=order_plan,
                include_intraday=include_intraday,
                intraday_projection=intraday_packet,
                market_context=market_context,
            ),
            "generated_at": now.isoformat(),
        }

        self._persist_snapshot(payload)
        self.cache[cache_key] = (now, payload)
        return payload

    def build_overview(self) -> dict[str, Any]:
        analyses = [self.analyze_asset(symbol, include_intraday=False) for symbol in list(WATCHLIST.keys())[:8]]
        bullish = [item for item in analyses if item["signal"] in {"BUY", "STRONG_BUY"}]
        bearish = [item for item in analyses if item["signal"] in {"SELL", "STRONG_SELL"}]
        avg_return = sum(item["expected_return"] for item in analyses) / len(analyses)
        avg_confidence = sum(item["confidence"] for item in analyses) / len(analyses)

        return {
            "timestamp": datetime.now(UTC).isoformat(),
            "summary": {
                "tracked_assets": len(analyses),
                "bullish_signals": len(bullish),
                "bearish_signals": len(bearish),
                "average_expected_return": round(avg_return, 4),
                "average_confidence": round(avg_confidence, 4),
            },
            "top_opportunities": sorted(analyses, key=lambda item: item["expected_return"], reverse=True)[:5],
            "highest_risk": sorted(analyses, key=lambda item: item["confidence"])[:5],
            "market_cards": analyses,
        }

    def build_market_cards(self) -> list[dict[str, Any]]:
        return [self.analyze_asset(symbol, include_intraday=False) for symbol in WATCHLIST]

    def build_signals(self, limit: int) -> dict[str, Any]:
        cards = self.build_market_cards()
        ordered = sorted(cards, key=lambda item: item["conviction_score"], reverse=True)
        return {
            "signals": ordered[:limit],
            "latest_snapshot_count": self._snapshot_count(),
        }

    def build_sentiment_board(self) -> dict[str, Any]:
        items = []
        for symbol, asset in list(WATCHLIST.items())[:6]:
            analysis = self.analyze_asset(symbol, include_intraday=False)
            items.append(
                {
                    "symbol": symbol,
                    "label": asset.label,
                    "asset_class": asset.asset_class,
                    "sentiment_score": analysis["sentiment_score"],
                    "macro_score": analysis["macro_score"],
                    "trend": analysis["research"]["x_sentiment"]["trend"],
                    "keywords": analysis["research"]["x_sentiment"]["keywords"],
                    "sample_posts": analysis["research"]["x_sentiment"]["sample_posts"][:3],
                }
            )

        macro = research_service.fetch_macro_news()
        return {
            "timestamp": datetime.now(UTC).isoformat(),
            "macro": macro,
            "assets": items,
        }

    def _fetch_market_history(self, asset: AssetDefinition, interval: str, lookback_points: int) -> pd.DataFrame:
        if asset.provider == "ccxt":
            return self._fetch_with_ccxt(asset.symbol, timeframe=interval, lookback_points=lookback_points)
        return self._fetch_with_yfinance(asset.symbol, interval=interval, lookback_points=lookback_points)

    def _fetch_with_yfinance(self, symbol: str, interval: str, lookback_points: int) -> pd.DataFrame:
        ticker = yf.Ticker(symbol)
        period_map = {
            "1m": "7d",
            "5m": "30d",
            "15m": "60d",
            "1h": "730d",
            "1d": "2y",
        }
        history = ticker.history(period=period_map.get(interval, "2y"), interval=interval, auto_adjust=False)
        if history.empty:
            raise HTTPException(status_code=502, detail=f"No market data available for {symbol}.")

        history = history.reset_index()
        history.columns = [column.lower().replace(" ", "_") for column in history.columns]
        if "date" in history.columns:
            history.rename(columns={"date": "timestamp"}, inplace=True)
        if "datetime" in history.columns:
            history.rename(columns={"datetime": "timestamp"}, inplace=True)
        if "capital_gains" in history.columns:
            history = history.drop(columns=["capital_gains"])
        return history[["timestamp", "open", "high", "low", "close", "volume"]].tail(lookback_points)

    def _fetch_with_ccxt(self, symbol: str, timeframe: str, lookback_points: int) -> pd.DataFrame:
        exchange = ccxt.binance(
            {
                "apiKey": settings.binance_api_key or "",
                "secret": settings.binance_api_secret or "",
                "enableRateLimit": True,
            }
        )
        delta_map = {
            "1m": timedelta(minutes=lookback_points),
            "5m": timedelta(minutes=lookback_points * 5),
            "15m": timedelta(minutes=lookback_points * 15),
            "1h": timedelta(hours=lookback_points),
            "1d": timedelta(days=lookback_points),
        }
        since = exchange.parse8601((datetime.now(UTC) - delta_map.get(timeframe, timedelta(days=lookback_points))).isoformat())
        candles = exchange.fetch_ohlcv(symbol, timeframe=timeframe, since=since, limit=lookback_points)
        if not candles:
            raise HTTPException(status_code=502, detail=f"No crypto data available for {symbol}.")

        frame = pd.DataFrame(candles, columns=["timestamp", "open", "high", "low", "close", "volume"])
        frame["timestamp"] = pd.to_datetime(frame["timestamp"], unit="ms", utc=True)
        return frame

    def _serialize_price_history(self, frame: pd.DataFrame) -> list[dict[str, Any]]:
        records = []
        for row in frame.itertuples():
            records.append(
                {
                    "timestamp": row.timestamp.isoformat() if hasattr(row.timestamp, "isoformat") else str(row.timestamp),
                    "open": round(float(row.open), 4),
                    "high": round(float(row.high), 4),
                    "low": round(float(row.low), 4),
                    "close": round(float(row.close), 4),
                    "volume": round(float(row.volume), 4),
                }
            )
        return records

    def _signal_from_score(self, score: float, confidence: float) -> str:
        weighted = score * (0.6 + confidence)
        if weighted >= 0.22:
            return "STRONG_BUY"
        if weighted >= 0.08:
            return "BUY"
        if weighted <= -0.22:
            return "STRONG_SELL"
        if weighted <= -0.08:
            return "SELL"
        return "HOLD"

    def _persist_snapshot(self, payload: dict[str, Any]) -> None:
        with SessionLocal() as session:
            snapshot = PredictionSnapshot(
                symbol=payload["symbol"],
                asset_class=payload["asset_class"],
                last_price=payload["last_price"],
                predicted_price=payload["predicted_price"],
                expected_return=payload["expected_return"],
                confidence=payload["confidence"],
                signal=payload["signal"],
                rationale=" | ".join(payload["rationale"]),
            )
            session.add(snapshot)
            session.commit()

    def _snapshot_count(self) -> int:
        with SessionLocal() as session:
            return session.query(PredictionSnapshot).count()

    def _build_prediction_horizons(
        self,
        enriched: pd.DataFrame,
        research: dict[str, Any],
        include_intraday: bool,
        asset: AssetDefinition,
    ) -> dict[str, Any]:
        one_day = self._build_model_projection(enriched=enriched, horizon_periods=1, label="1 Day", unit="day")
        one_month = self._build_model_projection(enriched=enriched, horizon_periods=30, label="1 Month", unit="day")
        minute_to_minute = self._build_intraday_projection(asset=asset, research=research) if include_intraday else None
        return {
            "minute_to_minute": minute_to_minute,
            "one_day": one_day,
            "one_month": one_month,
        }

    def _build_summary_horizons(
        self,
        last_price: float,
        expected_return: float,
        confidence: float,
        primary_horizon: int,
    ) -> dict[str, Any]:
        daily_scale = max(primary_horizon, 1)
        one_day_return = expected_return / daily_scale
        one_month_return = one_day_return * 22
        return {
            "minute_to_minute": None,
            "one_day": {
                "label": "1 Day",
                "unit": "day",
                "horizon_periods": 1,
                "predicted_price": round(last_price * (1 + one_day_return), 4),
                "expected_return": round(one_day_return, 4),
                "confidence": round(float(confidence) * 0.92, 4),
                "model_scores": {},
                "summary": "Fast daily estimate derived from the primary swing forecast.",
            },
            "one_month": {
                "label": "1 Month",
                "unit": "day",
                "horizon_periods": 30,
                "predicted_price": round(last_price * (1 + one_month_return), 4),
                "expected_return": round(one_month_return, 4),
                "confidence": round(float(confidence) * 0.82, 4),
                "model_scores": {},
                "summary": "Fast monthly estimate derived from the primary swing forecast.",
            },
        }

    def _build_model_projection(self, enriched: pd.DataFrame, horizon_periods: int, label: str, unit: str) -> dict[str, Any]:
        result = model_service.train_and_predict(enriched, horizon_days=horizon_periods)
        last_price = float(enriched.iloc[-1]["close"])
        predicted_price = float(last_price * (1 + result.prediction_return))
        return {
            "label": label,
            "unit": unit,
            "horizon_periods": horizon_periods,
            "predicted_price": round(predicted_price, 4),
            "expected_return": round(float(result.prediction_return), 4),
            "confidence": round(float(result.confidence), 4),
            "model_scores": result.model_scores,
            "summary": f"{label} forecast built from ensemble daily signals.",
        }

    def _build_intraday_projection(self, asset: AssetDefinition, research: dict[str, Any]) -> dict[str, Any] | None:
        try:
            minute_history = self._fetch_market_history(asset=asset, interval="1m", lookback_points=360)
        except Exception:
            return None

        minute_history["sentiment_score"] = research["x_sentiment"]["score"]
        minute_history["macro_score"] = research["macro"]["score"]
        enriched = compute_technical_indicators(minute_history)
        latest = enriched.dropna().iloc[-1]
        last_price = float(latest["close"])

        short_return = float(latest.get("return_1d", 0.0))
        return_5m = float(latest.get("return_5d", 0.0))
        trend_strength = float(latest.get("trend_strength", 0.0))
        rsi = float(latest.get("rsi_14", 50.0))
        macd = float(latest.get("macd", 0.0))
        macd_signal = float(latest.get("macd_signal", 0.0))
        vol_zscore = float(latest.get("vol_zscore", 0.0))

        rsi_component = (rsi - 50) / 500
        macd_component = (macd - macd_signal) / max(last_price, 1)
        volume_component = min(max(vol_zscore / 15, -0.0008), 0.0008)

        next_minute_return = (
            short_return * 0.24
            + return_5m * 0.26
            + trend_strength * 0.12
            + rsi_component
            + macd_component * 0.4
            + research["combined_score"] * 0.0006
            + volume_component
        )
        next_minute_return = float(min(max(next_minute_return, -0.0025), 0.0025))
        next_minute_price = float(last_price * (1 + next_minute_return))
        confidence = float(min(0.89, 0.42 + abs(next_minute_return) * 140 + min(abs(vol_zscore) * 0.03, 0.12)))

        base_timestamp = pd.to_datetime(latest["timestamp"], utc=True)
        projected_path = []
        rolling_price = last_price
        hourly_drift = next_minute_return * 0.32
        for step in range(1, 61):
            decay = np.exp(-step / 22)
            minute_return = (next_minute_return * decay) + (hourly_drift / 60)
            rolling_price = float(rolling_price * (1 + minute_return))
            projected_path.append(
                {
                    "timestamp": (base_timestamp + timedelta(minutes=step)).isoformat(),
                    "value": round(rolling_price, 4),
                }
            )

        return {
            "label": "Minute by Minute",
            "unit": "minute",
            "horizon_periods": 60,
            "predicted_price": round(next_minute_price, 4),
            "expected_return": round(next_minute_return, 4),
            "confidence": round(confidence, 4),
            "summary": "Microstructure projection for the next minute, extended into a 60-minute path with decay.",
            "path": projected_path,
            "candles": self._serialize_price_history(enriched.tail(240)),
            "last_timestamp": base_timestamp.isoformat(),
        }

    def _build_order_plan(
        self,
        signal: str,
        last_price: float,
        atr_value: float,
        one_day_prediction: dict[str, Any],
        one_month_prediction: dict[str, Any],
        intraday_prediction: dict[str, Any] | None,
        now: datetime,
    ) -> dict[str, Any]:
        entry_buffer = max(atr_value * 0.22, last_price * 0.0025)
        open_now = signal in {"BUY", "STRONG_BUY", "SELL", "STRONG_SELL"}
        trade_direction = "LONG" if "BUY" in signal else "SHORT" if "SELL" in signal else "FLAT"

        if trade_direction == "LONG":
            stop_loss = last_price - max(atr_value * 1.1, last_price * 0.012)
            entry_low = last_price - entry_buffer
            entry_high = last_price + (entry_buffer * 0.45)
        elif trade_direction == "SHORT":
            stop_loss = last_price + max(atr_value * 1.1, last_price * 0.012)
            entry_low = last_price - (entry_buffer * 0.45)
            entry_high = last_price + entry_buffer
        else:
            stop_loss = last_price - max(atr_value * 0.6, last_price * 0.006)
            entry_low = last_price - entry_buffer
            entry_high = last_price + entry_buffer

        intraday_target = intraday_prediction["path"][-1]["value"] if intraday_prediction else last_price
        return {
            "trade_direction": trade_direction,
            "open_now": open_now,
            "open_window_start": now.isoformat(),
            "open_window_end": (now + timedelta(minutes=20)).isoformat(),
            "close_window_intraday": (now + timedelta(minutes=60)).isoformat(),
            "close_window_day": (now + timedelta(days=1)).isoformat(),
            "close_window_month": (now + timedelta(days=30)).isoformat(),
            "entry_zone_low": round(float(entry_low), 4),
            "entry_zone_high": round(float(entry_high), 4),
            "stop_loss": round(float(stop_loss), 4),
            "take_profit_intraday": round(float(intraday_target), 4),
            "take_profit_day": round(float(one_day_prediction["predicted_price"]), 4),
            "take_profit_month": round(float(one_month_prediction["predicted_price"]), 4),
            "reasoning": [
                "Abra a ordem apenas se o preco entrar na faixa de entrada sugerida.",
                "Monitore o fluxo de 1 minuto para confirmar a direcao antes da execucao.",
                "Se o alvo intraday for atingido, realize parcial e carregue o restante para o alvo diario.",
                "Feche totalmente se o stop for acionado ou se a leitura de 1 minuto inverter com volume.",
            ],
        }

    def _build_didactic_guide(self, signal: str) -> list[dict[str, str]]:
        return [
            {
                "title": "1. Leia o sinal principal",
                "body": f"O sistema esta em {signal}. Isso resume a combinacao de previsao, tecnico, macro e sentimento.",
            },
            {
                "title": "2. Confira o fluxo de 1 minuto",
                "body": "A previsao minuto a minuto serve para timing de entrada e ajuste fino, nao para substituir a tese principal.",
            },
            {
                "title": "3. Use os alvos em camadas",
                "body": "Primeiro observe o alvo intraday, depois o alvo de 1 dia, e por fim a visao de 1 mes para carregamento.",
            },
            {
                "title": "4. Respeite a janela de saida",
                "body": "Feche a ordem quando o alvo ou o stop for atingido, ou quando o fluxo de 1 minuto invalidar a leitura principal.",
            },
        ]

    def _build_realtime_payload(
        self,
        order_plan: dict[str, Any],
        include_intraday: bool,
        intraday_projection: dict[str, Any] | None,
        market_context: dict[str, Any],
    ) -> dict[str, Any] | None:
        if not include_intraday or intraday_projection is None:
            return None

        orderbook = market_context.get("orderbook")
        last_trade_price = intraday_projection["candles"][-1]["close"]
        bid_price = orderbook["bid_price"] if orderbook else last_trade_price
        ask_price = orderbook["ask_price"] if orderbook else last_trade_price

        return {
            "refresh_seconds_default": 60,
            "available_refresh_seconds": [15, 30, 60, 300],
            "last_trade_price": last_trade_price,
            "bid_price": bid_price,
            "ask_price": ask_price,
            "spread": round(float(ask_price - bid_price), 6),
            "last_timestamp": intraday_projection["last_timestamp"],
            "candles": intraday_projection["candles"],
            "projected_path": intraday_projection["path"],
            "entry_zone_low": order_plan["entry_zone_low"],
            "entry_zone_high": order_plan["entry_zone_high"],
            "stop_loss": order_plan["stop_loss"],
            "take_profit_intraday": order_plan["take_profit_intraday"],
        }


analytics_service = AnalyticsService()
