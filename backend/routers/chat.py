import asyncio
from datetime import timedelta, timezone
from base64 import b64encode
from time import monotonic
from typing import List, Literal
from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException, Depends, WebSocket, WebSocketDisconnect, Query, UploadFile, File, Request
from sqlalchemy import or_, and_, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload
from starlette.concurrency import run_in_threadpool
from database import get_db, SessionLocal
from config import REDIS_URL, SECRET_KEY
from services.chat_broker import ChatBroker
from models import Message, User, MessageReaction, PingThread, MediaAsset, Post, Deal
from schemas.chat_schema import MessageCreate, MessageResponse, InboxItem, MessageReactionUpdate, PingCreate
from routers.auth import get_current_user, get_user_from_token
from services.policy import require_user, blocked_clause, visible_posts

from services.ping import can_ping, now, pair_clause, pending_for, streak, synced, thread_key, unexpired
from services import ping_media, post_media
from services.media_storage import serve_media
from services.security import throttle
from services.squads import insert_once

router = APIRouter(prefix='/chat', tags=['Chat'])
ping_router = APIRouter(prefix='/chats', tags=['Chat'])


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
                viewer = get_user_from_token(self.tokens[socket], db)
                peer = payload.get('conversation_user_id')
                if peer is not None and payload.get('event') not in {'conversation.deleted', 'conversation.unavailable'}:
                    try:
                        require_user(db, viewer, peer)
                    except HTTPException:
                        continue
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
broker = ChatBroker(REDIS_URL, manager.send_event, SessionLocal, namespace_key=SECRET_KEY)


def serialize_message(message, sender_username, db=None, viewer=None):
    timestamp = message.timestamp
    if timestamp and not timestamp.tzinfo:
        timestamp = timestamp.replace(tzinfo=timezone.utc)
    expiry = message.expires_at
    if expiry and not expiry.tzinfo:
        expiry = expiry.replace(tzinfo=timezone.utc)
    reactions = [{'user_id': row.user_id, 'reaction': row.reaction} for row in message.reactions]
    preview = None
    if db is not None and viewer:
        if message.shared_post_id:
            post = visible_posts(db, viewer).filter(Post.id == message.shared_post_id).first()
            if post:
                preview = {'type': 'post', 'id': post.id, 'title': (post.content or 'Media post')[:120]}
        if message.shared_deal_id:
            from routers.deals import open_deal
            deal = db.query(Deal).filter(Deal.id == message.shared_deal_id, *open_deal(now()),
                                         ~blocked_clause(viewer.id, Deal.business_id)).first()
            if deal:
                preview = {'type': 'deal', 'id': deal.id, 'title': deal.title, 'subtitle': deal.discount_label}
    return {'id': message.id, 'content': message.content, 'timestamp': timestamp.isoformat() if timestamp else None,
        'sender_id': message.sender_id, 'receiver_id': message.receiver_id, 'sender_username': sender_username,
        'reply_to_id': message.reply_to_id, 'client_id': message.client_id,
        'reaction': reactions[0]['reaction'] if reactions else None, 'reactions': reactions,
        'expires_at': expiry.isoformat() if expiry else None, 'is_read': message.is_read,
        'media_kind': message.media_kind, 'view_once': message.view_once, 'viewed': bool(message.viewed_at),
        'shared_post_id': message.shared_post_id, 'shared_deal_id': message.shared_deal_id, 'shared_preview': preview}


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
        last_typing = 0.0
        while True:
            payload = await asyncio.wait_for(websocket.receive_json(), timeout=60)
            get_user_from_token(token, db)
            db.rollback()
            if isinstance(payload, dict) and payload.get('type') == 'ping':
                await websocket.send_json({'event': 'chat.pong'})
            elif isinstance(payload, dict) and payload.get('type') == 'typing' and monotonic() - last_typing >= 1.5:
                last_typing = monotonic()
                other = payload.get('other_user_id')
                if type(other) is not int or other <= 0 or other == user_id:
                    continue
                allowed = get_user_from_token(token, db)
                thread = db.get(PingThread, thread_key(user_id, other))
                if thread and thread.state != 'accepted':
                    db.rollback()
                    continue
                if not db.query(Message.id).filter(pair_clause(user_id, other), unexpired()).first():
                    db.rollback()
                    continue
                try:
                    require_user(db, allowed, other)
                except HTTPException:
                    db.rollback()
                    continue
                await broker.publish(db, other, {'event': 'conversation.typing', 'conversation_user_id': user_id})
                db.rollback()
    except (HTTPException, asyncio.TimeoutError, ValueError, TypeError):
        await websocket.close(code=4401)
    except WebSocketDisconnect:
        pass
    finally:
        if user_id is not None:
            manager.disconnect(user_id, websocket)


