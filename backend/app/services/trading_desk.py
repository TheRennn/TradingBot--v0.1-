from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

import pandas as pd

from app.db.session import SessionLocal
from app.models.entities import AlertRule, PaperTrade, WatchlistEntry
from app.schemas.trading import AlertCreate, PaperTradeClose, PaperTradeOpen, WatchlistCreate
from app.services.analytics import analytics_service
from app.services.market_universe import AssetDefinition, WATCHLIST, infer_asset_definition


class TradingDeskService:
    def ensure_default_watchlist(self) -> None:
        with SessionLocal() as session:
            for asset in WATCHLIST.values():
                existing = session.query(WatchlistEntry).filter(WatchlistEntry.symbol == asset.symbol).first()
                if existing is None:
                    session.add(
                        WatchlistEntry(
                            symbol=asset.symbol,
                            label=asset.label,
                            asset_class=asset.asset_class,
                            provider=asset.provider,
                            description=asset.description,
                            is_default=True,
                            is_active=True,
                        )
                    )
                    continue

                existing.label = asset.label
                existing.asset_class = asset.asset_class
                existing.provider = asset.provider
                existing.description = asset.description
                existing.is_default = True
            session.commit()

    def get_watchlist(self) -> list[dict[str, Any]]:
        self.ensure_default_watchlist()
        with SessionLocal() as session:
            entries = (
                session.query(WatchlistEntry)
                .filter(WatchlistEntry.is_active.is_(True))
                .order_by(WatchlistEntry.is_default.desc(), WatchlistEntry.symbol.asc())
                .all()
            )

        results = []
        for entry in entries:
            try:
                analysis = analytics_service.analyze_asset(entry.symbol, include_intraday=False)
            except Exception:
                analysis = None
            results.append(
                {
                    "id": entry.id,
                    "symbol": entry.symbol,
                    "label": entry.label,
                    "asset_class": entry.asset_class,
                    "provider": entry.provider,
                    "description": entry.description,
                    "is_default": entry.is_default,
                    "analysis": analysis,
                }
            )
        return results

    def add_watchlist_entry(self, payload: WatchlistCreate) -> dict[str, Any]:
        definition = self._build_asset_definition(payload)
        with SessionLocal() as session:
            existing = session.query(WatchlistEntry).filter(WatchlistEntry.symbol == definition.symbol).first()
            if existing:
                existing.label = definition.label
                existing.asset_class = definition.asset_class
                existing.provider = definition.provider
                existing.description = definition.description
                existing.is_active = True
                session.commit()
                session.refresh(existing)
                return self._serialize_watchlist_entry(existing)

            entry = WatchlistEntry(
                symbol=definition.symbol,
                label=definition.label,
                asset_class=definition.asset_class,
                provider=definition.provider,
                description=definition.description,
                is_default=False,
                is_active=True,
            )
            session.add(entry)
            session.commit()
            session.refresh(entry)
            return self._serialize_watchlist_entry(entry)

    def remove_watchlist_entry(self, symbol: str) -> dict[str, str]:
        with SessionLocal() as session:
            entry = session.query(WatchlistEntry).filter(WatchlistEntry.symbol == symbol).first()
            if entry is not None:
                entry.is_active = False
                session.commit()
        return {"status": "removed", "symbol": symbol}

    def create_alert(self, payload: AlertCreate) -> dict[str, Any]:
        with SessionLocal() as session:
            rule = AlertRule(
                symbol=payload.symbol.upper(),
                label=payload.label,
                direction=payload.direction.upper(),
                trigger_type=payload.trigger_type.lower(),
                target_price=payload.target_price,
                note=payload.note,
                is_active=True,
            )
            session.add(rule)
            session.commit()
            session.refresh(rule)
            return self._serialize_alert(rule)

    def list_alerts(self) -> dict[str, Any]:
        self.ensure_default_watchlist()
        with SessionLocal() as session:
            alerts = session.query(AlertRule).order_by(AlertRule.created_at.desc()).all()

        items = [self._serialize_alert(alert) for alert in alerts]
        evaluations = self.evaluate_alerts()
        return {"alerts": items, "events": evaluations["events"], "timestamp": datetime.now(UTC).isoformat()}

    def remove_alert(self, alert_id: int) -> dict[str, Any]:
        with SessionLocal() as session:
            alert = session.query(AlertRule).filter(AlertRule.id == alert_id).first()
            if alert is not None:
                alert.is_active = False
                session.commit()
        return {"status": "removed", "alert_id": alert_id}

    def evaluate_alerts(self) -> dict[str, Any]:
        events: list[dict[str, Any]] = []
        now = datetime.now(UTC)
        with SessionLocal() as session:
            alerts = session.query(AlertRule).filter(AlertRule.is_active.is_(True)).all()
            for alert in alerts:
                try:
                    analysis = analytics_service.analyze_asset(alert.symbol, include_intraday=True)
                except Exception:
                    continue

                last_price = analysis["realtime"]["last_trade_price"] if analysis.get("realtime") else analysis["last_price"]
                should_trigger = self._should_trigger(alert=alert, last_price=last_price, analysis=analysis)
                cooldown_ok = alert.last_triggered_at is None or (now - alert.last_triggered_at) >= timedelta(minutes=5)
                if should_trigger and cooldown_ok:
                    alert.last_triggered_at = now
                    session.add(alert)
                    events.append(
                        {
                            "id": alert.id,
                            "symbol": alert.symbol,
                            "label": alert.label,
                            "message": f"{alert.label} ativou alerta de {alert.trigger_type} em {last_price:.2f}",
                            "last_price": round(float(last_price), 4),
                            "target_price": alert.target_price,
                            "trigger_type": alert.trigger_type,
                            "direction": alert.direction,
                            "triggered_at": now.isoformat(),
                        }
                    )
            session.commit()
        return {"events": events, "timestamp": now.isoformat()}

    def open_paper_trade(self, payload: PaperTradeOpen) -> dict[str, Any]:
        with SessionLocal() as session:
            trade = PaperTrade(
                symbol=payload.symbol.upper(),
                label=payload.label,
                side=payload.side.upper(),
                quantity=payload.quantity,
                entry_price=payload.entry_price,
                current_price=payload.entry_price,
                stop_loss=payload.stop_loss,
                take_profit=payload.take_profit,
                status="OPEN",
                notes=payload.notes,
                unrealized_pnl=0.0,
            )
            session.add(trade)
            session.commit()
            session.refresh(trade)
            return self._serialize_trade(trade)

    def close_paper_trade(self, trade_id: int, payload: PaperTradeClose) -> dict[str, Any]:
        with SessionLocal() as session:
            trade = session.query(PaperTrade).filter(PaperTrade.id == trade_id).first()
            if trade is None:
                return {"status": "not_found", "trade_id": trade_id}

            trade.status = "CLOSED"
            trade.exit_price = payload.exit_price
            trade.current_price = payload.exit_price
            trade.closed_at = datetime.now(UTC)
            trade.notes = payload.notes or trade.notes
            multiplier = 1 if trade.side == "LONG" else -1
            trade.realized_pnl = round((payload.exit_price - trade.entry_price) * trade.quantity * multiplier, 4)
            trade.unrealized_pnl = 0.0
            session.commit()
            session.refresh(trade)
            return self._serialize_trade(trade)

    def paper_portfolio(self) -> dict[str, Any]:
        with SessionLocal() as session:
            trades = session.query(PaperTrade).order_by(PaperTrade.opened_at.desc()).all()

        serialized = []
        open_exposure = 0.0
        realized = 0.0
        unrealized = 0.0

        for trade in trades:
            current_price = trade.current_price
            if trade.status == "OPEN":
                try:
                    analysis = analytics_service.analyze_asset(trade.symbol, include_intraday=True)
                    current_price = analysis["realtime"]["last_trade_price"] if analysis.get("realtime") else analysis["last_price"]
                except Exception:
                    current_price = trade.current_price

                multiplier = 1 if trade.side == "LONG" else -1
                trade.unrealized_pnl = round((current_price - trade.entry_price) * trade.quantity * multiplier, 4)
                trade.current_price = current_price
                open_exposure += trade.entry_price * trade.quantity
                unrealized += trade.unrealized_pnl or 0.0
            else:
                realized += trade.realized_pnl or 0.0

            serialized.append(self._serialize_trade(trade))

        with SessionLocal() as session:
            for trade_payload in serialized:
                if trade_payload["status"] == "OPEN":
                    db_trade = session.query(PaperTrade).filter(PaperTrade.id == trade_payload["id"]).first()
                    if db_trade is not None:
                        db_trade.current_price = trade_payload["current_price"]
                        db_trade.unrealized_pnl = trade_payload["unrealized_pnl"]
            session.commit()

        return {
            "summary": {
                "open_positions": sum(1 for trade in serialized if trade["status"] == "OPEN"),
                "closed_positions": sum(1 for trade in serialized if trade["status"] == "CLOSED"),
                "open_exposure": round(open_exposure, 4),
                "realized_pnl": round(realized, 4),
                "unrealized_pnl": round(unrealized, 4),
            },
            "trades": serialized,
            "timestamp": datetime.now(UTC).isoformat(),
        }

    def backtest_asset(self, symbol: str) -> dict[str, Any]:
        analysis = analytics_service.analyze_asset(symbol=symbol, include_intraday=False)
        asset = WATCHLIST.get(symbol) or self._build_asset_definition(WatchlistCreate(symbol=symbol))
        history = analytics_service._fetch_market_history(asset=asset, interval="1d", lookback_points=260)
        history = history.copy().reset_index(drop=True)
        history["sma_fast"] = history["close"].rolling(10).mean()
        history["sma_slow"] = history["close"].rolling(21).mean()
        history["momentum_5"] = history["close"].pct_change(5)
        history["atr"] = (
            pd.concat(
                [
                    history["high"] - history["low"],
                    (history["high"] - history["close"].shift()).abs(),
                    (history["low"] - history["close"].shift()).abs(),
                ],
                axis=1,
            )
            .max(axis=1)
            .rolling(14)
            .mean()
        )

        trades: list[dict[str, Any]] = []
        equity_curve = []
        capital = 10000.0
        peak = capital
        max_drawdown = 0.0
        open_trade: dict[str, Any] | None = None

        for idx in range(25, len(history) - 5):
            row = history.iloc[idx]
            close_price = float(row["close"])
            sma_fast = float(row["sma_fast"])
            sma_slow = float(row["sma_slow"])
            momentum = float(row["momentum_5"])
            atr = float(row["atr"]) if row["atr"] == row["atr"] else close_price * 0.015
            next_close = float(history.iloc[idx + 1]["close"])
            stop_loss = close_price - (atr * 1.2)
            take_profit = close_price + (atr * 2.2)

            if open_trade is None and sma_fast > sma_slow and momentum > 0.007:
                open_trade = {
                    "entry_time": row["timestamp"].isoformat(),
                    "entry_price": round(close_price, 4),
                    "entry_index": idx,
                    "side": "LONG",
                    "stop_loss": round(stop_loss, 4),
                    "take_profit": round(take_profit, 4),
                }
                trades.append(
                    {
                        "type": "entry",
                        "time": row["timestamp"].isoformat(),
                        "price": round(close_price, 4),
                        "side": "LONG",
                    }
                )
            elif open_trade is not None:
                exit_price = next_close
                timed_out = idx - open_trade["entry_index"] >= 7
                stop_hit = next_close <= open_trade["stop_loss"]
                target_hit = next_close >= open_trade["take_profit"]
                signal_flip = next_close < sma_slow or momentum < -0.01

                if not (timed_out or stop_hit or target_hit or signal_flip):
                    peak = max(peak, capital)
                    drawdown = (capital - peak) / peak
                    max_drawdown = min(max_drawdown, drawdown)
                    equity_curve.append({"time": row["timestamp"].isoformat(), "equity": round(capital, 4)})
                    continue

                pnl = ((exit_price - open_trade["entry_price"]) / open_trade["entry_price"]) * capital * 0.12
                capital += pnl
                trades.append(
                    {
                        "type": "exit",
                        "time": history.iloc[idx + 1]["timestamp"].isoformat(),
                        "price": round(exit_price, 4),
                        "side": "LONG",
                        "pnl": round(pnl, 4),
                        "reason": "take_profit" if target_hit else "stop_loss" if stop_hit else "time_or_flip",
                    }
                )
                open_trade = None

            peak = max(peak, capital)
            drawdown = (capital - peak) / peak
            max_drawdown = min(max_drawdown, drawdown)
            equity_curve.append({"time": row["timestamp"].isoformat(), "equity": round(capital, 4)})

        closed_trades = [trade for trade in trades if trade["type"] == "exit"]
        wins = [trade for trade in closed_trades if trade.get("pnl", 0) > 0]
        losses = [trade for trade in closed_trades if trade.get("pnl", 0) <= 0]
        total_return = (capital / 10000.0) - 1

        return {
            "symbol": symbol,
            "summary": {
                "starting_capital": 10000.0,
                "ending_capital": round(capital, 4),
                "total_return": round(total_return, 4),
                "trade_count": len(closed_trades),
                "win_rate": round((len(wins) / len(closed_trades)), 4) if closed_trades else 0.0,
                "profit_factor": round(
                    (sum(trade["pnl"] for trade in wins) / abs(sum(trade["pnl"] for trade in losses))) if losses else sum(trade["pnl"] for trade in wins),
                    4,
                )
                if closed_trades
                else 0.0,
                "max_drawdown": round(max_drawdown, 4),
            },
            "equity_curve": equity_curve,
            "trades": trades,
            "candles": [
                {
                    "timestamp": row.timestamp.isoformat() if hasattr(row.timestamp, "isoformat") else str(row.timestamp),
                    "open": round(float(row.open), 4),
                    "high": round(float(row.high), 4),
                    "low": round(float(row.low), 4),
                    "close": round(float(row.close), 4),
                    "volume": round(float(row.volume), 4),
                }
                for row in history.tail(220).itertuples()
            ],
        }

    def _build_asset_definition(self, payload: WatchlistCreate) -> AssetDefinition:
        return infer_asset_definition(
            symbol=payload.symbol,
            label=payload.label,
            asset_class=payload.asset_class,
            provider=payload.provider,
            description=payload.description,
        )

    def _serialize_watchlist_entry(self, entry: WatchlistEntry) -> dict[str, Any]:
        return {
            "id": entry.id,
            "symbol": entry.symbol,
            "label": entry.label,
            "asset_class": entry.asset_class,
            "provider": entry.provider,
            "description": entry.description,
            "is_default": entry.is_default,
            "is_active": entry.is_active,
            "created_at": entry.created_at.isoformat(),
        }

    def _serialize_alert(self, alert: AlertRule) -> dict[str, Any]:
        return {
            "id": alert.id,
            "symbol": alert.symbol,
            "label": alert.label,
            "direction": alert.direction,
            "trigger_type": alert.trigger_type,
            "target_price": alert.target_price,
            "note": alert.note,
            "is_active": alert.is_active,
            "last_triggered_at": alert.last_triggered_at.isoformat() if alert.last_triggered_at else None,
            "created_at": alert.created_at.isoformat(),
        }

    def _serialize_trade(self, trade: PaperTrade) -> dict[str, Any]:
        return {
            "id": trade.id,
            "symbol": trade.symbol,
            "label": trade.label,
            "side": trade.side,
            "quantity": trade.quantity,
            "entry_price": trade.entry_price,
            "current_price": trade.current_price,
            "stop_loss": trade.stop_loss,
            "take_profit": trade.take_profit,
            "status": trade.status,
            "opened_at": trade.opened_at.isoformat(),
            "closed_at": trade.closed_at.isoformat() if trade.closed_at else None,
            "exit_price": trade.exit_price,
            "realized_pnl": trade.realized_pnl,
            "unrealized_pnl": trade.unrealized_pnl,
            "notes": trade.notes,
        }

    def _should_trigger(self, alert: AlertRule, last_price: float, analysis: dict[str, Any]) -> bool:
        trigger_type = alert.trigger_type
        if trigger_type == "price_above":
            return last_price >= alert.target_price
        if trigger_type == "price_below":
            return last_price <= alert.target_price
        if trigger_type == "entry_zone":
            return analysis["order_plan"]["entry_zone_low"] <= last_price <= analysis["order_plan"]["entry_zone_high"]
        if trigger_type == "take_profit":
            return last_price >= analysis["order_plan"]["take_profit_intraday"] if alert.direction == "LONG" else last_price <= analysis["order_plan"]["take_profit_intraday"]
        if trigger_type == "stop_loss":
            return last_price <= analysis["order_plan"]["stop_loss"] if alert.direction == "LONG" else last_price >= analysis["order_plan"]["stop_loss"]
        return False


trading_desk_service = TradingDeskService()
