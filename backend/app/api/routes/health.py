from fastapi import APIRouter

from app.core.config import settings

router = APIRouter()


@router.get("")
def healthcheck() -> dict[str, str]:
    return {
        "status": "ok",
        "environment": settings.environment,
        "database": settings.database_url,
    }
