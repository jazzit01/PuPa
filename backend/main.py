from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware # <--- NEW IMPORT
from routers import auth
from database import engine
import models

# Create Tables
models.Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="PuPa API",
    description="Backend for PuPa Social Network",
    version="1.0.0"
)

# --- NEW SECTION: PERMISSION SLIP (CORS) ---
# This allows your mobile app/web browser to talk to the server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # "*" means "Allow Everyone" (Good for development)
    allow_credentials=True,
    allow_methods=["*"],  # Allow all types of requests (GET, POST, etc.)
    allow_headers=["*"],
)
# -------------------------------------------

app.include_router(auth.router)

@app.get("/")
async def root():
    return {"message": "PuPa API is Online", "status": "active"}