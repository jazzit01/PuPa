"""Frozen migrations preserve legacy data and require explicit private-follow consent."""
import os
from pathlib import Path
import subprocess
import sys
from uuid import uuid4
import pytest
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url


@pytest.mark.parametrize('backend', ['sqlite', 'postgres'])
def test_migrations_preserve_legacy_data_and_are_repeatable(tmp_path, backend):
    root = Path(__file__).resolve().parents[2]
    owner_engine = None
    schema = None
    if backend == 'postgres':
        supplied = os.getenv('WSON_TEST_DATABASE_URL')
        if not supplied: pytest.skip('Set WSON_TEST_DATABASE_URL for isolated PostgreSQL migration validation')
        schema = 'wson_migration_' + uuid4().hex
        owner_engine = create_engine(supplied)
        with owner_engine.begin() as connection: connection.execute(text(f'CREATE SCHEMA {schema}'))
        database_url = make_url(supplied).update_query_dict({'options': f'-csearch_path={schema}'}).render_as_string(hide_password=False)
    else:
        database_url = f'sqlite:///{tmp_path / "migration.db"}'
    environment = {**os.environ, 'DATABASE_URL': database_url, 'SECRET_KEY': 'migration-test-key'}
    def migrate(*args):
        result = subprocess.run([sys.executable, '-m', 'alembic', '-c', str(root / 'backend/alembic.ini'), *args],
            cwd=root, env=environment, capture_output=True, text=True)
        assert result.returncode == 0, result.stdout + result.stderr
    engine = create_engine(database_url)
    try:
        migrate('upgrade', '0001')
        with engine.begin() as connection:
            connection.execute(text("INSERT INTO users (id,email,username,password_hash,full_name,dob,gender,user_type,is_active) VALUES (1,'legacy@example.com','legacy','placeholder','Legacy','2000-01-01','Other','normal',true), (2,'follower@example.com','follower','placeholder','Follower','2000-01-01','Other','normal',true)"))
            connection.execute(text('INSERT INTO user_settings (user_id,is_private,show_college_public,allow_message_requests) VALUES (1,true,true,true)'))
            connection.execute(text('INSERT INTO follows (follower_id,followed_id) VALUES (2,1)'))
            connection.execute(text('INSERT INTO posts (user_id, location_lat, location_long) VALUES (1, 18.5, 73.9)'))
        migrate('upgrade', '0016')
        with engine.begin() as connection:
            connection.execute(text("INSERT INTO deals (id,business_id,title,discount_label,latitude,longitude,radius_km,expires_at,max_claims,claims_count,squad_size) VALUES (1,1,'Legacy offer','30% off',18.5,73.9,1,'2030-01-01',3,1,3)"))
            connection.execute(text("INSERT INTO deal_groups (code,deal_id) VALUES ('pending',1)"))
            connection.execute(text("INSERT INTO deal_group_members (deal_id,user_id,code) VALUES (1,1,'pending')"))
            connection.execute(text("INSERT INTO deal_claims (deal_id,user_id,qr_token) VALUES (1,2,'existing-qr')"))
            connection.execute(text("INSERT INTO post_polls (post_id, question, options) VALUES (1, 'Legacy poll', '[\"Tea\",\"Coffee\"]')"))
            connection.execute(text("INSERT INTO messages (id,content,sender_id,receiver_id) VALUES (1,'Legacy ping',1,2)"))
            connection.execute(text("INSERT INTO message_reactions (message_id,user_id,reaction) VALUES (1,2,'❤️')"))
        migrate('upgrade', 'head'); migrate('upgrade', 'head'); migrate('check')
        with engine.connect() as connection:
            assert connection.execute(text("SELECT reaction FROM message_reactions WHERE message_id=1 AND user_id=2")).scalar_one() == '❤️'
            assert not connection.execute(text('SELECT is_duel FROM post_polls WHERE post_id=1')).scalar_one()
            assert connection.execute(text('SELECT claims_count FROM deals WHERE id=1')).scalar_one() == 1
            assert connection.execute(text('SELECT qr_token FROM deal_claims WHERE deal_id=1 AND user_id=2')).scalar_one() == 'existing-qr'
        assert 'deal_groups' not in inspect(engine).get_table_names()
        with engine.connect() as connection:
            user = connection.execute(text('SELECT username,role,session_version,onboarding_complete FROM users WHERE id=1')).one()
            assert tuple(user) == ('legacy', 'user', 0, False)
            assert bool(connection.execute(text("SELECT is_active FROM cities WHERE id='pune'")).scalar())
            assert tuple(connection.execute(text('SELECT city_id,latitude,longitude FROM posts')).one()) == ('pune', 18.5, 73.9)
            assert connection.execute(text('SELECT private_access_granted FROM follows')).scalar() == False
            assert connection.execute(text('SELECT COUNT(*) FROM follow_requests WHERE requester_id=2 AND target_id=1')).scalar() == 1
        assert 'audit_logs' in inspect(engine).get_table_names()
        migrate('downgrade', '0001'); migrate('upgrade', 'head'); migrate('check')
        with engine.connect() as connection:
            assert connection.execute(text('SELECT username FROM users WHERE id=1')).scalar() == 'legacy'
            assert connection.execute(text('SELECT COUNT(*) FROM follows')).scalar() == 1
            assert connection.execute(text('SELECT COUNT(*) FROM follow_requests')).scalar() == 1
    finally:
        engine.dispose()
        if owner_engine:
            with owner_engine.begin() as connection: connection.execute(text(f'DROP SCHEMA {schema} CASCADE'))
            owner_engine.dispose()
