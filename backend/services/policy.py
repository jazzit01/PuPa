"""One privacy policy for lists, direct object access, aggregates and media."""
from fastapi import HTTPException
from sqlalchemy import and_, or_, exists, select
from sqlalchemy.orm import aliased
from models import User, Post, UserSettings, Follow, Block


def blocked_clause(viewer_id, target_id):
    return exists(select(Block.blocker_id).where(or_(
        and_(Block.blocker_id == viewer_id, Block.blocked_id == target_id),
        and_(Block.blocked_id == viewer_id, Block.blocker_id == target_id),
    )))


def visible_user_clause(viewer_id):
    return and_(User.is_active == True, ~blocked_clause(viewer_id, User.id))


def profile_audience_clause(owner_id, viewer_id, public_only=False):
    private = exists(select(UserSettings.user_id).where(
        UserSettings.user_id == owner_id, UserSettings.is_private == True))
    if public_only:
        return ~private
    follows = exists(select(Follow.follower_id).where(
        Follow.follower_id == viewer_id, Follow.followed_id == owner_id, Follow.private_access_granted == True))
    return or_(~private, owner_id == viewer_id, follows)


def basic_post_clause(post, viewer_id, public_only=False):
    owner = aliased(User)
    allowed = profile_audience_clause(post.user_id, viewer_id, public_only)
    return and_(post.is_hidden == False, post.is_deleted == False,
        exists(select(owner.id).where(owner.id == post.user_id, owner.is_active == True)),
        ~blocked_clause(viewer_id, post.user_id), allowed)


def campus_post_clause(post, viewer_id, public_only=False):
    if public_only:
        return post.campus_only == False
    member = aliased(User)
    return or_(post.campus_only == False, exists(select(member.id).where(
        member.id == viewer_id, member.student_verified_at.is_not(None),
        member.student_campus_id == post.campus_id, member.campus_id == post.campus_id)))


def post_visibility_clause(viewer_id, public_only=False):
    original = aliased(Post)
    return and_(basic_post_clause(Post, viewer_id, public_only),
        campus_post_clause(Post, viewer_id, public_only), or_(
        Post.repost_of_id == None,
        exists(select(original.id).where(original.id == Post.repost_of_id, original.repost_of_id == None,
            basic_post_clause(original, viewer_id, public_only), campus_post_clause(original, viewer_id, public_only))),
    ))


def visible_posts(db, user, public_only=False):
    return db.query(Post).filter(post_visibility_clause(user.id, public_only))


def require_post(db, user, post_id):
    post = visible_posts(db, user).filter(Post.id == post_id).first()
    if not post:
        raise HTTPException(404, 'Post not found')
    return post


def require_user(db, viewer, user_id):
    user = db.query(User).filter(User.id == user_id, visible_user_clause(viewer.id)).first()
    if not user:
        raise HTTPException(404, 'User not found')
    return user


def require_profile_access(db, viewer, user_id):
    user = require_user(db, viewer, user_id)
    settings = db.get(UserSettings, user_id)
    relationship = db.get(Follow, (viewer.id, user_id))
    if user_id != viewer.id and settings and settings.is_private and not (relationship and relationship.private_access_granted):
        raise HTTPException(404, 'Profile not found')
    return user


def public_college(user):
    return user.public_college_name


def accepted_follow_clause():
    """Public relationships are accepted; private access needs an explicit owner grant."""
    return or_(Follow.private_access_granted == True, ~exists(select(UserSettings.user_id).where(
        UserSettings.user_id == Follow.followed_id, UserSettings.is_private == True)))
