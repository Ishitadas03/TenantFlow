import { useEffect, useState } from "react";
import { Check, Copy, MailPlus, Shield, Trash2, UserCheck } from "lucide-react";
import { api } from "../api";
import type { Invitation, Membership, Organization, Role } from "../types";

interface TeamViewProps {
  org: Organization;
  onRefreshOrgs: () => Promise<void>;
  initialInviteToken?: string;
  onInviteAccepted?: () => void;
}

const RBAC_MATRIX: { capability: string; owner: boolean; admin: boolean; member: boolean; viewer: boolean }[] = [
  { capability: "Read projects & tasks", owner: true, admin: true, member: true, viewer: true },
  { capability: "Create / update projects & tasks", owner: true, admin: true, member: true, viewer: false },
  { capability: "Delete projects", owner: true, admin: true, member: false, viewer: false },
  { capability: "Manage members & invitations", owner: true, admin: true, member: false, viewer: false },
  { capability: "Manage webhooks", owner: true, admin: true, member: false, viewer: false },
  { capability: "Read audit log", owner: true, admin: true, member: false, viewer: false },
  { capability: "Manage billing & organization", owner: true, admin: false, member: false, viewer: false },
];

export function TeamView({ org, onRefreshOrgs, initialInviteToken = "", onInviteAccepted }: TeamViewProps) {
  const [members, setMembers] = useState<Membership[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Exclude<Role, "owner">>("member");
  const [acceptToken, setAcceptToken] = useState(initialInviteToken);
  const [lastCreated, setLastCreated] = useState<Invitation | null>(null);
  const [copiedKey, setCopiedKey] = useState<"link" | "token" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canManage = org.role === "owner" || org.role === "admin";

  useEffect(() => {
    if (initialInviteToken) setAcceptToken(initialInviteToken);
  }, [initialInviteToken]);

  async function loadTeam() {
    if (!canManage) {
      setMembers([]);
      setInvitations([]);
      return;
    }
    try {
      const [memberRows, inviteRows] = await Promise.all([
        api.listMembers(org.id),
        api.listInvitations(org.id),
      ]);
      setMembers(memberRows);
      setInvitations(inviteRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load team data");
    }
  }

  useEffect(() => {
    void loadTeam();
  }, [org.id, canManage]);

  async function handleCopy(value: string, key: "link" | "token") {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setError("Could not copy automatically — please select and copy the text manually.");
    }
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLastCreated(null);
    setBusy(true);
    try {
      const inv = await api.inviteMember(org.id, inviteEmail.trim(), inviteRole);
      setInviteEmail("");
      setLastCreated(inv);
      const statusText =
        inv.delivery_mode === "email_sent"
          ? `Invitation email sent to ${inv.email} (${inv.role}).`
          : inv.delivery_mode === "email_queued"
            ? `Invitation queued for ${inv.email} (${inv.role}). You can also share the invite link below.`
            : `Invitation created for ${inv.email} (${inv.role}). Share the invite link or token below so they can join.`;
      setMessage(statusText);
      await loadTeam();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invite failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeInvitation(invitationId: string) {
    setError(null);
    setMessage(null);
    try {
      await api.revokeInvitation(org.id, invitationId);
      setMessage("Invitation revoked.");
      await loadTeam();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke invitation");
    }
  }

  async function handleAccept(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await api.acceptInvitation(acceptToken.trim());
      setAcceptToken("");
      onInviteAccepted?.();
      setMessage("Invitation accepted! Organization list updated.");
      await onRefreshOrgs();
      await loadTeam();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not accept invitation");
    }
  }

  async function handleRoleChange(membershipId: string, role: Exclude<Role, "owner">) {
    setError(null);
    try {
      await api.updateMemberRole(org.id, membershipId, role);
      await loadTeam();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Role update failed");
    }
  }

  async function handleRemove(membershipId: string) {
    setError(null);
    try {
      await api.removeMember(org.id, membershipId);
      await loadTeam();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Remove member failed");
    }
  }

  const inviteLink = lastCreated?.invite_token
    ? `${window.location.origin}/?invite=${encodeURIComponent(lastCreated.invite_token)}`
    : null;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Team &amp; Roles</h1>
          <p className="page-subtitle">
            Invite teammates, manage member roles, and review workspace permissions for <strong>{org.name}</strong>
          </p>
        </div>
        <span className="badge badge-accent mono">Your role: {org.role}</span>
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {message && <div className="alert alert-success" role="status">{message}</div>}

      {lastCreated?.invite_token && inviteLink && (
        <div className="card" style={{ marginBottom: 20, border: "1.5px solid var(--black)" }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10 }}>
            Share invitation with {lastCreated.email}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
            <input className="input mono" value={inviteLink} readOnly aria-label="Invitation link" />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ flexShrink: 0 }}
              onClick={() => void handleCopy(inviteLink, "link")}
            >
              {copiedKey === "link" ? <Check size={14} /> : <Copy size={14} />}
              {copiedKey === "link" ? "Copied" : "Copy link"}
            </button>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              className="input mono"
              value={lastCreated.invite_token}
              readOnly
              aria-label="Invitation token"
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ flexShrink: 0 }}
              onClick={() => void handleCopy(lastCreated.invite_token!, "token")}
            >
              {copiedKey === "token" ? <Check size={14} /> : <Copy size={14} />}
              {copiedKey === "token" ? "Copied" : "Copy token"}
            </button>
          </div>
          <p style={{ margin: "10px 0 0", fontSize: 12, color: "var(--ink-muted)" }}>
            This token is shown once when created. Have <strong>{lastCreated.email}</strong> sign in
            or register with that email address and open the link above (or paste the token).
          </p>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1.3fr 0.9fr", gap: 18, marginBottom: 20 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="card">
            <h3 style={{ margin: "0 0 14px", fontSize: 15 }}>Members ({members.length})</h3>
            {!canManage ? (
              <p style={{ color: "var(--ink-muted)", fontSize: 13, margin: 0 }}>
                Only <strong>owner</strong> and <strong>admin</strong> roles can view and manage the
                member directory.
              </p>
            ) : (
              <div className="table-wrap"><table className="table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Role</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{m.full_name}</div>
                        <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>{m.email}</div>
                      </td>
                      <td>
                        {canManage && m.role !== "owner" ? (
                          <select
                            className="select"
                            style={{ width: 120, padding: "4px 8px", fontSize: 12 }}
                            value={m.role}
                            onChange={(e) =>
                              void handleRoleChange(m.id, e.target.value as Exclude<Role, "owner">)
                            }
                          >
                            <option value="admin">admin</option>
                            <option value="member">member</option>
                            <option value="viewer">viewer</option>
                          </select>
                        ) : (
                          <span className="badge badge-neutral mono">{m.role}</span>
                        )}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        {canManage && m.role !== "owner" && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => void handleRemove(m.id)}
                            title="Remove member" aria-label="Remove member"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </div>

          {canManage && (
            <div className="card">
              <h3 style={{ margin: "0 0 14px", fontSize: 15 }}>
                Invitations ({invitations.length})
              </h3>
              {invitations.length === 0 ? (
                <p style={{ color: "var(--ink-muted)", fontSize: 13, margin: 0 }}>
                  No invitations sent yet.
                </p>
              ) : (
                <div className="table-wrap"><table className="table">
                  <thead>
                    <tr>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {invitations.map((inv) => (
                      <tr key={inv.id}>
                        <td style={{ fontSize: 13 }}>{inv.email}</td>
                        <td>
                          <span className="badge badge-neutral mono">{inv.role}</span>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              inv.status === "accepted"
                                ? "badge-emerald"
                                : inv.status === "pending"
                                  ? "badge-amber"
                                  : "badge-neutral"
                            }`}
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          {inv.status === "pending" && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => void handleRevokeInvitation(inv.id)}
                              title="Revoke invitation" aria-label="Revoke invitation"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              )}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {canManage && (
            <div className="card">
              <h3 style={{ margin: "0 0 12px", fontSize: 15, display: "flex", alignItems: "center", gap: 7 }}>
                <MailPlus size={16} />
                Invite Member
              </h3>
              <form onSubmit={handleInvite}>
                <label className="field"><span className="field-label">Email</span><input
                    type="email"
                    className="input"
                    placeholder="teammate@example.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    required
                  /></label>
                <label className="field"><span className="field-label">Role</span><select
                    className="select"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as Exclude<Role, "owner">)}
                  >
                    <option value="admin">admin</option>
                    <option value="member">member</option>
                    <option value="viewer">viewer</option>
                  </select></label>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  style={{ width: "100%" }}
                  disabled={busy}
                >
                  {busy ? "Sending..." : "Send Invitation"}
                </button>
              </form>
            </div>
          )}

          <div className="card">
            <h3 style={{ margin: "0 0 12px", fontSize: 15, display: "flex", alignItems: "center", gap: 7 }}>
              <UserCheck size={16} />
              Accept Invitation
            </h3>
            <form onSubmit={handleAccept}>
              <label className="field"><span className="field-label">Invitation token</span><input
                  className="input mono"
                  placeholder="Paste invitation token..."
                  value={acceptToken}
                  onChange={(e) => setAcceptToken(e.target.value)}
                  required
                  minLength={32}
                /></label>
              <button type="submit" className="btn btn-secondary btn-sm" style={{ width: "100%" }}>
                Accept &amp; Join
              </button>
            </form>
          </div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 12px", fontSize: 15, display: "flex", alignItems: "center", gap: 7 }}>
          <Shield size={16} />
          Role Permissions
        </h3>
        <div className="table-wrap"><table className="table">
          <thead>
            <tr>
              <th>Permission</th>
              <th>Owner</th>
              <th>Admin</th>
              <th>Member</th>
              <th>Viewer</th>
            </tr>
          </thead>
          <tbody>
            {RBAC_MATRIX.map((row) => (
              <tr key={row.capability}>
                <td>{row.capability}</td>
                <td>{row.owner ? "✓" : "—"}</td>
                <td>{row.admin ? "✓" : "—"}</td>
                <td>{row.member ? "✓" : "—"}</td>
                <td>{row.viewer ? "✓" : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  );
}
