from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session, joinedload
from typing import List

from database import get_db
from models import Post, User
from schemas.post_schema import PostCreate, PostResponse
from routers.auth import get_current_user 

router = APIRouter(prefix="/posts", tags=["Posts"])

# 1. Create a Post
@router.post("/", response_model=PostResponse)
async def create_post(
    post: PostCreate, 
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user) 
):
    new_post = Post(
        content=post.content,
        image_url=post.image_url,
        location_lat=post.latitude,
        location_long=post.longitude,
        location_name=post.location_name,
        user_id=current_user.id
    )
    db.add(new_post)
    db.commit()
    db.refresh(new_post)
    return new_post

# 2. Get Feed
@router.get("/feed", response_model=List[PostResponse])
async def get_feed(db: Session = Depends(get_db)):
    # We use options(joinedload(Post.owner)) to force the DB to grab User info too
    posts = db.query(Post).options(joinedload(Post.owner)).order_by(Post.created_at.desc()).all()
    return posts