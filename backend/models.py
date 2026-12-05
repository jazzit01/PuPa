from sqlalchemy import Column, JSON, Integer, Numeric, CheckConstraint, String, Date, Boolean, LargeBinary, ForeignKey, Float, DateTime, UniqueConstraint, Index, and_
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func, false, true
from database import Base

class City(Base):
    __tablename__ = 'cities'
    id = Column(String(64), primary_key=True)
    name = Column(String(120), nullable=False)
    is_active = Column(Boolean, nullable=False, server_default=true())
    center_lat = Column(Float, nullable=False)
    center_lng = Column(Float, nullable=False)


class User(Base):
    __tablename__ = "users"
    city_id = Column(String(64), ForeignKey('cities.id', name='fk_users_city_id'), index=True, server_default='pune')
    campus_id = Column(Integer, index=True)
    id = Column(Integer, primary_key=True, index=True)
    role = Column(String(20), nullable=False, default="user", server_default="user")
    session_version = Column(Integer, nullable=False, default=0, server_default="0")
    onboarding_complete = Column(Boolean, nullable=False, default=False, server_default=false())
    registered_on = Column(Date, nullable=True)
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
    contact_details = Column(String(300), nullable=True)
    address = Column(String, nullable=True)
    latitude = Column(Float, nullable=True, index=True)
    longitude = Column(Float, nullable=True, index=True)
    is_active = Column(Boolean, default=True) 
    is_verified_partner = Column(Boolean, default=False)
    business_review_status = Column(String(20))
    business_pro_until = Column(DateTime(timezone=True))
    business_pro_test_until = Column(DateTime(timezone=True))
    student_verified_at = Column(DateTime(timezone=True))
    student_campus_id = Column(Integer, ForeignKey('catalog_items.id', name='fk_users_student_campus'))
    student_email = Column(String(254))
    __table_args__ = (UniqueConstraint('student_email', name='uq_users_student_email'),)
    profile_image_url = Column(String, nullable=True)
    cover_image_url = Column(String(500))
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

    @property
    def student_verified(self):
        return bool(self.student_verified_at and self.public_college_name)

    @property
    def public_college_name(self):
        return self.college_name if not self.settings or self.settings.show_college_public else None

class Post(Base):
    __tablename__ = "posts"
    city_id = Column(String(64), ForeignKey('cities.id', name='fk_posts_city_id'), index=True, server_default='pune')
    campus_id = Column(Integer, index=True)
    latitude = Column(Float, index=True)
    longitude = Column(Float, index=True)
    id = Column(Integer, primary_key=True, index=True)
    is_hidden = Column(Boolean, nullable=False, default=False, server_default=false())
    is_deleted = Column(Boolean, nullable=False, default=False, server_default=false())
    reactions = relationship("PostReaction", cascade="all, delete-orphan")
    content = Column(String, nullable=True)
    image_url = Column(String, nullable=True)
    video_url = Column(String, nullable=True)
    media_key = Column(String(100))
    category = Column(String(20), nullable=False, server_default='general')
    roles_needed = Column(JSON, nullable=False, default=list, server_default='[]')
    campus_only = Column(Boolean, nullable=False, server_default=false())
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
    is_deleted = Column(Boolean, nullable=False, default=False, server_default=false())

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
    private_access_granted = Column(Boolean, nullable=False, default=False, server_default=false())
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
    ping_privacy = Column(String(16))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    user = relationship("User", back_populates="settings")

class Message(Base):
    __tablename__ = "messages"
    __table_args__ = (UniqueConstraint("sender_id", "client_id", name="uq_message_sender_client"),)
    client_id = Column(String(80), nullable=True)
    id = Column(Integer, primary_key=True, index=True)
    content = Column(String, nullable=False)
    timestamp = Column(DateTime(timezone=True), server_default=func.now())
    is_read = Column(Boolean, default=False)
    expires_at = Column(DateTime(timezone=True), index=True)
    media_key = Column(String(100), ForeignKey('media_assets.filename'), unique=True)
    media_kind = Column(String(10))
    view_once = Column(Boolean, nullable=False, server_default=false())
    viewed_at = Column(DateTime(timezone=True))
    shared_post_id = Column(Integer, ForeignKey('posts.id'))
    shared_deal_id = Column(Integer, ForeignKey('deals.id'))

    sender_id = Column(Integer, ForeignKey("users.id"))
    receiver_id = Column(Integer, ForeignKey("users.id"))
    
    sender = relationship("User", foreign_keys=[sender_id], back_populates="sent_messages")
    receiver = relationship("User", foreign_keys=[receiver_id], back_populates="received_messages")

    deleted_by_sender = Column(Boolean, default=False)
    deleted_by_receiver = Column(Boolean, default=False)
    
    reply_to_id = Column(Integer, ForeignKey("messages.id"), nullable=True)
    reply_to = relationship("Message", remote_side=[id])
    reactions = relationship("MessageReaction", back_populates="message", cascade="all, delete-orphan")

