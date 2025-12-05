from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers import auth, posts, users, chat
from database import engine
import models
from fastapi.staticfiles import StaticFiles

# This command creates the new 'posts' table in the database
# models.Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="PuPa API",
    description="Backend for PuPa Social Network",
    version="1.0.0"
)

# Allow the mobile app to talk to this server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 2. MOUNT THE UPLOADS FOLDER
# This lets the phone see the images at http://IP:8000/uploads/filename.jpg
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# Connect the routers (The "Limbs" of the API)
app.include_router(auth.router)
app.include_router(posts.router)  # <--- New Post Logic
app.include_router(users.router)
app.include_router(chat.router)

@app.get("/")
async def root():
    return {"message": "PuPa API is Online", "status": "active"}