from fastapi import APIRouter, HTTPException, Depends, UploadFile, File
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func, desc
from typing import List
import shutil
import uuid
import os
import re 
from collections import Counter
from datetime import datetime, timedelta
from database import get_db
from models import Post, User, Like, Comment, Notification, CommentLike, SavedPost, Follow, TopicFollow
from schemas.post_schema import PostCreate, PostResponse, CommentCreate, CommentResponse, CommentOut
from routers.auth import get_current_user 

router = APIRouter(prefix="/posts", tags=["Posts"])

def extract_topics(content: str | None):
    if not content:
        return []
    return [tag.lower() for tag in re.findall(r"#(\w+)", content)]

def decorate_posts(posts: list[Post], db: Session, current_user: User):
    saved_ids = {s.post_id for s in db.query(SavedPost.post_id).filter(SavedPost.user_id == current_user.id).all()}
    followed_ids = {
        followed_id for (followed_id,) in db.query(Follow.followed_id).filter(Follow.follower_id == current_user.id).all()
    }
    followed_topics = {
        topic_name for (topic_name,) in db.query(TopicFollow.topic_name).filter(TopicFollow.user_id == current_user.id).all()
    }
    post_ids = [p.id for p in posts]
    shoutout_counts = {}
    if post_ids:
        shoutout_counts = {
            original_post_id: count
            for original_post_id, count in db.query(
                Post.repost_of_id,
                func.count(Post.id)
            ).filter(
                Post.repost_of_id.in_(post_ids)
            ).group_by(Post.repost_of_id).all()
            if original_post_id is not None
        }

    now = datetime.utcnow()
    results = []
    for p in posts:
        p.likes_count = len(p.likes)
        p.comments_count = len(p.comments)
        p.shoutouts_count = shoutout_counts.get(p.id, 0)
        p.is_liked = any(like.user_id == current_user.id for like in p.likes)
        p.is_saved = p.id in saved_ids

        owner = p.owner
        engagement_score = p.likes_count + (p.comments_count * 2) + (p.shoutouts_count * 3)
        recency_hours = max((now - p.created_at.replace(tzinfo=None)).total_seconds() / 3600, 0) if p.created_at else 0
        recency_score = max(48 - recency_hours, 0)
        relationship_score = 0
        if owner.id == current_user.id:
            relationship_score += 90
        if owner.id in followed_ids:
            relationship_score += 120
        if current_user.college_name and owner.college_name and current_user.college_name == owner.college_name:
            relationship_score += 24
        if owner.user_type == "partner":
            relationship_score += 35
        if owner.is_verified_partner or owner.selected_plan:
            relationship_score += 50
        if p.image_url:
            relationship_score += 10
        if p.location_name:
            relationship_score += 6
        owner_is_followed = owner.id in followed_ids
        same_college = bool(
            current_user.college_name and owner.college_name and current_user.college_name == owner.college_name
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
async def get_trending(db: Session = Depends(get_db)):
    """
    Calculates recent platform momentum based on the last 60 minutes of activity.
    Returns: top college, top location, and top hashtags.
    """
    # 1. Time Window (Last 60 Minutes)
    time_window = datetime.utcnow() - timedelta(minutes=60)
    
    # --- A. TOP COLLEGES (Who is posting?) ---
    top_colleges = db.query(
        User.college_name,
        func.count(Post.id).label('post_count')
    ).join(Post).filter(
        Post.created_at >= time_window,
        User.college_name != None
    ).group_by(User.college_name).all()

    # --- B. TOP LOCATIONS (Where are they?) ---
    top_locations = db.query(
        Post.location_name,
        func.count(Post.id).label('count')
    ).filter(
        Post.created_at >= time_window,
        Post.location_name != None
    ).group_by(Post.location_name).order_by(desc('count')).limit(1).all()

    # --- C. TOP TOPICS (What are they saying?) ---
    # Fetch recent post content to extract hashtags manually
    recent_posts = db.query(Post).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
    ).filter(
        Post.created_at >= time_window,
        Post.content != None
    ).limit(200).all()

    hashtag_counter = Counter()
    college_scores = {}
    for post in recent_posts:
        if post.content:
            tags = extract_topics(post.content)
            hashtag_counter.update(tags)
        if post.owner and post.owner.college_name:
            college_scores[post.owner.college_name] = college_scores.get(post.owner.college_name, 0) + 1 + len(post.likes) + len(post.comments)

    for college_name, post_count in top_colleges:
        college_scores[college_name] = college_scores.get(college_name, 0) + post_count

    # Get top 3 tags
    top_topics = hashtag_counter.most_common(3)
    top_college_name = max(college_scores.items(), key=lambda item: item[1])[0] if college_scores else (top_colleges[0][0] if top_colleges else "All Colleges")

    # --- D. FORMAT RESULT ---
    return {
        "hotspot": top_locations[0][0] if top_locations else "Pune City",
        "college": top_college_name,
        "topics": [{"name": f"#{tag}", "count": count} for tag, count in top_topics]
    }

