from fastapi import APIRouter

from app.schemas.trading import AlertCreate, PaperTradeClose, PaperTradeOpen, WatchlistCreate
from app.services.trading_desk import trading_desk_service

router = APIRouter()


@router.get("/watchlist")
def watchlist() -> dict:
    return {"items": trading_desk_service.get_watchlist()}


@router.post("/watchlist")
def add_watchlist_item(payload: WatchlistCreate) -> dict:
    return trading_desk_service.add_watchlist_entry(payload)


@router.delete("/watchlist/{symbol}")
def remove_watchlist_item(symbol: str) -> dict:
    return trading_desk_service.remove_watchlist_entry(symbol.upper())


@router.get("/alerts")
def alerts() -> dict:
    return trading_desk_service.list_alerts()


@router.post("/alerts")
def create_alert(payload: AlertCreate) -> dict:
    return trading_desk_service.create_alert(payload)


@router.delete("/alerts/{alert_id}")
def remove_alert(alert_id: int) -> dict:
    return trading_desk_service.remove_alert(alert_id)


@router.get("/alerts/evaluate")
def evaluate_alerts() -> dict:
    return trading_desk_service.evaluate_alerts()


@router.get("/paper")
def paper_portfolio() -> dict:
    return trading_desk_service.paper_portfolio()


@router.post("/paper/open")
def open_paper_trade(payload: PaperTradeOpen) -> dict:
    return trading_desk_service.open_paper_trade(payload)


@router.post("/paper/{trade_id}/close")
def close_paper_trade(trade_id: int, payload: PaperTradeClose) -> dict:
    return trading_desk_service.close_paper_trade(trade_id, payload)


@router.get("/backtest/{symbol}")
def backtest(symbol: str) -> dict:
    return trading_desk_service.backtest_asset(symbol.upper())

@router.get("/backtest")
def backtest_query(symbol: str) -> dict:
    return trading_desk_service.backtest_asset(symbol.upper())
