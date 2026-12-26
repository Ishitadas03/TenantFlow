import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  FolderKanban,
  History,
  KeyRound,
  Lock,
  Paperclip,
  ShieldCheck,
  Users,
  Webhook,
} from "lucide-react";
import { api } from "../api";

interface AuthViewProps {
  onAuthenticated: () => Promise<void>;
}

const CAPABILITIES = [
  {
    icon: Building2,
    title: "Multi-Workspace Isolation",
    description: "Separate every client, team, or department into its own dedicated workspace.",
  },
  {
    icon: FolderKanban,
    title: "Kanban Task Boards",
    description: "Drag tasks across To Do, In Progress, Done, and Cancelled with clear priorities.",
  },
  {
    icon: Users,
    title: "Email Invites & Roles",
    description: "Invite teammates by email and assign Owner, Admin, Member, or Viewer access.",
  },
  {
    icon: Paperclip,
    title: "Project Attachments",
    description: "Upload and download specifications, reports, and files directly inside projects.",
  },
  {
    icon: Webhook,
    title: "Event Webhooks",
    description: "Connect external tools to workspace activity with delivery logs and instant retries.",
  },
  {
    icon: CreditCard,
    title: "Activity & Billing",
    description: "Review a complete timeline of workspace changes and manage subscription plans.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Create your account",
    description: "Sign up with your work email in seconds.",
  },
  {
    step: "02",
    title: "Launch a workspace",
    description: "Set up isolated organizations for each team or client.",
  },
  {
    step: "03",
    title: "Organize projects",
    description: "Add tasks, drag cards across columns, and attach files.",
  },
  {
    step: "04",
    title: "Invite your team",
    description: "Assign roles, send email invites, and track activity.",
  },
];

