from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from typing import Literal
from sqlalchemy import or_, and_
from sqlalchemy.orm import Session
from database import get_db
from models import User, Block, Follow, FollowRequest, Report
from routers.auth import get_current_user
from services.policy import require_user, require_post
from services.security import throttle

router = APIRouter(prefix='/safety', tags=['Safety'])


class ReportInput(BaseModel):
    target_type: Literal['user', 'post', 'entry']
    target_id: int = Field(gt=0)
    reason: str = Field(min_length=3, max_length=1000)


@router.get('/blocks')
def blocks(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return [{'id': target.id, 'username': target.username} for target in db.query(User).join(
        Block, Block.blocked_id == User.id).filter(Block.blocker_id == user.id).all()]


@router.put('/blocks/{target_id}')
async def block(target_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if target_id == user.id:
        raise HTTPException(400, 'Cannot block yourself')
    if not db.get(User, target_id):
        raise HTTPException(404, 'User not found')
    if not db.get(Block, (user.id, target_id)):
        db.add(Block(blocker_id=user.id, blocked_id=target_id))
    db.query(Follow).filter(or_(
        and_(Follow.follower_id == user.id, Follow.followed_id == target_id),
        and_(Follow.follower_id == target_id, Follow.followed_id == user.id))).delete(synchronize_session=False)
    db.query(FollowRequest).filter(or_(
        and_(FollowRequest.requester_id == user.id, FollowRequest.target_id == target_id),
        and_(FollowRequest.requester_id == target_id, FollowRequest.target_id == user.id))).delete(synchronize_session=False)
    db.commit()
    # Only peers with an existing conversation receive the generic revocation event.
    from models import Message, PingThread
    from routers.chat import broker
    from services.ping import pair_clause, thread_key

    if db.get(PingThread, thread_key(user.id, target_id)) or db.query(Message.id).filter(pair_clause(user.id, target_id)).first():
        for viewer, peer in ((user.id, target_id), (target_id, user.id)):
            await broker.publish(db, viewer, {'event': 'conversation.unavailable', 'conversation_user_id': peer})
    return {'status': 'blocked'}


@router.delete('/blocks/{target_id}')
def unblock(target_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    db.query(Block).filter(Block.blocker_id == user.id, Block.blocked_id == target_id).delete()
    db.commit()
    return {'status': 'unblocked'}


@router.get('/follow-requests')
def requests(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return [{'id': target.id, 'username': target.username} for target in db.query(User).join(
        FollowRequest, FollowRequest.requester_id == User.id).filter(FollowRequest.target_id == user.id).all()]


@router.put('/follow-requests/{requester_id}')
def accept(requester_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    require_user(db, user, requester_id)
    row = db.get(FollowRequest, (requester_id, user.id))
    if not row:
        raise HTTPException(404, 'Request not found')
    relationship = db.get(Follow, (requester_id, user.id))
    if relationship:
        relationship.private_access_granted = True
    else:
        db.add(Follow(follower_id=requester_id, followed_id=user.id, private_access_granted=True))
    db.delete(row)
    db.commit()
    return {'status': 'accepted'}


@router.delete('/follow-requests/{requester_id}')
def reject(requester_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    db.query(FollowRequest).filter(FollowRequest.requester_id == requester_id, FollowRequest.target_id == user.id).delete()
    db.commit()
    return {'status': 'rejected'}


@router.post('/reports', status_code=201)
def report(payload: ReportInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if payload.target_type == 'post':
        require_post(db, user, payload.target_id)
    elif payload.target_type == 'entry':
        from routers.community import require_entry
        require_entry(db, user, payload.target_id)
    else:
        if not db.get(User, payload.target_id):
            raise HTTPException(404, 'User not found')
    throttle(db, 'report-create', str(user.id), 20, 3600)
    previous = db.query(Report).filter(Report.reporter_id == user.id, Report.target_type == payload.target_type,
        Report.target_id == payload.target_id, Report.status == 'open').first()
    if previous: return {'id': previous.id, 'status': previous.status}
    row = Report(reporter_id=user.id, **payload.model_dump())
    db.add(row)
    db.commit()
    return {'id': row.id, 'status': row.status}
