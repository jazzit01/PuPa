from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageDraw 

from config import CORS_ORIGINS, UPLOAD_DIR
from database import engine
from models import Base

from routers.auth import router as auth_router
from routers.posts import router as posts_router
from routers.users import router as users_router
from routers.chat import router as chat_router
from routers.notifications import router as notifications_router

# Create Tables
Base.metadata.create_all(bind=engine)

print("\n\n STARTING PUPA SERVER \n\n")

app = FastAPI()

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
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

app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")


# --- CONNECT ROUTERS ---
app.include_router(auth_router)
app.include_router(users_router)
app.include_router(posts_router)
app.include_router(chat_router)
app.include_router(notifications_router)

@app.get("/")
def read_root():
    return {"message": "PuPa Server is Running!"}
