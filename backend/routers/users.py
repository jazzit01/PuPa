from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func, or_
from typing import List

from database import get_db
from models import User, Post
from schemas.post_schema import PostResponse
from routers.auth import get_current_user

router = APIRouter(prefix="/users", tags=["Users"])

# 1. Get My Profile (Stats + Posts)
@router.get("/me")
async def read_users_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # Calculate Stats
    post_count = db.query(Post).filter(Post.user_id == current_user.id).count()
    
    # Get My Posts (Newest first)
    my_posts = db.query(Post).filter(Post.user_id == current_user.id).order_by(Post.created_at.desc()).all()

    return {
        "id": current_user.id,
        "username": current_user.username,
        "full_name": current_user.full_name,
        "college": current_user.college_name,
        "partner_details": current_user.partner_details,
        "stats": {
            "posts": post_count,
            "followers": 0, # Future feature
            "following": 0  # Future feature
        },
        "posts": my_posts
    }

# 2. Search Users
@router.get("/search/{query}")
async def search_users(query: str, db: Session = Depends(get_db)):
    # Logic: Find users where username OR full_name matches the query
    # "ilike" means case-insensitive (Rah matches rahul, RAHUL, RaHuL)
    results = db.query(User).filter(
        or_(
            User.username.ilike(f"%{query}%"),
            User.full_name.ilike(f"%{query}%")
        )
    ).limit(20).all() # Limit to 20 to keep it fast
    
    # Clean up the data (don't send passwords!)
    return [
        {
            "id": user.id, 
            "username": user.username, 
            "full_name": user.full_name,
            "type": user.user_type
        } 
        for user in results
    ]