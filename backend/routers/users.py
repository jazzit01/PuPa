from services.engagement import record as record_activity
from services.policy import accepted_follow_clause
from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from typing import List, Optional
from sqlalchemy import or_, func, exists, select
from collections import Counter
import re
from datetime import datetime, timedelta

from database import get_db
from models import User, Post, Follow, Like, Comment, Message, Notification, TopicFollow, UserSettings
from services.policy import visible_user_clause, visible_posts, post_visibility_clause, require_user, require_profile_access
from services.media import validate_media_reference
from routers.posts import decorate_posts, pack_post
from models import FollowRequest
from schemas.auth_schema import UserUpdate, UserChangePassword, UserSettingsUpdate
from routers.auth import get_current_user, verify_password, get_password_hash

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

def get_or_create_user_settings(db: Session, user_id: int):
    settings = db.query(UserSettings).filter(UserSettings.user_id == user_id).first()
    if settings:
        return settings

    settings = UserSettings(user_id=user_id)
    db.add(settings)
    db.commit()
    db.refresh(settings)
    return settings

def serialize_settings(settings: UserSettings):
    return {
        "is_private": settings.is_private,
        "show_college_public": settings.show_college_public,
        "allow_message_requests": settings.allow_message_requests,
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

        score = 0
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
                "score": score
            })

    suggested_users.sort(key=lambda item: item["score"], reverse=True)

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
    term = query.strip()
    empty = {"people": [], "topics": [], "colleges": [], "businesses": [], "places": [], "campus_colleges": [], "opportunities": []}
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
    return {
        "people": [{"id": u.id, "username": u.username, "full_name": u.full_name, "college_name": u.public_college_name, "profile_image_url": u.profile_image_url} for u in people],
        "businesses": [{"id": u.id, "username": u.username, "full_name": u.full_name, "profile_image_url": u.profile_image_url, "partner_details": u.partner_details, "is_verified_partner": u.is_verified_partner, "selected_plan": u.selected_plan} for u in businesses],
        "colleges": [{"name": name, "student_count": count} for name, count in colleges],
        "topics": [topic for topic in get_topic_counts(db, current_user, days=30, limit=50) if term.lower() in topic['name'].lower()][:8],
        "places": [{"id": row.id, "name": row.name} for row in places],
        "campus_colleges": [{"id": row.id, "name": row.name} for row in campus],
        "opportunities": [{"id": row.id, "title": row.title} for row in opportunities],
    }

# --- 1. SEARCH ---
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
@router.get("/me")
async def read_users_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    settings = get_or_create_user_settings(db, current_user.id)
    post_count = visible_posts(db, current_user).filter(Post.user_id == current_user.id).count()
    follower_count = db.query(Follow).filter(Follow.followed_id == current_user.id, or_(not settings.is_private, Follow.private_access_granted == True)).count()
    following_count = db.query(Follow).filter(Follow.follower_id == current_user.id, accepted_follow_clause()).count()
    my_posts = visible_posts(db, current_user).filter(Post.user_id == current_user.id).order_by(Post.created_at.desc()).all()
    
    posts_data = [pack_post(post) for post in decorate_posts(my_posts, db, current_user)]

    return {
        "id": current_user.id, "username": current_user.username, "full_name": current_user.full_name,
        "college": current_user.college_name, "college_name": current_user.college_name,
        "bio": current_user.bio, "profile_image_url": current_user.profile_image_url,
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
    settings = get_or_create_user_settings(db, current_user.id)
    return serialize_settings(settings)

@router.put("/me/settings")
async def update_my_settings(
    payload: UserSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    settings = get_or_create_user_settings(db, current_user.id)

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

    db.commit()
    db.refresh(settings)
    return serialize_settings(settings)

from pydantic import BaseModel, Field


class OnboardingInput(BaseModel):
    college_name: str | None = Field(default=None, max_length=120)
    topics: list[str] = Field(default_factory=list, max_length=12)


@router.post('/me/activity', status_code=204)
def foreground_activity(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    record_activity(db, user.id, 'active')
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
    settings = get_or_create_user_settings(db, user.id)
    is_self = current_user.id == user_id
    post_count = visible_posts(db, current_user).filter(Post.user_id == user_id).count()
    follower_count = db.query(Follow).filter(Follow.followed_id == user_id, or_(not settings.is_private, Follow.private_access_granted == True)).count()
    following_count = db.query(Follow).filter(Follow.follower_id == user_id, accepted_follow_clause()).count()
    relationship = db.get(Follow, (current_user.id, user_id))
    is_following = bool(relationship and (not settings.is_private or relationship.private_access_granted))
    follows_you = db.query(Follow).filter(Follow.follower_id == user_id, Follow.followed_id == current_user.id, accepted_follow_clause()).first() is not None
    can_view_full_profile = is_self or (not settings.is_private) or is_following
    can_show_college = is_self or settings.show_college_public or is_following
    can_message = is_self or settings.allow_message_requests or follows_you

    if user.user_type == 'partner' and can_view_full_profile and not is_self:
        record_activity(db, current_user.id, 'business')
        db.commit()
    posts = visible_posts(db, current_user).filter(Post.user_id == user_id).order_by(Post.created_at.desc()).all() if can_view_full_profile else []
    posts_data = [pack_post(post) for post in decorate_posts(posts, db, current_user)]

    return {
        "id": user.id, "username": user.username, "full_name": user.full_name,
        "college": user.college_name if can_show_college else None, "college_name": user.college_name if can_show_college else None,
        "bio": user.bio, "profile_image_url": user.profile_image_url,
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
    # Username check
    if user_update.username and user_update.username != current_user.username:
        existing = db.query(User).filter(func.lower(User.username) == user_update.username.lower()).first()
        if existing: raise HTTPException(status_code=400, detail="Username already taken")
        current_user.username = user_update.username.lower()

    if {'address', 'contact_details'} & user_update.model_fields_set and current_user.user_type != 'partner':
        raise HTTPException(403, 'Business address requires a partner account')
    for name in ('bio', 'profile_image_url', 'college_name', 'partner_details', 'address', 'contact_details'):
        if name in user_update.model_fields_set:
            setattr(current_user, name, getattr(user_update, name) or None)
    if user_update.full_name is not None:
        current_user.full_name = user_update.full_name
    from sqlalchemy.exc import IntegrityError
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Username is already registered')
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
