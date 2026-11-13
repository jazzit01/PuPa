"""Daily useful activity only: no content, coordinates, device IDs or raw events."""
from datetime import datetime, timezone, timedelta
from sqlalchemy import func
from models import ActivityDay, User

KINDS = {'active', 'feed', 'post_interaction', 'community', 'opportunity', 'business', 'save', 'reply', 'notification_read'}


def record(db, user_id, kind):
    if kind not in KINDS:
        raise ValueError('Unknown activity kind')
    today = datetime.now(timezone.utc).date()
    dialect = db.bind.dialect.name
    if dialect == 'postgresql':
        from sqlalchemy.dialects.postgresql import insert
    elif dialect == 'sqlite':
        from sqlalchemy.dialects.sqlite import insert
    else:
        raise RuntimeError('Unsupported activity database')
    db.execute(insert(ActivityDay).values(user_id=user_id, day=today, kind=kind).on_conflict_do_nothing())
    db.query(ActivityDay).filter(ActivityDay.day < today - timedelta(days=90)).delete(synchronize_session=False)


def summary(db, today=None):
    today = today or datetime.now(timezone.utc).date()
    recent = db.query(ActivityDay).join(User, User.id == ActivityDay.user_id).filter(
        User.is_active == True, ActivityDay.day >= today - timedelta(days=89), ActivityDay.day <= today)
    result = {
        'daily_active_users': recent.filter(ActivityDay.kind == 'active', ActivityDay.day == today).count(),
        'weekly_active_users': recent.filter(ActivityDay.kind == 'active', ActivityDay.day >= today - timedelta(days=6)).with_entities(func.count(func.distinct(ActivityDay.user_id))).scalar(),
        'onboarding_completed': db.query(User).filter(User.onboarding_complete == True).count(),
    }
    for kind in sorted(KINDS - {'active'}):
        result[f'{kind}_user_days_30d'] = recent.filter(ActivityDay.kind == kind, ActivityDay.day >= today - timedelta(days=29)).count()
    # Exact-day retention, UTC. Eligible registrations are within the retained window.
    for horizon in (1, 7, 30):
        cohorts = db.query(User).filter(User.is_active == True,
            User.registered_on >= today - timedelta(days=89),
            User.registered_on <= today - timedelta(days=horizon))
        denominator = cohorts.count()
        retained = 0
        # At most 90 date groups, never export individual identities.
        for registered_on, in cohorts.with_entities(User.registered_on).distinct():
            ids = cohorts.filter(User.registered_on == registered_on).with_entities(User.id)
            retained += recent.filter(ActivityDay.kind == 'active', ActivityDay.day == registered_on + timedelta(days=horizon), ActivityDay.user_id.in_(ids)).count()
        result[f'day_{horizon}_eligible'] = denominator if denominator >= 5 else None
        result[f'day_{horizon}_retention_percent'] = round(100 * retained / denominator, 1) if denominator >= 5 else None
    return result
