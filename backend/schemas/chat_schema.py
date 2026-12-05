from pydantic import BaseModel, Field, field_serializer, model_validator
from datetime import datetime, timezone
from typing import Literal, Optional

class MessageCreate(BaseModel):
    content: str = Field(default="", max_length=5000)
    client_id: Optional[str] = Field(default=None, min_length=1, max_length=80)
    reply_to_id: Optional[int] = None
    media_key: str | None = Field(default=None, max_length=512)
    voice_key: str | None = Field(default=None, max_length=100)
    view_once: bool = False
    shared_post_id: int | None = None
    shared_deal_id: int | None = None

    @model_validator(mode='after')
    def validate_message(self):
        media = sum(value is not None for value in (self.media_key, self.voice_key, self.shared_post_id, self.shared_deal_id))
        if media > 1 or (not self.content.strip() and not media) or (self.view_once and not self.media_key):
            raise ValueError('Choose text or one supported attachment')
        return self


class PingCreate(MessageCreate):
    receiver_id: int = Field(gt=0)


class MessageReactionUpdate(BaseModel):
    reaction: Literal["🔥", "❤️", "😂", "💀", "🙌", "👍", "😮", "😢", "👏", "💯", "😍"] | None = None

class MessageResponse(BaseModel):
    id: int
    content: str
    timestamp: datetime
    sender_id: int
    receiver_id: int
    client_id: Optional[str] = None
    sender_username: str 
    reply_to_id: Optional[int] = None
    reaction: Optional[str] = None
    
    reactions: list[dict] = Field(default_factory=list)
    expires_at: datetime | None = None
    media_kind: str | None = None
    view_once: bool = False
    viewed: bool = False
    shared_post_id: int | None = None
    shared_deal_id: int | None = None
    shared_preview: dict | None = None

    @field_serializer('expires_at')
    def utc_expiry(self, value):
        return (value if value.tzinfo else value.replace(tzinfo=timezone.utc)).isoformat() if value else None

    # 👇 NEW FIELD
    is_read: bool = False
    
    class Config:
        from_attributes = True
    @field_serializer('timestamp')
    def utc_timestamp(self, value):
        return (value if value.tzinfo else value.replace(tzinfo=timezone.utc)).isoformat()


class InboxItem(BaseModel):
    other_user_id: int
    username: str
    full_name: Optional[str] = None 
    profile_image_url: Optional[str] = None
    last_message: str
    timestamp: datetime
    is_read: bool
    last_msg_sender_id: int
    is_request: bool = False
