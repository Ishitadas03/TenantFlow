import { useEffect, useState } from "react";
import { MailPlus, Shield, Trash2, UserCheck } from "lucide-react";
import { api } from "../api";
import type { Membership, Organization, Role } from "../types";

interface TeamViewProps {
  org: Organization;
  onRefreshOrgs: () => Promise<void>;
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

export function TeamView({ org, onRefreshOrgs }: TeamViewProps) {
  const [members, setMembers] = useState<Membership[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Exclude<Role, "owner">>("member");
  const [acceptToken, setAcceptToken] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canManage = org.role === "owner" || org.role === "admin";

  async function loadMembers() {
    try {
      const data = await api.listMembers(org.id);
      setMembers(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load members");
    }
  }

  useEffect(() => {
    void loadMembers();
  }, [org.id]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const inv = await api.inviteMember(org.id, inviteEmail.trim(), inviteRole);
      setInviteEmail("");
      setMessage(
        `Invitation queued for ${inv.email} (${inv.role}). Check Mailpit at http://127.0.0.1:8025 for the token!`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invite failed");
    }
  }

  async function handleAccept(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await api.acceptInvitation(acceptToken.trim());
      setAcceptToken("");
      setMessage("Invitation accepted! Organization list updated.");
      await onRefreshOrgs();
      await loadMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not accept invitation");
    }
  }

  async function handleRoleChange(membershipId: string, role: Exclude<Role, "owner">) {
    setError(null);
    try {
      await api.updateMemberRole(org.id, membershipId, role);
      await loadMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Role update failed");
    }
  }

  async function handleRemove(membershipId: string) {
    setError(null);
    try {
      await api.removeMember(org.id, membershipId);
      await loadMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Remove member failed");
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Team &amp; RBAC</h1>
          <p className="page-subtitle">
            Manage memberships and review the role permission matrix for <strong>{org.name}</strong>
          </p>
        </div>
        <span className="badge badge-accent mono">Your role: {org.role}</span>
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {message && <div className="alert alert-success" role="status">{message}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "1.3fr 0.9fr", gap: 18, marginBottom: 20 }}>
        <div className="card">
          <h3 style={{ margin: "0 0 14px", fontSize: 15 }}>Members ({members.length})</h3>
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
                <button type="submit" className="btn btn-primary btn-sm" style={{ width: "100%" }}>
                  Send Invitation
                </button>
              </form>
            </div>
          )}

          <div className="card">
            <h3 style={{ margin: "0 0 12px", fontSize: 15, display: "flex", alignItems: "center", gap: 7 }}>
              <UserCheck size={16} />
              Accept Invitation Token
            </h3>
            <form onSubmit={handleAccept}>
              <label className="field"><span className="field-label">Token (from Mailpit)</span><input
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
          RBAC Permission Matrix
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
