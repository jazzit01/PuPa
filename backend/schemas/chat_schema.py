from pydantic import BaseModel
from datetime import datetime
from typing import Optional

class MessageCreate(BaseModel):
    content: str
    reply_to_id: Optional[int] = None

class MessageReactionUpdate(BaseModel):
    reaction: Optional[str] = None

class MessageResponse(BaseModel):
    id: int
    content: str
    timestamp: datetime
    sender_id: int
    receiver_id: int
    sender_username: str 
    reply_to_id: Optional[int] = None
    reaction: Optional[str] = None
    
    # 👇 NEW FIELD
    is_read: bool = False
    
    class Config:
        from_attributes = True

class InboxItem(BaseModel):
    other_user_id: int
    username: str
    full_name: Optional[str] = None 
    profile_image_url: Optional[str] = None
    last_message: str
    timestamp: datetime
    is_read: bool
    last_msg_sender_id: int
