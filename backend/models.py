from sqlalchemy import Column, Integer, String, Date, Boolean, ForeignKey, Float, DateTime
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    username = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    full_name = Column(String, nullable=False)
    dob = Column(Date, nullable=False)
    gender = Column(String, nullable=False)
    user_type = Column(String, nullable=False)
    college_name = Column(String, nullable=True)
    partner_details = Column(String, nullable=True)
    selected_plan = Column(String, nullable=True)
    address = Column(String, nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    is_active = Column(Boolean, default=True) 
    is_verified_partner = Column(Boolean, default=False)

    # Relationships
    posts = relationship("Post", back_populates="owner", foreign_keys="Post.user_id")
    likes = relationship("Like", back_populates="user")
    comments = relationship("Comment", back_populates="user")

class Post(Base):
    __tablename__ = "posts"
    id = Column(Integer, primary_key=True, index=True)
    content = Column(String, nullable=True)
    image_url = Column(String, nullable=True)
    location_lat = Column(Float, nullable=True)
    location_long = Column(Float, nullable=True)
    location_name = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    user_id = Column(Integer, ForeignKey("users.id"))
    owner = relationship("User", back_populates="posts", foreign_keys=[user_id])

    # --- NEW: SHOUTOUT LOGIC ---
    # If this is a shoutout, it points to the original post ID
    repost_of_id = Column(Integer, ForeignKey("posts.id"), nullable=True)
    # Magic line to let a post see its "parent" (original) and "children" (shoutouts)
    original_post = relationship("Post", remote_side=[id], backref="shoutouts")

    # Relationships
    likes = relationship("Like", back_populates="post", cascade="all, delete-orphan")
    comments = relationship("Comment", back_populates="post", cascade="all, delete-orphan")

# --- NEW TABLE: LIKES (PRAISE) ---
class Like(Base):
    __tablename__ = "likes"
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    post_id = Column(Integer, ForeignKey("posts.id"), primary_key=True)
    
    user = relationship("User", back_populates="likes")
    post = relationship("Post", back_populates="likes")

# --- NEW TABLE: COMMENTS ---
class Comment(Base):
    __tablename__ = "comments"
    id = Column(Integer, primary_key=True, index=True)
    content = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    user_id = Column(Integer, ForeignKey("users.id"))
    post_id = Column(Integer, ForeignKey("posts.id"))
    
    user = relationship("User", back_populates="comments")
    post = relationship("Post", back_populates="comments")