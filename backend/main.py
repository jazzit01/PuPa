from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
import os
from PIL import Image, ImageDraw 

from database import engine
from models import Base

# --- EXPLICIT IMPORTS ---
try:
    from routers.auth import router as auth_router
    from routers.posts import router as posts_router
    from routers.users import router as users_router
    from routers.chat import router as chat_router
    from routers.notifications import router as notifications_router
except Exception as e:
    print(f"❌ Failed to load a Router: {e}")

# Create Tables
Base.metadata.create_all(bind=engine)

print("\n\n 🔥🔥🔥 STARTING PUPA SERVER - IMAGE FIX APPLIED 🔥🔥🔥 \n\n")

app = FastAPI()

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- [PuPa FIX] 1. GET ABSOLUTE PATH ---
# This ensures we find the folder even if you run terminal from a different location
UPLOAD_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads")

if not os.path.exists(UPLOAD_DIR):
    os.makedirs(UPLOAD_DIR)
    print(f"📁 Created Uploads Folder at: {UPLOAD_DIR}")
else:
    print(f"✅ Found Uploads Folder at: {UPLOAD_DIR}")

# --- [PuPa FIX] 2. AUTO-GENERATE DEFAULT IMAGE ---
default_img_path = os.path.join(UPLOAD_DIR, "default.jpg")
if not os.path.exists(default_img_path):
    print("🎨 Creating missing default.jpg...")
    try:
        img = Image.new('RGB', (200, 200), color='#008080') # PuPa Teal
        d = ImageDraw.Draw(img)
        d.text((80, 80), "P", fill=(255, 255, 255))
        img.save(default_img_path)
    except Exception as e:
        print(f"⚠️ Could not create default image: {e}")

# --- [PuPa FIX] 3. MOUNT WITH ABSOLUTE PATH ---
from pathlib import Path
from fastapi.staticfiles import StaticFiles

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"

app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")


# --- CONNECT ROUTERS ---
if 'auth_router' in locals(): app.include_router(auth_router)
if 'users_router' in locals(): app.include_router(users_router)
if 'posts_router' in locals(): app.include_router(posts_router)
if 'chat_router' in locals(): app.include_router(chat_router)
if 'notifications_router' in locals(): app.include_router(notifications_router)

@app.get("/")
def read_root():
    return {"message": "PuPa Server is Running! 🚀"}