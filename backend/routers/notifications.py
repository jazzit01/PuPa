from services.engagement import record as record_activity
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from typing import List
from database import get_db
from models import Notification, User, Post, CommunityEntry, FollowRequest
from services.policy import blocked_clause, post_visibility_clause, basic_post_clause
from sqlalchemy import or_, exists, select
from routers.auth import get_current_user
from pydantic import BaseModel
from datetime import datetime

router = APIRouter(prefix="/notifications", tags=["Notifications"])


def visible_notifications(user_id):
    return (or_(Notification.type != 'follow_request', exists(select(FollowRequest.requester_id).where(FollowRequest.requester_id == Notification.sender_id, FollowRequest.target_id == user_id))),
        or_(Notification.entry_id == None, Notification.entry_id.in_(select(CommunityEntry.id).where(basic_post_clause(CommunityEntry, user_id)))),
        ~blocked_clause(user_id, Notification.sender_id),
        exists(select(User.id).where(User.id == Notification.sender_id, User.is_active == True)),
        or_(Notification.post_id == None, Notification.post_id.in_(select(Post.id).where(post_visibility_clause(user_id)))))


class NotificationResponse(BaseModel):
    id: int
    type: str 
    is_read: bool
    created_at: datetime
    sender_id: int | None
    sender_username: str
    sender_avatar: str | None
    entry_id: int | None = None
    post_id: int | None
    post_image: str | None = None # Added for post preview
    
    class Config:
        from_attributes = True

# --- 1. GET BADGE COUNT ---
@router.get("/unread_count")
async def get_unread_notif_count(
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    count = db.query(Notification).filter(
        Notification.receiver_id == current_user.id,
        *visible_notifications(current_user.id),
        Notification.is_read == False
    ).count()
    return {"count": count}

# --- 2. [PuPa FIX] MARK ALL AS READ (Clears Badge) ---
@router.post("/read-all")
@router.post("/mark_all_read")
async def mark_all_read(
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    # Update all unread notifications for this user to read=True
    db.query(Notification).filter(
        Notification.receiver_id == current_user.id,
        *visible_notifications(current_user.id),
        Notification.is_read == False
    ).update({"is_read": True})
    
    db.commit()
    return {"status": "cleared"}

@router.post("/{notification_id}/read")
async def mark_single_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.receiver_id == current_user.id,
        *visible_notifications(current_user.id)
    ).first()
    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")

    if not notification.is_read:
        record_activity(db, current_user.id, 'notification_read')
    notification.is_read = True
    db.commit()
    return {"status": "read"}

# --- 3. GET NOTIFICATIONS ---
# Support existing APKs without a proxy-generated HTTP slash redirect.
@router.get("", response_model=List[NotificationResponse], include_in_schema=False)
@router.get("/", response_model=List[NotificationResponse])
async def get_notifications(
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    notifs = db.query(Notification)\
        .options(joinedload(Notification.sender), joinedload(Notification.post))\
        .filter(Notification.receiver_id == current_user.id, *visible_notifications(current_user.id))\
        .order_by(Notification.created_at.desc())\
        .all()
        
    return [
        {
            "id": n.id,
            "type": n.type,
            "is_read": n.is_read,
            "created_at": n.created_at,
            "sender_id": n.sender.id if n.sender else None,
            "sender_username": n.sender.username if n.sender else "Unknown",
            "sender_avatar": n.sender.profile_image_url if n.sender else None,
            "entry_id": n.entry_id,
            "post_id": n.post_id,
            "post_image": n.post.image_url if n.post else None
        }
        for n in notifs
    ]
