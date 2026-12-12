from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=16)
    new_password: str = Field(min_length=8, max_length=128)


class WorkspaceOnboardingRequest(BaseModel):
    workspace_name: str = Field(min_length=2, max_length=160)
    business_type: str = Field(default="Freelancer", max_length=80)
    website: Optional[str] = Field(default=None, max_length=255)
    billing_country: str = Field(default="IN", min_length=2, max_length=2)


class ProfileOnboardingRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    job_title: Optional[str] = Field(default=None, max_length=160)
    avatar_url: Optional[str] = Field(default=None, max_length=500)
    complete_onboarding: bool = True


class WorkspaceUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    business_type: Optional[str] = Field(default=None, max_length=80)
    website: Optional[str] = Field(default=None, max_length=255)
    billing_country: Optional[str] = Field(default=None, min_length=2, max_length=2)


class UserOut(BaseModel):
    id: str
    email: str
    full_name: str
    job_title: Optional[str] = None
    avatar_url: Optional[str] = None
    onboarding_completed: bool
    onboarding_step: int
    created_at: datetime

    model_config = {"from_attributes": True}


class WorkspaceOut(BaseModel):
    id: str
    name: str
    slug: str
    business_type: str
    website: Optional[str] = None
    billing_country: str
    role: str = "owner"
    created_at: datetime

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    user: UserOut
    workspace: Optional[WorkspaceOut] = None
    access_token: str
    csrf_token: Optional[str] = None


class McpTokenCreateRequest(BaseModel):
    name: str = Field(default="Claude MCP Connection", min_length=2, max_length=120)


class McpTokenOut(BaseModel):
    id: str
    name: str
    token_prefix: str
    last_used_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class McpTokenCreatedOut(McpTokenOut):
    token: str
    mcp_url: str
