import sys
import os

# Add the parent directory to sys.path so we can import from 'backend'
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy.orm import Session
from database import SessionLocal, engine
from models import User
from passlib.context import CryptContext

# Setup Password Hashing (Same as auth.py)
pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")

def get_password_hash(password):
    return pwd_context.hash(password)

def reset_password(username, new_password):
    db: Session = SessionLocal()
    try:
        user = db.query(User).filter(User.username == username).first()
        
        if not user:
            print(f"❌ User '{username}' not found!")
            return

        print(f"🔑 Found user: {user.username} (ID: {user.id})")
        
        # Update Password
        user.password_hash = get_password_hash(new_password)
        db.commit()
        
        print(f"✅ Password for '{username}' has been updated successfully!")
        
    except Exception as e:
        print(f"❌ Error: {e}")
    finally:
        db.close()

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python reset_password.py <username> <new_password>")
        print("Example: python reset_password.py rahul123 newpass123")
    else:
        u_name = sys.argv[1]
        p_word = sys.argv[2]
        reset_password(u_name, p_word)