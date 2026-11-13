from database import SessionLocal
from models import User

db = SessionLocal()
users = db.query(User).all()

print("\n--- 🕵️ USER DATABASE REPORT ---")
if not users:
    print("❌ The database is EMPTY. No users found.")
else:
    for u in users:
        print(f"✅ FOUND: ID={u.id} | Username='{u.username}' | Email='{u.email}'")
print("-------------------------------\n")
db.close()