# 0. Upload Image Endpoint
@router.post("/upload")
async def upload_image(file: UploadFile = File(...)):
    # Ensure directory exists
    os.makedirs("uploads", exist_ok=True)
    
    file_extension = file.filename.split(".")[-1]
    unique_filename = f"{uuid.uuid4()}.{file_extension}"
    file_location = f"uploads/{unique_filename}"
    
    with open(file_location, "wb+") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    return {"url": f"/uploads/{unique_filename}"}

# 1. Create a Post
@router.post("/", response_model=PostResponse)
async def create_post(
    post: PostCreate, 
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user) 
):
    new_post = Post(
        content=post.content,
        image_url=post.image_url,
        location_lat=post.latitude,
        location_long=post.longitude,
        location_name=post.location_name,
        user_id=current_user.id,
        repost_of_id=post.repost_of_id
    )
    db.add(new_post)
    db.commit()
    db.refresh(new_post)
    return new_post

# 2. Get Feed
@router.get("/feed", response_model=List[PostResponse])
async def get_feed(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    posts = db.query(Post).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).order_by(Post.created_at.desc()).all()
    
    return decorate_posts(posts, db, current_user)

# 2.1 Get Saved Posts
@router.get("/saved", response_model=List[PostResponse])
async def get_saved_posts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Join Post with SavedPost to get posts saved by current_user
    posts = db.query(Post).join(SavedPost, Post.id == SavedPost.post_id).options(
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
    posts = db.query(Post).options(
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
        followed_id for (followed_id,) in db.query(Follow.followed_id).filter(Follow.follower_id == current_user.id).all()
    }

    recent_window = datetime.utcnow() - timedelta(days=2)
    latest_window = datetime.utcnow() - timedelta(days=7)

    recent_posts = db.query(Post).options(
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
            post.owner.user_type == "partner" or post.owner.is_verified_partner or post.owner.selected_plan
        )
    ]

    trending_posts = mix_posts_with_businesses(discovery_posts, business_posts, business_interval=4)[:20]
    trending_ids = {post.id for post in trending_posts}

    latest_posts = db.query(Post).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).filter(Post.created_at >= latest_window).order_by(Post.created_at.desc()).limit(80).all()

    latest_posts = decorate_posts(latest_posts, db, current_user)
    latest_posts = [
        post for post in latest_posts
        if post.id not in trending_ids and post.owner.id != current_user.id and (
            post.owner.id not in followed_ids or post.owner.user_type == "partner" or post.owner.is_verified_partner or post.owner.selected_plan
        )
    ][:15]

    return {
        "trending_posts": trending_posts,
        "latest_posts": latest_posts
    }