def message_visible_clause(user_id):
    return and_(unexpired(), or_(and_(Message.sender_id == user_id, Message.deleted_by_sender == False),
        and_(Message.receiver_id == user_id, Message.deleted_by_receiver == False)))


def accessible_message(db, user, message_id):
    message = db.query(Message).filter(Message.id == message_id, message_visible_clause(user.id)).first()
    if not message:
        raise HTTPException(404, 'Message not found')
    require_user(db, user, message.receiver_id if message.sender_id == user.id else message.sender_id)
    return message


def squad_unread(db, user):
    from models import Post, SquadMember, SquadMessage
    from services.policy import visible_user_clause, post_visibility_clause

    return db.query(SquadMessage).join(SquadMember, SquadMember.post_id == SquadMessage.post_id).join(
        User, User.id == SquadMessage.sender_id).join(Post, Post.id == SquadMessage.post_id).filter(
        SquadMember.user_id == user.id, SquadMessage.id > SquadMember.last_read_id,
        SquadMessage.sender_id != user.id, visible_user_clause(user.id), post_visibility_clause(user.id))


@router.get('/unread_count')
def unread(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    count = db.query(Message).filter(unexpired(), Message.receiver_id == current_user.id, Message.is_read == False,
        Message.deleted_by_receiver == False, ~blocked_clause(current_user.id, Message.sender_id),
        Message.sender_id.in_(db.query(User.id).filter(User.is_active == True))).count()
    return {'count': count + squad_unread(db, current_user).count()}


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
        'profile_image_url': u.profile_image_url, 'last_message': m.content or {'photo': 'Photo', 'voice': 'Voice ping'}.get(m.media_kind, 'Shared link'),
        'timestamp': m.timestamp if m.timestamp.tzinfo else m.timestamp.replace(tzinfo=timezone.utc),
        'is_read': m.is_read, 'last_msg_sender_id': m.sender_id,
        'is_request': pending_for(db.get(PingThread, thread_key(current_user.id, u.id)), current_user.id)} for m, u in rows]


