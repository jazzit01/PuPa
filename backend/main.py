from fastapi import FastAPI
from database import engine
import models
from routers import auth  # Import the new router file we just made

# Initialize the App
app = FastAPI(
    title="PuPa API",
    description="Backend for PuPa Social Network",
    version="1.0.0"
)

# Include the Routers (Connecting the limbs to the brain)
app.include_router(auth.router)

@app.get("/")
async def root():
    return {"message": "PuPa API is Online", "status": "active"}