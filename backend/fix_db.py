from database import engine
from sqlalchemy import text

# This script manually adds the missing column to your database
# so you don't have to delete your user data.

def fix_database():
    print("🔧 Patching Database...")
    try:
        with engine.connect() as conn:
            conn.execute(text("ALTER TABLE notifications ADD COLUMN is_read BOOLEAN DEFAULT FALSE"))
            conn.commit()
        print("✅ Success! Added 'is_read' column to notifications table.")
    except Exception as e:
        print(f"⚠️ Error (or column already exists): {e}")

if __name__ == "__main__":
    fix_database()