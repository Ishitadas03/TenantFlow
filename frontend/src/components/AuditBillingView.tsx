import { useEffect, useState } from "react";
import { CreditCard, History, RefreshCw } from "lucide-react";
import { api } from "../api";
import type { AuditEntry, Organization, Subscription } from "../types";

export function AuditView({ org }: { org: Organization }) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const canRead = org.role === "owner" || org.role === "admin";

  async function load() {
    if (!canRead) return;
    setError(null);
    try {
      const data = await api.listAudit(org.id);
      setEntries(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit log");
    }
  }

  useEffect(() => {
    void load();
  }, [org.id, canRead]);

  if (!canRead) {
    return (
      <div className="card">
        <h2 className="serif-title" style={{ marginTop: 0 }}>
          Audit Log
        </h2>
        <p style={{ color: "var(--ink-muted)" }}>
          Only <strong>owner</strong> and <strong>admin</strong> roles can read the audit log.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Audit Log</h1>
          <p className="page-subtitle">
            Immutable security and domain activity trail for <strong>{org.name}</strong>
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}>
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="card">
        <h3 style={{ margin: "0 0 12px", fontSize: 15, display: "flex", alignItems: "center", gap: 7 }}>
          <History size={16} />
          Events ({entries.length})
        </h3>
        {entries.length === 0 ? (
          <p style={{ color: "var(--ink-muted)", fontSize: 13 }}>No audit entries yet.</p>
        ) : (
          <div className="table-wrap"><table className="table">
            <thead>
              <tr>
                <th>Action</th>
                <th>Entity</th>
                <th>Metadata</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}>
                  <td>
                    <span className="badge badge-cobalt mono">{e.action}</span>
                  </td>
                  <td className="mono" style={{ fontSize: 12 }}>
                    {e.entity_type}
                    {e.entity_id ? `:${e.entity_id.slice(0, 8)}` : ""}
                  </td>
                  <td className="mono" style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                    {JSON.stringify(e.metadata_json)}
                  </td>
                  <td style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    {new Date(e.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
    </div>
  );
}

export function BillingView({ org }: { org: Organization }) {
  const [sub, setSub] = useState<Subscription | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSubscription(org.id)
      .then(setSub)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load billing"));
  }, [org.id]);

  async function handleCheckout(plan: "pro" | "business") {
    setError(null);
    try {
      const res = await api.createCheckout(org.id, plan);
      window.location.href = res.checkout_url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Stripe checkout failed");
    }
  }

  async function handlePortal() {
    setError(null);
    try {
      const res = await api.createPortal(org.id);
      window.location.href = res.portal_url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Stripe portal failed");
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Billing &amp; Subscription</h1>
          <p className="page-subtitle">
            Stripe test-mode subscription state for <strong>{org.name}</strong>
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="card" style={{ maxWidth: 620 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 12, color: "var(--ink-muted)", fontWeight: 600 }}>
              CURRENT PLAN
            </div>
            <div className="serif-title" style={{ fontSize: 34, textTransform: "capitalize" }}>
              {sub?.plan ?? "free"}
            </div>
          </div>
          <span className="badge badge-emerald mono">{sub?.status ?? "active"}</span>
        </div>

        <p style={{ fontSize: 13, color: "var(--ink-muted)", margin: "12px 0 20px" }}>
          Checkout &amp; Billing Portal require Stripe test keys (<code>STRIPE_SECRET_KEY</code>,{" "}
          <code>STRIPE_PRICE_PRO</code>, <code>STRIPE_PRICE_BUSINESS</code>) in <code>.env</code>.
        </p>

        {org.role === "owner" ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleCheckout("pro")}
            >
              <CreditCard size={15} />
              Upgrade to Pro
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void handleCheckout("business")}
            >
              Upgrade to Business
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => void handlePortal()}>
              Manage Billing Portal
            </button>
          </div>
        ) : (
          <span className="badge badge-neutral">Only organization owners can manage billing</span>
        )}
      </div>
    </div>
  );
}
