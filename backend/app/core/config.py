from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Rein Trading Intelligence"
    environment: str = "local"
    api_prefix: str = "/api/v1"
    database_url: str = "sqlite:///./rein_trading.db"
    cors_origins: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ]
    )

    public_data_only: bool = True
    x_bearer_token: str | None = None
    binance_api_key: str | None = None
    binance_api_secret: str | None = None

    default_quote_currency: str = "USD"
    cache_ttl_seconds: int = 900
    realtime_cache_ttl_seconds: int = 15
    history_window: int = 420
    forecast_horizon_days: int = 5


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
