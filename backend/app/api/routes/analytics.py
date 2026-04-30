from fastapi import APIRouter, Query

from app.services.analytics import analytics_service

router = APIRouter()


@router.get("/overview")
def overview() -> dict:
    return analytics_service.build_overview()


@router.get("/markets")
def market_cards() -> list[dict]:
    return analytics_service.build_market_cards()


@router.get("/signals")
def signals(limit: int = Query(default=10, ge=1, le=50)) -> dict:
    return analytics_service.build_signals(limit=limit)


@router.get("/sentiment")
def sentiment() -> dict:
    return analytics_service.build_sentiment_board()


@router.get("/asset")
def asset_detail(
    symbol: str = Query(...),
    horizon_days: int = Query(default=5, ge=1, le=30),
    include_intraday: bool = Query(default=False),
    force_refresh: bool = Query(default=False),
) -> dict:
    return analytics_service.analyze_asset(
        symbol=symbol.upper(),
        horizon_days=horizon_days,
        include_intraday=include_intraday,
        force_refresh=force_refresh,
    )


@router.get("/asset/{symbol}")
def asset_detail_legacy(
    symbol: str,
    horizon_days: int = Query(default=5, ge=1, le=30),
    include_intraday: bool = Query(default=False),
    force_refresh: bool = Query(default=False),
) -> dict:
    return analytics_service.analyze_asset(
        symbol=symbol.upper(),
        horizon_days=horizon_days,
        include_intraday=include_intraday,
        force_refresh=force_refresh,
    )
