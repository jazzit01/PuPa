from main import app
from fastapi.routing import APIRoute

print("\n--- 🗺️ REGISTERED ROUTES ---")
found_login = False
for route in app.routes:
    if isinstance(route, APIRoute):
        print(f"📍 {route.methods}  {route.path}")
        if route.path == "/auth/token":
            found_login = True

print("----------------------------")
if found_login:
    print("✅ SUCCESS: The Server KNOWS about '/auth/token'")
else:
    print("❌ ERROR: The Server DOES NOT have '/auth/token'")
    print("The 'auth' router is not connected properly.")