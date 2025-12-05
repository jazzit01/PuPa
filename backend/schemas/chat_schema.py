from pydantic import BaseModel
from datetime import datetime

class MessageCreate(BaseModel):
    content: str

class MessageResponse(BaseModel):
    id: int
    content: str
    timestamp: datetime
    sender_id: int
    receiver_id: int
    # We include usernames to make UI easier
    sender_username: str 
    
    class Config:
        from_attributes = True

class InboxItem(BaseModel):
    other_user_id: int
    username: str
    last_message: str
    timestamp: datetime
    is_read: bool
    last_msg_sender_id: int