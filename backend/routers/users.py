from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload # <--- Added joinedload
from sqlalchemy import func, or_
from typing import List

from database import get_db
from models import User, Post, Follow
from schemas.post_schema import PostResponse
from routers.auth import get_current_user

router = APIRouter(prefix="/users", tags=["Users"])

# 1. Get My Profile
@router.get("/me")
async def read_users_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # 1. Real Stats Counting
    post_count = db.query(Post).filter(Post.user_id == current_user.id).count()
    follower_count = db.query(Follow).filter(Follow.followed_id == current_user.id).count()
    following_count = db.query(Follow).filter(Follow.follower_id == current_user.id).count()

    # 2. Get My Posts with Likes/Comments counts
    # We need to calculate the counts for the array just like we did in the feed
    my_posts = db.query(Post).options(
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).filter(Post.user_id == current_user.id).order_by(Post.created_at.desc()).all()

    # Calculate counts manually for the response
    posts_data =[]
    for p in my_posts:
        p.likes_count = len(p.likes)
        p.comments_count = len(p.comments)
        p.shoutouts_count = len(p.shoutouts)
        # Check if I liked my own post
        p.is_liked = any(like.user_id == current_user.id for like in p.likes)
        posts_data.append(p)

    return {
        "id": current_user.id,
        "username": current_user.username,
        "full_name": current_user.full_name,
        "college": current_user.college_name,
        "partner_details": current_user.partner_details,
        "stats": {
            "posts": post_count,
            "followers": follower_count, 
            "following": following_count
        },
        "posts": posts_data
    }

# 2. Search Users
@router.get("/search/{query}")
async def search_users(query: str, db: Session = Depends(get_db)):
    results = db.query(User).filter(
        or_(
            User.username.ilike(f"%{query}%"),
            User.full_name.ilike(f"%{query}%")
        )
    ).limit(20).all()
    
    return [
        {"id": u.id, "username": u.username, "full_name": u.full_name, "type": u.user_type} 
        for u in results
    ]

# 3. Get Specific User Profile (Public View)
@router.get("/{user_id}")
async def get_user_profile(
    user_id: int, 
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    post_count = db.query(Post).filter(Post.user_id == user_id).count()
    follower_count = db.query(Follow).filter(Follow.followed_id == user_id).count()
    following_count = db.query(Follow).filter(Follow.follower_id == user_id).count()
    
    is_following = db.query(Follow).filter(
        Follow.follower_id == current_user.id,
        Follow.followed_id == user_id
    ).first() is not None

    # FETCH POSTS WITH COUNTS (The Fix)
    posts = db.query(Post).options(
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).filter(Post.user_id == user_id).order_by(Post.created_at.desc()).all()

    for p in posts:
        p.likes_count = len(p.likes)
        p.comments_count = len(p.comments)
        p.shoutouts_count = len(p.shoutouts)
        p.is_liked = any(like.user_id == current_user.id for like in p.likes)

    return {
        "id": user.id,
        "username": user.username,
        "full_name": user.full_name,
        "college": user.college_name,
        "partner_details": user.partner_details,
        "is_following": is_following,
        "stats": {
            "posts": post_count,
            "followers": follower_count,
            "following": following_count
        },
        "posts": posts
    }

# 4. Follow/Unfollow User
@router.post("/{user_id}/follow")
async def toggle_follow(
    user_id: int, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot follow yourself")

    existing_follow = db.query(Follow).filter(
        Follow.follower_id == current_user.id,
        Follow.followed_id == user_id
    ).first()

    if existing_follow:
        db.delete(existing_follow)
        db.commit()
        return {"status": "unfollowed"}
    else:
        new_follow = Follow(follower_id=current_user.id, followed_id=user_id)
        db.add(new_follow)
        db.commit()
        return {"status": "followed"}