from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
import os

from database import engine
from models import Base

# --- EXPLICIT IMPORTS ---
try:
    from routers.auth import router as auth_router
except Exception as e:
    print(f"❌ Failed to load Auth Router: {e}")

try:
    from routers.posts import router as posts_router
except Exception as e:
    print(f"❌ Failed to load Posts Router: {e}")

try:
    from routers.users import router as users_router
except Exception as e:
    print(f"❌ Failed to load Users Router: {e}")

try:
    from routers.chat import router as chat_router
except Exception as e:
    print(f"❌ Failed to load Chat Router: {e}")

try:
    from routers.notifications import router as notifications_router
except Exception as e:
    print(f"❌ Failed to load Notifications Router: {e}")


# Create Tables
Base.metadata.create_all(bind=engine)

print("\n\n 🔥🔥🔥 STARTING PUPA SERVER - VERSION: NOTIFICATIONS ADDED 🔥🔥🔥 \n\n")

app = FastAPI()

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Uploads
if not os.path.exists("uploads"):
    os.makedirs("uploads")
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# --- CONNECT ROUTERS ---
if 'auth_router' in locals(): app.include_router(auth_router)
if 'users_router' in locals(): app.include_router(users_router)
if 'posts_router' in locals(): app.include_router(posts_router)
if 'chat_router' in locals(): app.include_router(chat_router)
if 'notifications_router' in locals(): app.include_router(notifications_router)

@app.get("/")
def read_root():
    return {"message": "PuPa Server is Running! 🚀"}