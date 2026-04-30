from datetime import datetime
from typing import Any

from pydantic import BaseModel


class PricePoint(BaseModel):
    timestamp: datetime
    open: float
    high: float
    low: float
    close: float
    volume: float


class MarketSignal(BaseModel):
    symbol: str
    asset_class: str
    last_price: float
    predicted_price: float
    expected_return: float
    confidence: float
    signal: str
    rationale: list[str]
    sentiment_score: float
    macro_score: float
    technical_score: float
    model_scores: dict[str, float]
    feature_importance: list[dict[str, Any]]
    price_history: list[PricePoint]

