from database import SessionLocal
from models import User
from passlib.context import CryptContext

# Setup
db = SessionLocal()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Inputs
target_username = input("Enter the username to reset: ")
new_password = input("Enter the new password: ")

# Find User
user = db.query(User).filter(User.username == target_username).first()

if user:
    # Hash and Update
    hashed_pw = pwd_context.hash(new_password)
    user.password_hash = hashed_pw
    db.commit()
    print(f"\n✅ SUCCESS! Password for '{target_username}' changed to '{new_password}'")
else:
    print(f"\n❌ User '{target_username}' not found.")

db.close()