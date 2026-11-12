import asyncio
from datetime import timezone
from typing import List
from fastapi import APIRouter, HTTPException, Depends, WebSocket, WebSocketDisconnect, Query
from sqlalchemy import or_, and_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from database import get_db
from models import Message, User, MessageReaction, Follow, UserSettings
from schemas.chat_schema import MessageCreate, MessageResponse, InboxItem, MessageReactionUpdate
from routers.auth import get_current_user, get_user_from_token
from services.policy import require_user, blocked_clause, accepted_follow_clause

router = APIRouter(prefix='/chat', tags=['Chat'])


class ChatConnectionManager:
    def __init__(self):
        self.active_connections = {}
        self.tokens = {}

    def connect(self, user_id, websocket, token):
        self.active_connections.setdefault(user_id, set()).add(websocket)
        self.tokens[websocket] = token

    def disconnect(self, user_id, websocket):
        self.active_connections.get(user_id, set()).discard(websocket)
        self.tokens.pop(websocket, None)
        if not self.active_connections.get(user_id):
            self.active_connections.pop(user_id, None)

    async def send_event(self, db, user_id, payload):
        for socket in list(self.active_connections.get(user_id, set())):
            try:
                get_user_from_token(self.tokens[socket], db)
                await socket.send_json(payload)
            except HTTPException:
                try:
                    await socket.close(code=4401)
                except RuntimeError:
                    pass
                self.disconnect(user_id, socket)
            except Exception:
                self.disconnect(user_id, socket)


manager = ChatConnectionManager()


def serialize_message(message, sender_username, reaction=None):
    timestamp = message.timestamp
    if timestamp and not timestamp.tzinfo:
        timestamp = timestamp.replace(tzinfo=timezone.utc)
    return {'id': message.id, 'content': message.content, 'timestamp': timestamp.isoformat() if timestamp else None,
        'sender_id': message.sender_id, 'receiver_id': message.receiver_id, 'sender_username': sender_username,
        'reply_to_id': message.reply_to_id, 'client_id': message.client_id, 'reaction': reaction, 'is_read': message.is_read}


@router.websocket('/ws')
async def chat_socket(websocket: WebSocket, db: Session = Depends(get_db)):
    # Authenticate in the first frame rather than leaking bearer tokens in query strings/logs.
    await websocket.accept()
    user_id = None
    try:
        payload = await asyncio.wait_for(websocket.receive_json(), timeout=5)
        token = payload.get('token', '') if isinstance(payload, dict) else ''
        user = get_user_from_token(token, db)
        user_id = user.id
        db.rollback()
        manager.connect(user_id, websocket, token)
        await websocket.send_json({'event': 'chat.ready', 'user_id': user_id})
        while True:
            payload = await asyncio.wait_for(websocket.receive_json(), timeout=60)
            get_user_from_token(token, db)
            db.rollback()
            if isinstance(payload, dict) and payload.get('type') == 'ping':
                await websocket.send_json({'event': 'chat.pong'})
    except (HTTPException, asyncio.TimeoutError, ValueError, TypeError):
        await websocket.close(code=4401)
    except WebSocketDisconnect:
        pass
    finally:
        if user_id is not None:
            manager.disconnect(user_id, websocket)


def message_visible_clause(user_id):
    return or_(and_(Message.sender_id == user_id, Message.deleted_by_sender == False),
        and_(Message.receiver_id == user_id, Message.deleted_by_receiver == False))


def accessible_message(db, user, message_id):
    message = db.query(Message).filter(Message.id == message_id, message_visible_clause(user.id)).first()
    if not message:
        raise HTTPException(404, 'Message not found')
    require_user(db, user, message.receiver_id if message.sender_id == user.id else message.sender_id)
    return message


