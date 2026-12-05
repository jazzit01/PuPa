"""Rolling campus rankings from publicly visible posts and engagement."""
import asyncio
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timedelta, timezone
import logging
import os
from zoneinfo import ZoneInfo

from sqlalchemy import distinct, func, literal, select, union_all

from database import SessionLocal
from models import CampusBuzzDelivery, CatalogItem, Comment, Post, PostReaction, PushToken, User
from services.policy import blocked_clause, post_visibility_clause, profile_audience_clause
from services.push import submit_push
from services.squads import insert_once

WINDOW = timedelta(hours=2)
QUIET_ZONE = ZoneInfo('Asia/Kolkata')
log = logging.getLogger(__name__)


def rank_campuses(db, end, viewer_id=0):
    start = end - WINDOW
    visible = post_visibility_clause(viewer_id, public_only=True)
    events = union_all(
        select(Post.user_id.label('actor'), literal(0).label('takes'), literal(0).label('vibes'))
        .where(visible, Post.created_at >= start, Post.created_at < end),
        select(Comment.user_id, literal(1), literal(0)).join(Post, Post.id == Comment.post_id)
        .where(visible, Comment.is_deleted.is_(False), Comment.created_at >= start, Comment.created_at < end),
        select(PostReaction.user_id, literal(0), literal(1)).join(Post, Post.id == PostReaction.post_id)
        .where(visible, PostReaction.buzz_at >= start, PostReaction.buzz_at < end),
    ).subquery()
    active = func.count(distinct(events.c.actor))
    takes = func.sum(events.c.takes)
    vibes = func.sum(events.c.vibes)
    score = 3 * active + 2 * takes + vibes
    rows = db.execute(select(CatalogItem.id, CatalogItem.name, active, takes, vibes, score)
        .select_from(events).join(User, User.id == events.c.actor)
        .join(CatalogItem, CatalogItem.id == User.student_campus_id)
        .where(User.is_active.is_(True), User.student_verified_at.is_not(None),
               profile_audience_clause(User.id, viewer_id, public_only=True), ~blocked_clause(viewer_id, User.id),
               CatalogItem.kind == 'college', CatalogItem.is_active.is_(True))
        .group_by(CatalogItem.id, CatalogItem.name).order_by(score.desc(), CatalogItem.id)).all()
    return [dict(campus_id=campus_id, name=name, active_users=users, takes=t, vibes=v,
                 buzz_score=points, rank=rank) for rank, (campus_id, name, users, t, v, points) in enumerate(rows, 1)]


def leaderboard(db, now, viewer_id=0):
    current = rank_campuses(db, now, viewer_id)
    previous = rank_campuses(db, now - WINDOW, viewer_id)
    ranks = {row['campus_id']: row['rank'] for row in previous}
    for row in current[:10]:
        before = ranks.get(row['campus_id'])
        row['rank_delta'] = before - row['rank'] if before else None
    leader = current[0] if current else None
    short_name = ' '.join(leader['name'].split()[:2])[:27].strip() if leader else ''
    return {'leader': leader, 'badge_text': f'{short_name} #1' if leader else None, 'leaderboard': current[:10]}


def send_buzz(now):
    local = now.astimezone(QUIET_ZONE)
    if not 9 <= local.hour < 21:
        return
    with SessionLocal() as db:
        current = rank_campuses(db, now)
        previous = rank_campuses(db, now - WINDOW)
        if not current or not previous:
            return
        leader, former = current[0], previous[0]
        prior_scores = {row['campus_id']: row['buzz_score'] for row in previous}
        surging = next((row for row in current[:10]
                        if row['buzz_score'] >= max(10, 2 * prior_scores.get(row['campus_id'], 0))), None)
        if leader['campus_id'] != former['campus_id']:
            headline = f"🔥 {leader['name'][:80]} just took #1 on WSON Buzz"
            targets = (User.student_campus_id != leader['campus_id'] if surging == leader
                       else User.student_campus_id == former['campus_id'])
        elif surging:
            headline = f"⚡ {surging['name'][:80]} is surging on WSON Buzz"
            targets = User.student_campus_id != surging['campus_id']
        else:
            return
        rows = db.execute(select(User.id, PushToken.token).join(PushToken, PushToken.user_id == User.id)
            .where(targets, User.student_verified_at.is_not(None), User.is_active.is_(True),
                   PushToken.session_version == User.session_version,
                   ~select(CampusBuzzDelivery.user_id).where(CampusBuzzDelivery.user_id == User.id,
                                                              CampusBuzzDelivery.day == local.date()).exists())
            .order_by(User.id, PushToken.token).limit(300)).all()
        tokens = []
        for user_id, token in rows:
            # One device per user and one alert per day, even across API workers.
            if insert_once(db, CampusBuzzDelivery, {'user_id': user_id, 'day': local.date()}, ['user_id', 'day']).rowcount:
                tokens.append(token)
        db.commit()
    if tokens:
        submit_push(tokens, body=headline)


async def poll_buzz():
    while True:
        await asyncio.sleep(300)
        try:
            await asyncio.to_thread(send_buzz, datetime.now(timezone.utc))
        except Exception:
            log.exception('Campus Buzz push cycle failed')


@asynccontextmanager
async def buzz_lifespan():
    task = asyncio.create_task(poll_buzz()) if os.getenv('EXPO_PUSH_ACCESS_TOKEN') else None
    try:
        yield
    finally:
        if task:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
