from fastapi import APIRouter, HTTPException, Depends, UploadFile, File
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func, desc
from typing import List
import shutil
import uuid
import os
import re 
from collections import Counter
from datetime import datetime, timedelta
from database import get_db
from models import Post, User, Like, Comment, Notification, CommentLike, SavedPost
from schemas.post_schema import PostCreate, PostResponse, CommentCreate, CommentResponse, CommentOut
from routers.auth import get_current_user 

router = APIRouter(prefix="/posts", tags=["Posts"])

# --- TRENDING ALGORITHM (Colleges + Locations + Hashtags) ---
@router.get("/trending")
async def get_trending(db: Session = Depends(get_db)):
    """
    Calculates the 'Pulse of Pune' based on the last 7 days of activity.
    Returns: Top College, Top Location, and Top Hashtags.
    """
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
    
    # Get top 3 tags
    top_topics = hashtag_counter.most_common(3)

    # --- D. FORMAT RESULT ---
    return {
        "hotspot": top_locations[0][0] if top_locations else "Pune City",
        "college": top_colleges[0][0] if top_colleges else "All Colleges",
        "topics": [{"name": f"#{tag}", "count": count} for tag, count in top_topics]
    }

# 0. Upload Image Endpoint
@router.post("/upload")
async def upload_image(file: UploadFile = File(...)):
    # Ensure directory exists
    os.makedirs("uploads", exist_ok=True)
    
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
    
    saved_ids = {s.post_id for s in db.query(SavedPost.post_id).filter(SavedPost.user_id == current_user.id).all()}
    post_ids = [p.id for p in posts]
    shoutout_counts = {}
    if post_ids:
        shoutout_counts = {
            original_post_id: count
            for original_post_id, count in db.query(
                Post.repost_of_id,
                func.count(Post.id)
            ).filter(
                Post.repost_of_id.in_(post_ids)
            ).group_by(Post.repost_of_id).all()
            if original_post_id is not None
        }
    
    results = []
    for p in posts:
        p.likes_count = len(p.likes)
        p.comments_count = len(p.comments)
        p.shoutouts_count = shoutout_counts.get(p.id, 0)
        p.is_liked = any(like.user_id == current_user.id for like in p.likes)
        p.is_saved = p.id in saved_ids
        results.append(p)
        
    return results

# 2.1 Get Saved Posts
@router.get("/saved", response_model=List[PostResponse])
async def get_saved_posts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Join Post with SavedPost to get posts saved by current_user
    posts = db.query(Post).join(SavedPost, Post.id == SavedPost.post_id).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).filter(SavedPost.user_id == current_user.id).order_by(SavedPost.created_at.desc()).all()
    post_ids = [p.id for p in posts]
    shoutout_counts = {}
    if post_ids:
        shoutout_counts = {
            original_post_id: count
            for original_post_id, count in db.query(
                Post.repost_of_id,
                func.count(Post.id)
            ).filter(
                Post.repost_of_id.in_(post_ids)
            ).group_by(Post.repost_of_id).all()
            if original_post_id is not None
        }
    
    results = []
    for p in posts:
        p.likes_count = len(p.likes)
        p.comments_count = len(p.comments)
        p.shoutouts_count = shoutout_counts.get(p.id, 0)
        p.is_liked = any(like.user_id == current_user.id for like in p.likes)
        p.is_saved = True
        results.append(p)
        
    return results

