from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import settings
from app.db.base import Base
from app.db.session import engine
from app.services.trading_desk import trading_desk_service


Base.metadata.create_all(bind=engine)
trading_desk_service.ensure_default_watchlist()

app = FastAPI(
    title="Rein Trading Intelligence API",
    description="Multi-asset prediction and signal intelligence platform for Rein Trading.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.api_prefix)


@app.get("/")
def root() -> dict[str, str]:
    return {
        "name": "Rein Trading Intelligence API",
        "status": "online",
        "docs": "/docs",
    }