@router.get('/unread_count')
def unread(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    count = db.query(Message).filter(Message.receiver_id == current_user.id, Message.is_read == False,
        Message.deleted_by_receiver == False, ~blocked_clause(current_user.id, Message.sender_id),
        Message.sender_id.in_(db.query(User.id).filter(User.is_active == True))).count()
    return {'count': count}


@router.get('/inbox', response_model=List[InboxItem])
def inbox(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    from sqlalchemy import case, func
    other_id = case((Message.sender_id == current_user.id, Message.receiver_id), else_=Message.sender_id)
    ranked = db.query(Message.id.label('message_id'), func.row_number().over(
        partition_by=other_id, order_by=(Message.timestamp.desc(), Message.id.desc())).label('position')).filter(
        message_visible_clause(current_user.id), ~blocked_clause(current_user.id, other_id)).subquery()
    rows = db.query(Message, User).join(ranked, Message.id == ranked.c.message_id).join(User, User.id == other_id).filter(
        ranked.c.position == 1, User.is_active == True).order_by(Message.timestamp.desc(), Message.id.desc()).limit(100).all()
    return [{'other_user_id': u.id, 'username': u.username, 'full_name': u.full_name,
        'profile_image_url': u.profile_image_url, 'last_message': m.content,
        'timestamp': m.timestamp if m.timestamp.tzinfo else m.timestamp.replace(tzinfo=timezone.utc),
        'is_read': m.is_read, 'last_msg_sender_id': m.sender_id} for m, u in rows]


@router.post('/{receiver_id}', response_model=MessageResponse)
async def send(receiver_id: int, msg: MessageCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if receiver_id == current_user.id:
        raise HTTPException(400, 'Cannot message yourself')
    require_user(db, current_user, receiver_id)
    settings = db.get(UserSettings, receiver_id)
    # The recipient decides who is in their circle; a sender cannot bypass this by following them.
    if settings and not settings.allow_message_requests and not db.query(Follow).filter(Follow.follower_id == receiver_id, Follow.followed_id == current_user.id, accepted_follow_clause()).first():
        raise HTTPException(403, 'This user is only accepting messages from their circle')
    if msg.reply_to_id:
        original = accessible_message(db, current_user, msg.reply_to_id)
        if {original.sender_id, original.receiver_id} != {current_user.id, receiver_id}:
            raise HTTPException(422, 'Reply must belong to this conversation')
    if not msg.content.strip():
        raise HTTPException(422, 'Message cannot be empty')
    def previous():
        return db.query(Message).filter(Message.sender_id == current_user.id, Message.client_id == msg.client_id).first() if msg.client_id else None
    existing = previous()
    if existing:
        if existing.receiver_id != receiver_id or existing.deleted_by_sender:
            raise HTTPException(409, 'This request ID was already used')
        return serialize_message(existing, current_user.username, existing.reaction_entry.reaction if existing.reaction_entry else None)
    message = Message(content=msg.content, sender_id=current_user.id, receiver_id=receiver_id,
        reply_to_id=msg.reply_to_id, client_id=msg.client_id)
    db.add(message)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = previous()
        if not existing or existing.receiver_id != receiver_id or existing.deleted_by_sender:
            raise HTTPException(409, 'Message request conflicts with an existing request')
        return serialize_message(existing, current_user.username)
    db.refresh(message)
    payload = serialize_message(message, current_user.username)
    await manager.send_event(db, receiver_id, {'event': 'message.new', 'conversation_user_id': current_user.id, 'message': payload})
    await manager.send_event(db, current_user.id, {'event': 'message.new', 'conversation_user_id': receiver_id, 'message': payload})
    return payload


@router.get('/{other_user_id}', response_model=List[MessageResponse])
async def conversation(other_user_id: int, before_id: int | None = Query(None, gt=0), limit: int = Query(100, ge=1, le=100),
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    require_user(db, current_user, other_user_id)
    query = db.query(Message).filter(message_visible_clause(current_user.id), or_(
        and_(Message.sender_id == current_user.id, Message.receiver_id == other_user_id),
        and_(Message.sender_id == other_user_id, Message.receiver_id == current_user.id)))
    if before_id:
        query = query.filter(Message.id < before_id)
    messages = query.order_by(Message.id.desc()).limit(limit).all()[::-1]
    unread_ids = [m.id for m in messages if m.receiver_id == current_user.id and not m.is_read]
    if unread_ids:
        db.query(Message).filter(Message.id.in_(unread_ids)).update({Message.is_read: True}, synchronize_session='fetch')
        db.commit()
        await manager.send_event(db, other_user_id, {'event': 'conversation.read', 'conversation_user_id': current_user.id, 'message_ids': unread_ids})
    return [serialize_message(m, m.sender.username, m.reaction_entry.reaction if m.reaction_entry else None) for m in messages]


@router.post('/message/{message_id}/react')
async def react(message_id: int, payload: MessageReactionUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    message = accessible_message(db, current_user, message_id)
    existing = db.get(MessageReaction, message_id)
    reaction = payload.reaction
    if existing and (not reaction or (existing.user_id == current_user.id and existing.reaction == reaction)):
        db.delete(existing); reaction = None
    elif existing:
        existing.user_id = current_user.id; existing.reaction = reaction
    elif reaction:
        db.add(MessageReaction(message_id=message_id, user_id=current_user.id, reaction=reaction))
    db.commit()
    for recipient, other in ((message.sender_id, message.receiver_id), (message.receiver_id, message.sender_id)):
        await manager.send_event(db, recipient, {'event': 'message.reaction', 'conversation_user_id': other,
            'message_id': message_id, 'reaction': reaction})
    return {'status': 'updated', 'reaction': reaction}


@router.delete('/message/{message_id}')
async def delete_message(message_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    message = accessible_message(db, current_user, message_id)
    other = message.receiver_id if message.sender_id == current_user.id else message.sender_id
    if message.sender_id == current_user.id: message.deleted_by_sender = True
    else: message.deleted_by_receiver = True
    db.commit()
    await manager.send_event(db, current_user.id, {'event': 'message.deleted', 'conversation_user_id': other, 'message_id': message_id})
    return {'status': 'deleted'}


@router.delete('/conversation/{other_user_id}')
async def delete_conversation(other_user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # Deleting one's own history remains possible after a block.
    db.query(Message).filter(Message.sender_id == current_user.id, Message.receiver_id == other_user_id).update({Message.deleted_by_sender: True})
    db.query(Message).filter(Message.receiver_id == current_user.id, Message.sender_id == other_user_id).update({Message.deleted_by_receiver: True})
    db.commit()
    await manager.send_event(db, current_user.id, {'event': 'conversation.deleted', 'conversation_user_id': other_user_id})
    return {'status': 'conversation_deleted'}
