from sqlalchemy import Column, Integer, String, Date, Boolean, Float
from database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    
    # Universal Fields
    email = Column(String, unique=True, index=True, nullable=False)
    username = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    full_name = Column(String, nullable=False)
    
    # Demographics
    dob = Column(Date, nullable=False)
    gender = Column(String, nullable=False)
    
    # Logic Switches
    user_type = Column(String, nullable=False) # "normal", "partner", "college"
    
    # Specifics
    college_name = Column(String, nullable=True)
    
    # --- REFACTORED FOR PARTNERS ---
    partner_details = Column(String, nullable=True) # Renamed from business_details
    selected_plan = Column(String, nullable=True)

    # NEW LOCATION FIELDS
    address = Column(String, nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    
    # Account Status
    is_active = Column(Boolean, default=True) 
    is_verified_partner = Column(Boolean, default=False) # Renamed