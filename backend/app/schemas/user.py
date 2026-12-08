from pydantic import BaseModel, EmailStr
from typing import Optional
from app.models.user import UserRole

class UserCreate(BaseModel):
    register_or_staff_id: str
    full_name: str
    email: EmailStr
    password: str
    role: UserRole
    department: str
    semester: Optional[int] = None

class UserLogin(BaseModel):
    register_or_staff_id: str
    password: str

class UserOut(BaseModel):
    id: int
    register_or_staff_id: str
    full_name: str
    email: str
    role: UserRole
    department: str
    semester: Optional[int]

    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut