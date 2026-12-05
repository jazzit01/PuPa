from services.squads import insert_once, join_squad
from services.post_prompts import prompt_state
from services.engagement import record as record_activity
from services.policy import accepted_follow_clause
from fastapi import APIRouter, HTTPException, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func, desc, and_, or_
from typing import List, Literal
from config import UPLOAD_DIR
from models import MediaAsset, PostReaction, PostPhoto, PostPoll, PostPollVote, PostPrompt
from sqlalchemy.exc import IntegrityError
from services.policy import visible_posts, require_post, post_visibility_clause, blocked_clause, require_user
from services.media import validate_media_reference
from services import post_media
from services.geo import GeoFilter, active_city, geo_filter
import logging
from services.security import throttle
from services.video import encode_video, video_processing_slot
from starlette.concurrency import run_in_threadpool
import uuid
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import re 
from collections import Counter
from datetime import datetime, timedelta, timezone
from database import get_db
from models import Post, User, Like, Comment, Notification, CommentLike, SavedPost, Follow, TopicFollow
from schemas.post_schema import PostReactionInput, PostCreate, PostResponse, CommentCreate, CommentResponse, CommentOut
from routers.auth import get_current_user 

router = APIRouter(prefix="/posts", tags=["Posts"])

def extract_topics(content: str | None):
    if not content:
        return []
    return [tag.lower() for tag in re.findall(r"#(\w+)", content)]

def poll_state(db, poll, user_id):
    counts = [0] * len(poll.options)
    for index, count in db.query(PostPollVote.option_index, func.count()).filter_by(
        post_id=poll.post_id).group_by(PostPollVote.option_index):
        counts[index] = count
    vote = db.get(PostPollVote, (poll.post_id, user_id))
    return {'question': poll.question, 'options': poll.options, 'total': sum(counts),
            'counts': counts if vote else None, 'my_vote': vote.option_index if vote else None, 'is_duel': poll.is_duel}


def add_attachments(posts, db, user_id):
    by_id = {post.id: post for post in posts}
    by_id.update({post.original_post.id: post.original_post for post in posts if post.original_post})
    for post in by_id.values():
        post.photo_urls = []
    for photo in db.query(PostPhoto).filter(PostPhoto.post_id.in_(by_id)).order_by(PostPhoto.position):
        by_id[photo.post_id].photo_urls.append(photo.url)
    for poll in db.query(PostPoll).filter(PostPoll.post_id.in_(by_id)):
        by_id[poll.post_id].poll = poll_state(db, poll, user_id)
    for prompt in db.query(PostPrompt).filter(PostPrompt.post_id.in_(by_id)):
        by_id[prompt.post_id].prompt = prompt_state(db, prompt, user_id)


def decorate_posts(posts: list[Post], db: Session, current_user: User):
    saved_ids = {s.post_id for s in db.query(SavedPost.post_id).filter(SavedPost.user_id == current_user.id).all()}
    followed_ids = {
        followed_id for (followed_id,) in db.query(Follow.followed_id).filter(Follow.follower_id == current_user.id, accepted_follow_clause()).all()
    }
    followed_topics = {
        topic_name for (topic_name,) in db.query(TopicFollow.topic_name).filter(TopicFollow.user_id == current_user.id).all()
    }
    allowed_ids = {row.id for row in visible_posts(db, current_user).filter(Post.id.in_([p.id for p in posts])).all()}
    posts = [p for p in posts if p.id in allowed_ids]
    post_ids = [p.id for p in posts]
    shoutout_counts = {}
    if post_ids:
        shoutout_counts = {
            original_post_id: count
            for original_post_id, count in db.query(
                Post.repost_of_id,
                func.count(Post.id)
            ).filter(
                Post.repost_of_id.in_(post_ids), post_visibility_clause(current_user.id)
            ).group_by(Post.repost_of_id).all()
            if original_post_id is not None
        }

    reactions = {}
    for post_id, reaction, count in db.query(Like.post_id, func.coalesce(PostReaction.reaction, 'like'), func.count(Like.user_id)).outerjoin(
        PostReaction, and_(PostReaction.user_id == Like.user_id, PostReaction.post_id == Like.post_id)).filter(
        Like.post_id.in_(post_ids)).group_by(Like.post_id, PostReaction.reaction).all():
        bucket = reactions.setdefault(post_id, {})
        bucket[reaction] = bucket.get(reaction, 0) + count
    my_reactions = {row.post_id: row.reaction for row in db.query(PostReaction).filter(PostReaction.user_id == current_user.id, PostReaction.post_id.in_(post_ids)).all()}
    now = datetime.utcnow()
    add_attachments(posts, db, current_user.id)
    results = []
    for p in posts:
        p.likes_count = len(p.likes)
        p.comments_count = sum(not comment.is_deleted for comment in p.comments)
        p.shoutouts_count = shoutout_counts.get(p.id, 0)
        p.is_liked = any(like.user_id == current_user.id for like in p.likes)
        p.is_saved = p.id in saved_ids
        p.reaction_counts = reactions.get(p.id, {})
        p.my_reaction = my_reactions.get(p.id, "like") if p.is_liked else None

        owner = p.owner
        engagement_score = p.likes_count + (p.comments_count * 2) + (p.shoutouts_count * 3)
        recency_hours = max((now - p.created_at.replace(tzinfo=None)).total_seconds() / 3600, 0) if p.created_at else 0
        recency_score = max(48 - recency_hours, 0)
        relationship_score = 0
        if owner.id == current_user.id:
            relationship_score += 90
        if owner.id in followed_ids:
            relationship_score += 120
        if current_user.college_name and owner.public_college_name and current_user.college_name == owner.public_college_name:
            relationship_score += 24
        # Account type, verification and plan never purchase feed prominence.
        if p.image_url:
            relationship_score += 10
        if p.location_name:
            relationship_score += 6
        owner_is_followed = owner.id in followed_ids
        same_college = bool(
            current_user.college_name and owner.public_college_name and current_user.college_name == owner.public_college_name
        )
        matched_topics = [f"#{topic}" for topic in extract_topics(p.content) if topic in followed_topics]
        if matched_topics:
            relationship_score += 80 + (len(matched_topics) * 10)

        p.feed_score = (engagement_score * 4) + recency_score + relationship_score
        p.engagement_score = engagement_score
        p.matched_topics = matched_topics
        p.owner_is_followed = owner_is_followed
        p.same_college = same_college
        results.append(p)

    results.sort(key=lambda item: (getattr(item, "feed_score", 0), item.created_at), reverse=True)
    return results

def pack_post(post):
    return PostResponse.model_validate(post).model_dump()

def mix_posts_with_businesses(base_posts: list[Post], business_posts: list[Post], business_interval: int = 4):
    mixed: list[Post] = []
    used_ids = set()
    base_index = 0
    business_index = 0

    while base_index < len(base_posts) or business_index < len(business_posts):
        for _ in range(business_interval):
            if base_index >= len(base_posts):
                break
            post = base_posts[base_index]
            base_index += 1
            if post.id in used_ids:
                continue
            mixed.append(post)
            used_ids.add(post.id)

        if business_index < len(business_posts):
            business_post = business_posts[business_index]
            business_index += 1
            if business_post.id not in used_ids:
                mixed.append(business_post)
                used_ids.add(business_post.id)

        if base_index >= len(base_posts) and business_index >= len(business_posts):
            break

    return mixed

