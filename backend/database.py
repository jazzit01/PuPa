from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

# 1. Database Configuration
# NOTE: This string assumes you have a local Postgres setup.
# We will configure the real username/password in the next step.
SQLALCHEMY_DATABASE_URL = "postgresql://neondb_owner:npg_ndFlt1mu4HrU@ep-solitary-recipe-a1atfy6o-pooler.ap-southeast-1.aws.neon.tech/pupa_db?sslmode=require&channel_binding=require"

# 2. Create the Engine (The Connection)
engine = create_engine(SQLALCHEMY_DATABASE_URL)

# 3. Create a Session Local (A temporary workspace for DB tasks)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# 4. Create the Base Class (All our models will inherit from this)
Base = declarative_base()

# 5. Dependency (We use this in every API call to get a DB session)
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()