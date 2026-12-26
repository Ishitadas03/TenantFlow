export interface User {
  id: string;
  email: string;
  full_name: string;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export type Role = "owner" | "admin" | "member" | "viewer";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  role: Role;
}

export interface Membership {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  role: Role;
}

export interface Invitation {
  id: string;
  email: string;
  role: Role;
  status: string;
  expires_at?: string | null;
  invite_token?: string | null;
  delivery_mode?: "email_queued" | "email_sent" | "direct_link" | null;
}

export interface Project {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  status: "active" | "archived";
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectPage {
  items: Project[];
  next_cursor: string | null;
}

export type TaskStatus = "todo" | "in_progress" | "done" | "cancelled";
export type TaskPriority = "low" | "medium" | "high" | "urgent";

export interface Task {
  id: string;
  organization_id: string;
  project_id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assignee_id: string | null;
  created_by: string;
  due_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskPage {
  items: Task[];
  next_cursor: string | null;
}

export interface WebhookEndpoint {
  id: string;
  url: string;
  events: string[];
  is_active: boolean;
  signing_secret: string | null;
}

export interface WebhookDelivery {
  id: string;
  event_id: string;
  endpoint_id: string;
  event_type: string;
  state: string;
  attempt_count: number;
  response_status: number | null;
  last_error: string | null;
  next_retry_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditEntry {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  actor_user_id: string | null;
  metadata_json: Record<string, unknown>;
  created_at: string;
}

export interface Subscription {
  plan: string;
  status: string;
  current_period_end: string | null;
}

export interface PresignUploadResponse {
  attachment_id: string;
  object_key: string;
  upload_url: string;
  expires_in: number;
}

export interface HealthReady {
  status: string;
  checks: Record<string, string>;
}
