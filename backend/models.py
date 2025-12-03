from sqlalchemy import Column, Integer, String, Date, Boolean, ForeignKey, Float, DateTime
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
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
    partner_details = Column(String, nullable=True)
    selected_plan = Column(String, nullable=True)
    
    # Location
    address = Column(String, nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    
    # Account Status
    is_active = Column(Boolean, default=True) 
    is_verified_partner = Column(Boolean, default=False)

    # Relationships (Link to posts)
    posts = relationship("Post", back_populates="owner")


class Post(Base):
    __tablename__ = "posts"

    id = Column(Integer, primary_key=True, index=True)
    content = Column(String, nullable=True) # Text content
    image_url = Column(String, nullable=True) # Link to image
    
    # Geo-tagging the post
    location_lat = Column(Float, nullable=True)
    location_long = Column(Float, nullable=True)
    location_name = Column(String, nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Link to User
    user_id = Column(Integer, ForeignKey("users.id"))
    owner = relationship("User", back_populates="posts")