import { useEffect, useState } from "react";
import { KeyRound, RefreshCw, Trash2, Webhook } from "lucide-react";
import { api } from "../api";
import type { Organization, WebhookDelivery, WebhookEndpoint } from "../types";

const EVENTS = [
  "project.created",
  "project.updated",
  "project.deleted",
  "task.created",
  "task.updated",
  "task.completed",
  "task.deleted",
  "member.invited",
];

export function WebhooksView({ org }: { org: Organization }) {
  const [endpoints, setEndpoints] = useState<WebhookEndpoint[]>([]);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);
  const [url, setUrl] = useState("https://api.yourapp.com/webhooks");
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    "project.created",
    "task.created",
  ]);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canManage = org.role === "owner" || org.role === "admin";

  async function load() {
    if (!canManage) return;
    setError(null);
    try {
      const [ep, del] = await Promise.all([
        api.listWebhooks(org.id),
        api.listDeliveries(org.id),
      ]);
      setEndpoints(ep);
      setDeliveries(del);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load webhooks");
    }
  }

  useEffect(() => {
    void load();
  }, [org.id, canManage]);

  function toggleEvent(ev: string) {
    setSelectedEvents((prev) =>
      prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev],
    );
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreatedSecret(null);
    try {
      const ep = await api.createWebhook(org.id, url.trim(), selectedEvents);
      if (ep.signing_secret) setCreatedSecret(ep.signing_secret);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create webhook");
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await api.deleteWebhook(org.id, id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete webhook");
    }
  }

  async function handleRetry(deliveryId: string) {
    setError(null);
    try {
      await api.retryDelivery(org.id, deliveryId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Retry failed");
    }
  }

  if (!canManage) {
    return (
      <div className="card">
        <h2 className="serif-title" style={{ marginTop: 0 }}>
          Webhooks
        </h2>
        <p style={{ color: "var(--ink-muted)" }}>
          Only <strong>owner</strong> and <strong>admin</strong> roles can manage webhooks.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Webhooks &amp; Deliveries</h1>
          <p className="page-subtitle">
            Send real-time signed notifications to your external apps whenever workspace events occur
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}>
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {createdSecret && (
        <div className="alert alert-success" role="status">
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
            <KeyRound size={15} />
            One-time Webhook Signing Secret (save this now):
          </div>
          <code className="mono" style={{ display: "block", marginTop: 6, wordBreak: "break-all" }}>
            {createdSecret}
          </code>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "0.9fr 1.3fr", gap: 18, marginBottom: 20 }}>
        <div className="card">
          <h3 style={{ margin: "0 0 12px", fontSize: 15, display: "flex", alignItems: "center", gap: 7 }}>
            <Webhook size={16} />
            Register Endpoint
          </h3>
          <form onSubmit={handleCreate}>
            <label className="field"><span className="field-label">Target URL</span><input
                type="url"
                className="input mono"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
              /></label>
            <div className="field" role="group" aria-labelledby="webhook-events-label">
              <span className="field-label" id="webhook-events-label">
                Subscribed Events
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {EVENTS.map((ev) => {
                  const active = selectedEvents.includes(ev);
                  return (
                    <button
                      key={ev}
                      type="button"
                      className={`btn btn-sm ${active ? "btn-primary" : "btn-secondary"}`}
                      onClick={() => toggleEvent(ev)}
                    >
                      {ev}
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              style={{ width: "100%" }}
              disabled={selectedEvents.length === 0}
            >
              Create Webhook Endpoint
            </button>
          </form>
        </div>

        <div className="card">
          <h3 style={{ margin: "0 0 12px", fontSize: 15 }}>
            Active Endpoints ({endpoints.length})
          </h3>
          {endpoints.length === 0 ? (
            <p style={{ color: "var(--ink-muted)", fontSize: 13 }}>No webhook endpoints yet.</p>
          ) : (
            <div className="table-wrap"><table className="table">
              <thead>
                <tr>
                  <th>URL</th>
                  <th>Events</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {endpoints.map((ep) => (
                  <tr key={ep.id}>
                    <td className="mono" style={{ fontSize: 12, wordBreak: "break-all" }}>
                      {ep.url}
                    </td>
                    <td>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                        {ep.events.map((ev) => (
                          <span key={ev} className="badge badge-neutral mono">
                            {ev}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => void handleDelete(ep.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </div>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 12px", fontSize: 15 }}>
          Recent Deliveries ({deliveries.length})
        </h3>
        {deliveries.length === 0 ? (
          <p style={{ color: "var(--ink-muted)", fontSize: 13 }}>
            No webhook deliveries recorded yet. Create a project or task to trigger an event!
          </p>
        ) : (
          <div className="table-wrap"><table className="table">
            <thead>
              <tr>
                <th>Event</th>
                <th>State</th>
                <th>Attempts</th>
                <th>Status</th>
                <th>Last Error</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {deliveries.map((d) => (
                <tr key={d.id}>
                  <td className="mono">{d.event_type}</td>
                  <td>
                    <span
                      className={`badge ${
                        d.state === "delivered"
                          ? "badge-emerald"
                          : d.state === "failed"
                            ? "badge-rose"
                            : "badge-amber"
                      }`}
                    >
                      {d.state}
                    </span>
                  </td>
                  <td className="mono">{d.attempt_count}</td>
                  <td className="mono">{d.response_status ?? "—"}</td>
                  <td style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    {d.last_error ?? "—"}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void handleRetry(d.id)}
                    >
                      Retry
                    </button>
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