@ping_router.post('/ping', response_model=MessageResponse)
async def ping(msg: PingCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return await send(msg.receiver_id, msg, db, current_user)


@router.post('/{receiver_id}', response_model=MessageResponse)
async def send(receiver_id: int, msg: MessageCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if receiver_id == current_user.id:
        raise HTTPException(400, 'Cannot message yourself')
    recipient = require_user(db, current_user, receiver_id)
    if not can_ping(db, current_user, recipient):
        raise HTTPException(403, 'This account is not accepting your pings')
    sender_id = current_user.id

    def previous():
        return db.query(Message).filter(Message.sender_id == sender_id, Message.client_id == msg.client_id).first() if msg.client_id else None

    def repeated(existing):
        if existing.receiver_id != receiver_id or existing.deleted_by_sender or (
            existing.expires_at and (existing.expires_at.replace(tzinfo=timezone.utc) if not existing.expires_at.tzinfo else existing.expires_at) <= now()
        ):
            raise HTTPException(409, 'This request ID was already used')
        return serialize_message(existing, current_user.username, db, current_user)

    existing = previous()
    if existing:
        return repeated(existing)
    throttle(db, 'ping-send', str(sender_id), 40, 60)
    key = thread_key(sender_id, receiver_id)
    legacy = db.query(Message.id).filter(pair_clause(sender_id, receiver_id)).first() is not None
    if msg.reply_to_id:
        original = accessible_message(db, current_user, msg.reply_to_id)
        if {original.sender_id, original.receiver_id} != {sender_id, receiver_id}:
            raise HTTPException(422, 'Reply must belong to this conversation')
    if msg.shared_post_id and not visible_posts(db, current_user).filter(Post.id == msg.shared_post_id).first():
        raise HTTPException(404, 'Post not found')
    if msg.shared_deal_id:
        from routers.deals import open_deal
        if not db.query(Deal.id).filter(Deal.id == msg.shared_deal_id, *open_deal(now()),
                                      ~blocked_clause(sender_id, Deal.business_id)).first():
            raise HTTPException(404, 'Deal not found')
    key_fields = {'low_id': key[0], 'high_id': key[1]}
    state = 'accepted' if legacy or synced(db, receiver_id, sender_id) else 'pending'
    insert_once(db, PingThread, {**key_fields, 'requester_id': sender_id, 'state': state}, ['low_id', 'high_id'])
    thread = db.query(PingThread).filter_by(**key_fields).with_for_update().one()
    existing = previous()
    if existing:
        return repeated(existing)
    if thread.state == 'rejected' and thread.requester_id == sender_id:
        raise HTTPException(403, 'Ping request was declined')
    if thread.state != 'accepted' and thread.requester_id != sender_id:
        if thread.state == 'pending':
            raise HTTPException(409, 'Accept this Ping Request first')
        thread.requester_id = sender_id
        thread.state = state
    asset = None
    grant = None
    if msg.media_key:
        grant = post_media.validate_grant(current_user, msg.media_key)
        if db.query(MediaAsset.filename).filter_by(upload_id=grant['key']).first():
            raise HTTPException(409, 'Upload already used')
        asset = await run_in_threadpool(ping_media.photo, grant, sender_id)
        db.add(asset)
    elif msg.voice_key:
        asset = db.query(MediaAsset).filter_by(filename=msg.voice_key).with_for_update().first()
        if not asset or asset.owner_id != sender_id or not asset.filename.startswith('ping-') or asset.content_type != 'audio/mp4' or db.query(Message.id).filter_by(media_key=asset.filename).first():
            raise HTTPException(422, 'Voice upload unavailable')
    message = Message(content=msg.content.strip(), sender_id=sender_id, receiver_id=receiver_id,
        reply_to_id=msg.reply_to_id, client_id=msg.client_id, expires_at=now() + timedelta(hours=24) if thread.vanish_mode else None,
        media_key=asset.filename if asset else None, media_kind=('photo' if grant else 'voice') if asset else None,
        view_once=msg.view_once, shared_post_id=msg.shared_post_id, shared_deal_id=msg.shared_deal_id)
    try:
        if grant:
            db.flush()
        db.add(message)
        db.commit()
    except Exception as error:
        db.rollback()
        if grant and asset:
            try:
                await run_in_threadpool(post_media.discard_media, asset)
            except Exception:
                pass
        if isinstance(error, IntegrityError):
            existing = previous()
            if existing:
                return repeated(existing)
            raise HTTPException(409, 'Ping conflicts with an existing request') from error
        raise
    if grant:
        try:
            await run_in_threadpool(post_media.discard_pending, grant)
        except Exception:
            pass
    payload = serialize_message(message, current_user.username, db, current_user)
    other_payload = serialize_message(message, current_user.username, db, recipient)
    await broker.publish(db, receiver_id, {'event': 'message.new', 'conversation_user_id': sender_id, 'message': other_payload})
    await broker.publish(db, sender_id, {'event': 'message.new', 'conversation_user_id': receiver_id, 'message': payload})
    return payload


@router.get('/squads')
def squad_inbox(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    from models import Post, SquadMember
    from services.policy import visible_posts

    posts = visible_posts(db, user).join(SquadMember, SquadMember.post_id == Post.id).filter(
        SquadMember.user_id == user.id).order_by(Post.id.desc()).limit(100)
    from models import SquadMessage
    from services.policy import visible_user_clause
    rows = []
    for post in posts:
        latest = db.query(SquadMessage).join(User, User.id == SquadMessage.sender_id).filter(
            SquadMessage.post_id == post.id, visible_user_clause(user.id)).order_by(SquadMessage.id.desc()).first()
        rows.append({'id': post.id, 'title': (post.content or 'Project squad')[:70],
                     'last_message': latest.content if latest else None,
                     'timestamp': pack_squad_message(latest, '')['timestamp'] if latest else None,
                     'unread_count': squad_unread(db, user).filter(SquadMessage.post_id == post.id).count()})
    return rows


@router.get('/{other_user_id}', response_model=List[MessageResponse])
async def conversation(other_user_id: int, before_id: int | None = Query(None, gt=0), limit: int = Query(100, ge=1, le=100),
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    require_user(db, current_user, other_user_id)
    query = db.query(Message).filter(message_visible_clause(current_user.id), or_(
        and_(Message.sender_id == current_user.id, Message.receiver_id == other_user_id),
        and_(Message.sender_id == other_user_id, Message.receiver_id == current_user.id)))
    if before_id:
        query = query.filter(Message.id < before_id)
    messages = query.options(selectinload(Message.reactions), selectinload(Message.sender)).order_by(Message.id.desc()).limit(limit).all()[::-1]
    return [serialize_message(m, m.sender.username, db, current_user) for m in messages]


class ReadMessages(BaseModel):
    message_ids: list[int] = Field(min_length=1, max_length=100)


@router.post('/conversations/{conversation_id}/read')
async def mark_conversation_read(conversation_id: int, payload: ReadMessages, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    require_user(db, current_user, conversation_id)
    thread = db.get(PingThread, thread_key(current_user.id, conversation_id))
    if thread and thread.state != 'accepted':
        return {'message_ids': []}
    changed = list(db.execute(update(Message).where(
        unexpired(),
        Message.receiver_id == current_user.id,
        Message.sender_id == conversation_id,
        Message.id.in_(payload.message_ids),
        Message.deleted_by_receiver == False,
        Message.is_read == False,
    ).values(is_read=True).returning(Message.id)).scalars())
    db.commit()
    if changed:
        await broker.publish(db, conversation_id, {'event': 'conversation.read', 'conversation_user_id': current_user.id, 'message_ids': changed})
    return {'message_ids': changed}


@router.post('/message/{message_id}/react')
async def react(message_id: int, payload: MessageReactionUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    message = accessible_message(db, current_user, message_id)
    other = message.receiver_id if message.sender_id == current_user.id else message.sender_id
    thread = db.get(PingThread, thread_key(current_user.id, other))
    if pending_for(thread, current_user.id):
        raise HTTPException(409, 'Accept this Ping Request first')
    key = (message_id, current_user.id)
    if payload.reaction:
        insert_once(db, MessageReaction, {'message_id': message_id, 'user_id': current_user.id,
                                         'reaction': payload.reaction}, ['message_id', 'user_id'])
        db.get(MessageReaction, key).reaction = payload.reaction
    elif row := db.get(MessageReaction, key):
        db.delete(row)
    db.commit()
    reactions = [{'user_id': row.user_id, 'reaction': row.reaction} for row in message.reactions]
    for recipient, other in ((message.sender_id, message.receiver_id), (message.receiver_id, message.sender_id)):
        await broker.publish(db, recipient, {'event': 'message.reaction', 'conversation_user_id': other,
            'message_id': message_id, 'reaction': payload.reaction, 'reactions': reactions})
    return {'status': 'updated', 'reaction': payload.reaction, 'reactions': reactions}


@router.delete('/message/{message_id}')
async def delete_message(message_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    message = accessible_message(db, current_user, message_id)
    other = message.receiver_id if message.sender_id == current_user.id else message.sender_id
    if message.sender_id == current_user.id: message.deleted_by_sender = True
    else: message.deleted_by_receiver = True
    db.commit()
    await broker.publish(db, current_user.id, {'event': 'message.deleted', 'conversation_user_id': other, 'message_id': message_id})
    return {'status': 'deleted'}


@router.delete('/conversation/{other_user_id}')
async def delete_conversation(other_user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # Deleting one's own history remains possible after a block.
    db.query(Message).filter(Message.sender_id == current_user.id, Message.receiver_id == other_user_id).update({Message.deleted_by_sender: True})
    db.query(Message).filter(Message.receiver_id == current_user.id, Message.sender_id == other_user_id).update({Message.deleted_by_receiver: True})
    db.commit()
    await broker.publish(db, current_user.id, {'event': 'conversation.deleted', 'conversation_user_id': other_user_id})
    return {'status': 'conversation_deleted'}


@router.get('/squads/{post_id}/messages')
def squad_messages(post_id: int, before_id: int | None = Query(None, gt=0),
                   db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    from models import SquadMessage
    from services.policy import visible_user_clause
    from services.squads import require_squad

    post = require_squad(db, user, post_id)
    query = db.query(SquadMessage, User.username).join(User, User.id == SquadMessage.sender_id).filter(
        SquadMessage.post_id == post.id, visible_user_clause(user.id))
    if before_id is not None:
        query = query.filter(SquadMessage.id < before_id)
    return {'title': (post.content or 'Project squad')[:70],
            'messages': [pack_squad_message(row, name) for row, name in reversed(query.order_by(SquadMessage.id.desc()).limit(100).all())]}


class SquadMessageInput(BaseModel):
    content: str = Field(min_length=1, max_length=4000)
    client_id: str = Field(min_length=1, max_length=80)


def pack_squad_message(row, name):
    timestamp = row.created_at
    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)
    return {'id': row.id, 'content': row.content, 'sender_id': row.sender_id, 'sender_username': name,
            'client_id': row.client_id, 'timestamp': timestamp.isoformat()}


@router.post('/squads/{post_id}/messages')
def send_squad_message(post_id: int, message: SquadMessageInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    from models import SquadMessage
    from services.squads import insert_once, require_squad

    require_squad(db, user, post_id)
    content = message.content.strip()
    if not content:
        raise HTTPException(422, 'Message cannot be empty')
    key = {'post_id': post_id, 'sender_id': user.id, 'client_id': message.client_id}
    insert_once(db, SquadMessage, {**key, 'content': content}, list(key))
    saved = db.query(SquadMessage).filter_by(**key).one()
    if saved.content != content:
        raise HTTPException(409, 'Message ID already used')
    result = pack_squad_message(saved, user.username)
    db.commit()
    return result


class SquadReadInput(BaseModel):
    message_id: int = Field(gt=0)


@router.post('/squads/{post_id}/read')
def mark_squad_read(post_id: int, payload: SquadReadInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    from models import SquadMember, SquadMessage
    from services.policy import visible_user_clause
    from services.squads import require_squad
    from sqlalchemy import update

    require_squad(db, user, post_id)
    if not db.query(SquadMessage.id).join(User, User.id == SquadMessage.sender_id).filter(
        SquadMessage.id == payload.message_id, SquadMessage.post_id == post_id, visible_user_clause(user.id)).first():
        raise HTTPException(404, 'Message not found')
    db.execute(update(SquadMember).where(SquadMember.user_id == user.id, SquadMember.post_id == post_id,
               SquadMember.last_read_id < payload.message_id).values(last_read_id=payload.message_id))
    db.commit()
    return {'status': 'read'}


@router.get('/conversations/{other_id}/ping')
def ping_state(other_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_user(db, user, other_id)
    thread = db.get(PingThread, thread_key(user.id, other_id))
    existing = db.query(Message.id).filter(pair_clause(user.id, other_id), message_visible_clause(user.id)).first() if not thread else None
    state = thread.state if thread else 'accepted' if existing else 'none'
    return {'state': state, 'incoming': pending_for(thread, user.id),
            'vanish_mode': bool(thread and thread.vanish_mode), 'streak': streak(db, user.id, other_id)}


class VanishInput(BaseModel):
    vanish_mode: bool


@router.put('/conversations/{other_id}/vanish')
async def set_vanish(other_id: int, payload: VanishInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_user(db, user, other_id)
    key = thread_key(user.id, other_id)
    if not db.query(Message.id).filter(pair_clause(user.id, other_id), message_visible_clause(user.id)).first():
        raise HTTPException(404, 'Conversation not found')
    fields = {'low_id': key[0], 'high_id': key[1]}
    insert_once(db, PingThread, {**fields, 'state': 'accepted'}, ['low_id', 'high_id'])
    thread = db.query(PingThread).filter_by(**fields).with_for_update().one()
    if thread.state != 'accepted':
        raise HTTPException(409, 'Accept the Ping Request first')
    thread.vanish_mode = payload.vanish_mode
    db.commit()
    await broker.publish(db, other_id, {'event': 'conversation.settings', 'conversation_user_id': user.id})
    return {'vanish_mode': payload.vanish_mode}


@router.post('/requests/{other_id}/{action}')
async def decide_request(other_id: int, action: Literal['accept', 'delete'], db: Session = Depends(get_db),
                         user: User = Depends(get_current_user)):
    require_user(db, user, other_id)
    low, high = thread_key(user.id, other_id)
    thread = db.query(PingThread).filter_by(low_id=low, high_id=high).with_for_update().first()
    if not pending_for(thread, user.id):
        raise HTTPException(404, 'Ping Request not found')
    thread.state = 'accepted' if action == 'accept' else 'rejected'
    if action == 'delete':
        db.query(Message).filter(Message.sender_id == other_id, Message.receiver_id == user.id).update(
            {Message.deleted_by_receiver: True}, synchronize_session=False)
    db.commit()
    await broker.publish(db, other_id, {'event': 'conversation.settings', 'conversation_user_id': user.id})
    return {'state': thread.state}


@router.post('/media/voice', status_code=201)
async def upload_voice(file: UploadFile = File(...), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    throttle(db, 'ping-voice', str(user.id), 12, 60)
    raw = await file.read(ping_media.VOICE_LIMIT + 1)
    if not raw or len(raw) > ping_media.VOICE_LIMIT:
        raise HTTPException(413, 'Voice upload too large')
    asset = await run_in_threadpool(ping_media.voice, raw, user.id)
    try:
        db.add(asset)
        db.commit()
    except Exception:
        await run_in_threadpool(post_media.discard_media, asset)
        raise
    return {'voice_key': asset.filename}


def attachment(db, user, message_id):
    message = accessible_message(db, user, message_id)
    other = message.receiver_id if message.sender_id == user.id else message.sender_id
    if pending_for(db.get(PingThread, thread_key(user.id, other)), user.id):
        raise HTTPException(409, 'Accept this Ping Request first')
    asset = db.get(MediaAsset, message.media_key) if message.media_key else None
    if not asset or not asset.filename.startswith('ping-'):
        raise HTTPException(404, 'Attachment not found')
    return message, asset


@router.api_route('/message/{message_id}/media', methods=['GET', 'HEAD'])
def read_media(message_id: int, request: Request, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    message, asset = attachment(db, user, message_id)
    if message.view_once:
        raise HTTPException(404, 'Attachment not found')
    return serve_media(db, asset.filename, asset.content_type, request, asset=asset)


@router.post('/message/{message_id}/view-once')
def view_once(message_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    message, asset = attachment(db, user, message_id)
    if not message.view_once or message.receiver_id != user.id or message.viewed_at:
        raise HTTPException(404, 'Attachment not found')
    result = db.execute(update(Message).where(Message.id == message_id, Message.viewed_at.is_(None),
        Message.receiver_id == user.id, Message.deleted_by_receiver.is_(False), unexpired()).values(viewed_at=now()))
    if not result.rowcount:
        raise HTTPException(404, 'Attachment not found')
    photo = ping_media.photo_bytes(asset)
    db.commit()
    from fastapi.responses import JSONResponse
    return JSONResponse({'photo': b64encode(photo).decode('ascii')}, headers={'Cache-Control': 'private, no-store'})
