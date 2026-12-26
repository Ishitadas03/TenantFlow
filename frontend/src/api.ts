import type {
  AuditEntry,
  HealthReady,
  Invitation,
  Membership,
  Organization,
  PresignUploadResponse,
  Project,
  ProjectPage,
  Role,
  Subscription,
  Task,
  TaskPage,
  TaskPriority,
  TaskStatus,
  TokenPair,
  User,
  WebhookDelivery,
  WebhookEndpoint,
} from "./types";

const ACCESS_KEY = "tf_access_token";
const REFRESH_KEY = "tf_refresh_token";

/** Empty by default: same-origin (Vite proxy locally, Vercel rewrites in production). */
const BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getStoredTokens(): { access: string | null; refresh: string | null } {
  return {
    access: localStorage.getItem(ACCESS_KEY),
    refresh: localStorage.getItem(REFRESH_KEY),
  };
}

export function storeTokens(tokens: TokenPair): void {
  localStorage.setItem(ACCESS_KEY, tokens.access_token);
  localStorage.setItem(REFRESH_KEY, tokens.refresh_token);
}

export function clearTokens(): void {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

let refreshPromise: Promise<TokenPair | null> | null = null;

async function refreshAccessToken(): Promise<TokenPair | null> {
  const { refresh } = getStoredTokens();
  if (!refresh) return null;
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${BASE}/api/v1/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: refresh }),
        });
        if (!res.ok) {
          clearTokens();
          return null;
        }
        const data = (await res.json()) as TokenPair;
        storeTokens(data);
        return data;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

