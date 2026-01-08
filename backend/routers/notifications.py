from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from typing import List
from database import get_db
from models import Notification, User, Post
from routers.auth import get_current_user
from pydantic import BaseModel
from datetime import datetime

router = APIRouter(prefix="/notifications", tags=["Notifications"])

# Schema for Response (Output)
class NotificationResponse(BaseModel):
    id: int
    type: str  # 'like', 'comment', 'follow'
    is_read: bool
    created_at: datetime
    sender_username: str
    sender_avatar: str | None
    post_id: int | None
    
    class Config:
        from_attributes = True

# 1. GET ALL NOTIFICATIONS
@router.get("/", response_model=List[NotificationResponse])
async def get_notifications(
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    notifs = db.query(Notification)\
        .options(joinedload(Notification.sender))\
        .filter(Notification.receiver_id == current_user.id)\
        .order_by(Notification.created_at.desc())\
        .all()
        
    return [
        {
            "id": n.id,
            "type": n.type,
            "is_read": n.is_read,
            "created_at": n.created_at,
            "sender_username": n.sender.username,
            "sender_avatar": n.sender.profile_image_url,
            "post_id": n.post_id
        }
        for n in notifs
    ]

# 2. MARK AS READ
@router.post("/{notif_id}/read")
async def mark_as_read(
    notif_id: int, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    notif = db.query(Notification).filter(
        Notification.id == notif_id, 
        Notification.receiver_id == current_user.id
    ).first()
    
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")
    
    notif.is_read = True
    db.commit()
    return {"status": "marked_read"}