class MessageReaction(Base):
    __tablename__ = "message_reactions"
    message_id = Column(Integer, ForeignKey("messages.id"), primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    reaction = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    message = relationship("Message", back_populates="reactions")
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
    
    entry_id = Column(Integer, ForeignKey("community_entries.id"), nullable=True)
    post_id = Column(Integer, ForeignKey("posts.id"), nullable=True)
    post = relationship("Post")

class SavedPost(Base):
    __tablename__ = "saved_posts"
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    post_id = Column(Integer, ForeignKey("posts.id"), primary_key=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User")
    post = relationship("Post")

# WSON security and administration state. Commercial plans never grant roles.
class PasswordReset(Base):
    __tablename__ = "password_resets"
    digest = Column(String(64), primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False)
    consumed_at = Column(DateTime, nullable=True)
    session_version = Column(Integer, nullable=False)


class RateLimitBucket(Base):
    __tablename__ = "rate_limit_buckets"
    key = Column(String(64), primary_key=True)
    window = Column(Integer, primary_key=True)
    count = Column(Integer, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True)
    actor_id = Column(Integer, nullable=False, index=True)
    action = Column(String(80), nullable=False)
    target_type = Column(String(40), nullable=False)
    target_id = Column(Integer, nullable=False)
    details = Column(String, nullable=False)
    created_at = Column(DateTime, nullable=False, server_default=func.now())


class Block(Base):
    __tablename__ = "blocks"
    blocker_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    blocked_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    created_at = Column(DateTime, nullable=False, server_default=func.now())


class FollowRequest(Base):
    __tablename__ = "follow_requests"
    requester_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    target_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    created_at = Column(DateTime, nullable=False, server_default=func.now())


class Report(Base):
    __tablename__ = "reports"
    id = Column(Integer, primary_key=True)
    reporter_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    target_type = Column(String(20), nullable=False)
    target_id = Column(Integer, nullable=False)
    reason = Column(String(1000), nullable=False)
    status = Column(String(20), nullable=False, default="open", server_default="open")
    created_at = Column(DateTime, nullable=False, server_default=func.now())


class MediaAsset(Base):
    __tablename__ = "media_assets"
    filename = Column(String(100), primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    content_type = Column(String(40), nullable=False)
    byte_size = Column(Integer, nullable=False)
    storage_backend = Column(String(12), nullable=False, server_default='legacy')
    upload_id = Column(String(32), index=True, unique=True)
    duration_seconds = Column(Float, nullable=True)
    created_at = Column(DateTime, nullable=False, server_default=func.now())


class CatalogItem(Base):
    __tablename__ = 'catalog_items'
    __table_args__ = (UniqueConstraint('kind', 'name', name='uq_catalog_kind_name'),
                      UniqueConstraint('student_email_domain', name='uq_catalog_student_email_domain'))
    id = Column(Integer, primary_key=True)
    kind = Column(String(20), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    student_email_domain = Column(String(253))
    description = Column(String(500), nullable=False, default='', server_default='')
    is_active = Column(Boolean, nullable=False, default=True, server_default=true())


class CommunityEntry(Base):
    __tablename__ = 'community_entries'
    city_id = Column(String(64), ForeignKey('cities.id', name='fk_community_entries_city_id'), index=True, server_default='pune')
    campus_id = Column(Integer, index=True)
    latitude = Column(Float, index=True)
    longitude = Column(Float, index=True)
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'), nullable=False, index=True)
    kind = Column(String(20), nullable=False, index=True)
    title = Column(String(140), nullable=False)
    body = Column(String(6000), nullable=False)
    college_id = Column(Integer, ForeignKey('catalog_items.id'), nullable=True, index=True)
    category_id = Column(Integer, ForeignKey('catalog_items.id'), nullable=True)
    place_id = Column(Integer, ForeignKey('catalog_items.id'), nullable=True)
    rating = Column(Integer, nullable=True)
    starts_at = Column(DateTime(timezone=True), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    external_url = Column(String(1000), nullable=True)
    status = Column(String(20), nullable=False, default='open', server_default='open')
    is_hidden = Column(Boolean, nullable=False, default=False, server_default=false())
    is_deleted = Column(Boolean, nullable=False, default=False, server_default=false())
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())


class CommunityReply(Base):
    __tablename__ = 'community_replies'
    id = Column(Integer, primary_key=True)
    entry_id = Column(Integer, ForeignKey('community_entries.id'), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey('users.id'), nullable=False)
    body = Column(String(2000), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class PlatformConfig(Base):
    __tablename__ = 'platform_config'
    id = Column(Integer, primary_key=True)
    banner_message = Column(String(240), nullable=False, default='', server_default='')
    community_posting_enabled = Column(Boolean, nullable=False, default=True, server_default=true())


class SubscriptionPlan(Base):
    __tablename__ = 'subscription_plans'
    id = Column(Integer, primary_key=True)
    name = Column(String(100), nullable=False, unique=True)
    description = Column(String(500), nullable=False)
    amount_minor = Column(Integer, nullable=False)
    currency = Column(String(3), nullable=False, default='INR', server_default='INR')
    interval = Column(String(10), nullable=False)
    status = Column(String(10), nullable=False, default='draft', server_default='draft')


Index('uq_active_college_review', CommunityEntry.user_id, CommunityEntry.college_id, unique=True,
    postgresql_where=and_(CommunityEntry.kind == 'review', CommunityEntry.is_deleted == False),
    sqlite_where=and_(CommunityEntry.kind == 'review', CommunityEntry.is_deleted == False))


class PostReaction(Base):
    __tablename__ = 'post_reactions'
    user_id = Column(Integer, ForeignKey('users.id'), primary_key=True)
    post_id = Column(Integer, ForeignKey('posts.id'), primary_key=True)
    reaction = Column(String(20), nullable=False)
    buzz_at = Column(DateTime(timezone=True), index=True)


class CommunitySave(Base):
    __tablename__ = 'community_saves'
    user_id = Column(Integer, ForeignKey('users.id'), primary_key=True)
    entry_id = Column(Integer, ForeignKey('community_entries.id'), primary_key=True)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class ActivityDay(Base):
    __tablename__ = 'activity_days'
    user_id = Column(Integer, ForeignKey('users.id'), primary_key=True)
    day = Column(Date, primary_key=True, index=True)
    kind = Column(String(32), primary_key=True)


class MediaBlob(Base):
    __tablename__ = 'media_blobs'
    filename = Column(String(100), ForeignKey('media_assets.filename', ondelete='CASCADE'), primary_key=True)
    content = Column(LargeBinary, nullable=False)

class StudentVerification(Base):
    __tablename__ = 'student_verifications'
    user_id = Column(Integer, ForeignKey('users.id'), primary_key=True)
    campus_id = Column(Integer, ForeignKey('catalog_items.id'), nullable=False)
    status = Column(String(20), nullable=False)
    email = Column(String(254))
    otp_digest = Column(String(64))
    expires_at = Column(DateTime)
    proof_key = Column(String(100))


class ProjectSquad(Base):
    __tablename__ = 'project_squads'
    post_id = Column(Integer, ForeignKey('posts.id'), primary_key=True)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class SquadMember(Base):
    __tablename__ = 'squad_members'
    post_id = Column(Integer, ForeignKey('project_squads.post_id'), primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'), primary_key=True, index=True)
    last_read_id = Column(Integer, nullable=False, server_default='0')


class SquadMessage(Base):
    __tablename__ = 'squad_messages'
    id = Column(Integer, primary_key=True)
    post_id = Column(Integer, ForeignKey('project_squads.post_id'), nullable=False, index=True)
    sender_id = Column(Integer, ForeignKey('users.id'), nullable=False)
    client_id = Column(String(80), nullable=False)
    content = Column(String(4000), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    __table_args__ = (UniqueConstraint('post_id', 'sender_id', 'client_id', name='uq_squad_message_client'),)

class Deal(Base):
    __tablename__ = 'deals'
    id = Column(Integer, primary_key=True)
    business_id = Column(Integer, ForeignKey('users.id'), nullable=False, index=True)
    city_id = Column(String(64), ForeignKey('cities.id'), nullable=False, index=True, server_default='pune')
    campus_id = Column(Integer, ForeignKey('catalog_items.id'))
    title = Column(String(100), nullable=False)
    discount_label = Column(String(40), nullable=False)
    latitude = Column(Float, nullable=False, index=True)
    longitude = Column(Float, nullable=False)
    radius_km = Column(Float, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False, index=True)
    max_claims = Column(Integer, nullable=False)
    claims_count = Column(Integer, nullable=False, server_default='0')
    is_boosted = Column(Boolean, nullable=False, server_default=false())
    is_test_boosted = Column(Boolean, nullable=False, server_default=false())
    status = Column(String(20), nullable=False, server_default='active')
    __table_args__ = (CheckConstraint('claims_count >= 0 AND claims_count <= max_claims', name='ck_deal_capacity'),)


class DealClaim(Base):
    __tablename__ = 'deal_claims'
    id = Column(Integer, primary_key=True)
    deal_id = Column(Integer, ForeignKey('deals.id'), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey('users.id'), nullable=False, index=True)
    qr_token = Column(String(96), nullable=False, unique=True)
    claimed_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    redeemed_at = Column(DateTime(timezone=True))
    __table_args__ = (UniqueConstraint('deal_id', 'user_id', name='uq_deal_student_claim'),)


class Payment(Base):
    __tablename__ = 'payments'
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'), nullable=False, index=True)
    deal_id = Column(Integer, ForeignKey('deals.id'))
    txnid = Column(String(32), nullable=False, unique=True)
    plan_type = Column(String(20), nullable=False)
    amount_inr = Column(Numeric(10, 2), nullable=False)
    status = Column(String(20), nullable=False, server_default='pending')
    payu_mihpayid = Column(String(64), unique=True)
    environment = Column(String(4), nullable=False)
    checkout_fields = Column(JSON, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

Index('uq_pending_deal_checkout', Payment.deal_id, Payment.environment, unique=True,
      postgresql_where=(Payment.status == 'pending') & Payment.deal_id.is_not(None),
      sqlite_where=(Payment.status == 'pending') & Payment.deal_id.is_not(None))


class PulseStory(Base):
    __tablename__ = 'pulse_stories'
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'), nullable=False, index=True)
    text_content = Column(String(280))
    media_url = Column(String(500))
    bg_style = Column(String(20), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    expires_at = Column(DateTime(timezone=True), nullable=False, index=True)
    owner = relationship('User')


class PulseView(Base):
    __tablename__ = 'pulse_views'
    story_id = Column(Integer, ForeignKey('pulse_stories.id', ondelete='CASCADE'), primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'), primary_key=True)


class PostPoll(Base):
    __tablename__ = 'post_polls'
    post_id = Column(Integer, ForeignKey('posts.id'), primary_key=True)
    question = Column(String(280))
    is_duel = Column(Boolean, nullable=False, server_default=false())
    options = Column(JSON, nullable=False)


class PostPollVote(Base):
    __tablename__ = 'post_poll_votes'
    post_id = Column(Integer, ForeignKey('post_polls.post_id'), primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'), primary_key=True)
    option_index = Column(Integer, nullable=False)


class PostPhoto(Base):
    __tablename__ = 'post_photos'
    post_id = Column(Integer, ForeignKey('posts.id'), primary_key=True)
    position = Column(Integer, primary_key=True)
    url = Column(String(500), nullable=False, index=True)


class PushToken(Base):
    __tablename__ = 'push_tokens'
    token = Column(String(255), primary_key=True)
    session_version = Column(Integer, nullable=False)
    user_id = Column(Integer, ForeignKey('users.id'), nullable=False, index=True)


class CampusBuzzDelivery(Base):
    __tablename__ = 'campus_buzz_deliveries'
    user_id = Column(Integer, ForeignKey('users.id'), primary_key=True)
    day = Column(Date, primary_key=True)


class PostPrompt(Base):
    __tablename__ = 'post_prompts'
    post_id = Column(Integer, ForeignKey('posts.id'), primary_key=True)
    kind = Column(String(10), nullable=False)
    question = Column(String(280), nullable=False)
    __table_args__ = (CheckConstraint("kind IN ('rate', 'ask')", name='ck_post_prompt_kind'),)


class PostRating(Base):
    __tablename__ = 'post_ratings'
    post_id = Column(Integer, ForeignKey('post_prompts.post_id'), primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'), primary_key=True)
    score = Column(Integer, nullable=False)
    __table_args__ = (CheckConstraint('score BETWEEN 1 AND 10', name='ck_post_rating_score'),)


class PostAnswer(Base):
    __tablename__ = 'post_answers'
    post_id = Column(Integer, ForeignKey('post_prompts.post_id'), primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'), primary_key=True)
    content = Column(String(600), nullable=False)
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class PingThread(Base):
    __tablename__ = 'ping_threads'
    low_id = Column(Integer, ForeignKey('users.id'), primary_key=True)
    high_id = Column(Integer, ForeignKey('users.id'), primary_key=True)
    requester_id = Column(Integer, ForeignKey('users.id'))
    state = Column(String(10), nullable=False)
    vanish_mode = Column(Boolean, nullable=False, server_default=false())
    __table_args__ = (CheckConstraint('low_id < high_id', name='ck_ping_thread_order'),)
