from services.ping import can_ping, privacy_mode
from services.geo import active_city
from services.engagement import record as record_activity
from services.policy import accepted_follow_clause
from fastapi import APIRouter, HTTPException, Depends, Query, Request
from sqlalchemy.orm import Session
from typing import List, Literal, Optional
from sqlalchemy import or_, func, exists, select, update
from sqlalchemy.exc import IntegrityError
from collections import Counter
import re
import hmac
import logging
import secrets
from datetime import datetime, timedelta, timezone
from pydantic import BaseModel, EmailStr, Field

import config

from database import get_db
from models import User, Post, Follow, Like, Comment, Message, Notification, TopicFollow, UserSettings
from services.policy import visible_user_clause, visible_posts, post_visibility_clause, require_user, require_profile_access
from services.media import validate_media_reference
from routers.posts import decorate_posts, pack_post
from models import FollowRequest, StudentVerification
from schemas.auth_schema import UserUpdate, UserChangePassword, UserSettingsUpdate
from routers.auth import get_current_user, verify_password, get_password_hash
from services.mail import send_student_code
from services.security import throttle
from services.squads import insert_once
from services.student_verification import academic_domain, get_campus, otp_digest, remove_proof, save_proof, verify_student

router = APIRouter(prefix="/users", tags=["Users"])

PREDEFINED_TOPICS = [
    "ai",
    "python",
    "physics",
    "ecommerce",
    "placements",
    "internships",
    "startups",
    "design",
    "gaming",
    "music",
    "punefoodie",
    "cafes",
]

def normalize_topic_name(topic: str):
    return topic.strip().lower().replace("#", "")

def get_topic_counts(db: Session, current_user: User, days: int = 7, limit: int = 12):
    time_window = datetime.utcnow() - timedelta(days=days)
    recent_posts = db.query(Post.content).filter(post_visibility_clause(current_user.id),
        Post.created_at >= time_window,
        Post.content != None
    ).limit(500).all()

    hashtag_counter = Counter()
    for post in recent_posts:
        if post.content:
            tags = re.findall(r"#(\w+)", post.content)
            hashtag_counter.update([tag.lower() for tag in tags])

    return [{"name": f"#{tag}", "count": count} for tag, count in hashtag_counter.most_common(limit)]

def build_topics_catalog(db: Session, current_user: User):
    followed_topics = {
        topic_name for (topic_name,) in db.query(TopicFollow.topic_name).filter(TopicFollow.user_id == current_user.id).all()
    }
    topic_counts = {item["name"].replace("#", ""): item["count"] for item in get_topic_counts(db, current_user, days=30, limit=50)}

    catalog = []
    for topic in set(PREDEFINED_TOPICS) | set(topic_counts) | followed_topics:
        catalog.append({
            "name": f"#{topic}",
            "count": topic_counts.get(topic, 0),
            "is_following": topic in followed_topics,
        })

    catalog.sort(key=lambda item: (item["is_following"], item["count"], item["name"]), reverse=True)
    return catalog

def user_settings(db: Session, user_id: int):
    settings = db.query(UserSettings).filter(UserSettings.user_id == user_id).first()
    if settings:
        return settings

    return UserSettings(user_id=user_id, is_private=False, show_college_public=True, allow_message_requests=True)

def set_ping_privacy(settings: UserSettings, mode: str):
    settings.ping_privacy = mode
    settings.allow_message_requests = mode == 'everyone'


def serialize_settings(settings: UserSettings):
    return {
        "is_private": settings.is_private,
        "show_college_public": settings.show_college_public,
        "allow_message_requests": settings.allow_message_requests,
        "ping_privacy": privacy_mode(settings),
    }