@router.get("/hotspots")
async def get_hotspots(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    time_window = datetime.utcnow() - timedelta(minutes=60)

    recent_posts = db.query(Post).options(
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
        posts = sorted(
            data["posts"],
            key=lambda item: (item.feed_score, item.created_at),
            reverse=True
        )
        top_post = posts[0]
        hotspots.append({
            "location_name": location_name,
            "latitude": data["latitude_total"] / data["count"],
            "longitude": data["longitude_total"] / data["count"],
            "post_count": data["count"],
            "activity_score": data["activity_score"],
            "top_post": top_post,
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
    posts = db.query(Post).options(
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
        "posts": decorated,
    }

@router.get("/topics/{topic_name}")
async def get_topic_posts(
    topic_name: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    normalized = topic_name.strip().lower().replace("#", "")
    lookup = f"%#{normalized}%"

    posts = db.query(Post).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).filter(
        Post.content != None,
        func.lower(Post.content).like(lookup)
    ).order_by(Post.created_at.desc()).limit(80).all()

    decorated = decorate_posts(posts, db, current_user)
    is_following = db.query(TopicFollow).filter(
        TopicFollow.user_id == current_user.id,
        TopicFollow.topic_name == normalized
    ).first() is not None

    return {
        "topic": f"#{normalized}",
        "is_following": is_following,
        "posts": decorated,
    }

# 2.2 Toggle Save Post
@router.post("/{post_id}/save")
async def toggle_save(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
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
    existing_like = db.query(Like).filter(Like.user_id == current_user.id, Like.post_id == post_id).first()
    
    if existing_like:
        db.delete(existing_like)
        db.commit()
        return {"status": "unpraised"}
    else:
        new_like = Like(user_id=current_user.id, post_id=post_id)
        db.add(new_like)
        
        # --- NOTIFICATION LOGIC ENABLED ---
        post = db.query(Post).filter(Post.id == post_id).first()
        if post and post.user_id != current_user.id:
            notif = Notification(type="like", receiver_id=post.user_id, sender_id=current_user.id, post_id=post.id)
            db.add(notif)
        
        db.commit()
        return {"status": "praised"}

# 4. Add Comment
@router.post("/{post_id}/comment")
async def add_comment(
    post_id: int,
    comment: CommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    post = db.query(Post).filter(Post.id == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")

    # ✅ If replying to a comment, confirm parent exists and belongs to same post
    parent_comment = None
    if comment.parent_id:
        parent_comment = db.query(Comment).filter(Comment.id == comment.parent_id).first()
        if not parent_comment:
            raise HTTPException(status_code=404, detail="Parent comment not found")
        if parent_comment.post_id != post_id:
            raise HTTPException(status_code=400, detail="Parent comment mismatch")

    new_comment = Comment(
        content=comment.content,
        user_id=current_user.id,
        post_id=post_id,
        parent_id=comment.parent_id
    )
    db.add(new_comment)
    db.commit()
    db.refresh(new_comment)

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

    post = db.query(Post).filter(Post.id == comment.post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")

    # ✅ Allowed: comment author OR post owner
    if comment.user_id != current_user.id and post.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not allowed")

    db.delete(comment)
    db.commit()
    return {"status": "deleted"}

# 5. Shoutout (Repost)
@router.post("/{post_id}/shoutout")
async def create_shoutout(
    post_id: int, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    new_post = Post(
        user_id=current_user.id,
        repost_of_id=post_id,
        content=None 
    )
    db.add(new_post)
    db.commit()
    return {"status": "shoutout_created"}

# 6. Delete Post
@router.delete("/{post_id}")
async def delete_post(
    post_id: int, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    post = db.query(Post).filter(Post.id == post_id).first()
    
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
        
    if post.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only delete your own posts")

    db.delete(post)
    db.commit()
    return {"status": "deleted"}

# 7. Get Comments
@router.get("/{post_id}/comments", response_model=list[CommentOut])
async def get_comments(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    all_comments = db.query(Comment).options(joinedload(Comment.user))\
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
    post = db.query(Post).options(
        joinedload(Post.owner),
        joinedload(Post.likes),
        joinedload(Post.comments),
        joinedload(Post.original_post).joinedload(Post.owner)
    ).filter(Post.id == post_id).first()
    
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
        
    return decorate_posts([post], db, current_user)[0]
