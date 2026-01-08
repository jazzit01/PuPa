import sys
import os
import random
from datetime import date

# Add parent dir to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database import SessionLocal, engine, Base
from models import User, Post, Like, Comment
from passlib.context import CryptContext

# Hashing setup
pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")

def init_db():
    print("🗑️  Dropping all tables...")
    Base.metadata.drop_all(bind=engine)
    
    print("🏗️  Creating new tables...")
    Base.metadata.create_all(bind=engine)
    
    db = SessionLocal()
    
    print("🌱 Seeding Users...")
    
    # 1. Create Test Users
    users = [
        User(
            username="rahul_mit",
            email="rahul@mit.edu",
            full_name="Rahul Deshmukh",
            password_hash=pwd_context.hash("1234"),
            dob=date(2003, 5, 15),
            gender="Male",
            user_type="student",
            college_name="MIT Pune",
            bio="Engineering student | Coder | Trekker",
            is_active=True
        ),
        User(
            username="priya_coep",
            email="priya@coep.edu",
            full_name="Priya Patil",
            password_hash=pwd_context.hash("1234"),
            dob=date(2002, 8, 20),
            gender="Female",
            user_type="student",
            college_name="COEP",
            bio="COEP CS '25 | Coffee addict ☕",
            is_active=True
        ),
        User(
            username="fc_road_social",
            email="social@fc.com",
            full_name="FC Road Social",
            password_hash=pwd_context.hash("1234"),
            dob=date(2000, 1, 1),
            gender="Other",
            user_type="partner",
            partner_details="Cafe & Bar",
            selected_plan="gold",
            is_active=True,
            is_verified_partner=True
        )
    ]
    
    db.add_all(users)
    db.commit()
    
    # Refresh to get IDs
    for u in users: db.refresh(u)
    
    print("📝 Seeding Posts...")
    
    # 2. Create Dummy Posts
    posts = [
        Post(user_id=users[0].id, content="Anyone up for a trek to Sinhagad this weekend? ⛰️", location_name="Sinhagad Fort", location_lat=18.3663, location_long=73.7559),
        Post(user_id=users[0].id, content="Mid-sems are killing me 😭 #EngineeringLife", location_name="MIT Pune", location_lat=18.5196, location_long=73.8154),
        Post(user_id=users[1].id, content="Found a great new study spot near Boat Club! 📚", location_name="COEP Boat Club", location_lat=18.5293, location_long=73.8565),
        Post(user_id=users[2].id, content="Buy 1 Get 1 Free on all Cold Coffees today! ☕🔥", location_name="FC Road", location_lat=18.5177, location_long=73.8436),
    ]
    
    db.add_all(posts)
    db.commit()
    
    print("✅ Database Reset & Seeded Successfully!")
    db.close()

if __name__ == "__main__":
    confirm = input("⚠️  Are you sure you want to WIPE the database? (y/n): ")
    if confirm.lower() == 'y':
        init_db()
    else:
        print("Cancelled.")