import time
from database import SessionLocal
from sqlalchemy import text

print("⏳ Attempting to connect to Cloud DB...")
start_time = time.time()

try:
    db = SessionLocal()
    # Run a simple "Ping" query
    db.execute(text("SELECT 1"))
    end_time = time.time()

    duration = end_time - start_time
    print(f"✅ SUCCESS! Connected in {duration:.2f} seconds.")

    if duration > 2.0:
        print("⚠️ WARNING: Connection is very slow (over 2 seconds).")
        print("This is why the app is loading forever.")
    else:
        print("🚀 Speed is good.")

    db.close()
except Exception as e:
    print(f"❌ FAILED: {e}")