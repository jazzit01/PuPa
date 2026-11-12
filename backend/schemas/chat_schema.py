from pydantic import BaseModel, Field, field_serializer
from datetime import datetime, timezone
from typing import Optional

class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)
    client_id: Optional[str] = Field(default=None, min_length=1, max_length=80)
    reply_to_id: Optional[int] = None

class MessageReactionUpdate(BaseModel):
    reaction: Optional[str] = Field(default=None, max_length=32)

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