const ROLE_SUMMARY = [
  {
    role: "Owner",
    scope: "Full workspace control including billing, organization settings, members, and projects.",
  },
  {
    role: "Admin",
    scope: "Manage team invitations, member roles, webhooks, activity logs, and all projects.",
  },
  {
    role: "Member",
    scope: "Create and edit projects, move tasks on the Kanban board, and upload attachments.",
  },
  {
    role: "Viewer",
    scope: "Read-only visibility into projects and tasks without modification access.",
  },
];

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [screen, setScreen] = useState<"landing" | "auth">("landing");
  const [previewTab, setPreviewTab] = useState<"board" | "team" | "activity">("board");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openAuth(nextMode: "login" | "register") {
    setMode(nextMode);
    setError(null);
    setScreen("auth");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "register") {
        await api.register(email.trim(), password, fullName.trim());
        await api.login(email.trim(), password);
      } else {
        await api.login(email.trim(), password);
      }
      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  if (screen === "landing") {
    return (
      <div className="landing-shell">
        <header className="landing-header-sticky">
          <div className="landing-header-inner">
            <a href="#top" className="brand-mark brand-link">
              <span className="brand-dot" aria-hidden="true">
                TF
              </span>
              <span>TenantFlow</span>
            </a>

            <nav className="landing-nav-links" aria-label="Landing sections">
              <a href="#purpose">Why TenantFlow</a>
              <a href="#capabilities">Features</a>
              <a href="#workflow">Workflow</a>
              <a href="#security">Access Control</a>
            </nav>

            <div className="landing-nav-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => openAuth("login")}
              >
                Sign in
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => openAuth("register")}
              >
                Get started
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </header>

        <main id="top" className="landing-main">
          {/* Hero Section */}
          <section className="landing-section landing-hero-section" aria-label="Introduction">
            <div className="landing-hero-grid">
              <div className="hero-body">
                <h1 className="hero-headline">
                  One calm workspace for{" "}
                  <span className="hero-muted-span">multi-team delivery.</span>
                </h1>

                <p className="hero-lead">
                  Run every organization in its own isolated space—with Kanban project boards,
                  role-based team invites, file attachments, and a full activity trail.
                </p>

                <div className="hero-cta-row">
                  <button
                    type="button"
                    className="btn btn-primary hero-cta-primary"
                    onClick={() => openAuth("register")}
                  >
                    Create free workspace
                    <ArrowRight size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary hero-cta-secondary"
                    onClick={() => openAuth("login")}
                  >
                    Sign in
                  </button>
                </div>

                <div className="hero-trust-row">
                  <span>
                    <Check size={14} /> Isolated organizations
                  </span>
                  <span>
                    <Check size={14} /> Drag &amp; drop Kanban
                  </span>
                  <span>
                    <Check size={14} /> Role-based permissions
                  </span>
                </div>
              </div>

              {/* Interactive Product Window Preview */}
              <div className="hero-visual">
                <div className="preview-window">
                  <div className="preview-window-bar">
                    <div className="preview-org-pill">
                      <span className="preview-org-dot" />
                      <span>Acme Studio</span>
                    </div>
                    <div className="preview-tabs" role="tablist" aria-label="Workspace preview">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={previewTab === "board"}
                        className={`preview-tab ${previewTab === "board" ? "active" : ""}`}
                        onClick={() => setPreviewTab("board")}
                      >
                        Board
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={previewTab === "team"}
                        className={`preview-tab ${previewTab === "team" ? "active" : ""}`}
                        onClick={() => setPreviewTab("team")}
                      >
                        Team
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={previewTab === "activity"}
                        className={`preview-tab ${previewTab === "activity" ? "active" : ""}`}
                        onClick={() => setPreviewTab("activity")}
                      >
                        Activity
                      </button>
                    </div>
                  </div>

                  {previewTab === "board" && (
                    <div className="preview-body">
                      <div className="preview-summary-strip">
                        <div className="preview-stat-yellow">
                          <strong>6</strong>
                          <span>Projects</span>
                        </div>
                        <div className="preview-stat-dark">
                          <strong>24</strong>
                          <span>Tasks</span>
                        </div>
                        <div className="preview-stat-light">
                          <strong>78%</strong>
                          <span>Complete</span>
                        </div>
                      </div>

                      <div className="preview-task-list">
                        <div className="preview-task-row">
                          <div>
                            <strong>Q1 Product Launch</strong>
                            <span>Design review &amp; handoff</span>
                          </div>
                          <span className="badge badge-cobalt">In Progress</span>
                        </div>
                        <div className="preview-task-row">
                          <div>
                            <strong>Client Onboarding Portal</strong>
                            <span>Invite workspace admins</span>
                          </div>
                          <span className="badge badge-emerald">Done</span>
                        </div>
                        <div className="preview-task-row">
                          <div>
                            <strong>Security &amp; Billing Audit</strong>
                            <span>Verify quarterly invoices</span>
                          </div>
                          <span className="badge badge-amber">High</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === "team" && (
                    <div className="preview-body">
                      <div className="preview-task-list">
                        <div className="preview-task-row">
                          <div>
                            <strong>Alex Rivera</strong>
                            <span>alex@acmestudio.com</span>
                          </div>
                          <span className="badge badge-accent">Owner</span>
                        </div>
                        <div className="preview-task-row">
                          <div>
                            <strong>Priya Nair</strong>
                            <span>priya@acmestudio.com</span>
                          </div>
                          <span className="badge badge-cobalt">Admin</span>
                        </div>
                        <div className="preview-task-row">
                          <div>
                            <strong>Marcus Chen</strong>
                            <span>marcus@acmestudio.com</span>
                          </div>
                          <span className="badge badge-neutral">Member</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === "activity" && (
                    <div className="preview-body">
                      <div className="preview-task-list">
                        <div className="preview-task-row">
                          <div>
                            <strong>Invitation sent</strong>
                            <span>priya@acmestudio.com · Admin</span>
                          </div>
                          <span className="preview-time">Just now</span>
                        </div>
                        <div className="preview-task-row">
                          <div>
                            <strong>Task moved to Done</strong>
                            <span>Client Onboarding Portal</span>
                          </div>
                          <span className="preview-time">14m ago</span>
                        </div>
                        <div className="preview-task-row">
                          <div>
                            <strong>Project created</strong>
                            <span>Q1 Product Launch</span>
                          </div>
                          <span className="preview-time">2h ago</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Bento Purpose Section */}
          <section id="purpose" className="landing-section">
            <div className="section-intro">
              <h2 className="section-heading">Built so separate teams stay separate.</h2>
              <p className="section-lead">
                When agencies or growing companies share one tool, permissions blur and files get
                mixed up. TenantFlow keeps every organization cleanly isolated.
              </p>
            </div>

            <div className="bento-grid">
              <div className="bento-card bento-dark">
                <ShieldCheck size={22} />
                <h3>Strict Organization Boundaries</h3>
                <p>
                  Every project, task board, file, and activity entry is scoped strictly to its
                  organization—never visible across workspaces.
                </p>
              </div>
              <div className="bento-card bento-yellow">
                <Users size={22} />
                <h3>Instant Workspace Switching</h3>
                <p>
                  Belong to multiple organizations with one login and switch contexts in a single
                  click.
                </p>
              </div>
              <div className="bento-card bento-white">
                <History size={22} />
                <h3>Complete Accountability</h3>
                <p>
                  Every invitation, role change, and project update is recorded in your
                  organization&apos;s activity log.
                </p>
              </div>
            </div>
          </section>

          {/* Core Capabilities */}
          <section id="capabilities" className="landing-section">
            <div className="section-intro">
              <h2 className="section-heading">Everything your team needs in one place.</h2>
              <p className="section-lead">
                Six focused tools working together—no bloat, no steep learning curve.
              </p>
            </div>

            <div className="capabilities-grid">
              {CAPABILITIES.map((item) => {
                const Icon = item.icon;
                return (
                  <article key={item.title} className="capability-card">
                    <div className="capability-icon">
                      <Icon size={18} />
                    </div>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </article>
                );
              })}
            </div>
          </section>

          {/* How It Works */}
          <section id="workflow" className="landing-section">
            <div className="section-intro">
              <h2 className="section-heading">Up and running in four steps.</h2>
            </div>

            <div className="workflow-grid">
              {WORKFLOW_STEPS.map((item) => (
                <div key={item.step} className="workflow-card">
                  <span className="workflow-step">{item.step}</span>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Security & Governance Band */}
          <section id="security" className="landing-section">
            <div className="security-band">
              <div className="security-band-header">
                <div>
                  <h2 className="security-heading">Clear permissions for every teammate.</h2>
                  <p className="security-lead">
                    Assign the exact level of access each person needs—from full workspace
                    ownership to read-only client visibility.
                  </p>
                </div>
                <div className="security-pillars">
                  <div className="security-pillar">
                    <Lock size={16} />
                    <span>Encrypted accounts &amp; protected sessions</span>
                  </div>
                  <div className="security-pillar">
                    <KeyRound size={16} />
                    <span>Email invitations with one-click acceptance</span>
                  </div>
                  <div className="security-pillar">
                    <CheckCircle2 size={16} />
                    <span>Server-enforced permissions on every action</span>
                  </div>
                </div>
              </div>

              <div className="roles-grid">
                {ROLE_SUMMARY.map((item) => (
                  <div key={item.role} className="role-card">
                    <span className="role-name">{item.role}</span>
                    <p>{item.scope}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Bottom Call to Action */}
          <section className="landing-section">
            <div className="landing-cta-card">
              <div>
                <h2 className="section-heading" style={{ marginBottom: 8 }}>
                  Ready to organize your teams?
                </h2>
                <p className="section-lead" style={{ margin: 0 }}>
                  Create your account and launch your first workspace in under a minute.
                </p>
              </div>
              <div className="hero-cta-row">
                <button
                  type="button"
                  className="btn btn-primary hero-cta-primary"
                  onClick={() => openAuth("register")}
                >
                  Get started
                  <ArrowRight size={16} />
                </button>
                <button
                  type="button"
                  className="btn btn-secondary hero-cta-secondary"
                  onClick={() => openAuth("login")}
                >
                  Sign in
                </button>
              </div>
            </div>
          </section>
        </main>

        <footer className="landing-footer">
          <div className="landing-footer-inner">
            <div className="brand-mark">
              <span className="brand-dot" aria-hidden="true">
                TF
              </span>
              <span>TenantFlow</span>
            </div>
            <p className="landing-footer-copy">
              Isolated workspaces, Kanban boards, and team permissions.
            </p>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="auth-page-shell">
      <header className="auth-page-topbar">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setScreen("landing")}
        >
          <ArrowLeft size={14} />
          Back
        </button>

        <div className="brand-mark">
          <span className="brand-dot" aria-hidden="true">
            TF
          </span>
          <span>TenantFlow</span>
        </div>
      </header>

      <main className="auth-page-main">
        <div className="auth-card">
          <div className="auth-card-header">
            <h1 className="auth-card-title">
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h1>
            <p className="auth-card-subtitle">
              {mode === "login"
                ? "Sign in to continue to your workspace."
                : "Set up your account in seconds."}
            </p>
          </div>

          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`auth-tab ${mode === "login" ? "active" : ""}`}
              onClick={() => {
                setMode("login");
                setError(null);
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`auth-tab ${mode === "register" ? "active" : ""}`}
              onClick={() => {
                setMode("register");
                setError(null);
              }}
            >
              Create account
            </button>
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {mode === "register" && (
              <label className="field">
                <span className="field-label">Full name</span>
                <input
                  id="full_name"
                  className="input"
                  placeholder="Alex Rivera"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  minLength={2}
                />
              </label>
            )}

            <label className="field">
              <span className="field-label">Work email</span>
              <input
                id="email"
                type="email"
                className="input"
                placeholder="alex@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label className="field">
              <span className="field-label">
                Password{" "}
                {mode === "register" && (
                  <span style={{ color: "var(--ink-muted)", fontWeight: 400 }}>
                    (min 10 chars)
                  </span>
                )}
              </span>
              <input
                id="password"
                type="password"
                className="input"
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === "register" ? 10 : 1}
              />
            </label>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: "100%", marginTop: 8 }}
              disabled={loading}
            >
              {loading ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
              <ArrowRight size={15} />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
