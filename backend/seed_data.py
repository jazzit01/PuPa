from database import SessionLocal, engine
from models import Base, User, Post, Notification, Follow
from passlib.context import CryptContext
from datetime import datetime

# 1. Setup
Base.metadata.create_all(bind=engine)
db = SessionLocal()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def get_hash(pwd): return pwd_context.hash(pwd)

print("💉 INJECTING DATA...")

# 2. Create Two Users
# Delete old ones first to avoid duplicates
db.query(User).filter(User.username.in_(["pupa_admin", "pupa_tester"])).delete()
db.commit()

admin = User(
    username="pupa_admin", email="admin@pupa.com", password_hash=get_hash("1234"),
    full_name="PuPa Team", dob=datetime(2000, 1, 1), gender="Other", user_type="partner",
    college_name="COEP", profile_image_url="/uploads/default.jpg", is_active=True
)
tester = User(
    username="pupa_tester", email="tester@pupa.com", password_hash=get_hash("1234"),
    full_name="Beta Tester", dob=datetime(2000, 1, 1), gender="Male", user_type="normal",
    college_name="MIT", is_active=True
)

db.add(admin)
db.add(tester)
db.commit()
db.refresh(admin)
db.refresh(tester)
print(f"✅ Users Created: IDs {admin.id}, {tester.id}")

# 3. Create a HOTSPOT POST (By Admin)
# Fix: Use utcnow() to match server time
post = Post(
    content="Welcome to the PuPa Hotspot Map! 📍 This is a test pin.",
    user_id=admin.id,
    location_lat=18.5293,
    location_long=73.8565,
    location_name="COEP Main Gate",
    created_at=datetime.utcnow() # <--- FIXED: UTC Time
)
db.add(post)
db.commit()
db.refresh(post)
print("✅ Hotspot Pin Created at COEP")

# 4. Create NOTIFICATIONS (For Admin)
# Fix: Use utcnow()
notif1 = Notification(
    type="follow", receiver_id=admin.id, sender_id=tester.id, 
    created_at=datetime.utcnow() # <--- FIXED
)
notif2 = Notification(
    type="like", receiver_id=admin.id, sender_id=tester.id, post_id=post.id,
    created_at=datetime.utcnow() # <--- FIXED
)

db.add(notif1)
db.add(notif2)
db.commit()
print("✅ Notifications Injected for 'pupa_admin'")
print("\n--------------------------------")
print("🎉 SETUP COMPLETE")
print("👉 Log in as: pupa_admin / 1234")
print("--------------------------------")
db.close()