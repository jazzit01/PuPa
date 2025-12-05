from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_, desc, func
from typing import List

from database import get_db
from models import Message, User
from schemas.chat_schema import MessageCreate, MessageResponse, InboxItem
from routers.auth import get_current_user

router = APIRouter(prefix="/chat", tags=["Chat"])

# 1. Get Inbox (List of conversations)
@router.get("/inbox", response_model=List[InboxItem])
async def get_inbox(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # This query is complex: Find unique users I have talked to
    # We fetch messages where I am sender OR receiver
    # Then group by the "other person"
    
    # Simple approach for MVP: Get all messages involving me, process in Python
    # (Not efficient for 1M users, but perfect for <1000)
    messages = db.query(Message).filter(
        or_(Message.sender_id == current_user.id, Message.receiver_id == current_user.id)
    ).order_by(Message.timestamp.desc()).all()
    
    conversations = {}
    
    for m in messages:
        # Determine who the "other" person is
        other_id = m.receiver_id if m.sender_id == current_user.id else m.sender_id
        
        if other_id not in conversations:
            # Find username of other person (we could optimize this query later)
            other_user = db.query(User).filter(User.id == other_id).first()
            if other_user:
                conversations[other_id] = {
                    "other_user_id": other_id,
                    "username": other_user.username,
                    "last_message": m.content,
                    "timestamp": m.timestamp,
                    "is_read": m.is_read,
                    "last_msg_sender_id": m.sender_id
                }
    
    return list(conversations.values())

# 2. Send Message
@router.post("/{receiver_id}", response_model=MessageResponse)
async def send_message(
    receiver_id: int, 
    msg: MessageCreate, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    if receiver_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot message yourself")
        
    new_msg = Message(
        content=msg.content,
        sender_id=current_user.id,
        receiver_id=receiver_id
    )
    db.add(new_msg)
    db.commit()
    db.refresh(new_msg)
    
    return {
        "id": new_msg.id,
        "content": new_msg.content,
        "timestamp": new_msg.timestamp,
        "sender_id": new_msg.sender_id,
        "receiver_id": new_msg.receiver_id,
        "sender_username": current_user.username
    }

# 3. Get Conversation (Messages between Me and User X)
@router.get("/{other_user_id}", response_model=List[MessageResponse])
async def get_conversation(
    other_user_id: int, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    messages = db.query(Message).filter(
        or_(
            and_(Message.sender_id == current_user.id, Message.receiver_id == other_user_id),
            and_(Message.sender_id == other_user_id, Message.receiver_id == current_user.id)
        )
    ).order_by(Message.timestamp.asc()).all()
    
    # We need to fetch the sender's username manually for the schema
    results = []
    for m in messages:
        sender_name = current_user.username if m.sender_id == current_user.id else "Them"
        # Ideally we join this in SQL, but for now:
        if m.sender_id != current_user.id:
             u = db.query(User).filter(User.id == m.sender_id).first()
             if u: sender_name = u.username
        
        results.append({
            "id": m.id,
            "content": m.content,
            "timestamp": m.timestamp,
            "sender_id": m.sender_id,
            "receiver_id": m.receiver_id,
            "sender_username": sender_name
        })

    return results