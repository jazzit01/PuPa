from datetime import datetime, timedelta, timezone

from models import CatalogItem, Comment, Post, PostReaction, User
from services.campus_buzz import leaderboard
from test_security_foundation import pair


def test_campus_buzz_ranks_rolling_activity_and_reports_movement(api):
    client, factory, alice, bob = pair(api)
    now = datetime.now(timezone.utc)
    with factory.begin() as db:
        db.add_all([CatalogItem(id=11, kind='college', name='FC Pune'),
                    CatalogItem(id=12, kind='college', name='MIT WPU')])
        db.flush()
        for user_id, campus in ((1, 11), (2, 12)):
            user = db.get(User, user_id)
            user.student_campus_id = campus
            user.student_verified_at = now
        db.add_all([Post(id=1, user_id=1, created_at=now - timedelta(minutes=50)),
                    Post(id=2, user_id=2, created_at=now - timedelta(hours=3)),
                    Post(id=3, user_id=2, created_at=now - timedelta(minutes=20), campus_only=True)])
        db.flush()
        db.add_all([
            Comment(content='Recent take', user_id=1, post_id=1, created_at=now - timedelta(minutes=10)),
            Comment(content='Deleted take', user_id=1, post_id=1, is_deleted=True, created_at=now - timedelta(minutes=4)),
            Comment(content='Recent take', user_id=2, post_id=1, created_at=now - timedelta(minutes=50)),
            PostReaction(user_id=1, post_id=2, reaction='like', buzz_at=now - timedelta(minutes=5)),
            PostReaction(user_id=2, post_id=2, reaction='like', buzz_at=now - timedelta(hours=3)),
        ])
    response = client.get('/campus/buzz', headers=alice)
    assert response.status_code == 200, response.text
    result = response.json()
    assert result['badge_text'] == 'FC Pune #1'
    assert [(row['name'], row['buzz_score'], row['rank_delta']) for row in result['leaderboard']] == [
        ('FC Pune', 6, None), ('MIT WPU', 5, -1),
    ]
    with factory() as db:
        assert leaderboard(db, now + timedelta(hours=5))['leader'] is None
    response = client.post('/posts/1/reaction', headers=bob, json={'reaction': 'like'})
    assert response.status_code == 200, response.text
    with factory() as db:
        assert db.get(PostReaction, (2, 1)).buzz_at is not None


def test_buzz_push_respects_quiet_hours_and_deduplicates_daily(api, monkeypatch):
    from models import PushToken
    from services import campus_buzz

    _, factory, _, _ = pair(api)
    day = datetime(2026, 1, 1, 7, tzinfo=timezone.utc)
    with factory.begin() as db:
        db.add_all([CatalogItem(id=11, kind='college', name='FC Pune'),
                    CatalogItem(id=12, kind='college', name='MIT WPU')])
        db.flush()
        for user_id, campus in ((1, 11), (2, 12)):
            user = db.get(User, user_id)
            user.student_campus_id = campus
            user.student_verified_at = day
            db.add(PushToken(token=f'ExpoPushToken[test-user-{user_id}]', user_id=user_id,
                             session_version=user.session_version))
        db.add_all([Post(user_id=1, created_at=day - timedelta(minutes=30)),
                    Post(user_id=2, created_at=day - timedelta(hours=3))])
    sent = []
    monkeypatch.setattr(campus_buzz, 'SessionLocal', factory)
    monkeypatch.setattr(campus_buzz, 'submit_push', lambda tokens, body: sent.append((tokens, body)))
    campus_buzz.send_buzz(day.replace(hour=19))  # 12:30 a.m. in India.
    assert sent == []
    campus_buzz.send_buzz(day)
    campus_buzz.send_buzz(day)
    assert sent == [(['ExpoPushToken[test-user-2]'], '🔥 FC Pune just took #1 on WSON Buzz')]
