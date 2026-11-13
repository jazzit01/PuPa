from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base
from sqlalchemy.orm import sessionmaker
from config import DATABASE_URL

options = {'pool_pre_ping': True, 'pool_recycle': 240}
if DATABASE_URL.startswith('postgresql'):
    options.update(pool_size=2, max_overflow=1, pool_timeout=20, connect_args={'connect_timeout': 15})
engine = create_engine(DATABASE_URL, **options)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
