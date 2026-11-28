"""WSON API application factory.

Schema changes are applied with Alembic before startup; this module never mutates the schema.
"""
import logging
import os

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageDraw
from sqlalchemy import text

from config import APP_ENV, BASE_DIR, CORS_ORIGINS, LOG_LEVEL, UPLOAD_DIR
from database import engine
from routers.admin import router as admin_router
from routers.auth import router as auth_router
from routers.chat import router as chat_router
from routers.community import router as community_router
from routers.media import router as media_router
from routers.notifications import router as notifications_router
from routers.posts import router as posts_router
from routers.safety import router as safety_router
from routers.users import router as users_router
from services.body_limit import BodyLimitMiddleware

logging.basicConfig(level=LOG_LEVEL, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("wson")

ADMIN_CSP = (
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; "
    "img-src 'self' blob:; media-src 'self' blob:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
)


def ensure_upload_dir():
    """Create the local media directory and the shared default avatar if they are missing."""
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    default_img_path = UPLOAD_DIR / "default.jpg"
    if default_img_path.exists():
        return
    try:
        img = Image.new("RGB", (200, 200), color="#008080")  # Original WSON teal
        ImageDraw.Draw(img).text((80, 80), "W", fill=(255, 255, 255))
        img.save(str(default_img_path))
    except OSError:
        logger.warning("Could not create the default avatar image")


def create_app() -> FastAPI:
    application = FastAPI(title="WSON API", version="0.1.0")
    application.add_middleware(BodyLimitMiddleware)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=CORS_ORIGINS,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    for router in (media_router, safety_router, community_router, admin_router, auth_router,
                   users_router, posts_router, chat_router, notifications_router):
        application.include_router(router)

    @application.middleware("http")
    async def security_headers(request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Frame-Options"] = "DENY"
        if request.url.path.startswith("/admin"):
            response.headers["Content-Security-Policy"] = ADMIN_CSP
        if APP_ENV == "staging":
            response.headers["Strict-Transport-Security"] = "max-age=31536000"
        response.headers["Cache-Control"] = "no-store"
        return response

    @application.get("/")
    def read_root():
        return {"message": "WSON Server is Running!"}

    @application.get("/health/live")
    def liveness():
        return {"status": "ok", "environment": APP_ENV, "service_id": os.getenv("RENDER_SERVICE_ID")}

    @application.get("/health/ready")
    def readiness():
        from alembic.config import Config
        from alembic.script import ScriptDirectory
        try:
            with engine.connect() as connection:
                version = connection.execute(text("SELECT version_num FROM alembic_version")).scalar()
            expected = ScriptDirectory.from_config(Config(str(BASE_DIR / "alembic.ini"))).get_current_head()
            if version != expected:
                raise ValueError("Schema revision mismatch")
        except Exception:
            raise HTTPException(503, "Database or schema is not ready")
        return {"status": "ready", "environment": APP_ENV, "revision": os.getenv("RENDER_GIT_COMMIT")}

    return application


ensure_upload_dir()
logger.info("Starting WSON API (environment=%s)", APP_ENV)
app = create_app()
