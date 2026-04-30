from fastapi import APIRouter

from app.api.routes.analytics import router as analytics_router
from app.api.routes.health import router as health_router
from app.api.routes.trading import router as trading_router

api_router = APIRouter()
api_router.include_router(health_router, prefix="/health", tags=["health"])
api_router.include_router(analytics_router, prefix="/analytics", tags=["analytics"])
api_router.include_router(trading_router, prefix="/trading", tags=["trading"])
