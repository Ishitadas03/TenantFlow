import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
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
    title: "Multi-Tenant Organizations",
    description:
      "Give every client, department, or business unit its own isolated workspace. Switch organizations effortlessly while keeping every record strictly separated.",
  },
  {
    icon: FolderKanban,
    title: "Projects & Kanban Boards",
    description:
      "Structure initiatives into active or archived projects and track work across To Do, In Progress, Done, and Cancelled with clear priorities.",
  },
  {
    icon: Users,
    title: "Team Invitations & Roles",
    description:
      "Invite collaborators by email and control exactly who can view, edit, delete, or administer workspace settings with four built-in roles.",
  },
  {
    icon: Paperclip,
    title: "Direct File Storage",
    description:
      "Attach specifications, reports, and assets directly to projects using secure, time-limited upload and download links scoped to your organization.",
  },
  {
    icon: Webhook,
    title: "Event Webhooks",
    description:
      "Connect external workflows to workspace activity with cryptographically signed notifications, delivery history tracking, and one-click retries.",
  },
  {
    icon: History,
    title: "Audit Trail & Subscriptions",
    description:
      "Maintain a clear record of administrative and project actions alongside integrated subscription management for growing teams.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Create your account",
    description: "Register with your work email to establish a protected personal profile.",
  },
  {
    step: "02",
    title: "Set up an organization",
    description: "Create one or more isolated tenant workspaces with custom slugs.",
  },
  {
    step: "03",
    title: "Launch projects & tasks",
    description: "Organize deliverables on the Kanban board and attach project files.",
  },
  {
    step: "04",
    title: "Collaborate & integrate",
    description: "Invite your team by role, connect webhooks, and monitor the audit log.",
  },
];

const ROLE_SUMMARY = [
  {
    role: "Owner",
    scope: "Full workspace control including billing, organization settings, members, webhooks, and projects.",
  },
  {
    role: "Admin",
    scope: "Manage team members, invitations, webhooks, audit logs, and full project lifecycle.",
  },
  {
    role: "Member",
    scope: "Create and update projects, manage tasks on the board, and upload project attachments.",
  },
  {
    role: "Viewer",
    scope: "Read-only visibility into organization projects and tasks without modification rights.",
  },
];

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [screen, setScreen] = useState<"landing" | "auth">("landing");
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
              <a href="#purpose">Purpose</a>
              <a href="#capabilities">Capabilities</a>
              <a href="#workflow">How It Works</a>
              <a href="#security">Security</a>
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
                  Enterprise workspace isolation,{" "}
                  <span className="hero-highlight">built for modern</span> teams.
                </h1>

                <p className="hero-lead">
                  TenantFlow is a multi-tenant operations platform that gives every organization its
                  own isolated environment for projects, tasks, team permissions, file storage, and
                  accountability—without sacrificing simplicity.
                </p>

                <div className="hero-cta-row">
                  <button
                    type="button"
                    className="btn btn-primary hero-cta-primary"
                    onClick={() => openAuth("register")}
                  >
                    Get started
                    <ArrowRight size={16} />
                  </button>
                  <a href="#purpose" className="btn btn-secondary hero-cta-secondary">
                    Explore the platform
                  </a>
                </div>
              </div>

              <div className="hero-visual">
                <div className="hero-card-stack" aria-hidden="true">
                  <div className="hero-card-back">
                    <div className="hero-card-back-dots">
                      <span className="circle-outline" />
                      <span className="circle-solid" />
                    </div>
                    <span className="hero-card-back-label">Workspace</span>
                  </div>

                  <div className="hero-card-front">
                    <div className="hero-card-front-top">
                      <span className="hero-card-tenant">
                        <span className="tenant-dot" />
                        Acme Studio
                      </span>
                      <span className="hero-card-role">Owner</span>
                    </div>

                    <div className="hero-card-metrics">
                      <div>
                        <strong className="metric-num">6</strong>
                        <span className="metric-label">Projects</span>
                      </div>
                      <div>
                        <strong className="metric-num">24</strong>
                        <span className="metric-label">Active Tasks</span>
                      </div>
                      <div>
                        <strong className="metric-num">8</strong>
                        <span className="metric-label">Members</span>
                      </div>
                    </div>

                    <div className="hero-card-progress">
                      <div className="hero-card-progress-head">
                        <span>Sprint progress</span>
                        <span>78%</span>
                      </div>
                      <div className="hero-card-progress-track">
                        <div className="hero-card-progress-fill" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Purpose Section */}
          <section id="purpose" className="landing-section">
            <div className="purpose-grid">
              <div className="purpose-copy">
                <h2 className="section-heading">Why TenantFlow exists</h2>
                <p className="section-lead">
                  Most collaborative tools treat multi-company access as an afterthought. When
                  agencies, SaaS operators, or growing enterprises manage multiple teams under one
                  roof, shared workspaces quickly create permission mistakes, scattered files, and
                  compliance blind spots.
                </p>
                <p className="section-body">
                  TenantFlow solves this from the ground up by making the organization the core
                  security boundary. Every project, task board, team invitation, file attachment,
                  webhook, and audit entry belongs exclusively to its workspace—giving leaders full
                  oversight and teams a calm, focused place to deliver work.
                </p>
              </div>

              <div className="purpose-highlights">
                <div className="purpose-card purpose-card-accent">
                  <ShieldCheck size={20} />
                  <h3>Zero Cross-Tenant Leakage</h3>
                  <p>
                    Every request is verified against active organization membership so data from
                    one workspace is never visible to another.
                  </p>
                </div>
                <div className="purpose-card">
                  <CreditCard size={20} />
                  <h3>Built for Real Operations</h3>
                  <p>
                    Combines day-to-day project execution with administrative essentials: team
                    governance, billing plans, and automated integrations.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Core Capabilities */}
          <section id="capabilities" className="landing-section">
            <div className="section-intro">
              <h2 className="section-heading">Everything a multi-tenant team needs</h2>
              <p className="section-lead">
                Six integrated modules designed to work together seamlessly from day one.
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
              <h2 className="section-heading">From sign-up to organized delivery</h2>
              <p className="section-lead">
                A clear four-step workflow that scales cleanly across one team or dozens of client
                organizations.
              </p>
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
                  <h2 className="security-heading">Security and governance by default</h2>
                  <p className="security-lead">
                    Designed to protect sensitive organizational data with strict role boundaries,
                    hardened session management, and transparent audit logging.
                  </p>
                </div>
                <div className="security-pillars">
                  <div className="security-pillar">
                    <Lock size={16} />
                    <span>Encrypted password hashing &amp; protected sessions</span>
                  </div>
                  <div className="security-pillar">
                    <KeyRound size={16} />
                    <span>Automatic session rotation &amp; reuse protection</span>
                  </div>
                  <div className="security-pillar">
                    <CheckCircle2 size={16} />
                    <span>Safe duplicate-request handling &amp; abuse throttling</span>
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
                  Ready to launch your workspace?
                </h2>
                <p className="section-lead" style={{ margin: 0 }}>
                  Create an account to set up your first isolated organization and start managing
                  projects right away.
                </p>
              </div>
              <div className="hero-cta-row">
                <button
                  type="button"
                  className="btn btn-primary hero-cta-primary"
                  onClick={() => openAuth("register")}
                >
                  Create account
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
              Multi-tenant workspace platform for isolated teams, projects, and governance.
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
