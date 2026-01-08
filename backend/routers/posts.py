from fastapi import APIRouter, HTTPException, Depends, UploadFile, File
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func, desc
from typing import List
import shutil
import uuid
from models import Post, User, Like, Comment, Notification
import re 
from collections import Counter

from database import get_db
from datetime import datetime, timedelta
from schemas.post_schema import PostCreate, PostResponse, CommentCreate, CommentResponse
from routers.auth import get_current_user 

router = APIRouter(prefix="/posts", tags=["Posts"])

# --- TRENDING ALGORITHM (Colleges + Locations + Hashtags) ---
@router.get("/trending")
async def get_trending(db: Session = Depends(get_db)):
    # 1. Time Window (Last 7 Days)
    time_window = datetime.utcnow() - timedelta(days=7)
    
    # --- A. TOP COLLEGES (Who is posting?) ---
    top_colleges = db.query(
        User.college_name, 
        func.count(Post.id).label('count')
    ).join(Post).filter(
        Post.created_at >= time_window,
        User.college_name != None
    ).group_by(User.college_name).order_by(desc('count')).limit(1).all()

    # --- B. TOP LOCATIONS (Where are they?) ---
    top_locations = db.query(
        Post.location_name,
        func.count(Post.id).label('count')
    ).filter(
        Post.created_at >= time_window,
        Post.location_name != None
    ).group_by(Post.location_name).order_by(desc('count')).limit(1).all()

    # --- C. TOP TOPICS (What are they saying?) ---
    # Fetch recent post content to extract hashtags manually
    # (Doing this in Python is easier for MVP than complex SQL Regex)
    recent_posts = db.query(Post.content).filter(
        Post.created_at >= time_window,
        Post.content != None
    ).limit(200).all()

    hashtag_counter = Counter()
    for post in recent_posts:
        if post.content:
            # Find words starting with #
            tags = re.findall(r"#(\w+)", post.content)
            hashtag_counter.update(tags)
    
    top_topics = hashtag_counter.most_common(3)

    # --- D. MERGE & FORMAT ---
    trends = []
    
    # Add Colleges
    for college, count in top_colleges:
        if college:
            trends.append({"id": f"col_{college}", "name": college, "type": "college", "count": count})
            
    # Add Locations
    for loc, count in top_locations:
        if loc and loc != "Hotspot":
            trends.append({"id": f"loc_{loc}", "name": loc, "type": "location", "count": count})

    # Add Topics
    for tag, count in top_topics:
        trends.append({"id": f"tag_{tag}", "name": f"#{tag}", "type": "topic", "count": count})
    
    # Shuffle slightly so it's not always College -> Location -> Topic
    # But for now, let's just sort by count to show the biggest news first
    trends.sort(key=lambda x: x['count'], reverse=True)
    
    return trends

# 0. Upload Image Endpoint
@router.post("/upload")
async def upload_image(file: UploadFile = File(...)):
    file_extension = file.filename.split(".")[-1]
    unique_filename = f"{uuid.uuid4()}.{file_extension}"
    file_location = f"uploads/{unique_filename}"
    
    with open(file_location, "wb+") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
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
        user_id=current_user.id,
        repost_of_id=post.repost_of_id
    )
    db.add(new_post)
    db.commit()
    db.refresh(new_post)
    return new_post

# 2. Get Feed
@router.get("/feed", response_model=List[PostResponse])
async def get_feed(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    posts = db.query(Post).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).order_by(Post.created_at.desc()).all()
    
    results = []
    for p in posts:
        p.likes_count = len(p.likes)
        p.comments_count = len(p.comments)
        p.shoutouts_count = len(p.shoutouts)
        p.is_liked = any(like.user_id == current_user.id for like in p.likes)
        results.append(p)
        
    return results

# 3. Toggle Praise (Like/Unlike) WITH NOTIFICATIONS
@router.post("/{post_id}/praise")
async def toggle_praise(post_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # FIX: Define existing_like first
    existing_like = db.query(Like).filter(Like.user_id == current_user.id, Like.post_id == post_id).first()
    
    if existing_like:
        db.delete(existing_like)
        db.commit()
        return {"status": "unpraised"}
    else:
        new_like = Like(user_id=current_user.id, post_id=post_id)
        db.add(new_like)
        
        # --- NEW: CREATE NOTIFICATION ---
        post = db.query(Post).filter(Post.id == post_id).first()
        if post and post.user_id != current_user.id: # Don't notify if I like my own post
            notif = Notification(
                type="like", 
                receiver_id=post.user_id, 
                sender_id=current_user.id, 
                post_id=post.id
            )
            db.add(notif)
            
        db.commit()
        return {"status": "praised"}

# 4. Add Comment WITH NOTIFICATIONS
@router.post("/{post_id}/comment")
async def add_comment(
    post_id: int, 
    comment: CommentCreate, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    new_comment = Comment(content=comment.content, user_id=current_user.id, post_id=post_id)
    db.add(new_comment)
    
    # --- NEW: NOTIFICATION FOR COMMENT ---
    post = db.query(Post).filter(Post.id == post_id).first()
    if post and post.user_id != current_user.id:
        notif = Notification(
            type="comment",
            receiver_id=post.user_id,
            sender_id=current_user.id,
            post_id=post.id
        )
        db.add(notif)
    
    db.commit()
    return {"status": "commented"}

# 5. Shoutout (Repost)
@router.post("/{post_id}/shoutout")
async def create_shoutout(
    post_id: int, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    new_post = Post(
        user_id=current_user.id,
        repost_of_id=post_id,
        content=None 
    )
    db.add(new_post)
    db.commit()
    return {"status": "shoutout_created"}

# 6. Delete Post
@router.delete("/{post_id}")
async def delete_post(
    post_id: int, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    post = db.query(Post).filter(Post.id == post_id).first()
    
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
        
    if post.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only delete your own posts")

    db.delete(post)
    db.commit()
    return {"status": "deleted"}

# 7. Get Comments
@router.get("/{post_id}/comments", response_model=List[CommentResponse])
async def get_comments(post_id: int, db: Session = Depends(get_db)):
    comments = db.query(Comment).options(joinedload(Comment.user))\
        .filter(Comment.post_id == post_id)\
        .order_by(Comment.created_at.desc())\
        .all()
    
    return [
        {
            "id": c.id, 
            "content": c.content, 
            "username": c.user.username, 
            "created_at": c.created_at
        }
        for c in comments
    ]

# 8. Get Single Post (For Deep Linking)
@router.get("/{post_id}", response_model=PostResponse)
async def get_post(
    post_id: int, 
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    post = db.query(Post).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).filter(Post.id == post_id).first()
    
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
        
    # Manual Calc
    post.likes_count = len(post.likes)
    post.comments_count = len(post.comments)
    post.shoutouts_count = len(post.shoutouts)
    post.is_liked = any(like.user_id == current_user.id for like in post.likes)
    
    return post