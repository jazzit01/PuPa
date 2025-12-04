from fastapi import APIRouter, HTTPException, Depends, UploadFile, File
from sqlalchemy.orm import Session, joinedload
from typing import List
import shutil
import os
import uuid

from database import get_db
from models import Post, User, Like, Comment
from schemas.post_schema import PostCreate, PostResponse, CommentCreate
from routers.auth import get_current_user 

router = APIRouter(prefix="/posts", tags=["Posts"])

# 0. Upload Image Endpoint
@router.post("/upload")
async def upload_image(file: UploadFile = File(...)):
    # 1. Create a unique filename (so "image.jpg" doesn't overwrite "image.jpg")
    file_extension = file.filename.split(".")[-1]
    unique_filename = f"{uuid.uuid4()}.{file_extension}"
    file_location = f"uploads/{unique_filename}"
    
    # 2. Save the file to the disk
    with open(file_location, "wb+") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    # 3. Return the URL (Relative path)
    # The frontend will add the "http://IP:8000" part
    return {"url": f"/uploads/{unique_filename}"}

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
async def get_feed(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    posts = db.query(Post).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner) # Load original post info for shoutouts
    ).order_by(Post.created_at.desc()).all()

    # Transform data for Schema (Manual mapping is safer here)
    results = []
    for p in posts:
        p.likes_count = len(p.likes)
        p.comments_count = len(p.comments)
        p.shoutouts_count = len(p.shoutouts)
        p.is_liked = any(like.user_id == current_user.id for like in p.likes)
        results.append(p)

    return results

# 3. Toggle Praise (Like/Unlike)
@router.post("/{post_id}/praise")
async def toggle_praise(post_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # Check if already praised
    existing_like = db.query(Like).filter(Like.user_id == current_user.id, Like.post_id == post_id).first()
    
    if existing_like:
        # If yes, remove it (Unlike)
        db.delete(existing_like)
        db.commit()
        return {"status": "unpraised"}
    else:
        # If no, add it (Praise)
        new_like = Like(user_id=current_user.id, post_id=post_id)
        db.add(new_like)
        db.commit()
        return {"status": "praised"}

# 4. Add Comment
@router.post("/{post_id}/comment")
async def add_comment(
    post_id: int, 
    comment: CommentCreate, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    new_comment = Comment(content=comment.content, user_id=current_user.id, post_id=post_id)
    db.add(new_comment)
    db.commit()
    return {"status": "commented"}

# 5. Shoutout (Repost)
@router.post("/{post_id}/shoutout")
async def create_shoutout(
    post_id: int, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    # A Shoutout is just a new post that links to the old one
    new_post = Post(
        user_id=current_user.id,
        repost_of_id=post_id,
        content=None # Or allow user to add a quote
    )
    db.add(new_post)
    db.commit()
    return {"status": "shoutout_created"}