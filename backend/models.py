from sqlalchemy import Column, Integer, String, Date, Boolean
from database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    
    # Universal Fields
    email = Column(String, unique=True, index=True, nullable=False)
    username = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False) # We store HASH, not real password
    full_name = Column(String, nullable=False)
    
    # Demographics
    dob = Column(Date, nullable=False)
    gender = Column(String, nullable=False)
    
    # Logic Switches
    user_type = Column(String, nullable=False) # normal, business, college
    
    # Specifics
    college_name = Column(String, nullable=True)
    business_details = Column(String, nullable=True)
    selected_plan = Column(String, nullable=True)
    
    # Account Status (Monetization Logic)
    is_active = Column(Boolean, default=True) # Students = True
    is_verified_business = Column(Boolean, default=False) # Business = False until paid