# --- TRENDING ALGORITHM (Last 60 Minutes) ---
@router.get("/trending")
async def get_trending(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    posts = visible_posts(db, current_user, public_only=True).options(joinedload(Post.owner)).filter(
        Post.created_at >= datetime.utcnow() - timedelta(minutes=60)).order_by(Post.id.desc()).limit(1000).all()
    colleges, locations, topics = Counter(), Counter(), Counter()
    for post in posts:
        if post.owner.public_college_name:
            colleges[post.owner.public_college_name] += 1 + len(post.likes) + sum(not comment.is_deleted for comment in post.comments)
        if post.location_name:
            locations[post.location_name] += 1
        topics.update(extract_topics(post.content))
    return {"hotspot": locations.most_common(1)[0][0] if locations else "Pune City",
        "college": colleges.most_common(1)[0][0] if colleges else "All Colleges",
        "topics": [{"name": f"#{tag}", "count": count} for tag, count in topics.most_common(3)]}

# 0. Upload Image Endpoint
@router.post("/upload")
async def upload_image(request: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # Read one bounded buffer; ignore client filenames, extensions and claimed MIME types.
    throttle(db, 'upload', str(current_user.id), 60, 3600)
    async with request.form(max_files=1, max_fields=0) as form:
        file = form.get('file')
        if not hasattr(file, 'read'):
            raise HTTPException(422, 'A file is required')
        raw = await file.read(8 * 1024 * 1024 + 1)
    if len(raw) > 8 * 1024 * 1024:
        raise HTTPException(413, "Images must be at most 8 MB")
    filename = f"{uuid.uuid4()}.jpg"
    encoded = await run_in_threadpool(post_media.encode_image, raw)
    await run_in_threadpool(post_media.store_media, filename, 'image/jpeg', encoded, current_user.id, directory=UPLOAD_DIR, legacy=True)
    return {"url": f"/uploads/{filename}"}


@router.post('/upload-video')
async def upload_video(request: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    async with video_processing_slot():
        throttle(db, 'video-upload', str(current_user.id), 20, 3600)
        async with request.form(max_files=1, max_fields=0) as form:
            file = form.get('file')
            if not hasattr(file, 'read'):
                raise HTTPException(422, 'A file is required')
            raw = await file.read(20 * 1024 * 1024 + 1)
        if len(raw) > 20 * 1024 * 1024:
            raise HTTPException(413, 'Videos must be at most 20 MB')
        filename = f'{uuid.uuid4()}.mp4'
        with TemporaryDirectory(prefix='wson-legacy-video-') as temp:
            path = Path(temp) / filename
            duration = await run_in_threadpool(encode_video, raw, path, post_media.MAX_VIDEO_SECONDS)
            await run_in_threadpool(post_media.store_media, filename, 'video/mp4', path.read_bytes(),
                                    current_user.id, duration, directory=UPLOAD_DIR, legacy=True)
        return {'url': f'/uploads/{filename}', 'duration_seconds': duration}


@router.post('/media/presign')
def presign_media(payload: post_media.PresignInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    throttle(db, 'post-media-grant', str(user.id), 60, 3600)
    return post_media.presign(user, payload)


@router.put('/media/upload', status_code=204)
async def upload_pending(request: Request, user: User = Depends(get_current_user)):
    grant = post_media.validate_grant(user, request.headers.get('X-Media-Key', ''))
    if grant['remote']:
        raise HTTPException(400, 'Use the signed storage URL')
    if request.headers.get('Content-Type') != grant['mime']:
        raise HTTPException(422, 'Upload type differs from the grant')
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > grant['size']:
            raise HTTPException(413, 'Upload exceeds the granted size')
        raw.extend(chunk)
    await run_in_threadpool(post_media.save_pending, grant, raw)


@router.post("", response_model=PostResponse, include_in_schema=False)
@router.post("/", response_model=PostResponse)
async def create_post(post: PostCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if sum(bool(value) for value in (post.media_key, post.media_keys, post.image_url, post.video_url)) > 1:
        raise HTTPException(422, 'Choose one media attachment')
    legacy_asset = validate_media_reference(db, current_user, post.image_url, directory=UPLOAD_DIR)
    if post.video_url:
        legacy_asset = validate_media_reference(db, current_user, post.video_url, expected_type='video', directory=UPLOAD_DIR)
    original = None
    if post.repost_of_id:
        original = require_post(db, current_user, post.repost_of_id)
        if original.repost_of_id:
            original = require_post(db, current_user, original.repost_of_id)
    if not (post.content and post.content.strip()) and not (post.image_url or post.video_url or post.media_key or post.media_keys or original or post.prompt or (post.poll and post.poll.question and post.poll.question.strip())):
        raise HTTPException(422, 'A post needs text or media')
    if post.roles_needed and post.category != 'collab':
        raise HTTPException(422, 'Roles require a collab post')
    if original and post.category == 'collab':
        raise HTTPException(422, 'Create a new collab post')
    campus_id = post.campus_id
    if post.campus_only:
        campus_id = current_user.student_campus_id
        if not current_user.student_verified_at or not campus_id or current_user.campus_id != campus_id:
            raise HTTPException(403, 'Verify your student account first')
        if post.campus_id is not None and post.campus_id != campus_id:
            raise HTTPException(422, 'Choose your verified campus')
    if post.poll and not ((post.poll.question or '').strip() or (post.content or '').strip()):
        raise HTTPException(422, 'Add a poll question')
    city_id = post.city_id or current_user.city_id or 'pune'
    active_city(db, city_id)
    asset = None
    if post.media_key:
        grant = post_media.validate_grant(current_user, post.media_key)
        if db.query(MediaAsset.filename).filter_by(upload_id=grant['key']).first():
            raise HTTPException(409, 'Upload already used')
        if grant['mime'] in post_media.VIDEO_TYPES:
            async with video_processing_slot():
                asset = await run_in_threadpool(post_media.prepare_post_media, grant, current_user.id)
        else:
            asset = await run_in_threadpool(post_media.prepare_post_media, grant, current_user.id)

    new_post = Post(content=post.content, image_url=post.image_url, video_url=post.video_url,
                    location_lat=post.latitude, location_long=post.longitude, location_name=post.location_name,
                    latitude=post.latitude, longitude=post.longitude, city_id=city_id, campus_id=campus_id,
                    category=post.category, roles_needed=post.roles_needed, campus_only=post.campus_only,
                    media_key=legacy_asset.filename if legacy_asset else None,
                    user_id=current_user.id, repost_of_id=original.id if original else None)
    photos = []
    grants = []
    try:
        for key in dict.fromkeys(post.media_keys):
            photo_grant = post_media.validate_grant(current_user, key)
            if photo_grant['mime'] in post_media.VIDEO_TYPES:
                raise HTTPException(422, 'Albums only support photos')
            if db.query(MediaAsset.filename).filter_by(upload_id=photo_grant['key']).first():
                raise HTTPException(409, 'Upload already used')
            photos.append(await run_in_threadpool(post_media.prepare_post_media, photo_grant, current_user.id))
            grants.append(photo_grant)
        if photos:
            new_post.image_url = f'/uploads/{photos[0].filename}'
            new_post.media_key = photos[0].filename
            db.add_all(photos)
        if asset:
            new_post.media_key = asset.filename
            url = f'/uploads/{asset.filename}'
            if asset.content_type == 'video/mp4':
                new_post.video_url = url
            else:
                new_post.image_url = url
            db.add(asset)
        db.add(new_post)
        db.flush()
        for position, photo in enumerate(photos):
            db.add(PostPhoto(post_id=new_post.id, position=position, url=f'/uploads/{photo.filename}'))
        if post.poll:
            db.add(PostPoll(post_id=new_post.id, question=(post.poll.question or '').strip() or None, options=post.poll.options, is_duel=post.poll.is_duel))
        if post.prompt:
            db.add(PostPrompt(post_id=new_post.id, **post.prompt.model_dump()))
        if original and original.user_id != current_user.id:
            db.add(Notification(type='quote' if post.content and post.content.strip() else 'shoutout', receiver_id=original.user_id, sender_id=current_user.id, post_id=new_post.id))
        db.commit()
    except Exception as error:
        db.rollback()
        for photo in photos:
            try:
                await run_in_threadpool(post_media.discard_media, photo)
            except Exception:
                logging.getLogger(__name__).warning('Could not remove uncommitted photo', exc_info=True)
        if photos and isinstance(error, IntegrityError):
            raise HTTPException(409, 'Upload already used') from error
        if asset:
            try:
                await run_in_threadpool(post_media.discard_media, asset)
            except Exception:
                logging.getLogger(__name__).warning('Could not remove uncommitted post media', exc_info=True)
            if isinstance(error, IntegrityError) and db.query(MediaAsset.filename).filter_by(upload_id=grant['key']).first():
                raise HTTPException(409, 'Upload already used') from error
        raise
    if asset:
        try:
            await run_in_threadpool(post_media.discard_pending, grant)
        except Exception:
            logging.getLogger(__name__).warning('Could not remove pending post media', exc_info=True)
    for photo_grant in grants:
        try:
            await run_in_threadpool(post_media.discard_pending, photo_grant)
        except Exception:
            logging.getLogger(__name__).warning('Could not remove pending photo', exc_info=True)
    db.refresh(new_post)
    add_attachments([new_post], db, current_user.id)
    return new_post


# 2. Get Feed
@router.get("/feed", response_model=List[PostResponse])
async def get_feed(
    tab: Literal['for_you', 'following', 'campus'] | None = None,
    mode: Literal['for_you', 'following'] = Query('for_you'),
    before_id: int | None = Query(None, gt=0), limit: int = Query(30, ge=1, le=50),
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user), geo: GeoFilter = Depends(geo_filter)
):
    query = visible_posts(db, current_user).options(
        joinedload(Post.owner).joinedload(User.settings), joinedload(Post.likes),
        joinedload(Post.comments), joinedload(Post.original_post).joinedload(Post.owner).joinedload(User.settings))
    query = geo.apply(query, Post)
    mode = tab or mode
    if mode == 'campus':
        if not current_user.student_verified_at or not current_user.student_campus_id:
            return []
        query = query.filter(Post.user_id.in_(db.query(User.id).filter(
            User.student_verified_at.is_not(None), User.student_campus_id == current_user.student_campus_id)))
    if mode == 'following':
        query = query.filter(Post.user_id.in_(db.query(Follow.followed_id).filter(Follow.follower_id == current_user.id, accepted_follow_clause())))
    chronological = tab in ('following', 'campus')
    if before_id:
        if chronological:
            anchor = visible_posts(db, current_user).filter(Post.id == before_id).with_entities(
                Post.created_at).correlate(None).scalar_subquery()
            query = query.filter(or_(Post.created_at < anchor,
                and_(Post.created_at == anchor, Post.id < before_id)))
        else:
            query = query.filter(Post.id < before_id)
    order = (Post.created_at.desc(), Post.id.desc()) if chronological else (Post.id.desc(),)
    posts = query.order_by(*order).limit(limit).all()
    decorated = decorate_posts(posts, db, current_user)
    if chronological:
        return sorted(decorated, key=lambda post: (post.created_at, post.id), reverse=True)
    if tab is None:
        return sorted(decorated, key=lambda post: post.id, reverse=True) if mode == 'following' else decorated
    now = datetime.utcnow()
    def score(post):
        hours = max(0, (now - post.created_at.replace(tzinfo=None)).total_seconds() / 3600)
        peer = (current_user.student_verified_at and current_user.student_campus_id and
                post.owner.student_verified_at and post.owner.student_campus_id == current_user.student_campus_id)
        return (post.engagement_score / (hours + 2) + 2 / (hours + 1) + (1 if peer else 0), post.id)
    return sorted(decorated, key=score, reverse=True)

# 2.1 Get Saved Posts
@router.get("/saved", response_model=List[PostResponse])
async def get_saved_posts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Join Post with SavedPost to get posts saved by current_user
    posts = visible_posts(db, current_user).join(SavedPost, Post.id == SavedPost.post_id).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).filter(SavedPost.user_id == current_user.id).order_by(SavedPost.created_at.desc()).all()
    results = decorate_posts(posts, db, current_user)
    for p in results:
        p.is_saved = True
    return results

# 2.3 Get Popular Posts (Sorted by Engagement)
@router.get("/popular", response_model=List[PostResponse])
async def get_popular_posts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Returns posts sorted by a popularity score:
    Score = (Likes * 1) + (Comments * 2)
    """
    posts = visible_posts(db, current_user).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).all()
    
    results = decorate_posts(posts, db, current_user)
    for p in results:
        p.popularity_score = p.likes_count + (p.comments_count * 2) + (p.shoutouts_count * 3)
        
    # Sort by popularity score descending
    results.sort(key=lambda x: x.popularity_score, reverse=True)
        
    return results

@router.get("/explore/discovery")
async def get_explore_discovery(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    followed_ids = {
        followed_id for (followed_id,) in db.query(Follow.followed_id).filter(Follow.follower_id == current_user.id, accepted_follow_clause()).all()
    }

    recent_window = datetime.utcnow() - timedelta(days=2)
    latest_window = datetime.utcnow() - timedelta(days=7)

    recent_posts = visible_posts(db, current_user).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).filter(Post.created_at >= recent_window).all()

    recent_posts = decorate_posts(recent_posts, db, current_user)

    discovery_posts = [
        post for post in recent_posts
        if post.owner.id != current_user.id and post.owner.id not in followed_ids and post.owner.user_type != "partner"
    ]
    business_posts = [
        post for post in recent_posts
        if post.owner.id != current_user.id and (
            post.owner.user_type == "partner" or post.owner.is_verified_partner
        )
    ]

    trending_posts = mix_posts_with_businesses(discovery_posts, business_posts, business_interval=4)[:20]
    trending_ids = {post.id for post in trending_posts}

    latest_posts = visible_posts(db, current_user).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).filter(Post.created_at >= latest_window).order_by(Post.created_at.desc()).limit(80).all()

    latest_posts = decorate_posts(latest_posts, db, current_user)
    latest_posts = [
        post for post in latest_posts
        if post.id not in trending_ids and post.owner.id != current_user.id and (
            post.owner.id not in followed_ids or post.owner.user_type == "partner" or post.owner.is_verified_partner
        )
    ][:15]

    return {
        "trending_posts": [pack_post(post) for post in trending_posts],
        "latest_posts": [pack_post(post) for post in latest_posts]
    }

@router.get("/hotspots")
async def get_hotspots(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    time_window = datetime.utcnow() - timedelta(minutes=60)

    recent_posts = visible_posts(db, current_user, public_only=True).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).filter(
        Post.created_at >= time_window,
        Post.location_name != None,
        Post.location_lat != None,
        Post.location_long != None
    ).all()

    decorated = decorate_posts(recent_posts, db, current_user)
    grouped = {}

    for post in decorated:
        location_key = post.location_name
        if location_key not in grouped:
            grouped[location_key] = {
                "location_name": post.location_name,
                "latitude_total": 0.0,
                "longitude_total": 0.0,
                "count": 0,
                "activity_score": 0,
                "posts": []
            }

        grouped[location_key]["latitude_total"] += float(post.location_lat)
        grouped[location_key]["longitude_total"] += float(post.location_long)
        grouped[location_key]["count"] += 1
        grouped[location_key]["activity_score"] += 1 + post.likes_count + post.comments_count + post.shoutouts_count
        grouped[location_key]["posts"].append(post)

    hotspots = []
    for location_name, data in grouped.items():
        if len({post.user_id for post in data["posts"]}) < 3:
            continue
        posts = sorted(
            data["posts"],
            key=lambda item: (item.feed_score, item.created_at),
            reverse=True
        )
        top_post = posts[0]
        hotspots.append({
            "location_name": location_name,
            "latitude": round(data["latitude_total"] / data["count"], 2),
            "longitude": round(data["longitude_total"] / data["count"], 2),
            "post_count": data["count"],
            "activity_score": data["activity_score"],
            "top_post": pack_post(top_post),
        })

    hotspots.sort(key=lambda item: item["activity_score"], reverse=True)
    return hotspots[:20]

@router.get("/hotspots/{location_name}")
async def get_hotspot_posts(
    location_name: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    time_window = datetime.utcnow() - timedelta(minutes=60)
    posts = visible_posts(db, current_user).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).filter(
        Post.created_at >= time_window,
        Post.location_name == location_name
    ).order_by(Post.created_at.desc()).all()

    decorated = decorate_posts(posts, db, current_user)
    if not decorated:
        return {
            "location_name": location_name,
            "post_count": 0,
            "activity_score": 0,
            "posts": [],
        }

    return {
        "location_name": location_name,
        "post_count": len(decorated),
        "activity_score": sum(1 + post.likes_count + post.comments_count + post.shoutouts_count for post in decorated),
        "posts": [pack_post(post) for post in decorated],
    }

@router.get("/topics/{topic_name}")
async def get_topic_posts(
    topic_name: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    normalized = topic_name.strip().lower().replace("#", "")
    lookup = f"%#{normalized}%"

    posts = visible_posts(db, current_user).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).filter(
        Post.content != None,
        func.lower(Post.content).like(lookup)
    ).order_by(Post.created_at.desc()).limit(80).all()

    posts = [post for post in posts if normalized in extract_topics(post.content)]
    decorated = decorate_posts(posts, db, current_user)
    is_following = db.query(TopicFollow).filter(
        TopicFollow.user_id == current_user.id,
        TopicFollow.topic_name == normalized
    ).first() is not None

    return {
        "topic": f"#{normalized}",
        "is_following": is_following,
        "posts": [pack_post(post) for post in decorated],
    }

# 2.2 Toggle Save Post
@router.post("/{post_id}/save")
async def toggle_save(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    require_post(db, current_user, post_id)
    existing = db.query(SavedPost).filter(
        SavedPost.user_id == current_user.id,
        SavedPost.post_id == post_id
    ).first()
    
    if existing:
        db.delete(existing)
        db.commit()
        return {"status": "unsaved"}
    
    new_save = SavedPost(user_id=current_user.id, post_id=post_id)
    db.add(new_save)
    db.commit()
    return {"status": "saved"}

# 3. Toggle Praise (Like/Unlike)
@router.post("/{post_id}/praise")
async def toggle_praise(post_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    require_post(db, current_user, post_id)
    existing_like = db.query(Like).filter(Like.user_id == current_user.id, Like.post_id == post_id).first()
    
    if existing_like:
        db.query(PostReaction).filter(PostReaction.user_id == current_user.id, PostReaction.post_id == post_id).delete()
        db.delete(existing_like)
        db.commit()
        return {"status": "unpraised"}
    else:
        new_like = Like(user_id=current_user.id, post_id=post_id)
        db.add(new_like)
        db.add(PostReaction(user_id=current_user.id, post_id=post_id, reaction='like',
                            buzz_at=datetime.now(timezone.utc)))
        
        # --- NOTIFICATION LOGIC ENABLED ---
        post = visible_posts(db, current_user).filter(Post.id == post_id).first()
        if post and post.user_id != current_user.id:
            notif = Notification(type="like", receiver_id=post.user_id, sender_id=current_user.id, post_id=post.id)
            db.add(notif)
        
        db.commit()
        return {"status": "praised"}

@router.post('/{post_id}/reaction', response_model=PostResponse)
async def set_reaction(post_id: int, payload: PostReactionInput, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    post = require_post(db, current_user, post_id)
    existing_like = db.get(Like, (current_user.id, post_id))
    existing = db.get(PostReaction, (current_user.id, post_id))
    if payload.reaction is None:
        if existing: db.delete(existing)
        if existing_like: db.delete(existing_like)
    else:
        if not existing_like:
            db.add(Like(user_id=current_user.id, post_id=post_id))
            if post.user_id != current_user.id:
                db.add(Notification(type='like', receiver_id=post.user_id, sender_id=current_user.id, post_id=post_id))
        if existing:
            existing.reaction = payload.reaction
        else:
            db.add(PostReaction(user_id=current_user.id, post_id=post_id, reaction=payload.reaction,
                                buzz_at=datetime.now(timezone.utc)))
    record_activity(db, current_user.id, 'post_interaction')
    db.commit()
    return decorate_posts([post], db, current_user)[0]


# 4. Add Comment
@router.post("/{post_id}/comment")
async def add_comment(
    post_id: int,
    comment: CommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    require_post(db, current_user, post_id)
    post = visible_posts(db, current_user).filter(Post.id == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")

    # ✅ If replying to a comment, confirm parent exists and belongs to same post
    parent_comment = None
    if comment.parent_id:
        parent_comment = db.query(Comment).filter(Comment.id == comment.parent_id).first()
        if not parent_comment or parent_comment.is_deleted:
            raise HTTPException(status_code=404, detail="Parent comment not found")
        require_user(db, current_user, parent_comment.user_id)
        if parent_comment.post_id != post_id:
            raise HTTPException(status_code=400, detail="Parent comment mismatch")

    new_comment = Comment(
        content=comment.content,
        user_id=current_user.id,
        post_id=post_id,
        parent_id=comment.parent_id
    )
    db.add(new_comment)
    db.flush()

    # ✅ Notify post owner if not self
    if post.user_id != current_user.id:
        db.add(Notification(
            type="comment",
            receiver_id=post.user_id,
            sender_id=current_user.id,
            post_id=post.id
        ))

    # ✅ If this is a reply, notify the parent comment owner too (if not self)
    if parent_comment and parent_comment.user_id != current_user.id:
        db.add(Notification(
            type="comment",
            receiver_id=parent_comment.user_id,
            sender_id=current_user.id,
            post_id=post.id
        ))

    db.commit()
    return {"status": "commented", "comment_id": new_comment.id}

# ✅ Like a comment
@router.post("/comments/{comment_id}/praise")
async def like_comment(
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    comment = db.get(Comment, comment_id)
    if not comment or comment.is_deleted:
        raise HTTPException(404, "Comment not found")
    require_post(db, current_user, comment.post_id)
    require_user(db, current_user, comment.user_id)
    existing = db.query(CommentLike).filter(
        CommentLike.user_id == current_user.id,
        CommentLike.comment_id == comment_id
    ).first()

    if existing:
        return {"status": "already_liked"}

    db.add(CommentLike(user_id=current_user.id, comment_id=comment_id))
    db.commit()
    return {"status": "liked"}


# ✅ Unlike a comment
@router.delete("/comments/{comment_id}/praise")
async def unlike_comment(
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    comment = db.get(Comment, comment_id)
    if not comment or comment.is_deleted:
        raise HTTPException(404, "Comment not found")
    require_post(db, current_user, comment.post_id)
    require_user(db, current_user, comment.user_id)
    existing = db.query(CommentLike).filter(
        CommentLike.user_id == current_user.id,
        CommentLike.comment_id == comment_id
    ).first()

    if not existing:
        return {"status": "not_liked"}

    db.delete(existing)
    db.commit()
    return {"status": "unliked"}


# ✅ Delete comment (comment owner OR post owner)
@router.delete("/comments/{comment_id}")
async def delete_comment(
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    comment = db.query(Comment).filter(Comment.id == comment_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")

    post = visible_posts(db, current_user).filter(Post.id == comment.post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")

    # ✅ Allowed: comment author OR post owner
    if comment.user_id != current_user.id and post.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not allowed")

    comment.is_deleted = True
    db.commit()
    return {"status": "deleted"}

# 5. Shoutout (Repost)
@router.post("/{post_id}/shoutout")
async def create_shoutout(
    post_id: int, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    await create_post(PostCreate(repost_of_id=post_id), db, current_user)
    return {"status": "shoutout_created"}

# 6. Delete Post
@router.delete("/{post_id}")
async def delete_post(
    post_id: int, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    post = db.get(Post, post_id)
    if not post or post.is_deleted or post.user_id != current_user.id:
        raise HTTPException(404, "Post not found")
    # Retain references for moderation and avoid dangling saved/comment/repost records.
    post.is_deleted = True
    db.commit()
    return {"status": "deleted"}

# 7. Get Comments
@router.get("/{post_id}/comments", response_model=list[CommentOut])
async def get_comments(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    require_post(db, current_user, post_id)
    all_comments = db.query(Comment).filter(Comment.is_deleted == False, ~blocked_clause(current_user.id, Comment.user_id), Comment.user_id.in_(db.query(User.id).filter(User.is_active == True))).options(joinedload(Comment.user))\
        .filter(Comment.post_id == post_id)\
        .order_by(Comment.created_at.asc())\
        .all()

    def pack(c: Comment):
        likes_count = db.query(CommentLike).filter(CommentLike.comment_id == c.id).count()
        is_liked = db.query(CommentLike).filter(
            CommentLike.comment_id == c.id,
            CommentLike.user_id == current_user.id
        ).first() is not None

        return {
            "id": c.id,
            "content": c.content,
            "username": c.user.username,
            "user_id": c.user_id,
            "created_at": c.created_at,
            "parent_id": c.parent_id,
            "likes_count": likes_count,
            "is_liked": is_liked,
            "replies": []
        }

    by_id = {c.id: pack(c) for c in all_comments}

    roots = []
    for c in all_comments:
        node = by_id[c.id]
        if c.parent_id and c.parent_id in by_id:
            by_id[c.parent_id]["replies"].append(node)
        else:
            roots.append(node)

    return roots

# 8. Get Single Post (For Deep Linking)
@router.get("/{post_id}", response_model=PostResponse)
async def get_post(
    post_id: int, 
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    post = visible_posts(db, current_user).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).filter(Post.id == post_id).first()
    
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
        
    return decorate_posts([post], db, current_user)[0]


@router.post('/{post_id}/join-squad')
def join_project_squad(post_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    post = require_post(db, user, post_id)
    if post.category != 'collab':
        raise HTTPException(404, 'Squad not found')
    join_squad(db, post, user.id)
    return {'squad_id': post.id}


class VoteInput(BaseModel):
    option_index: int = Field(ge=0, le=3)


@router.post('/{post_id}/vote')
def vote(post_id: int, payload: VoteInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    post = require_post(db, user, post_id)
    poll = db.query(PostPoll).filter_by(post_id=post_id).with_for_update().first()
    if not poll:
        raise HTTPException(404, 'Poll not found')
    if payload.option_index >= len(poll.options):
        raise HTTPException(422, 'Invalid option')
    inserted = insert_once(db, PostPollVote, {'post_id': post_id, 'user_id': user.id,
                                            'option_index': payload.option_index}, ['post_id', 'user_id'])
    if not inserted.rowcount:
        existing = db.get(PostPollVote, (post_id, user.id))
        if existing.option_index != payload.option_index:
            raise HTTPException(409, 'Already voted')
    elif post.user_id != user.id and db.query(PostPollVote).filter_by(post_id=post_id).count() in (5, 10, 25, 50, 100):
        db.add(Notification(type='poll_milestone', sender_id=user.id, receiver_id=post.user_id, post_id=post_id))
    db.commit()
    return poll_state(db, poll, user.id)
