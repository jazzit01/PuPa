from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from database import get_db
from models import User
from routers.auth import get_current_user
from services.campus_buzz import leaderboard

router = APIRouter(prefix='/campus', tags=['Campus'])


@router.get('/buzz')
def campus_buzz(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return leaderboard(db, datetime.now(timezone.utc), user.id)
