from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
from models import PostAnswer, PostPrompt, PostRating, User
from routers.auth import get_current_user
from schemas.post_schema import AnswerInput, RatingInput
from services.policy import require_post
from services.post_prompts import prompt_state
from services.squads import insert_once

router = APIRouter(prefix='/posts', tags=['Post attachments'])


def require_prompt(db, user, post_id, kind):
    require_post(db, user, post_id)
    row = db.get(PostPrompt, post_id)
    if not row or row.kind != kind:
        raise HTTPException(404, 'Attachment unavailable')
    return row


@router.post('/{post_id}/rate')
def rate(post_id: int, payload: RatingInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    prompt = require_prompt(db, user, post_id, 'rate')
    insert_once(db, PostRating, {'post_id': post_id, 'user_id': user.id, 'score': payload.score}, ['post_id', 'user_id'])
    rating = db.get(PostRating, (post_id, user.id))
    rating.score = payload.score
    db.commit()
    return prompt_state(db, prompt, user.id)


@router.post('/{post_id}/answers')
def answer(post_id: int, payload: AnswerInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    prompt = require_prompt(db, user, post_id, 'ask')
    now = datetime.now(timezone.utc)
    created = insert_once(db, PostAnswer, {'post_id': post_id, 'user_id': user.id, 'content': payload.content,
                                          'updated_at': now}, ['post_id', 'user_id'])
    if not created.rowcount:
        row = db.get(PostAnswer, (post_id, user.id))
        if row.content != payload.content:
            row.content = payload.content
            row.updated_at = now
    db.commit()
    return prompt_state(db, prompt, user.id)