async function parseError(res: Response): Promise<ApiError> {
  try {
    const body = await res.json();
    if (body?.error) {
      const details = Array.isArray(body.error.details)
        ? body.error.details.map((d: { message?: string }) => d.message).filter(Boolean).join("; ")
        : "";
      const msg = details ? `${body.error.message}: ${details}` : body.error.message;
      return new ApiError(msg || `Request failed (${res.status})`, res.status, body.error.code);
    }
    if (typeof body?.detail === "string") {
      return new ApiError(body.detail, res.status);
    }
  } catch {
    // ignore JSON parse error
  }
  return new ApiError(`Request failed with status ${res.status}`, res.status);
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  idempotent?: boolean;
  auth?: boolean;
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, idempotent = false, auth = true } = opts;
  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (idempotent) {
    headers["Idempotency-Key"] = crypto.randomUUID();
  }
  if (auth) {
    const { access } = getStoredTokens();
    if (access) headers["Authorization"] = `Bearer ${access}`;
  }

  let res = await fetch(BASE + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && auth) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      headers["Authorization"] = `Bearer ${refreshed.access_token}`;
      res = await fetch(BASE + path, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    }
  }

  if (!res.ok) {
    throw await parseError(res);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const api = {
  healthReady: () => request<HealthReady>("/health/ready", { auth: false }),

  register: (email: string, password: string, full_name: string) =>
    request<User>("/api/v1/auth/register", {
      method: "POST",
      body: { email, password, full_name },
      auth: false,
    }),

  login: async (email: string, password: string) => {
    const tokens = await request<TokenPair>("/api/v1/auth/login", {
      method: "POST",
      body: { email, password },
      auth: false,
    });
    storeTokens(tokens);
    return tokens;
  },

  logout: async () => {
    const { refresh } = getStoredTokens();
    if (refresh) {
      try {
        await request<void>("/api/v1/auth/logout", {
          method: "POST",
          body: { refresh_token: refresh },
        });
      } catch {
        // ignore logout errors
      }
    }
    clearTokens();
  },

  me: () => request<User>("/api/v1/auth/me"),

  listOrgs: () => request<Organization[]>("/api/v1/organizations"),

  createOrg: (name: string, slug: string) =>
    request<Organization>("/api/v1/organizations", {
      method: "POST",
      body: { name, slug },
      idempotent: true,
    }),

  listMembers: (orgId: string) =>
    request<Membership[]>(`/api/v1/organizations/${orgId}/members`),

  inviteMember: (orgId: string, email: string, role: Exclude<Role, "owner">) =>
    request<Invitation>(`/api/v1/organizations/${orgId}/invitations`, {
      method: "POST",
      body: { email, role },
      idempotent: true,
    }),

  acceptInvitation: (token: string) =>
    request<Membership>("/api/v1/organizations/invitations/accept", {
      method: "POST",
      body: { token },
    }),

  updateMemberRole: (orgId: string, membershipId: string, role: Exclude<Role, "owner">) =>
    request<Membership>(`/api/v1/organizations/${orgId}/members/${membershipId}`, {
      method: "PATCH",
      body: { role },
    }),

  removeMember: (orgId: string, membershipId: string) =>
    request<void>(`/api/v1/organizations/${orgId}/members/${membershipId}`, {
      method: "DELETE",
    }),

  listProjects: (orgId: string, status?: string) => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    return request<ProjectPage>(`/api/v1/organizations/${orgId}/projects${qs}`);
  },

  createProject: (orgId: string, name: string, description?: string) =>
    request<Project>(`/api/v1/organizations/${orgId}/projects`, {
      method: "POST",
      body: { name, description: description || null },
      idempotent: true,
    }),

  updateProject: (
    orgId: string,
    projectId: string,
    patch: { name?: string; description?: string; status?: "active" | "archived" },
  ) =>
    request<Project>(`/api/v1/organizations/${orgId}/projects/${projectId}`, {
      method: "PATCH",
      body: patch,
    }),

  deleteProject: (orgId: string, projectId: string) =>
    request<void>(`/api/v1/organizations/${orgId}/projects/${projectId}`, {
      method: "DELETE",
    }),

  listTasks: (orgId: string, projectId?: string) => {
    const qs = projectId ? `?project_id=${encodeURIComponent(projectId)}&limit=100` : "?limit=100";
    return request<TaskPage>(`/api/v1/organizations/${orgId}/tasks${qs}`);
  },

  createTask: (
    orgId: string,
    payload: {
      project_id: string;
      title: string;
      description?: string;
      priority: TaskPriority;
    },
  ) =>
    request<Task>(`/api/v1/organizations/${orgId}/tasks`, {
      method: "POST",
      body: payload,
      idempotent: true,
    }),

  updateTask: (
    orgId: string,
    taskId: string,
    patch: {
      title?: string;
      description?: string;
      status?: TaskStatus;
      priority?: TaskPriority;
    },
  ) =>
    request<Task>(`/api/v1/organizations/${orgId}/tasks/${taskId}`, {
      method: "PATCH",
      body: patch,
    }),

  deleteTask: (orgId: string, taskId: string) =>
    request<void>(`/api/v1/organizations/${orgId}/tasks/${taskId}`, {
      method: "DELETE",
    }),

  presignUpload: (
    orgId: string,
    payload: {
      filename: string;
      content_type: string;
      size_bytes: number;
      project_id?: string;
      task_id?: string;
    },
  ) =>
    request<PresignUploadResponse>(`/api/v1/organizations/${orgId}/files/presign`, {
      method: "POST",
      body: payload,
    }),

  presignDownload: (orgId: string, attachmentId: string) =>
    request<{ download_url: string; expires_in: number }>(
      `/api/v1/organizations/${orgId}/files/${attachmentId}/download`,
    ),

  listWebhooks: (orgId: string) =>
    request<WebhookEndpoint[]>(`/api/v1/organizations/${orgId}/webhooks`),

  createWebhook: (orgId: string, url: string, events: string[]) =>
    request<WebhookEndpoint>(`/api/v1/organizations/${orgId}/webhooks`, {
      method: "POST",
      body: { url, events },
      idempotent: true,
    }),

  deleteWebhook: (orgId: string, endpointId: string) =>
    request<void>(`/api/v1/organizations/${orgId}/webhooks/${endpointId}`, {
      method: "DELETE",
    }),

  listDeliveries: (orgId: string) =>
    request<WebhookDelivery[]>(`/api/v1/organizations/${orgId}/webhooks/deliveries`),

  retryDelivery: (orgId: string, deliveryId: string) =>
    request<WebhookDelivery>(`/api/v1/organizations/${orgId}/webhooks/deliveries/${deliveryId}/retry`, {
      method: "POST",
    }),

  listAudit: (orgId: string) =>
    request<AuditEntry[]>(`/api/v1/organizations/${orgId}/audit`),

  getSubscription: (orgId: string) =>
    request<Subscription>(`/api/v1/organizations/${orgId}/billing/subscription`),

  createCheckout: (orgId: string, plan: "pro" | "business") =>
    request<{ session_id: string; checkout_url: string }>(
      `/api/v1/organizations/${orgId}/billing/checkout`,
      {
        method: "POST",
        body: {
          plan,
          success_url: `${window.location.origin}/?billing=success`,
          cancel_url: `${window.location.origin}/?billing=cancelled`,
        },
        idempotent: true,
      },
    ),

  createPortal: (orgId: string) =>
    request<{ session_id: string; portal_url: string }>(
      `/api/v1/organizations/${orgId}/billing/portal`,
      {
        method: "POST",
        body: { return_url: window.location.origin },
      },
    ),
};
