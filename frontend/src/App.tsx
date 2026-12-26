import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Building2,
  CreditCard,
  FolderKanban,
  History,
  LogOut,
  Plus,
  Users,
  Webhook,
} from "lucide-react";
import { api, clearTokens, getCsrfToken } from "./api";
import { AuthView } from "./components/AuthView";
import { useEscape } from "./useEscape";
import { AuditView, BillingView } from "./components/AuditBillingView";
import { ProjectsTasksView } from "./components/ProjectsTasksView";
import { TeamView } from "./components/TeamView";
import { WebhooksView } from "./components/WebhooksView";
import type { HealthReady, Organization, Project, Task, User } from "./types";

type Tab = "overview" | "projects" | "team" | "webhooks" | "audit" | "billing";

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<string>("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [health, setHealth] = useState<HealthReady | null>(null);
  const [tab, setTab] = useState<Tab>("projects");
  const [booting, setBooting] = useState(true);
  const [showOrgModal, setShowOrgModal] = useState(false);
  const [orgName, setOrgName] = useState("");
  const [orgSlug, setOrgSlug] = useState("");
  const [orgError, setOrgError] = useState<string | null>(null);
  const [pendingInviteToken, setPendingInviteToken] = useState<string>(() => {
    const param = new URLSearchParams(window.location.search).get("invite");
    if (param) {
      sessionStorage.setItem("tf_pending_invite", param);
      return param;
    }
    return sessionStorage.getItem("tf_pending_invite") ?? "";
  });
  const [inviteAcceptError, setInviteAcceptError] = useState<string | null>(null);
  const [inviteAccepting, setInviteAccepting] = useState(false);

  const activeOrg = orgs.find((o) => o.id === activeOrgId) ?? orgs[0] ?? null;
  useEscape(showOrgModal, () => setShowOrgModal(false));

  const loadWorkspaceData = useCallback(async (orgId: string) => {
    const [projPage, taskPage] = await Promise.all([
      api.listProjects(orgId),
      api.listTasks(orgId),
    ]);
    setProjects(projPage.items);
    setTasks(taskPage.items);
  }, []);

  const hydrateSession = useCallback(async () => {
    const me = await api.me();
    const orgList = await api.listOrgs();
    setUser(me);
    setOrgs(orgList);
    if (orgList.length > 0) {
      const nextId = orgList.some((o) => o.id === activeOrgId) ? activeOrgId : orgList[0].id;
      setActiveOrgId(nextId);
      await loadWorkspaceData(nextId);
    } else {
      setProjects([]);
      setTasks([]);
    }
    api.healthReady().then(setHealth).catch(() => setHealth(null));
  }, [activeOrgId, loadWorkspaceData]);

  useEffect(() => {
    // Purge any legacy localStorage tokens and restore session via HttpOnly refresh cookie.
    clearTokens();
    if (!getCsrfToken()) {
      setBooting(false);
      return;
    }
    api
      .restoreSession()
      .then((restored) => (restored ? hydrateSession() : undefined))
      .catch(() => {
        setUser(null);
      })
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    if (activeOrg?.id && user) {
      void loadWorkspaceData(activeOrg.id);
    }
  }, [activeOrg?.id, user, loadWorkspaceData]);

  async function handleLogout() {
    await api.logout();
    setUser(null);
    setOrgs([]);
    setProjects([]);
    setTasks([]);
  }

  function clearPendingInvite() {
    setPendingInviteToken("");
    sessionStorage.removeItem("tf_pending_invite");
    const url = new URL(window.location.href);
    if (url.searchParams.has("invite")) {
      url.searchParams.delete("invite");
      window.history.replaceState({}, "", url.toString());
    }
  }

  async function handleAcceptPendingInvite(tokenOverride?: string) {
    const token = (tokenOverride ?? pendingInviteToken).trim();
    if (!token) return;
    setInviteAcceptError(null);
    setInviteAccepting(true);
    try {
      await api.acceptInvitation(token);
      clearPendingInvite();
      await hydrateSession();
      setTab("projects");
    } catch (err) {
      setInviteAcceptError(err instanceof Error ? err.message : "Could not accept invitation");
    } finally {
      setInviteAccepting(false);
    }
  }

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    setOrgError(null);
    try {
      const created = await api.createOrg(orgName.trim(), orgSlug.trim().toLowerCase());
      setOrgName("");
      setOrgSlug("");
      setShowOrgModal(false);
      const list = await api.listOrgs();
      setOrgs(list);
      setActiveOrgId(created.id);
      await loadWorkspaceData(created.id);
    } catch (err) {
      setOrgError(err instanceof Error ? err.message : "Failed to create organization");
    }
  }

  if (booting) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <div className="mono" style={{ color: "var(--ink-muted)" }}>
          Loading TenantFlow...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthView onAuthenticated={hydrateSession} />;
  }

  const doneCount = tasks.filter((t) => t.status === "done").length;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <div className="brand-mark">
            <span className="brand-dot">TF</span>
            <span>TenantFlow</span>
          </div>

          <div className="org-switcher">
            <div className="org-switcher-label">
              <span>Organization</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: "2px 6px" }}
                onClick={() => setShowOrgModal(true)}
                title="Create organization" aria-label="Create organization"
              >
                <Plus size={13} />
                New
              </button>
            </div>
            {orgs.length > 0 ? (
              <select
                className="org-select"
                value={activeOrg?.id ?? ""}
                onChange={(e) => setActiveOrgId(e.target.value)}
              >
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.role})
                  </option>
                ))}
              </select>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ width: "100%" }}
                onClick={() => setShowOrgModal(true)}
              >
                <Plus size={14} />
                Create Organization
              </button>
            )}
          </div>

          <nav className="nav-list">
            <button
              type="button"
              className={`nav-item ${tab === "overview" ? "active" : ""}`}
              onClick={() => setTab("overview")}
            >
              <Activity size={16} />
              Overview
            </button>
            <button
              type="button"
              className={`nav-item ${tab === "projects" ? "active" : ""}`}
              onClick={() => setTab("projects")}
            >
              <FolderKanban size={16} />
              Projects &amp; Tasks
            </button>
            <button
              type="button"
              className={`nav-item ${tab === "team" ? "active" : ""}`}
              onClick={() => setTab("team")}
            >
              <Users size={16} />
              Team &amp; Roles
            </button>
            <button
              type="button"
              className={`nav-item ${tab === "webhooks" ? "active" : ""}`}
              onClick={() => setTab("webhooks")}
            >
              <Webhook size={16} />
              Webhooks
            </button>
            <button
              type="button"
              className={`nav-item ${tab === "audit" ? "active" : ""}`}
              onClick={() => setTab("audit")}
            >
              <History size={16} />
              Activity Log
            </button>
            <button
              type="button"
              className={`nav-item ${tab === "billing" ? "active" : ""}`}
              onClick={() => setTab("billing")}
            >
              <CreditCard size={16} />
              Billing
            </button>
          </nav>
        </div>

        <div className="sidebar-footer">
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5 }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: health?.status === "ok" ? "var(--emerald)" : "var(--amber)",
              }}
            />
            <span style={{ color: "var(--ink-muted)" }}>
              {health?.status === "ok" ? "Workspace Online" : "Connecting..."}
            </span>
          </div>
          <div className="user-chip">
            <div className="user-chip-info">
              <div className="user-chip-name">{user.full_name}</div>
              <div className="user-chip-email">{user.email}</div>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              title="Sign out" aria-label="Sign out"
              onClick={() => void handleLogout()}
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        {pendingInviteToken && (
          <div className="card" style={{ marginBottom: 20, border: "1.5px solid var(--black)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>Pending organization invitation</div>
                <div style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
                  Accept to join the workspace associated with your invite link.
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={inviteAccepting}
                  onClick={() => void handleAcceptPendingInvite()}
                >
                  {inviteAccepting ? "Joining..." : "Accept & Join"}
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={clearPendingInvite}>
                  Dismiss
                </button>
              </div>
            </div>
            {inviteAcceptError && (
              <div className="alert alert-error" role="alert" style={{ marginTop: 12, marginBottom: 0 }}>
                {inviteAcceptError}
              </div>
            )}
          </div>
        )}

        {!activeOrg ? (
          <div style={{ display: "grid", gap: 18, maxWidth: 520, margin: "32px auto" }}>
            <div className="card" style={{ textAlign: "center", padding: 36 }}>
              <Building2 size={28} style={{ color: "var(--accent)", marginBottom: 10 }} />
              <h2 className="serif-title" style={{ margin: "0 0 8px", fontSize: 32 }}>
                Create your first organization
              </h2>
              <p style={{ color: "var(--ink-muted)", fontSize: 14, marginBottom: 20 }}>
                Every project, task, file, and webhook in TenantFlow is isolated inside an
                organization tenant.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowOrgModal(true)}
              >
                <Plus size={15} />
                New Organization
              </button>
            </div>

            <div className="card">
              <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Have an invitation token?</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAcceptPendingInvite();
                }}
                style={{ display: "flex", gap: 8 }}
              >
                <input
                  className="input mono"
                  placeholder="Paste invitation token..."
                  aria-label="Invitation token"
                  value={pendingInviteToken}
                  onChange={(e) => setPendingInviteToken(e.target.value)}
                  required
                  minLength={32}
                />
                <button
                  type="submit"
                  className="btn btn-secondary"
                  style={{ flexShrink: 0 }}
                  disabled={inviteAccepting}
                >
                  {inviteAccepting ? "Joining..." : "Join"}
                </button>
              </form>
              {inviteAcceptError && (
                <div className="alert alert-error" role="alert" style={{ marginTop: 10, marginBottom: 0 }}>
                  {inviteAcceptError}
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            {tab === "overview" && (
              <div>
                <div className="page-header">
                  <div>
                    <h1 className="page-title">{activeOrg.name}</h1>
                    <p className="page-subtitle">
                      Workspace handle: <span className="mono">@{activeOrg.slug}</span>
                    </p>
                  </div>
                  <span className="badge badge-accent mono">{activeOrg.role}</span>
                </div>

                <div className="stats-grid">
                  <div className="stat-card">
                    <div className="stat-label">Projects</div>
                    <div className="stat-value">{projects.length}</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-label">Total Tasks</div>
                    <div className="stat-value">{tasks.length}</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-label">Completed Tasks</div>
                    <div className="stat-value">{doneCount}</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-label">Workspace Status</div>
                    <div className="stat-value" style={{ fontSize: 20, marginTop: 12 }}>
                      <span className="badge badge-emerald">
                        {health?.status === "ok" ? "Active & Ready" : "Active"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="card">
                  <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Quick Actions</h3>
                  <p style={{ color: "var(--ink-muted)", fontSize: 13.5, margin: "0 0 14px" }}>
                    Jump straight into your organization&apos;s daily workflows:
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setTab("projects")}
                    >
                      <FolderKanban size={14} />
                      Open Projects &amp; Tasks
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setTab("team")}
                    >
                      <Users size={14} />
                      Manage Team &amp; Invites
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setTab("audit")}
                    >
                      <History size={14} />
                      View Activity Log
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setTab("billing")}
                    >
                      <CreditCard size={14} />
                      Billing &amp; Plans
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === "projects" && (
              <ProjectsTasksView
                org={activeOrg}
                projects={projects}
                tasks={tasks}
                onRefresh={() => loadWorkspaceData(activeOrg.id)}
              />
            )}
            {tab === "team" && (
              <TeamView
                org={activeOrg}
                onRefreshOrgs={hydrateSession}
                initialInviteToken={pendingInviteToken}
                onInviteAccepted={clearPendingInvite}
              />
            )}
            {tab === "webhooks" && <WebhooksView org={activeOrg} />}
            {tab === "audit" && <AuditView org={activeOrg} />}
            {tab === "billing" && <BillingView org={activeOrg} />}
          </>
        )}
      </main>

      {showOrgModal && (
        <div className="modal-backdrop" onClick={() => setShowOrgModal(false)}>
          <div className="modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2 className="serif-title" style={{ margin: "0 0 14px", fontSize: 28 }}>
              New Organization
            </h2>
            {orgError && <div className="alert alert-error" role="alert">{orgError}</div>}
            <form onSubmit={handleCreateOrg}>
              <label className="field"><span className="field-label">Organization name</span><input
                  className="input"
                  placeholder="Acme Robotics"
                  value={orgName}
                  onChange={(e) => {
                    const v = e.target.value;
                    setOrgName(v);
                    setOrgSlug(
                      v
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/^-|-$/g, ""),
                    );
                  }}
                  required
                  minLength={2}
                /></label>
              <label className="field"><span className="field-label">Workspace URL Handle</span><input
                  className="input mono"
                  placeholder="acme-robotics"
                  value={orgSlug}
                  onChange={(e) => setOrgSlug(e.target.value)}
                  required
                  pattern="^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$"
                /></label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowOrgModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Create Organization
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
