from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

# Your Neon DB URL
SQLALCHEMY_DATABASE_URL = "postgresql://neondb_owner:npg_ndFlt1mu4HrU@ep-solitary-recipe-a1atfy6o-pooler.ap-southeast-1.aws.neon.tech/pupa_db?sslmode=require&channel_binding=require"

# --- THE FIX FOR HOTSPOTS ---
# pool_pre_ping=True: Checks connection before using it (Fixes SSL closed error)
# pool_recycle=1800: Refreshes connection every 30 mins
engine = create_engine(
    SQLALCHEMY_DATABASE_URL, 
    pool_pre_ping=True, 
    pool_recycle=1800
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()