# 2.3 Get Popular Posts (Sorted by Engagement)
@router.get("/popular", response_model=List[PostResponse])
async def get_popular_posts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Returns posts sorted by a popularity score:
    Score = (Likes * 1) + (Comments * 2)
    """
    posts = db.query(Post).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).all()
    
    saved_ids = {s.post_id for s in db.query(SavedPost.post_id).filter(SavedPost.user_id == current_user.id).all()}
    post_ids = [p.id for p in posts]
    shoutout_counts = {}
    if post_ids:
        shoutout_counts = {
            original_post_id: count
            for original_post_id, count in db.query(
                Post.repost_of_id,
                func.count(Post.id)
            ).filter(
                Post.repost_of_id.in_(post_ids)
            ).group_by(Post.repost_of_id).all()
            if original_post_id is not None
        }
    
    results = []
    for p in posts:
        p.likes_count = len(p.likes)
        p.comments_count = len(p.comments)
        p.shoutouts_count = shoutout_counts.get(p.id, 0)
        p.is_liked = any(like.user_id == current_user.id for like in p.likes)
        p.is_saved = p.id in saved_ids
        
        # Calculate Score
        p.popularity_score = p.likes_count + (p.comments_count * 2)
        results.append(p)
        
    # Sort by popularity score descending
    results.sort(key=lambda x: x.popularity_score, reverse=True)
        
    return results

# 2.2 Toggle Save Post
@router.post("/{post_id}/save")
async def toggle_save(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    existing = db.query(SavedPost).filter(
        SavedPost.user_id == current_user.id,
        SavedPost.post_id == post_id
    ).first()
    
    if existing:
        db.delete(existing)
        db.commit()
        return {"status": "unsaved"}
    
    new_save = SavedPost(user_id=current_user.id, post_id=post_id)
    db.add(new_save)
    db.commit()
    return {"status": "saved"}

# 3. Toggle Praise (Like/Unlike)
@router.post("/{post_id}/praise")
async def toggle_praise(post_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    existing_like = db.query(Like).filter(Like.user_id == current_user.id, Like.post_id == post_id).first()
    
    if existing_like:
        db.delete(existing_like)
        db.commit()
        return {"status": "unpraised"}
    else:
        new_like = Like(user_id=current_user.id, post_id=post_id)
        db.add(new_like)
        
        # --- NOTIFICATION LOGIC ENABLED ---
        post = db.query(Post).filter(Post.id == post_id).first()
        if post and post.user_id != current_user.id:
            notif = Notification(type="like", receiver_id=post.user_id, sender_id=current_user.id, post_id=post.id)
            db.add(notif)
        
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
    post = db.query(Post).filter(Post.id == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")

    # ✅ If replying to a comment, confirm parent exists and belongs to same post
    parent_comment = None
    if comment.parent_id:
        parent_comment = db.query(Comment).filter(Comment.id == comment.parent_id).first()
        if not parent_comment:
            raise HTTPException(status_code=404, detail="Parent comment not found")
        if parent_comment.post_id != post_id:
            raise HTTPException(status_code=400, detail="Parent comment mismatch")

    new_comment = Comment(
        content=comment.content,
        user_id=current_user.id,
        post_id=post_id,
        parent_id=comment.parent_id
    )
    db.add(new_comment)
    db.commit()
    db.refresh(new_comment)

    # ✅ Notify post owner if not self
    if post.user_id != current_user.id:
        db.add(Notification(
            type="comment",
            receiver_id=post.user_id,
            sender_id=current_user.id,
            post_id=post.id
        ))

    # ✅ If this is a reply, notify the parent comment owner too (if not self)
    if parent_comment and parent_comment.user_id != current_user.id:
        db.add(Notification(
            type="comment",
            receiver_id=parent_comment.user_id,
            sender_id=current_user.id,
            post_id=post.id
        ))

    db.commit()
    return {"status": "commented", "comment_id": new_comment.id}

# ✅ Like a comment
@router.post("/comments/{comment_id}/praise")
async def like_comment(
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    existing = db.query(CommentLike).filter(
        CommentLike.user_id == current_user.id,
        CommentLike.comment_id == comment_id
    ).first()

    if existing:
        return {"status": "already_liked"}

    db.add(CommentLike(user_id=current_user.id, comment_id=comment_id))
    db.commit()
    return {"status": "liked"}


# ✅ Unlike a comment
@router.delete("/comments/{comment_id}/praise")
async def unlike_comment(
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    existing = db.query(CommentLike).filter(
        CommentLike.user_id == current_user.id,
        CommentLike.comment_id == comment_id
    ).first()

    if not existing:
        return {"status": "not_liked"}

    db.delete(existing)
    db.commit()
    return {"status": "unliked"}


# ✅ Delete comment (comment owner OR post owner)
@router.delete("/comments/{comment_id}")
async def delete_comment(
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    comment = db.query(Comment).filter(Comment.id == comment_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")

    post = db.query(Post).filter(Post.id == comment.post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")

    # ✅ Allowed: comment author OR post owner
    if comment.user_id != current_user.id and post.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not allowed")

    db.delete(comment)
    db.commit()
    return {"status": "deleted"}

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
@router.get("/{post_id}/comments", response_model=list[CommentOut])
async def get_comments(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    all_comments = db.query(Comment).options(joinedload(Comment.user))\
        .filter(Comment.post_id == post_id)\
        .order_by(Comment.created_at.asc())\
        .all()

    def pack(c: Comment):
        likes_count = db.query(CommentLike).filter(CommentLike.comment_id == c.id).count()
        is_liked = db.query(CommentLike).filter(
            CommentLike.comment_id == c.id,
            CommentLike.user_id == current_user.id
        ).first() is not None

        return {
            "id": c.id,
            "content": c.content,
            "username": c.user.username,
            "user_id": c.user_id,
            "created_at": c.created_at,
            "parent_id": c.parent_id,
            "likes_count": likes_count,
            "is_liked": is_liked,
            "replies": []
        }

    by_id = {c.id: pack(c) for c in all_comments}

    roots = []
    for c in all_comments:
        node = by_id[c.id]
        if c.parent_id and c.parent_id in by_id:
            by_id[c.parent_id]["replies"].append(node)
        else:
            roots.append(node)

    return roots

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
        
    post.likes_count = len(post.likes)
    post.comments_count = len(post.comments)
    post.shoutouts_count = db.query(Post).filter(Post.repost_of_id == post.id).count()
    post.is_liked = any(like.user_id == current_user.id for like in post.likes)
    
    is_saved = db.query(SavedPost).filter(
        SavedPost.user_id == current_user.id, 
        SavedPost.post_id == post_id
    ).first() is not None
    post.is_saved = is_saved
    
    return post
