import time

from alembic import context
from sqlalchemy import create_engine, pool, text
from sqlalchemy.exc import OperationalError
from config import APP_ENV, DATABASE_URL
from database import Base
import models  # noqa: F401


def connect(engine):
    attempts = 3 if APP_ENV == 'staging' else 1
    for attempt in range(attempts):
        try:
            return engine.connect()
        except OperationalError:
            if attempt == attempts - 1:
                raise
            time.sleep(2 * (attempt + 1))


def run_migrations():
    if context.is_offline_mode():
        context.configure(url=DATABASE_URL, target_metadata=Base.metadata, literal_binds=True)
        with context.begin_transaction():
            context.run_migrations()
    else:
        connect_args = {'connect_timeout': 15} if APP_ENV == 'staging' else {}
        engine = create_engine(DATABASE_URL, poolclass=pool.NullPool, connect_args=connect_args)
        try:
            with connect(engine) as connection:
                if APP_ENV == 'staging':
                    # Render and the account workflow share this session lock.
                    # Commit the lock acquisition transaction before Alembic opens its own.
                    connection.execute(text('SELECT pg_advisory_lock(87301944)'))
                    connection.commit()
                context.configure(connection=connection, target_metadata=Base.metadata, render_as_batch=True)
                with context.begin_transaction():
                    context.run_migrations()
                # NullPool closes the session and releases the lock even on errors.
        finally:
            engine.dispose()


run_migrations()
