from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session, joinedload
from typing import List, Optional
from sqlalchemy import or_

from database import get_db
from models import User, Post, Follow, Notification, Like, Comment, Message
from schemas.auth_schema import UserUpdate, UserChangePassword
from routers.auth import get_current_user, verify_password, get_password_hash

router = APIRouter(prefix="/users", tags=["Users"])

# --- 1. NOTIFICATIONS (Robust) ---
@router.get("/notifications") 
async def get_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    notifs = db.query(Notification).options(
        joinedload(Notification.sender),
        joinedload(Notification.post)
    ).filter(
        Notification.receiver_id == current_user.id
    ).order_by(Notification.created_at.desc()).all()
    
    results = []
    for n in notifs:
        sender_data = {"id": 0, "username": "Unknown", "profile_image_url": None}
        if n.sender:
            sender_data = {
                "id": n.sender.id,
                "username": n.sender.username,
                "profile_image_url": n.sender.profile_image_url
            }

        post_img = None
        if n.post and n.post.image_url:
            post_img = n.post.image_url

        results.append({
            "id": n.id,
            "type": n.type,
            "created_at": n.created_at.isoformat(),
            "sender": sender_data,
            "post_id": n.post_id if n.post_id else None,
            "post_image": post_img
        })
            
    return results

# --- 2. NOTIFICATION COUNT (NEW) ---
@router.get("/notifications/unread_count")
async def get_unread_notif_count(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # For MVP, we count total notifications. In Sprint 6, we can add 'is_read' to Notification table.
    count = db.query(Notification).filter(Notification.receiver_id == current_user.id).count()
    # Or purely unread: filter(is_read=False) if you added that column
    return {"count": count} 

# --- 3. SEARCH ---
@router.get("/search/{query}")
async def search_users(query: str, db: Session = Depends(get_db)):
    users = db.query(User).filter(
        or_(User.username.contains(query), User.full_name.contains(query))
    ).limit(10).all()
    return [{"id": u.id, "username": u.username, "full_name": u.full_name, "type": u.user_type, "profile_image_url": u.profile_image_url} for u in users]

# --- [PuPa FIX] GET ALL USERS (For Explore) ---
@router.get("/")
async def get_all_users(db: Session = Depends(get_db)):
    users = db.query(User).order_by(User.id.desc()).limit(50).all()
    return [{"id": u.id, "username": u.username, "full_name": u.full_name, "profile_image_url": u.profile_image_url} for u in users]

# --- 4. MY PROFILE ---
@router.get("/me")
async def read_users_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    post_count = db.query(Post).filter(Post.user_id == current_user.id).count()
    follower_count = db.query(Follow).filter(Follow.followed_id == current_user.id).count()
    following_count = db.query(Follow).filter(Follow.follower_id == current_user.id).count()
    my_posts = db.query(Post).filter(Post.user_id == current_user.id).order_by(Post.created_at.desc()).all()
    
    posts_data = []
    for p in my_posts:
        posts_data.append({
            "id": p.id, "content": p.content, "image_url": p.image_url, "created_at": p.created_at,
            "location_name": p.location_name, "location_lat": p.location_lat,
            "likes_count": 0, "comments_count": 0, "shoutouts_count": 0, "is_liked": False,
            "owner": {"username": current_user.username, "profile_image_url": current_user.profile_image_url}
        })

    return {
        "id": current_user.id, "username": current_user.username, "full_name": current_user.full_name,
        "college": current_user.college_name, "bio": current_user.bio, "profile_image_url": current_user.profile_image_url,
        "stats": {"posts": post_count, "followers": follower_count, "following": following_count},
        "posts": posts_data
    }

# --- 5. PUBLIC PROFILE ---
@router.get("/{user_id}")
async def get_user_profile(user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user: raise HTTPException(status_code=404, detail="User not found")
    
    post_count = db.query(Post).filter(Post.user_id == user_id).count()
    follower_count = db.query(Follow).filter(Follow.followed_id == user_id).count()
    following_count = db.query(Follow).filter(Follow.follower_id == user_id).count()
    is_following = db.query(Follow).filter(Follow.follower_id == current_user.id, Follow.followed_id == user_id).first() is not None
    follows_you = db.query(Follow).filter(Follow.follower_id == user_id, Follow.followed_id == current_user.id).first() is not None
    
    posts = db.query(Post).filter(Post.user_id == user_id).order_by(Post.created_at.desc()).all()
    posts_data = [{
        "id": p.id, "content": p.content, "image_url": p.image_url, "created_at": p.created_at,
        "location_name": p.location_name, "location_lat": p.location_lat,
        "likes_count": 0, "comments_count": 0, "shoutouts_count": 0, "is_liked": False,
        "owner": {"username": user.username, "profile_image_url": user.profile_image_url}
    } for p in posts]

    return {
        "id": user.id, "username": user.username, "full_name": user.full_name,
        "college": user.college_name, "bio": user.bio, "profile_image_url": user.profile_image_url,
        "is_following": is_following,
        "follows_you": follows_you,
        "stats": {"posts": post_count, "followers": follower_count, "following": following_count},
        "posts": posts_data
    }

# --- [PuPa FIX] FOLLOW LISTS ---
@router.get("/{user_id}/followers")
async def get_followers(user_id: int, db: Session = Depends(get_db)):
    followers = db.query(User).join(Follow, Follow.follower_id == User.id).filter(Follow.followed_id == user_id).all()
    return [{"id": u.id, "username": u.username, "full_name": u.full_name, "profile_image_url": u.profile_image_url} for u in followers]

@router.get("/{user_id}/following")
async def get_following(user_id: int, db: Session = Depends(get_db)):
    following = db.query(User).join(Follow, Follow.followed_id == User.id).filter(Follow.follower_id == user_id).all()
    return [{"id": u.id, "username": u.username, "full_name": u.full_name, "profile_image_url": u.profile_image_url} for u in following]

# --- 6. FOLLOW ---
@router.post("/{user_id}/follow")
async def toggle_follow(user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if user_id == current_user.id: raise HTTPException(status_code=400, detail="Cannot follow self")
    
    existing = db.query(Follow).filter(Follow.follower_id==current_user.id, Follow.followed_id==user_id).first()
    if existing:
        db.delete(existing)
        db.commit()
        return {"status": "unfollowed"}
    
    new_follow = Follow(follower_id=current_user.id, followed_id=user_id)
    db.add(new_follow)
    db.add(Notification(type="follow", receiver_id=user_id, sender_id=current_user.id))
    db.commit()
    return {"status": "followed"}

# --- 7. UPDATE PROFILE (Corrected with Username) ---
@router.put("/me")
async def update_user_me(
    user_update: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Username check
    if user_update.username and user_update.username != current_user.username:
        existing = db.query(User).filter(User.username == user_update.username).first()
        if existing: raise HTTPException(status_code=400, detail="Username already taken")
        current_user.username = user_update.username

    if user_update.full_name: current_user.full_name = user_update.full_name
    if user_update.bio: current_user.bio = user_update.bio
    if user_update.profile_image_url: current_user.profile_image_url = user_update.profile_image_url
    if user_update.college_name: current_user.college_name = user_update.college_name
    if user_update.partner_details: current_user.partner_details = user_update.partner_details
    
    db.commit()
    db.refresh(current_user)
    return {"status": "updated", "username": current_user.username}

@router.put("/password")
async def change_password(p: UserChangePassword, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if not verify_password(p.old_password, current_user.password_hash): raise HTTPException(status_code=400, detail="Wrong password")
    current_user.password_hash = get_password_hash(p.new_password)
    db.commit()
    return {"status": "updated"}

@router.delete("/me")
async def delete_account(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    db.delete(current_user)
    db.commit()
    return {"status": "deleted"}