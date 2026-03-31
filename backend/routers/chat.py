from fastapi import APIRouter, HTTPException, Depends, WebSocket, WebSocketDisconnect, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from typing import List
import json

from database import get_db
from models import Message, User, MessageReaction, Follow, UserSettings
from schemas.chat_schema import MessageCreate, MessageResponse, InboxItem, MessageReactionUpdate
from routers.auth import get_current_user, get_user_from_token

router = APIRouter(prefix="/chat", tags=["Chat"])

class ChatConnectionManager:
    def __init__(self):
        self.active_connections: dict[int, set[WebSocket]] = {}

    async def connect(self, user_id: int, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.setdefault(user_id, set()).add(websocket)

    def disconnect(self, user_id: int, websocket: WebSocket):
        if user_id not in self.active_connections:
            return
        self.active_connections[user_id].discard(websocket)
        if not self.active_connections[user_id]:
            del self.active_connections[user_id]

    async def send_event(self, user_id: int, payload: dict):
        sockets = list(self.active_connections.get(user_id, set()))
        stale: list[WebSocket] = []
        for socket in sockets:
            try:
                await socket.send_json(payload)
            except Exception:
                stale.append(socket)
        for socket in stale:
            self.disconnect(user_id, socket)

manager = ChatConnectionManager()

def serialize_message(message: Message, sender_username: str, reaction: str | None = None):
    return {
        "id": message.id,
        "content": message.content,
        "timestamp": message.timestamp.isoformat() if message.timestamp else None,
        "sender_id": message.sender_id,
        "receiver_id": message.receiver_id,
        "sender_username": sender_username,
        "reply_to_id": message.reply_to_id,
        "reaction": reaction,
        "is_read": message.is_read,
    }

@router.websocket("/ws")
async def chat_socket(
    websocket: WebSocket,
    token: str = Query(...),
    db: Session = Depends(get_db)
):
    try:
        user = get_user_from_token(token, db)
    except HTTPException:
        await websocket.close(code=4401)
        return

    await manager.connect(user.id, websocket)
    await manager.send_event(user.id, {"event": "chat.ready", "user_id": user.id})

    try:
        while True:
            raw_message = await websocket.receive_text()
            try:
                payload = json.loads(raw_message)
            except json.JSONDecodeError:
                payload = {"type": raw_message}

            if payload.get("type") == "ping":
                await websocket.send_json({"event": "chat.pong"})
    except WebSocketDisconnect:
        manager.disconnect(user.id, websocket)
    except Exception:
        manager.disconnect(user.id, websocket)

# --- 1. UNREAD COUNT (NEW) ---
@router.get("/unread_count")
async def get_unread_chat_count(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    count = db.query(Message).filter(
        Message.receiver_id == current_user.id,
        Message.is_read == False,
        Message.deleted_by_receiver == False
    ).count()
    return {"count": count}

# --- 2. GET INBOX ---
@router.get("/inbox", response_model=List[InboxItem])
async def get_inbox(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    messages = db.query(Message).filter(
        or_(
            and_(Message.sender_id == current_user.id, Message.deleted_by_sender == False),
            and_(Message.receiver_id == current_user.id, Message.deleted_by_receiver == False)
        )
    ).order_by(Message.timestamp.desc()).all()
    
    conversations = {}
    for m in messages:
        other_id = m.receiver_id if m.sender_id == current_user.id else m.sender_id
        if other_id not in conversations:
            other_user = db.query(User).filter(User.id == other_id).first()
            if other_user:
                conversations[other_id] = {
                    "other_user_id": other_id,
                    "username": other_user.username,
                    "full_name": other_user.full_name,
                    "profile_image_url": other_user.profile_image_url,
                    "last_message": m.content,
                    "timestamp": m.timestamp,
                    "is_read": m.is_read,
                    "last_msg_sender_id": m.sender_id
                }
    return list(conversations.values())

# --- 3. SEND MESSAGE ---
@router.post("/{receiver_id}", response_model=MessageResponse)
async def send_message(receiver_id: int, msg: MessageCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if receiver_id == current_user.id: raise HTTPException(status_code=400, detail="Cannot message yourself")
    receiver = db.query(User).filter(User.id == receiver_id).first()
    if not receiver:
        raise HTTPException(status_code=404, detail="User not found")

    settings = db.query(UserSettings).filter(UserSettings.user_id == receiver_id).first()
    if settings and not settings.allow_message_requests:
        follows_receiver = db.query(Follow).filter(
            Follow.follower_id == current_user.id,
            Follow.followed_id == receiver_id
        ).first() is not None
        followed_by_receiver = db.query(Follow).filter(
            Follow.follower_id == receiver_id,
            Follow.followed_id == current_user.id
        ).first() is not None
        if not follows_receiver and not followed_by_receiver:
            raise HTTPException(status_code=403, detail="This user is only accepting messages from their circle")

    new_msg = Message(content=msg.content, sender_id=current_user.id, receiver_id=receiver_id, reply_to_id=msg.reply_to_id)
    db.add(new_msg)
    db.commit()
    db.refresh(new_msg)
    message_payload = serialize_message(new_msg, current_user.username, reaction=None)
    await manager.send_event(receiver_id, {
        "event": "message.new",
        "conversation_user_id": current_user.id,
        "message": message_payload
    })
    await manager.send_event(current_user.id, {
        "event": "message.new",
        "conversation_user_id": receiver_id,
        "message": message_payload
    })
    return message_payload

# --- 4. GET CONVERSATION (Mark Read) ---
@router.get("/{other_user_id}", response_model=List[MessageResponse])
async def get_conversation(other_user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    messages = db.query(Message).filter(
        or_(
            and_(Message.sender_id == current_user.id, Message.receiver_id == other_user_id, Message.deleted_by_sender == False),
            and_(Message.sender_id == other_user_id, Message.receiver_id == current_user.id, Message.deleted_by_receiver == False)
        )
    ).order_by(Message.timestamp.asc()).all()
    
    # Mark incoming as read
    unread = db.query(Message).filter(Message.sender_id == other_user_id, Message.receiver_id == current_user.id, Message.is_read == False).all()
    for um in unread: um.is_read = True
    if unread: db.commit()

    reactions = {
        reaction.message_id: reaction.reaction
        for reaction in db.query(MessageReaction).filter(
            MessageReaction.message_id.in_([m.id for m in messages])
        ).all()
    } if messages else {}

    results = []
    for m in messages:
        sender_name = current_user.username if m.sender_id == current_user.id else "Them"
        if m.sender_id != current_user.id:
             u = db.query(User).filter(User.id == m.sender_id).first()
             if u: sender_name = u.username
        
        results.append({
            "id": m.id, "content": m.content, "timestamp": m.timestamp,
            "sender_id": m.sender_id, "receiver_id": m.receiver_id,
            "sender_username": sender_name, "reply_to_id": m.reply_to_id,
            "reaction": reactions.get(m.id), "is_read": m.is_read
        })
    return results

# --- 5. REACT TO MESSAGE ---
@router.post("/message/{message_id}/react")
async def react_to_message(
    message_id: int,
    payload: MessageReactionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    msg = db.query(Message).filter(Message.id == message_id).first()
    if not msg:
      raise HTTPException(status_code=404, detail="Message not found")

    is_participant = current_user.id in [msg.sender_id, msg.receiver_id]
    if not is_participant:
      raise HTTPException(status_code=403, detail="Access denied")

    existing = db.query(MessageReaction).filter(MessageReaction.message_id == message_id).first()

    if not payload.reaction:
      if existing:
        db.delete(existing)
        db.commit()
      return {"status": "cleared"}

    if existing:
      if existing.user_id == current_user.id and existing.reaction == payload.reaction:
        db.delete(existing)
      else:
        existing.user_id = current_user.id
        existing.reaction = payload.reaction
    else:
      db.add(MessageReaction(message_id=message_id, user_id=current_user.id, reaction=payload.reaction))

    db.commit()
    msg = db.query(Message).filter(Message.id == message_id).first()
    if msg:
        event_payload = {
            "event": "message.reaction",
            "conversation_user_id": msg.receiver_id if current_user.id == msg.sender_id else msg.sender_id,
            "message_id": message_id,
            "reaction": payload.reaction,
        }
        await manager.send_event(msg.sender_id, event_payload)
        if msg.receiver_id != msg.sender_id:
            await manager.send_event(msg.receiver_id, event_payload)
    return {"status": "updated", "reaction": payload.reaction}

# --- 6. DELETE MESSAGE ---
@router.delete("/message/{message_id}")
async def delete_message(message_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    msg = db.query(Message).filter(Message.id == message_id).first()
    if not msg: raise HTTPException(status_code=404, detail="Message not found")
    if msg.sender_id == current_user.id: msg.deleted_by_sender = True
    elif msg.receiver_id == current_user.id: msg.deleted_by_receiver = True
    else: raise HTTPException(status_code=403, detail="Access denied")
    db.commit()
    await manager.send_event(current_user.id, {
        "event": "message.deleted",
        "conversation_user_id": msg.receiver_id if current_user.id == msg.sender_id else msg.sender_id,
        "message_id": message_id,
    })
    return {"status": "deleted"}

# --- 7. DELETE CONVERSATION ---
@router.delete("/conversation/{other_user_id}")
async def delete_conversation(other_user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    messages = db.query(Message).filter(
        or_(
            and_(Message.sender_id == current_user.id, Message.receiver_id == other_user_id),
            and_(Message.sender_id == other_user_id, Message.receiver_id == current_user.id)
        )
    ).all()

    for msg in messages:
        if msg.sender_id == current_user.id:
            msg.deleted_by_sender = True
        if msg.receiver_id == current_user.id:
            msg.deleted_by_receiver = True

    db.commit()
    await manager.send_event(current_user.id, {
        "event": "conversation.deleted",
        "conversation_user_id": other_user_id,
    })
    return {"status": "conversation_deleted"}
