import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { api } from "../api";
import type { HealthReady } from "../types";

interface AuthViewProps {
  onAuthenticated: () => Promise<void>;
}

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthReady | null>(null);

  useEffect(() => {
    api.healthReady().then(setHealth).catch(() => setHealth(null));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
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

  return (
    <div className="auth-shell">
      <section className="auth-hero">
        <div className="brand-mark">
          <span className="brand-dot">TF</span>
          <span>TenantFlow</span>
        </div>

        <div className="auth-hero-copy">
          <h1>
            Multi-tenant work,
            <br />
            <em>with architectural</em>
            <br />
            isolation.
          </h1>
          <p>
            A clean workspace for your FastAPI backend—manage isolated organizations, RBAC roles,
            projects, Kanban tasks, S3 file uploads, and signed webhook deliveries.
          </p>

          <div className="auth-pillars">
            <div className="pillar-card">
              <strong>
                <ShieldCheck size={14} style={{ verticalAlign: "text-bottom", marginRight: 5 }} />
                Tenant Isolation
              </strong>
              <span>Explicit organization context &amp; role-based permission matrix.</span>
            </div>
            <div className="pillar-card">
              <strong>
                <Lock size={14} style={{ verticalAlign: "text-bottom", marginRight: 5 }} />
                Idempotent API
              </strong>
              <span>Rotating refresh tokens &amp; automatic Idempotency-Key headers.</span>
            </div>
            <div className="pillar-card">
              <strong>
                <Sparkles size={14} style={{ verticalAlign: "text-bottom", marginRight: 5 }} />
                Durable Events
              </strong>
              <span>Celery-backed webhooks, MinIO presigned storage &amp; audit trail.</span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12.5 }}>
          <span
            className={`badge ${health?.status === "ok" ? "badge-emerald" : "badge-amber"}`}
          >
            <CheckCircle2 size={12} />
            {health?.status === "ok"
              ? "Backend Ready (Postgres + Redis)"
              : "Checking Backend..."}
          </span>
          <span className="mono" style={{ color: "var(--ink-muted)" }}>
            127.0.0.1:8000
          </span>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-tabs">
            <button
              type="button"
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
              className={`auth-tab ${mode === "register" ? "active" : ""}`}
              onClick={() => {
                setMode("register");
                setError(null);
              }}
            >
              Create account
            </button>
          </div>

          {error && <div className="alert alert-error" role="alert">{error}</div>}
          {notice && <div className="alert alert-success" role="status">{notice}</div>}

          <form onSubmit={handleSubmit}>
            {mode === "register" && (
              <label className="field"><span className="field-label">Full name</span><input
                  id="full_name"
                  className="input"
                  placeholder="Alex Rivera"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  minLength={2}
                /></label>
            )}

            <label className="field"><span className="field-label">Work email</span><input
                id="email"
                type="email"
                className="input"
                placeholder="alex@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              /></label>

            <label className="field"><span className="field-label">
                Password{" "}
                {mode === "register" && (
                  <span style={{ color: "var(--ink-muted)", fontWeight: 400 }}>
                    (min 10 chars)
                  </span>
                )}
              </span><input
                id="password"
                type="password"
                className="input"
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === "register" ? 10 : 1}
              /></label>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: "100%", marginTop: 6 }}
              disabled={loading}
            >
              {loading
                ? "Please wait..."
                : mode === "login"
                  ? "Enter workspace"
                  : "Create account & sign in"}
              <ArrowRight size={15} />
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
