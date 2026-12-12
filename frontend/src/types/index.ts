export interface User {
  id: string;
  email: string;
  full_name: string;
  job_title?: string | null;
  avatar_url?: string | null;
  onboarding_completed: boolean;
  onboarding_step: number;
  created_at: string;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  business_type: string;
  website?: string | null;
  billing_country: string;
  role: string;
  created_at: string;
}

export interface AuthResponse {
  user: User;
  workspace?: Workspace | null;
  access_token: string;
  csrf_token?: string | null;
}

export interface Client {
  id: string;
  workspace_id: string;
  name: string;
  email?: string | null;
  company?: string | null;
  contact_info?: string | null;
  notes?: string | null;
  project_count: number;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  project_id: string;
  project_name?: string | null;
  title: string;
  description?: string | null;
  status: "todo" | "in_progress" | "completed";
  priority: "low" | "medium" | "high" | "urgent";
  assigned_to_id?: string | null;
  due_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Milestone {
  id: string;
  project_id: string;
  title: string;
  description?: string | null;
  due_date?: string | null;
  status: "pending" | "completed";
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Approval {
  id: string;
  project_id: string;
  project_name?: string | null;
  client_id?: string | null;
  client_name?: string | null;
  title: string;
  description?: string | null;
  status: "draft" | "pending_review" | "approved" | "changes_requested";
  feedback?: string | null;
  submitted_at?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Portal {
  id: string;
  project_id: string;
  portal_url: string;
  token: string;
  is_active: boolean;
  created_at: string;
}

export interface Activity {
  id: string;
  workspace_id: string;
  project_id?: string | null;
  project_name?: string | null;
  actor: string;
  actor_type: "claude" | "user" | "client" | "system";
  action_type: string;
  description: string;
  created_at: string;
}

export interface Project {
  id: string;
  workspace_id: string;
  client_id?: string | null;
  client_name?: string | null;
  name: string;
  description?: string | null;
  status: "planning" | "active" | "on_hold" | "completed" | "archived";
  priority: "low" | "medium" | "high" | "urgent";
  start_date?: string | null;
  deadline?: string | null;
  progress: number;
  task_count: number;
  completed_task_count: number;
  milestone_count: number;
  completed_milestone_count: number;
  pending_approval_count: number;
  portal_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectDetail extends Project {
  client_company?: string | null;
  client_email?: string | null;
  tasks: Task[];
  milestones: Milestone[];
  approvals: Approval[];
  activities: Activity[];
  portal?: Portal | null;
}

export interface DashboardSummary {
  total_projects: number;
  active_projects: number;
  pending_approvals_count: number;
  overdue_tasks_count: number;
  recent_projects: Project[];
  upcoming_deadlines: Task[];
  pending_approvals: Approval[];
  recent_activity: Activity[];
}

export interface PublicPortal {
  project_name: string;
  agency_name: string;
  client_name?: string | null;
  description?: string | null;
  status: string;
  progress: number;
  deadline?: string | null;
  completed_tasks: { title: string; status: string; due_date?: string | null }[];
  upcoming_milestones: { title: string; description?: string | null; due_date?: string | null; status: string }[];
  approvals: {
    id: string;
    title: string;
    description?: string | null;
    status: string;
    feedback?: string | null;
    submitted_at?: string | null;
    reviewed_at?: string | null;
  }[];
  updates: { description: string; actor_type: string; created_at: string }[];
}

export interface PlanPrice {
  currency: "INR" | "USD";
  interval: "monthly" | "annual";
  amount_minor: number;
  display_amount: string;
  annual_savings_percent?: number | null;
}

export interface Plan {
  code: "starter" | "solo" | "studio";
  name: string;
  tagline: string;
  is_popular: boolean;
  cta: string;
  max_active_projects: number;
  max_members: number;
  max_clients?: number | null;
  features: string[];
  prices: PlanPrice[];
}

export interface BillingDetails {
  name: string;
  email: string;
  country: string;
  address?: string | null;
  postal_code?: string | null;
  gstin?: string | null;
}

export interface SubscriptionState {
  plan_code: string;
  plan_name: string;
  status: string;
  currency: string;
  interval: string;
  amount_minor: number;
  display_amount: string;
  provider: string;
  provider_subscription_id?: string | null;
  current_period_start?: string | null;
  current_period_end?: string | null;
  cancel_at_period_end: boolean;
  grace_period_ends_at?: string | null;
  limits: {
    plan_code: string;
    max_active_projects: number;
    max_members: number;
    max_clients?: number | null;
  };
  usage: {
    active_projects: number;
    clients: number;
    members: number;
  };
  billing_details?: BillingDetails | null;
  razorpay_configured: boolean;
  razorpay_environment: string;
}

export interface PaymentTransaction {
  id: string;
  provider: string;
  provider_payment_id?: string | null;
  amount_minor: number;
  currency: string;
  settlement_amount_minor?: number | null;
  settlement_currency?: string | null;
  status: string;
  method?: string | null;
  failure_reason?: string | null;
  created_at: string;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  plan_code: string;
  interval: string;
  currency: string;
  subtotal_minor: number;
  tax_rate: number;
  tax_minor: number;
  total_minor: number;
  status: string;
  billing_name?: string | null;
  billing_email?: string | null;
  billing_country?: string | null;
  billing_gstin?: string | null;
  provider_payment_id?: string | null;
  issued_at: string;
}

export interface McpToken {
  id: string;
  name: string;
  token_prefix: string;
  last_used_at?: string | null;
  revoked_at?: string | null;
  created_at: string;
  token?: string;
  mcp_url?: string;
}
