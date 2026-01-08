from database import engine
from models import Base
print("🗑️ Dropping all tables...")
Base.metadata.drop_all(bind=engine)
print("✨ Creating new tables...")
Base.metadata.create_all(bind=engine)
print("✅ Database Reset Complete.")