@router.get("/topics")
async def get_topics_catalog(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return build_topics_catalog(db, current_user)

@router.post("/topics/{topic_name}/follow")
async def toggle_topic_follow(
    topic_name: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    normalized = normalize_topic_name(topic_name)
    if not re.fullmatch(r"\w{1,40}", normalized):
        raise HTTPException(status_code=422, detail="Use a topic of 1 to 40 letters, numbers or underscores")

    existing = db.query(TopicFollow).filter(
        TopicFollow.user_id == current_user.id,
        TopicFollow.topic_name == normalized
    ).first()

    if existing:
        db.delete(existing)
        db.commit()
        return {"status": "unfollowed", "topic": f"#{normalized}"}

    if db.query(TopicFollow).filter(TopicFollow.user_id == current_user.id).count() >= 100:
        raise HTTPException(409, "You can follow at most 100 topics")
    db.add(TopicFollow(user_id=current_user.id, topic_name=normalized))
    db.commit()
    return {"status": "followed", "topic": f"#{normalized}"}

@router.get("/discovery/overview")
async def get_discovery_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    followed_ids = {
        followed_id for (followed_id,) in db.query(Follow.followed_id).filter(Follow.follower_id == current_user.id, accepted_follow_clause()).all()
    }

    college_counts = db.query(
        User.college_name,
        func.count(User.id).label("count")
    ).filter(
        visible_user_clause(current_user.id),
        User.college_name != None,
        User.user_type != "partner",
        ~exists(select(UserSettings.user_id).where(UserSettings.user_id == User.id, UserSettings.show_college_public == False))
    ).group_by(User.college_name).order_by(func.count(User.id).desc()).all()

    related_colleges = []
    for college_name, _count in college_counts:
        if college_name and college_name != current_user.college_name:
            related_colleges.append(college_name)
        if len(related_colleges) >= 3:
            break

    candidate_users = db.query(User).filter(visible_user_clause(current_user.id)).filter(
        User.id != current_user.id,
        User.user_type != "partner"
    ).order_by(User.id.desc()).limit(500).all()

    suggested_users = []
    for user in candidate_users:
        if user.id in followed_ids:
            continue

        score = 100 if user.student_verified else 0
        if current_user.college_name and user.public_college_name == current_user.college_name:
            score += 120
        if user.public_college_name in related_colleges:
            score += 60
        if user.profile_image_url:
            score += 12
        if user.bio:
            score += 8

        if score > 0:
            suggested_users.append({
                "id": user.id,
                "username": user.username,
                "full_name": user.full_name,
                "college_name": user.public_college_name,
                "profile_image_url": user.profile_image_url,
                "score": score,
                "student_verified": user.student_verified,
            })

    suggested_users.sort(key=lambda item: item["score"], reverse=True)
    for item in suggested_users[:10]:
        item.update(mutual_context(db, current_user, item['id']))

    business_candidates = db.query(User).filter(visible_user_clause(current_user.id)).filter(
        User.id != current_user.id,
        or_(
            User.user_type == "partner",
            User.is_verified_partner == True,
            User.selected_plan.in_(("monthly", "yearly"))
        )
    ).all()

    recommended_businesses = []
    for business in business_candidates:
        if business.id in followed_ids:
            continue

        recent_posts_count = visible_posts(db, current_user).filter(
            Post.user_id == business.id,
            Post.created_at >= (datetime.utcnow() - timedelta(days=14))
        ).count()

        score = (recent_posts_count * 5)
        if business.is_verified_partner:
            score += 80
        if business.profile_image_url:
            score += 10

        recommended_businesses.append({
            "id": business.id,
            "username": business.username,
            "full_name": business.full_name,
            "profile_image_url": business.profile_image_url,
            "partner_details": business.partner_details,
            "is_verified_partner": business.is_verified_partner,
            "selected_plan": business.selected_plan,
            "score": score
        })

    recommended_businesses.sort(key=lambda item: item["score"], reverse=True)

    return {
        "suggested_users": suggested_users[:10],
        "trending_topics": get_topic_counts(db, current_user),
        "recommended_businesses": recommended_businesses[:10],
        "topic_catalog": build_topics_catalog(db, current_user)
    }

@router.get("/discovery/search/{query}")
async def global_discovery_search(query: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    from sqlalchemy import exists, select, and_
    from models import CatalogItem, CommunityEntry
    from routers.community import entries_query
    term = query.strip().lstrip('@')
    empty = {"people": [], "topics": [], "colleges": [], "businesses": [], "places": [], "campus_colleges": [], "opportunities": [], "posts": []}
    if len(term) < 2: return empty
    if len(term) > 100: raise HTTPException(422, 'Search must be at most 100 characters')
    public_college = ~exists(select(UserSettings.user_id).where(UserSettings.user_id == User.id, UserSettings.show_college_public == False))
    people = db.query(User).filter(visible_user_clause(current_user.id), User.id != current_user.id, User.user_type != 'partner',
        or_(User.username.ilike(f'%{term}%'), User.full_name.ilike(f'%{term}%'), and_(public_college, User.college_name.ilike(f'%{term}%')))).limit(8).all()
    businesses = db.query(User).filter(visible_user_clause(current_user.id), User.id != current_user.id, User.user_type == 'partner',
        or_(User.username.ilike(f'%{term}%'), User.full_name.ilike(f'%{term}%'), User.partner_details.ilike(f'%{term}%'))).limit(8).all()
    colleges = db.query(User.college_name, func.count(User.id)).filter(visible_user_clause(current_user.id), public_college,
        User.college_name.ilike(f'%{term}%')).group_by(User.college_name).limit(8).all()
    places = db.query(CatalogItem).filter(CatalogItem.kind == 'place', CatalogItem.is_active == True, CatalogItem.name.ilike(f'%{term}%')).limit(8).all()
    campus = db.query(CatalogItem).filter(CatalogItem.kind == 'college', CatalogItem.is_active == True, CatalogItem.name.ilike(f'%{term}%')).limit(8).all()
    opportunities = entries_query(db, current_user).filter(CommunityEntry.kind == 'opportunity', CommunityEntry.status == 'open',
        or_(CommunityEntry.expires_at == None, CommunityEntry.expires_at > datetime.utcnow()),
        or_(CommunityEntry.title.ilike(f'%{term}%'), CommunityEntry.body.ilike(f'%{term}%'))).order_by(CommunityEntry.id.desc()).limit(8).all()
    posts = visible_posts(db, current_user).with_entities(Post.id, Post.content).filter(
        Post.content.icontains(term, autoescape=True)
    ).order_by(Post.id.desc()).limit(12).all()
    return {
        "posts": [{"id": row.id, "content": row.content} for row in posts],
        "people": [{"id": u.id, "username": u.username, "full_name": u.full_name, "college_name": u.public_college_name, "profile_image_url": u.profile_image_url} for u in people],
        "businesses": [{"id": u.id, "username": u.username, "full_name": u.full_name, "profile_image_url": u.profile_image_url, "partner_details": u.partner_details, "is_verified_partner": u.is_verified_partner, "selected_plan": u.selected_plan} for u in businesses],
        "colleges": [{"name": name, "student_count": count} for name, count in colleges],
        "topics": [topic for topic in get_topic_counts(db, current_user, days=30, limit=50) if term.lower() in topic['name'].lower()][:8],
        "places": [{"id": row.id, "name": row.name} for row in places],
        "campus_colleges": [{"id": row.id, "name": row.name} for row in campus],
        "opportunities": [{"id": row.id, "title": row.title} for row in opportunities],
    }

# --- 1. SEARCH ---
class PushTokenInput(BaseModel):
    token: str = Field(max_length=255, pattern=r'^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$')


@router.post('/push-token')
def register_push(payload: PushTokenInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    from models import PushToken
    from sqlalchemy.dialects.postgresql import insert as pg_insert
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert
    from services.security import throttle

    throttle(db, 'push-token', str(user.id), 20, 3600)
    insert = pg_insert if db.get_bind().dialect.name == 'postgresql' else sqlite_insert
    values = {'user_id': user.id, 'session_version': user.session_version}
    db.execute(insert(PushToken).values(token=payload.token, **values).on_conflict_do_update(
        index_elements=['token'], set_=values))
    db.commit()
    return {'registered': True}


@router.get('/by-username/{username}')
def user_by_username(username: str, db: Session = Depends(get_db), viewer: User = Depends(get_current_user)):
    user_id = db.query(User.id).filter(func.lower(User.username) == username.lower(), visible_user_clause(viewer.id)).scalar()
    if not user_id:
        raise HTTPException(404, 'Account unavailable')
    return {'id': user_id}


@router.get("/search/{query}")
async def search_users(query: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    users = db.query(User).filter(visible_user_clause(current_user.id)).filter(
        or_(User.username.contains(query), User.full_name.contains(query))
    ).limit(10).all()
    return [{"id": u.id, "username": u.username, "full_name": u.full_name, "type": u.user_type, "profile_image_url": u.profile_image_url} for u in users]

# --- [PuPa FIX] GET ALL USERS (For Explore) ---
@router.get("/")
async def get_all_users(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    users = db.query(User).filter(visible_user_clause(current_user.id)).order_by(User.id.desc()).limit(50).all()
    return [{"id": u.id, "username": u.username, "full_name": u.full_name, "profile_image_url": u.profile_image_url} for u in users]

# --- 2. MY PROFILE ---
@router.get('/me/student-verification')
def student_verification_status(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    request = db.get(StudentVerification, user.id)
    return {'status': 'verified' if user.student_verified_at else request.status if request else 'unverified',
            'campus_id': user.student_campus_id or (request.campus_id if request else None)}


def social_context(db, viewer, target):
    from models import Like, DealClaim
    from sqlalchemy import select
    post_ids = select(Post.id).where(Post.user_id == target.id, post_visibility_clause(viewer.id))
    karma = (db.query(Post.id).filter(Post.id.in_(post_ids)).count()
             + db.query(Like).filter(Like.post_id.in_(post_ids), Like.user_id != target.id).count()
             + db.query(DealClaim).filter_by(user_id=target.id).filter(DealClaim.redeemed_at.is_not(None)).count())
    return {'karma': karma, **mutual_context(db, viewer, target.id)}


def mutual_context(db, viewer, target_id):
    mutual = db.query(User).join(Follow, Follow.follower_id == User.id).filter(
        Follow.followed_id == target_id, accepted_follow_clause(), visible_user_clause(viewer.id),
        User.id.in_(select(Follow.followed_id).where(Follow.follower_id == viewer.id, accepted_follow_clause())))
    first = mutual.order_by(User.id).first()
    return {'mutual_count': mutual.count(), 'mutual_username': first.username if first else None}



@router.get("/me")
async def read_users_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    settings = user_settings(db, current_user.id)
    post_count = visible_posts(db, current_user).filter(Post.user_id == current_user.id).count()
    follower_count = db.query(Follow).filter(Follow.followed_id == current_user.id, or_(not settings.is_private, Follow.private_access_granted == True)).count()
    following_count = db.query(Follow).filter(Follow.follower_id == current_user.id, accepted_follow_clause()).count()
    my_posts = visible_posts(db, current_user).filter(Post.user_id == current_user.id).order_by(Post.created_at.desc()).all()
    
    posts_data = [pack_post(post) for post in decorate_posts(my_posts, db, current_user)]

    return {
        "id": current_user.id, "username": current_user.username, "full_name": current_user.full_name,
        "city_id": current_user.city_id, "campus_id": current_user.campus_id,
        "student_verified": bool(current_user.student_verified_at),
        "latitude": current_user.latitude, "longitude": current_user.longitude,
        "college": current_user.college_name, "college_name": current_user.college_name,
        "bio": current_user.bio, "profile_image_url": current_user.profile_image_url,
        "cover_image_url": current_user.cover_image_url, **social_context(db, current_user, current_user),
        "user_type": current_user.user_type,
        "partner_details": current_user.partner_details,
        "contact_details": current_user.contact_details if current_user.user_type == "partner" else None,
        "address": current_user.address if current_user.user_type == "partner" else None,
        "is_verified_partner": current_user.is_verified_partner,
        "selected_plan": current_user.selected_plan,
        "onboarding_complete": current_user.onboarding_complete,
        "settings": serialize_settings(settings),
        "is_private": settings.is_private,
        "can_view_full_profile": True,
        "posts_locked": False,
        "can_message": True,
        "stats": {"posts": post_count, "followers": follower_count, "following": following_count},
        "posts": posts_data
    }

@router.get("/me/settings")
async def get_my_settings(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    settings = user_settings(db, current_user.id)
    return serialize_settings(settings)

@router.put("/me/settings")
async def update_my_settings(
    payload: UserSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    settings = user_settings(db, current_user.id)

    db.add(settings)
    if payload.is_private is not None:
        if payload.is_private and not settings.is_private:
            for relationship in db.query(Follow).filter(Follow.followed_id == current_user.id, Follow.private_access_granted == False).all():
                if not db.get(FollowRequest, (relationship.follower_id, current_user.id)):
                    db.add(FollowRequest(requester_id=relationship.follower_id, target_id=current_user.id))
        settings.is_private = payload.is_private
    if payload.show_college_public is not None:
        settings.show_college_public = payload.show_college_public
    if payload.allow_message_requests is not None:
        settings.allow_message_requests = payload.allow_message_requests
        settings.ping_privacy = None
    if payload.ping_privacy is not None:
        set_ping_privacy(settings, payload.ping_privacy)

    db.commit()
    db.refresh(settings)
    return serialize_settings(settings)



class OnboardingInput(BaseModel):
    college_name: str | None = Field(default=None, max_length=120)
    topics: list[str] = Field(default_factory=list, max_length=12)


class ActivityInput(BaseModel):
    kind: Literal['active', 'feed', 'community', 'opportunity', 'business'] = 'active'


@router.post('/me/activity', status_code=204)
def foreground_activity(payload: ActivityInput | None = None, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    record_activity(db, user.id, payload.kind if payload else 'active')
    db.commit()


@router.get('/me/onboarding')
def onboarding(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return {'complete': user.onboarding_complete, 'college_name': user.college_name,
        'topics': [name for (name,) in db.query(TopicFollow.topic_name).filter(TopicFollow.user_id == user.id)],
        'available_topics': PREDEFINED_TOPICS}


@router.put('/me/onboarding')
def finish_onboarding(payload: OnboardingInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    topics = {normalize_topic_name(topic) for topic in payload.topics}
    if not topics.issubset(PREDEFINED_TOPICS):
        raise HTTPException(422, 'Choose topics from the available list')
    if payload.college_name is not None:
        user.college_name = payload.college_name.strip() or None
    db.query(TopicFollow).filter(TopicFollow.user_id == user.id).delete(synchronize_session=False)
    for topic in topics:
        db.add(TopicFollow(user_id=user.id, topic_name=topic))
    user.onboarding_complete = True
    db.commit()
    return {'complete': True}


# --- 3. PUBLIC PROFILE ---
@router.get("/{user_id}")
async def get_user_profile(user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    user = db.query(User).filter(visible_user_clause(current_user.id)).filter(User.id == user_id).first()
    if not user: raise HTTPException(status_code=404, detail="User not found")
    settings = user_settings(db, user.id)
    is_self = current_user.id == user_id
    post_count = visible_posts(db, current_user).filter(Post.user_id == user_id).count()
    follower_count = db.query(Follow).filter(Follow.followed_id == user_id, or_(not settings.is_private, Follow.private_access_granted == True)).count()
    following_count = db.query(Follow).filter(Follow.follower_id == user_id, accepted_follow_clause()).count()
    relationship = db.get(Follow, (current_user.id, user_id))
    is_following = bool(relationship and (not settings.is_private or relationship.private_access_granted))
    follows_you = db.query(Follow).filter(Follow.follower_id == user_id, Follow.followed_id == current_user.id, accepted_follow_clause()).first() is not None
    can_view_full_profile = is_self or (not settings.is_private) or is_following
    can_show_college = is_self or settings.show_college_public or is_following
    can_message = is_self or can_ping(db, current_user, user, settings)

    posts = visible_posts(db, current_user).filter(Post.user_id == user_id).order_by(Post.created_at.desc()).all() if can_view_full_profile else []
    posts_data = [pack_post(post) for post in decorate_posts(posts, db, current_user)]

    return {
        "id": user.id, "username": user.username, "full_name": user.full_name,
        "college": user.college_name if can_show_college else None, "college_name": user.college_name if can_show_college else None,
        "bio": user.bio, "profile_image_url": user.profile_image_url,
        "cover_image_url": user.cover_image_url if can_view_full_profile else None,
        "student_verified": bool(user.student_verified_at and can_show_college),
        **(social_context(db, current_user, user) if can_view_full_profile else {}),
        "user_type": user.user_type,
        "partner_details": user.partner_details if can_view_full_profile else None,
        "contact_details": user.contact_details if user.user_type == "partner" and can_view_full_profile else None,
        "address": user.address if user.user_type == "partner" and can_view_full_profile else None,
        "is_verified_partner": user.is_verified_partner,
        "selected_plan": user.selected_plan,
        "is_following": is_following,
        "follow_requested": db.get(FollowRequest, (current_user.id, user_id)) is not None,
        "follows_you": follows_you,
        "is_private": settings.is_private,
        "can_view_full_profile": can_view_full_profile,
        "posts_locked": not can_view_full_profile,
        "can_message": can_message,
        "stats": {"posts": post_count, "followers": follower_count, "following": following_count},
        "posts": posts_data
    }

# --- [PuPa FIX] FOLLOW LISTS ---
@router.get("/{user_id}/followers")
async def get_followers(user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    require_profile_access(db, current_user, user_id)
    settings = db.get(UserSettings, user_id)
    followers = db.query(User).filter(visible_user_clause(current_user.id)).join(Follow, Follow.follower_id == User.id).filter(Follow.followed_id == user_id, or_(not (settings and settings.is_private), Follow.private_access_granted == True)).all()
    return [{"id": u.id, "username": u.username, "full_name": u.full_name, "profile_image_url": u.profile_image_url} for u in followers]

@router.get("/{user_id}/following")
async def get_following(user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    require_profile_access(db, current_user, user_id)
    following = db.query(User).filter(visible_user_clause(current_user.id)).join(Follow, Follow.followed_id == User.id).filter(Follow.follower_id == user_id, accepted_follow_clause()).all()
    return [{"id": u.id, "username": u.username, "full_name": u.full_name, "profile_image_url": u.profile_image_url} for u in following]

# --- 4. FOLLOW ---
@router.post("/{user_id}/follow")
async def toggle_follow(user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if user_id == current_user.id: raise HTTPException(400, 'Cannot follow yourself')
    target = require_user(db, current_user, user_id)
    settings = db.get(UserSettings, target.id)
    private = bool(settings and settings.is_private)
    existing = db.get(Follow, (current_user.id, user_id))
    if existing and (not private or existing.private_access_granted):
        db.delete(existing); db.commit()
        return {'status': 'unfollowed'}
    if private:
        pending = db.get(FollowRequest, (current_user.id, user_id))
        if pending:
            db.delete(pending); db.commit()
            return {'status': 'request_cancelled'}
        db.add(FollowRequest(requester_id=current_user.id, target_id=user_id))
        # Reuse the request alert when a cancelled request is sent again.
        alert = db.query(Notification).filter(Notification.type == 'follow_request', Notification.receiver_id == user_id, Notification.sender_id == current_user.id).first()
        if alert:
            alert.is_read = False
        else:
            db.add(Notification(type='follow_request', receiver_id=user_id, sender_id=current_user.id))
        db.commit()
        return {'status': 'requested'}
    db.query(FollowRequest).filter(FollowRequest.requester_id == current_user.id, FollowRequest.target_id == user_id).delete()
    db.add(Follow(follower_id=current_user.id, followed_id=user_id))
    db.add(Notification(type='follow', receiver_id=user_id, sender_id=current_user.id))
    db.commit()
    return {'status': 'followed'}

# --- 5. UPDATE PROFILE (Corrected with Username) ---
@router.put("/me")
async def update_user_me(
    user_update: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    validate_media_reference(db, current_user, user_update.profile_image_url)
    validate_media_reference(db, current_user, user_update.cover_image_url)
    if user_update.model_fields_set & {'campus_id'} and current_user.student_verified_at and user_update.campus_id != current_user.student_campus_id:
        raise HTTPException(403, 'Your campus is verified')
    if current_user.student_verified_at and 'college_name' in user_update.model_fields_set and user_update.college_name != current_user.college_name:
        raise HTTPException(403, 'Your campus is verified')
    active_city(db, user_update.city_id)
    for name in {'city_id', 'campus_id', 'latitude', 'longitude'} & user_update.model_fields_set:
        setattr(current_user, name, getattr(user_update, name))
    # Username check
    if user_update.username and user_update.username != current_user.username:
        existing = db.query(User).filter(func.lower(User.username) == user_update.username.lower()).first()
        if existing: raise HTTPException(status_code=400, detail="Username already taken")
        current_user.username = user_update.username.lower()

    if {'address', 'contact_details'} & user_update.model_fields_set and current_user.user_type != 'partner':
        raise HTTPException(403, 'Business address requires a partner account')
    for name in ('bio', 'profile_image_url', 'cover_image_url', 'college_name', 'partner_details', 'address', 'contact_details'):
        if name in user_update.model_fields_set:
            setattr(current_user, name, getattr(user_update, name) or None)
    if user_update.full_name is not None:
        current_user.full_name = user_update.full_name
    from models import MediaAsset
    from services import post_media
    from starlette.concurrency import run_in_threadpool

    prepared = []
    try:
        if user_update.ping_privacy is not None:
            settings = user_settings(db, current_user.id)
            set_ping_privacy(settings, user_update.ping_privacy)
            db.add(settings)
        for key, field in ((user_update.avatar_media_key, 'profile_image_url'), (user_update.cover_media_key, 'cover_image_url')):
            if not key:
                continue
            grant = post_media.validate_grant(current_user, key)
            if grant['mime'] in post_media.VIDEO_TYPES:
                raise HTTPException(422, 'Use a photo')
            if db.query(MediaAsset.filename).filter_by(upload_id=grant['key']).first():
                raise HTTPException(409, 'Upload already used')
            asset = await run_in_threadpool(post_media.prepare_post_media, grant, current_user.id)
            prepared.append((asset, grant))
            db.add(asset)
            setattr(current_user, field, f'/uploads/{asset.filename}')
        db.commit()
    except Exception as error:
        db.rollback()
        for asset, _ in prepared:
            try:
                await run_in_threadpool(post_media.discard_media, asset)
            except Exception:
                logging.getLogger(__name__).warning('Could not remove uncommitted profile media')
        if isinstance(error, IntegrityError):
            raise HTTPException(409, 'Username or upload already used') from error
        raise
    for _, grant in prepared:
        try:
            await run_in_threadpool(post_media.discard_pending, grant)
        except Exception:
            logging.getLogger(__name__).warning('Could not remove pending profile media')
    return {"status": "updated", "username": current_user.username}

@router.put("/password")
async def change_password(p: UserChangePassword, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if not verify_password(p.old_password, current_user.password_hash): raise HTTPException(status_code=400, detail="Wrong password")
    current_user.password_hash = get_password_hash(p.new_password)
    current_user.session_version += 1
    db.commit()
    return {"status": "updated"}

@router.delete("/me")
async def delete_account(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    current_user.is_active = False
    current_user.session_version += 1
    db.commit()
    return {"status": "deleted"}


class StudentEmailRequest(BaseModel):
    campus_id: int = Field(gt=0)
    email: EmailStr


class StudentCode(BaseModel):
    code: str = Field(pattern=r'^[0-9]{6}$')


def pending_student_request(db, user, campus_id):
    locked_user = db.query(User).filter(User.id == user.id).populate_existing().with_for_update().one()
    if locked_user.user_type != 'normal' or locked_user.student_verified_at:
        raise HTTPException(403, 'Student verification unavailable')
    insert_once(db, StudentVerification, {'user_id': user.id, 'campus_id': campus_id, 'status': 'new'}, ['user_id'])
    row = db.query(StudentVerification).filter_by(user_id=user.id).with_for_update().one()
    if row.status == 'pending_review':
        raise HTTPException(409, 'Your ID is under review')
    row.campus_id = campus_id
    return row


@router.post('/me/student-verification/email')
def request_student_code(payload: StudentEmailRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    throttle(db, 'student-code-request', str(user.id), 4, 3600)
    campus = get_campus(db, payload.campus_id)
    email = str(payload.email).lower()
    domain = email.rsplit('@', 1)[1]
    if not academic_domain(domain) or domain != campus.student_email_domain:
        raise HTTPException(422, 'Use your campus email or submit an ID')
    if not config.SMTP_HOST or not config.MAIL_FROM:
        raise HTTPException(503, 'Email unavailable. Submit an ID instead.')
    throttle(db, 'student-code-email', email, 4, 3600)
    row = pending_student_request(db, user, campus.id)
    code = f'{secrets.randbelow(1_000_000):06d}'
    row.status, row.email, row.otp_digest = 'code_sent', email, otp_digest(user.id, email, code)
    row.expires_at = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(minutes=10)
    db.commit()
    try:
        send_student_code(email, code)
    except Exception:
        logging.getLogger(__name__).warning('Student verification email could not be delivered')
        raise HTTPException(503, 'Email unavailable. Submit an ID instead.') from None
    return {'status': 'code_sent'}


@router.post('/me/student-verification/confirm')
def confirm_student_code(payload: StudentCode, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    throttle(db, 'student-code-attempt', str(user.id), 6, 600)
    user = db.query(User).filter(User.id == user.id).populate_existing().with_for_update().one()
    row = db.get(StudentVerification, user.id)
    now = datetime.now(timezone.utc)
    if (not row or row.status != 'code_sent' or not row.otp_digest or row.expires_at < now.replace(tzinfo=None)
            or not hmac.compare_digest(row.otp_digest, otp_digest(user.id, row.email, payload.code))):
        raise HTTPException(422, 'Code invalid or expired')
    campus = get_campus(db, row.campus_id)
    if campus.student_email_domain != row.email.rsplit('@', 1)[1]:
        raise HTTPException(422, 'Campus email changed. Request a new code.')
    verified_email = row.email
    consumed = db.execute(update(StudentVerification).where(
        StudentVerification.user_id == user.id, StudentVerification.status == 'code_sent',
        StudentVerification.otp_digest == row.otp_digest
    ).values(status='verified', otp_digest=None, email=None, expires_at=None))
    if consumed.rowcount != 1:
        raise HTTPException(409, 'Code already used')
    verify_student(user, campus, now, verified_email)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Email already verified') from None
    return {'status': 'verified', 'campus_id': campus.id}


@router.post('/me/student-verification/id', status_code=201)
async def upload_student_id(request: Request, campus_id: int = Query(gt=0),
                            db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    from starlette.concurrency import run_in_threadpool

    throttle(db, 'student-proof', str(user.id), 4, 3600)
    campus = get_campus(db, campus_id)
    limit = 8 * 1024 * 1024
    async with request.form(max_files=1, max_fields=0) as form:
        file = form.get('file')
        if not hasattr(file, 'read'):
            raise HTTPException(422, 'Choose an ID image')
        raw = await file.read(limit + 1)
    if len(raw) > limit:
        raise HTTPException(413, 'ID image too large')
    proof_key = await run_in_threadpool(save_proof, raw)
    try:
        row = pending_student_request(db, user, campus.id)
        row.status, row.proof_key = 'pending_review', proof_key
        row.email, row.otp_digest, row.expires_at = None, None, None
        db.commit()
    except Exception:
        db.rollback()
        try:
            await run_in_threadpool(remove_proof, proof_key)
        except Exception:
            logging.getLogger(__name__).warning('Student proof cleanup failed')
        raise
    return {'status': 'pending_review'}
