from datetime import date, datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field

ProjectStatus = Literal["planning", "active", "on_hold", "completed", "archived"]
PriorityLevel = Literal["low", "medium", "high", "urgent"]
TaskStatus = Literal["todo", "in_progress", "completed"]
MilestoneStatus = Literal["pending", "completed"]
ApprovalStatus = Literal["draft", "pending_review", "approved", "changes_requested"]


class ClientCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    email: Optional[EmailStr] = None
    company: Optional[str] = Field(default=None, max_length=160)
    contact_info: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = None


class ClientUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=160)
    email: Optional[EmailStr] = None
    company: Optional[str] = Field(default=None, max_length=160)
    contact_info: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = None


class ClientOut(BaseModel):
    id: str
    workspace_id: str
    name: str
    email: Optional[str] = None
    company: Optional[str] = None
    contact_info: Optional[str] = None
    notes: Optional[str] = None
    project_count: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    client_id: Optional[str] = None
    client_name: Optional[str] = None
    description: Optional[str] = None
    status: ProjectStatus = "active"
    priority: PriorityLevel = "medium"
    start_date: Optional[date] = None
    deadline: Optional[date] = None


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    client_id: Optional[str] = None
    description: Optional[str] = None
    status: Optional[ProjectStatus] = None
    priority: Optional[PriorityLevel] = None
    start_date: Optional[date] = None
    deadline: Optional[date] = None


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    description: Optional[str] = None
    status: TaskStatus = "todo"
    priority: PriorityLevel = "medium"
    assigned_to_id: Optional[str] = None
    due_date: Optional[date] = None


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=240)
    description: Optional[str] = None
    status: Optional[TaskStatus] = None
    priority: Optional[PriorityLevel] = None
    assigned_to_id: Optional[str] = None
    due_date: Optional[date] = None


class TaskOut(BaseModel):
    id: str
    project_id: str
    project_name: Optional[str] = None
    title: str
    description: Optional[str] = None
    status: str
    priority: str
    assigned_to_id: Optional[str] = None
    due_date: Optional[date] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class MilestoneCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    description: Optional[str] = None
    due_date: Optional[date] = None
    status: MilestoneStatus = "pending"


class MilestoneUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=240)
    description: Optional[str] = None
    due_date: Optional[date] = None
    status: Optional[MilestoneStatus] = None


class MilestoneOut(BaseModel):
    id: str
    project_id: str
    title: str
    description: Optional[str] = None
    due_date: Optional[date] = None
    status: str
    completed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ApprovalCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    description: Optional[str] = None
    status: ApprovalStatus = "pending_review"


class ApprovalUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=240)
    description: Optional[str] = None
    status: Optional[ApprovalStatus] = None
    feedback: Optional[str] = None


class ApprovalOut(BaseModel):
    id: str
    project_id: str
    project_name: Optional[str] = None
    client_id: Optional[str] = None
    client_name: Optional[str] = None
    title: str
    description: Optional[str] = None
    status: str
    feedback: Optional[str] = None
    submitted_at: Optional[datetime] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class PortalOut(BaseModel):
    id: str
    project_id: str
    portal_url: str
    token: str
    is_active: bool
    created_at: datetime


class ProjectOut(BaseModel):
    id: str
    workspace_id: str
    client_id: Optional[str] = None
    client_name: Optional[str] = None
    name: str
    description: Optional[str] = None
    status: str
    priority: str
    start_date: Optional[date] = None
    deadline: Optional[date] = None
    progress: int = 0
    task_count: int = 0
    completed_task_count: int = 0
    milestone_count: int = 0
    completed_milestone_count: int = 0
    pending_approval_count: int = 0
    portal_url: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ActivityOut(BaseModel):
    id: str
    workspace_id: str
    project_id: Optional[str] = None
    project_name: Optional[str] = None
    actor: str
    actor_type: str
    action_type: str
    description: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ProjectDetailOut(ProjectOut):
    client_company: Optional[str] = None
    client_email: Optional[str] = None
    tasks: List[TaskOut] = []
    milestones: List[MilestoneOut] = []
    approvals: List[ApprovalOut] = []
    activities: List[ActivityOut] = []
    portal: Optional[PortalOut] = None


class PortalReviewRequest(BaseModel):
    decision: Literal["approved", "changes_requested"]
    feedback: Optional[str] = Field(default=None, max_length=2000)


class PublicPortalTaskOut(BaseModel):
    title: str
    status: str
    due_date: Optional[date] = None


class PublicPortalMilestoneOut(BaseModel):
    title: str
    description: Optional[str] = None
    due_date: Optional[date] = None
    status: str


class PublicPortalApprovalOut(BaseModel):
    id: str
    title: str
    description: Optional[str] = None
    status: str
    feedback: Optional[str] = None
    submitted_at: Optional[datetime] = None
    reviewed_at: Optional[datetime] = None


class PublicPortalOut(BaseModel):
    project_name: str
    agency_name: str
    client_name: Optional[str] = None
    description: Optional[str] = None
    status: str
    progress: int
    deadline: Optional[date] = None
    completed_tasks: List[PublicPortalTaskOut]
    upcoming_milestones: List[PublicPortalMilestoneOut]
    approvals: List[PublicPortalApprovalOut]
    updates: List[dict]


class DashboardSummaryOut(BaseModel):
    total_projects: int
    active_projects: int
    pending_approvals_count: int
    overdue_tasks_count: int
    recent_projects: List[ProjectOut]
    upcoming_deadlines: List[TaskOut]
    pending_approvals: List[ApprovalOut]
    recent_activity: List[ActivityOut]
