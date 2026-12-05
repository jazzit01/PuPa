from datetime import datetime, timedelta, timezone

from sqlalchemy import and_, func, or_

from models import Follow, Message, PingThread, UserSettings
from services.policy import accepted_follow_clause


def now():
    return datetime.now(timezone.utc)


def thread_key(first, second):
    return tuple(sorted((first, second)))


def pair_clause(first, second):
    return or_(and_(Message.sender_id == first, Message.receiver_id == second),
               and_(Message.sender_id == second, Message.receiver_id == first))


def unexpired():
    return or_(Message.expires_at.is_(None), Message.expires_at > now())


def synced(db, recipient, sender):
    return db.query(Follow.follower_id).filter(
        Follow.follower_id == recipient, Follow.followed_id == sender, accepted_follow_clause()).first() is not None


def privacy_mode(settings):
    if settings and settings.ping_privacy:
        return settings.ping_privacy
    return 'synced' if settings and settings.allow_message_requests is False else 'everyone'


def can_ping(db, sender, recipient, settings=None):
    mode = privacy_mode(settings if settings is not None else db.get(UserSettings, recipient.id))
    if mode == 'synced':
        return synced(db, recipient.id, sender.id)
    if mode == 'campus_only':
        return bool(recipient.student_campus_id and recipient.student_verified_at and sender.student_verified_at
                    and sender.student_campus_id == recipient.student_campus_id)
    return True


def streak(db, first, second):
    timestamp = func.timezone('UTC', Message.timestamp) if db.get_bind().dialect.name == 'postgresql' else Message.timestamp
    day = func.date(timestamp)
    # Only count days with a ping in both directions. Days use UTC on both databases.
    rows = db.query(day).filter(pair_clause(first, second)).group_by(day).having(
        func.count(func.distinct(Message.sender_id)) == 2).order_by(day.desc()).limit(366).all()
    dates = {str(row[0]) for row in rows}
    today = now().date()
    cursor = today if today.isoformat() in dates else today - timedelta(days=1)
    count = 0
    while cursor.isoformat() in dates:
        count += 1
        cursor -= timedelta(days=1)
    return count


def pending_for(thread, user):
    return bool(thread and thread.state == 'pending' and thread.requester_id != user)


def purge_expired(db):
    from models import MediaAsset, MessageReaction
    from services.post_media import discard_media

    stamp = now()
    rows = db.query(Message).filter(or_(
        and_(Message.expires_at <= stamp, or_(Message.content != '', Message.media_key.is_not(None),
                                            Message.shared_post_id.is_not(None), Message.shared_deal_id.is_not(None))),
        and_(Message.view_once.is_(True), Message.viewed_at.is_not(None), Message.media_key.is_not(None)),
    )).order_by(Message.id).limit(100).with_for_update(skip_locked=True)
    for message in rows:
        expired = message.expires_at is not None and (
            message.expires_at if message.expires_at.tzinfo else message.expires_at.replace(tzinfo=timezone.utc)
        ) <= stamp
        if expired:
            message.content = ''
            message.shared_post_id = None
            message.shared_deal_id = None
            db.query(MessageReaction).filter_by(message_id=message.id).delete()
        if message.media_key:
            asset = db.get(MediaAsset, message.media_key)
            if asset:
                try:
                    discard_media(asset)
                except Exception:
                    continue  # Retain the reference for retry, while expiry keeps it inaccessible.
            message.media_key = None
            db.flush()
            if asset:
                db.delete(asset)
    # Voice uploads can be abandoned before the message is sent.
    unused = db.query(MediaAsset).filter(MediaAsset.filename.like('ping-%.m4a'),
        MediaAsset.created_at < (stamp - timedelta(hours=1)).replace(tzinfo=None),
        ~db.query(Message.id).filter(Message.media_key == MediaAsset.filename).exists()
    ).limit(100).with_for_update(skip_locked=True)
    for asset in unused:
        try:
            discard_media(asset)
        except Exception:
            continue
        db.delete(asset)
    db.commit()
