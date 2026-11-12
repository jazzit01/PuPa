"""Exercise frozen migrations against a temporary database; preserve a legacy user."""
import os
from pathlib import Path
import subprocess
import sys
from sqlalchemy import create_engine, inspect, text


def test_migrations_preserve_legacy_data_and_are_repeatable(tmp_path):
    root = Path(__file__).resolve().parents[2]
    database_url = f'sqlite:///{tmp_path / "migration.db"}'
    environment = {**os.environ, 'DATABASE_URL': database_url, 'SECRET_KEY': 'migration-test-key'}
    def migrate(*args):
        subprocess.run([sys.executable, '-m', 'alembic', '-c', str(root / 'backend/alembic.ini'), *args],
            cwd=root, env=environment, check=True, capture_output=True, text=True)
    migrate('upgrade', '0001')
    engine = create_engine(database_url)
    with engine.begin() as connection:
        connection.execute(text("INSERT INTO users (id,email,username,password_hash,full_name,dob,gender,user_type,is_active) VALUES (1,'legacy@example.com','legacy','placeholder','Legacy','2000-01-01','Other','normal',true)"))
    migrate('upgrade', 'head'); migrate('upgrade', 'head'); migrate('check')
    with engine.connect() as connection:
        user = connection.execute(text('SELECT username,role,session_version,onboarding_complete FROM users')).one()
        assert tuple(user) == ('legacy', 'user', 0, 0)
    assert 'audit_logs' in inspect(engine).get_table_names()
    migrate('downgrade', '0001'); migrate('upgrade', 'head'); migrate('check')
    with engine.connect() as connection:
        assert connection.execute(text('SELECT username FROM users')).scalar() == 'legacy'
    engine.dispose()
