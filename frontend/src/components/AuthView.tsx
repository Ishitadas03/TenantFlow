import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  FolderKanban,
  KeyRound,
  Lock,
  Paperclip,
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

const SHOWCASE_STAGES = [
  {
    id: "kanban",
    step: "01",
    label: "Kanban Delivery",
    title: "Projects & drag-and-drop task flow",
    summary:
      "Organize deliverables per workspace, move tasks across columns, and keep priorities visible.",
  },
  {
    id: "invites",
    step: "02",
    label: "Team & Roles",
    title: "Email invitations & scoped permissions",
    summary:
      "Invite teammates straight to their inbox and enforce Owner, Admin, Member, or Viewer roles.",
  },
  {
    id: "activity",
    step: "03",
    label: "Activity & Webhooks",
    title: "Complete audit trail & live webhooks",
    summary:
      "Every workspace action is logged and delivered to your connected endpoints automatically.",
  },
] as const;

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

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [screen, setScreen] = useState<"landing" | "auth">("landing");
  const [previewTab, setPreviewTab] = useState<"board" | "team" | "activity">("board");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Scroll-driven motion state
  const heroStageRef = useRef<HTMLElement | null>(null);
  const problemSectionRef = useRef<HTMLElement | null>(null);
  const showcaseTrackRef = useRef<HTMLElement | null>(null);

  const [heroProgress, setHeroProgress] = useState(0);
  const [problemProgress, setProblemProgress] = useState(0);
  const [showcaseProgress, setShowcaseProgress] = useState(0);
  const [manualStage, setManualStage] = useState<number | null>(null);

  useEffect(() => {
    if (screen !== "landing") return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const revealEls = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.14, rootMargin: "0px 0px -40px 0px" },
    );

    for (const el of revealEls) {
      if (reducedMotion) {
        el.classList.add("is-revealed");
      } else {
        observer.observe(el);
      }
    }

    if (reducedMotion) {
      return () => observer.disconnect();
    }

    let rafId = 0;
    const updateScroll = () => {
      rafId = 0;
      const vh = window.innerHeight || 800;

      if (heroStageRef.current) {
        const rect = heroStageRef.current.getBoundingClientRect();
        const span = Math.max(rect.height - vh, 1);
        setHeroProgress(clamp01(-rect.top / span));
      }

      if (problemSectionRef.current) {
        const rect = problemSectionRef.current.getBoundingClientRect();
        // 0 when entering bottom, 1 when centered/scrolled into solution
        const p = clamp01((vh - rect.top) / (vh * 0.85));
        setProblemProgress(p);
      }

      if (showcaseTrackRef.current) {
        const rect = showcaseTrackRef.current.getBoundingClientRect();
        const span = Math.max(rect.height - vh, 1);
        setShowcaseProgress(clamp01(-rect.top / span));
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateScroll);
    };

    updateScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [screen]);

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

  const activeStageIndex =
    manualStage !== null
      ? manualStage
      : showcaseProgress < 0.34
        ? 0
        : showcaseProgress < 0.68
          ? 1
          : 2;

  const isDarkPhase = problemProgress > 0.22 && problemProgress < 0.98;

  if (screen === "landing") {
    return (
      <div className={`landing-shell ${isDarkPhase ? "is-dark-phase" : ""}`}>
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
              <a href="#showcase">Product Tour</a>
              <a href="#capabilities">Features</a>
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

        <main id="top">
          {/* 1. Sticky Hero Stage with Scroll Reveal + Subtle Parallax + Sticky Transition */}
          <section
            ref={heroStageRef}
            className="hero-sticky-stage"
            aria-label="Introduction"
          >
            <div className="hero-sticky-pin">
              <div className="landing-main hero-sticky-inner">
                <div className="landing-hero-grid">
                  <div
                    className="hero-body hero-enter"
                    style={{
                      transform: `translate3d(0, ${-heroProgress * 36}px, 0)`,
                      opacity: 1 - heroProgress * 0.55,
                    }}
                  >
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

                  {/* Parallax Product Window */}
                  <div
                    className="hero-visual hero-enter-delayed"
                    style={{
                      transform: `translate3d(0, ${-heroProgress * 64}px, 0) scale(${1 - heroProgress * 0.04})`,
                      opacity: 1 - heroProgress * 0.35,
                    }}
                  >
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
              </div>
            </div>
          </section>

          {/* 2. Problem -> Solution Section with Task Mask Reveal + Background Transition */}
          <section
            id="purpose"
            ref={problemSectionRef}
            className={`problem-solution-band ${isDarkPhase ? "is-dark" : ""}`}
          >
            <div className="landing-main landing-section">
              <div className="section-intro" data-reveal="up">
                <h2 className="section-heading">
                  Shared tools blur boundaries.{" "}
                  <span className="problem-accent-span">TenantFlow draws the line.</span>
                </h2>
                <p className="section-lead">
                  When agencies or growing companies share one workspace, permissions leak and
                  deliverables collide. TenantFlow isolates every organization from the first click.
                </p>
              </div>

              <div className="problem-solution-grid">
                {/* Problem card */}
                <div className="ps-card ps-problem mask-reveal" data-reveal="mask">
                  <span className="ps-kicker">The Problem</span>
                  <h3>Scattered tasks &amp; accidental cross-team access</h3>
                  <div className="ps-mask-list">
                    <div className="ps-mask-row" style={{ transitionDelay: "80ms" }}>
                      <span>Client A files visible in Team B</span>
                      <span className="badge badge-rose">Exposed</span>
                    </div>
                    <div className="ps-mask-row" style={{ transitionDelay: "160ms" }}>
                      <span>Ad-hoc roles &amp; shared spreadsheets</span>
                      <span className="badge badge-rose">Unscoped</span>
                    </div>
                    <div className="ps-mask-row" style={{ transitionDelay: "240ms" }}>
                      <span>No record of who changed what</span>
                      <span className="badge badge-rose">Untracked</span>
                    </div>
                  </div>
                </div>

                {/* Solution card */}
                <div className="ps-card ps-solution mask-reveal" data-reveal="mask">
                  <span className="ps-kicker ps-kicker-yellow">The Solution</span>
                  <h3>Dedicated workspaces with strict isolation</h3>
                  <div className="ps-mask-list">
                    <div className="ps-mask-row ps-mask-row-ok" style={{ transitionDelay: "120ms" }}>
                      <span>Organization-scoped projects &amp; files</span>
                      <span className="badge badge-emerald">Isolated</span>
                    </div>
                    <div className="ps-mask-row ps-mask-row-ok" style={{ transitionDelay: "200ms" }}>
                      <span>Owner, Admin, Member &amp; Viewer roles</span>
                      <span className="badge badge-emerald">Enforced</span>
                    </div>
                    <div className="ps-mask-row ps-mask-row-ok" style={{ transitionDelay: "280ms" }}>
                      <span>Full workspace activity timeline</span>
                      <span className="badge badge-emerald">Recorded</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 3. Pinned Product Showcase Section (Scroll-Driven Dashboard) */}
          <section
            id="showcase"
            ref={showcaseTrackRef}
            className="showcase-scroll-track"
            aria-label="Interactive product tour"
          >
            <div className="showcase-sticky-pin">
              <div className="landing-main showcase-inner">
                <div className="showcase-layout">
                  <div className="showcase-narrative">
                    <h2 className="section-heading">See how every workflow connects.</h2>
                    <p className="section-lead" style={{ marginBottom: 24 }}>
                      Scroll through the workspace stages or select a step below.
                    </p>

                    <div className="showcase-steps">
                      {SHOWCASE_STAGES.map((stage, idx) => {
                        const isActive = activeStageIndex === idx;
                        return (
                          <button
                            key={stage.id}
                            type="button"
                            className={`showcase-step-btn ${isActive ? "is-active" : ""}`}
                            onClick={() => setManualStage(idx)}
                          >
                            <span className="showcase-step-num">{stage.step}</span>
                            <div>
                              <strong>{stage.title}</strong>
                              <span>{stage.summary}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="showcase-dashboard-frame">
                    <div className="showcase-dashboard-top">
                      <div className="preview-org-pill">
                        <span className="preview-org-dot" />
                        <span>Acme Studio · {SHOWCASE_STAGES[activeStageIndex].label}</span>
                      </div>
                      <div className="showcase-progress-track">
                        <div
                          className="showcase-progress-fill"
                          style={{
                            width: `${Math.round(((activeStageIndex + 1) / SHOWCASE_STAGES.length) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>

                    {/* Stage 0: Kanban Board */}
                    {activeStageIndex === 0 && (
                      <div className="showcase-stage-panel stage-fade-in">
                        <div className="showcase-mini-kanban">
                          <div className="mini-col">
                            <span className="mini-col-title">To Do</span>
                            <div className="mini-card">
                              <span className="badge badge-neutral">Low</span>
                              <strong>Finalize onboarding copy</strong>
                            </div>
                          </div>
                          <div className="mini-col is-highlighted">
                            <span className="mini-col-title">In Progress</span>
                            <div className="mini-card">
                              <span className="badge badge-amber">High</span>
                              <strong>Q1 Launch Readiness</strong>
                            </div>
                            <div className="mini-card">
                              <span className="badge badge-cobalt">Medium</span>
                              <strong>Design system tokens</strong>
                            </div>
                          </div>
                          <div className="mini-col">
                            <span className="mini-col-title">Done</span>
                            <div className="mini-card">
                              <span className="badge badge-emerald">Done</span>
                              <strong>Workspace isolation</strong>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Stage 1: Team Invites & Roles */}
                    {activeStageIndex === 1 && (
                      <div className="showcase-stage-panel stage-fade-in">
                        <div className="showcase-invite-bar">
                          <span>teammate@acmestudio.com</span>
                          <span className="badge badge-accent">Admin</span>
                          <span className="showcase-sent-pill">Invitation Sent</span>
                        </div>
                        <div className="preview-task-list">
                          <div className="preview-task-row">
                            <div>
                              <strong>Alex Rivera</strong>
                              <span>Full workspace &amp; billing access</span>
                            </div>
                            <span className="badge badge-accent">Owner</span>
                          </div>
                          <div className="preview-task-row">
                            <div>
                              <strong>Priya Nair</strong>
                              <span>Manage team, projects &amp; webhooks</span>
                            </div>
                            <span className="badge badge-cobalt">Admin</span>
                          </div>
                          <div className="preview-task-row">
                            <div>
                              <strong>Marcus Chen</strong>
                              <span>Create projects, tasks &amp; uploads</span>
                            </div>
                            <span className="badge badge-neutral">Member</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Stage 2: Activity & Webhooks */}
                    {activeStageIndex === 2 && (
                      <div className="showcase-stage-panel stage-fade-in">
                        <div className="preview-task-list">
                          <div className="preview-task-row">
                            <div>
                              <strong>task.completed</strong>
                              <span>Q1 Launch Readiness · Delivered 200 OK</span>
                            </div>
                            <span className="badge badge-emerald">Delivered</span>
                          </div>
                          <div className="preview-task-row">
                            <div>
                              <strong>member.invited</strong>
                              <span>priya@acmestudio.com invited as Admin</span>
                            </div>
                            <span className="badge badge-cobalt">Recorded</span>
                          </div>
                          <div className="preview-task-row">
                            <div>
                              <strong>project.created</strong>
                              <span>Client Onboarding Portal</span>
                            </div>
                            <span className="badge badge-amber">Synced</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="landing-main">
            {/* Core Capabilities */}
            <section id="capabilities" className="landing-section">
              <div className="section-intro" data-reveal="up">
                <h2 className="section-heading">Everything your team needs in one place.</h2>
                <p className="section-lead">
                  Six focused tools working together—no bloat, no steep learning curve.
                </p>
              </div>

              <div className="capabilities-grid">
                {CAPABILITIES.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <article
                      key={item.title}
                      className="capability-card"
                      data-reveal="up"
                      style={{ transitionDelay: `${idx * 55}ms` }}
                    >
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
              <div className="section-intro" data-reveal="up">
                <h2 className="section-heading">Up and running in four steps.</h2>
              </div>

              <div className="workflow-grid">
                {WORKFLOW_STEPS.map((item, idx) => (
                  <div
                    key={item.step}
                    className="workflow-card"
                    data-reveal="up"
                    style={{ transitionDelay: `${idx * 65}ms` }}
                  >
                    <span className="workflow-step">{item.step}</span>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Security & Governance Band */}
            <section id="security" className="landing-section" data-reveal="up">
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
            <section className="landing-section" data-reveal="up">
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
          </div>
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
