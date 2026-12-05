import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageDraw 

from config import CORS_ORIGINS, UPLOAD_DIR
from database import engine, SessionLocal
from services.ping import purge_expired
from models import Base

from routers.auth import router as auth_router
from routers.posts import router as posts_router
from routers.users import router as users_router
from routers.chat import router as chat_router, ping_router, broker as chat_broker
from routers.notifications import router as notifications_router
from routers.radar import router as radar_router
from routers.deals import router as deals_router
from routers.payments import router as payments_router
from routers.campus import router as campus_router
from routers.post_prompts import router as post_prompts_router
from services.campus_buzz import buzz_lifespan

# Schema changes are applied with Alembic before startup.

print("\n\n STARTING PUPA SERVER \n\n")

def sweep_pings():
    with SessionLocal() as db:
        purge_expired(db)


async def ping_expiry_worker():
    while True:
        await asyncio.sleep(300)
        try:
            await asyncio.to_thread(sweep_pings)
        except Exception:
            logging.getLogger(__name__).exception('Ping expiry sweep failed')


@asynccontextmanager
async def lifespan(app):
    async with chat_broker.lifespan(), buzz_lifespan():
        worker = asyncio.create_task(ping_expiry_worker())
        try:
            yield
        finally:
            worker.cancel()
            with suppress(asyncio.CancelledError):
                await worker


app = FastAPI(title="WSON API", version="0.1.0", lifespan=lifespan)
from services.body_limit import BodyLimitMiddleware
app.add_middleware(BodyLimitMiddleware)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

if not UPLOAD_DIR.exists():
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Created Uploads Folder at: {UPLOAD_DIR}")
else:
    print(f"Found Uploads Folder at: {UPLOAD_DIR}")

# --- [PuPa FIX] 2. AUTO-GENERATE DEFAULT IMAGE ---
default_img_path = UPLOAD_DIR / "default.jpg"
if not default_img_path.exists():
    print("Creating missing default.jpg...")
    try:
        img = Image.new('RGB', (200, 200), color='#008080') # PuPa Teal
        d = ImageDraw.Draw(img)
        d.text((80, 80), "P", fill=(255, 255, 255))
        img.save(str(default_img_path))
    except Exception as e:
        print(f"Could not create default image: {e}")

from routers.media import router as media_router
from routers.safety import router as safety_router
app.include_router(media_router)
app.include_router(safety_router)
from routers.community import router as community_router
app.include_router(community_router)
from routers.admin import router as admin_router
app.include_router(admin_router)


# --- CONNECT ROUTERS ---
app.include_router(auth_router)
app.include_router(users_router)
from routers.pulse import router as pulse_router
app.include_router(pulse_router)
app.include_router(posts_router)
app.include_router(post_prompts_router)
from routers.posts import get_feed
from schemas.post_schema import PostResponse
app.add_api_route("/feed", get_feed, methods=["GET"], response_model=list[PostResponse], tags=["Posts"])
app.include_router(chat_router)
app.include_router(ping_router)
from services import push  # Register transaction hooks for Expo delivery.
app.include_router(notifications_router)
app.include_router(radar_router)
app.include_router(campus_router)
app.include_router(deals_router)
app.include_router(payments_router)

@app.get("/")
def read_root():
    return {"message": "WSON Server is Running!"}


@app.get("/health/live")
def liveness():
    import os
    from config import APP_ENV
    return {"status": "ok", "environment": APP_ENV, "service_id": os.getenv("RENDER_SERVICE_ID")}


@app.get("/health/ready")
def readiness():
    from sqlalchemy import text
    from fastapi import HTTPException
    try:
        with engine.connect() as connection:
            version = connection.execute(text("SELECT version_num FROM alembic_version")).scalar()
            from alembic.config import Config
            from alembic.script import ScriptDirectory
            from config import BASE_DIR
            expected = ScriptDirectory.from_config(Config(str(BASE_DIR / "alembic.ini"))).get_current_head()
            if version != expected:
                raise ValueError("Schema revision mismatch")
    except Exception:
        raise HTTPException(503, "Database or schema is not ready")
    from config import APP_ENV
    import os
    return {"status": "ready", "environment": APP_ENV, "revision": os.getenv("RENDER_GIT_COMMIT")}


@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Frame-Options"] = "DENY"
    if request.url.path.startswith("/admin"):
        response.headers["Content-Security-Policy"] = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' blob:; media-src 'self' blob:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
    from config import APP_ENV
    if APP_ENV == "staging":
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
    response.headers["Cache-Control"] = "no-store"
    return response
