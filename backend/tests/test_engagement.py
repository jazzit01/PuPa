from datetime import datetime, timezone, timedelta
from models import ActivityDay, User
from services.engagement import summary, record
from test_security_foundation import pair
from test_auth import signup


def test_foreground_metrics_are_private_bounded_and_deduplicated(api):
    client, factory, alice, bob = pair(api)
    assert client.post('/users/me/activity', headers=alice).status_code == 204
    assert client.post('/users/me/activity', headers=alice).status_code == 204
    assert client.post('/users/me/activity').status_code == 401
    assert client.get('/admin/api/analytics', headers=bob).status_code == 403
    with factory() as db:
        today = datetime.now(timezone.utc).date()
        assert db.query(ActivityDay).count() == 1
        db.add(ActivityDay(user_id=1, day=today - timedelta(days=91), kind='active'))
        db.commit()
        record(db, 1, 'community'); db.commit()
        assert db.query(ActivityDay).count() == 2
        metrics = summary(db)
        assert metrics['daily_active_users'] == 1
        assert metrics['weekly_active_users'] == 1
        assert metrics['day_1_retention_percent'] is None
        db.get(User, 1).role = 'admin'; db.commit()
    metrics = client.get('/admin/api/analytics', headers=alice).json()
    assert metrics['community_user_days_30d'] == 1
    assert not any(key in metrics for key in ['email', 'username', 'user_id'])


def test_retention_uses_only_known_mature_registration_cohorts(api):
    client, factory, alice, bob = pair(api)
    for i in range(3):
        signup(client, username=f'cohort{i}', email=f'cohort{i}@example.com')
    today = datetime.now(timezone.utc).date()
    with factory() as db:
        users = db.query(User).all()
        assert len(users) == 5
        for index, user in enumerate(users):
            user.registered_on = today - timedelta(days=31)
            if index < 2:
                db.add(ActivityDay(user_id=user.id, day=today - timedelta(days=30), kind='active'))
        db.commit()
        metrics = summary(db, today)
        assert metrics['day_1_eligible'] == 5
        assert metrics['day_1_retention_percent'] == 40.0
        assert metrics['day_7_retention_percent'] == 0.0
        users[0].registered_on = None
        db.commit()
        assert summary(db, today)['day_1_retention_percent'] is None
