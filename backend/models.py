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
    profile_image_url = Column(String, nullable=True)
    bio = Column(String, nullable=True)
    settings = relationship("UserSettings", back_populates="user", uselist=False, cascade="all, delete-orphan")

    posts = relationship("Post", back_populates="owner", foreign_keys="Post.user_id")
    likes = relationship("Like", back_populates="user")
    comments = relationship("Comment", back_populates="user")
    followers = relationship("Follow", foreign_keys="Follow.followed_id", backref="followed")
    following = relationship("Follow", foreign_keys="Follow.follower_id", backref="follower")
    sent_messages = relationship("Message", foreign_keys="Message.sender_id", back_populates="sender")
    received_messages = relationship("Message", foreign_keys="Message.receiver_id", back_populates="receiver")
    
    notifications = relationship(
        "Notification", 
        back_populates="receiver", 
        foreign_keys="Notification.receiver_id"
    )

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
    repost_of_id = Column(Integer, ForeignKey("posts.id"), nullable=True)
    original_post = relationship("Post", remote_side=[id], backref="shoutouts")
    likes = relationship("Like", back_populates="post", cascade="all, delete-orphan")
    comments = relationship("Comment", back_populates="post", cascade="all, delete-orphan")

class Like(Base):
    __tablename__ = "likes"
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    post_id = Column(Integer, ForeignKey("posts.id"), primary_key=True)
    user = relationship("User", back_populates="likes")
    post = relationship("Post", back_populates="likes")

class Comment(Base):
    __tablename__ = "comments"

    id = Column(Integer, primary_key=True, index=True)

    parent_id = Column(Integer, ForeignKey("comments.id"), nullable=True)
    parent = relationship("Comment", remote_side=[id], backref="replies")

    content = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    user_id = Column(Integer, ForeignKey("users.id"))
    post_id = Column(Integer, ForeignKey("posts.id"))

    user = relationship("User", back_populates="comments")
    post = relationship("Post", back_populates="comments")


class CommentLike(Base):
    __tablename__ = "comment_likes"
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    comment_id = Column(Integer, ForeignKey("comments.id"), primary_key=True)

    user = relationship("User")
    comment = relationship("Comment")

class Follow(Base):
    __tablename__ = "follows"
    follower_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    followed_id = Column(Integer, ForeignKey("users.id"), primary_key=True)

class TopicFollow(Base):
    __tablename__ = "topic_follows"
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    topic_name = Column(String, primary_key=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User")

class UserSettings(Base):
    __tablename__ = "user_settings"
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    is_private = Column(Boolean, default=False, nullable=False)
    show_college_public = Column(Boolean, default=True, nullable=False)
    allow_message_requests = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    user = relationship("User", back_populates="settings")

class Message(Base):
    __tablename__ = "messages"
    id = Column(Integer, primary_key=True, index=True)
    content = Column(String, nullable=False)
    timestamp = Column(DateTime(timezone=True), server_default=func.now())
    is_read = Column(Boolean, default=False)
    
    sender_id = Column(Integer, ForeignKey("users.id"))
    receiver_id = Column(Integer, ForeignKey("users.id"))
    
    sender = relationship("User", foreign_keys=[sender_id], back_populates="sent_messages")
    receiver = relationship("User", foreign_keys=[receiver_id], back_populates="received_messages")

    deleted_by_sender = Column(Boolean, default=False)
    deleted_by_receiver = Column(Boolean, default=False)
    
    reply_to_id = Column(Integer, ForeignKey("messages.id"), nullable=True)
    reply_to = relationship("Message", remote_side=[id])
    reaction_entry = relationship("MessageReaction", back_populates="message", uselist=False, cascade="all, delete-orphan")

class MessageReaction(Base):
    __tablename__ = "message_reactions"
    message_id = Column(Integer, ForeignKey("messages.id"), primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    reaction = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    message = relationship("Message", back_populates="reaction_entry")
    user = relationship("User")

class Notification(Base):
    __tablename__ = "notifications"
    id = Column(Integer, primary_key=True, index=True)
    type = Column(String, nullable=False) # "like", "comment", "follow"
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # [PuPa FIX] ADDED THIS MISSING COLUMN
    is_read = Column(Boolean, default=False)

    receiver_id = Column(Integer, ForeignKey("users.id"))
    receiver = relationship("User", foreign_keys=[receiver_id], back_populates="notifications")
    
    sender_id = Column(Integer, ForeignKey("users.id"))
    sender = relationship("User", foreign_keys=[sender_id])
    
    post_id = Column(Integer, ForeignKey("posts.id"), nullable=True)
    post = relationship("Post")

class SavedPost(Base):
    __tablename__ = "saved_posts"
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    post_id = Column(Integer, ForeignKey("posts.id"), primary_key=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User")
    post = relationship("Post")
