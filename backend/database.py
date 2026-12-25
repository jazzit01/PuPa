from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base
from sqlalchemy.orm import sessionmaker
from config import DATABASE_URL


def use_utc_sessions(engine):
    """Pin every PostgreSQL session to UTC.

    Timestamp columns are timezone-aware, but several queries compare them with naive UTC values
    and the API serializes whatever offset the server returns. A database whose default timezone
    is not UTC would otherwise shift feed recency, expiry windows and client-visible timestamps.
    A per-connection SET works through direct and session-mode pooled connections alike.
    """
    if engine.dialect.name != 'postgresql':
        return engine

    @event.listens_for(engine, 'connect')
    def _set_utc(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        try:
            cursor.execute("SET TIME ZONE 'UTC'")
        finally:
            cursor.close()
        dbapi_connection.commit()

    return engine


options = {'pool_pre_ping': True, 'pool_recycle': 240}
if DATABASE_URL.startswith('postgresql'):
    options.update(pool_size=2, max_overflow=1, pool_timeout=20, connect_args={'connect_timeout': 15})
engine = use_utc_sessions(create_engine(DATABASE_URL, **options))

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
