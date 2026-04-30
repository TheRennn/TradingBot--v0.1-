from pydantic import BaseModel, Field


class WatchlistCreate(BaseModel):
    symbol: str = Field(min_length=1, max_length=24)
    label: str | None = None
    asset_class: str | None = None
    provider: str | None = None
    description: str | None = None


class AlertCreate(BaseModel):
    symbol: str = Field(min_length=1, max_length=24)
    label: str
    direction: str
    trigger_type: str
    target_price: float
    note: str = ""


class PaperTradeOpen(BaseModel):
    symbol: str = Field(min_length=1, max_length=24)
    label: str
    side: str
    quantity: float = Field(gt=0)
    entry_price: float = Field(gt=0)
    stop_loss: float = Field(gt=0)
    take_profit: float = Field(gt=0)
    notes: str = ""


class PaperTradeClose(BaseModel):
    exit_price: float = Field(gt=0)
    notes: str = ""
