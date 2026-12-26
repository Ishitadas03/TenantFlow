import { useState } from "react";
import {
  CheckCircle2,
  Download,
  FolderKanban,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { api } from "../api";
import { useEscape } from "../useEscape";
import type { Organization, Project, Task, TaskPriority, TaskStatus } from "../types";

interface ProjectsTasksViewProps {
  org: Organization;
  projects: Project[];
  tasks: Task[];
  onRefresh: () => Promise<void>;
}

const COLUMNS: { key: TaskStatus; label: string; badge: string }[] = [
  { key: "todo", label: "To Do", badge: "badge-neutral" },
  { key: "in_progress", label: "In Progress", badge: "badge-cobalt" },
  { key: "done", label: "Done", badge: "badge-emerald" },
  { key: "cancelled", label: "Cancelled", badge: "badge-rose" },
];

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  low: "badge-neutral",
  medium: "badge-cobalt",
  high: "badge-amber",
  urgent: "badge-rose",
};

export function ProjectsTasksView({
  org,
  projects,
  tasks,
  onRefresh,
}: ProjectsTasksViewProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<string>("all");
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [projName, setProjName] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskPriority, setTaskPriority] = useState<TaskPriority>("medium");
  const [taskStatus, setTaskStatus] = useState<TaskStatus>("todo");
  const [taskProjectId, setTaskProjectId] = useState<string>("");
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [uploads, setUploads] = useState<{ id: string; filename: string }[]>([]);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  useEscape(showProjectModal, () => setShowProjectModal(false));
  useEscape(showTaskModal, () => setShowTaskModal(false));
  useEscape(editingTask !== null, () => setEditingTask(null));
  useEscape(editingProject !== null, () => setEditingProject(null));

  const canWrite = org.role !== "viewer";
  const canDeleteProject = org.role === "owner" || org.role === "admin";

  const visibleTasks =
    selectedProjectId === "all"
      ? tasks
      : tasks.filter((t) => t.project_id === selectedProjectId);

  const projectMap = new Map(projects.map((p) => [p.id, p]));

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await api.createProject(org.id, projName.trim(), projDesc.trim());
      setProjName("");
      setProjDesc("");
      setShowProjectModal(false);
      setSelectedProjectId(created.id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteProject(projectId: string) {
    setError(null);
    try {
      await api.deleteProject(org.id, projectId);
      if (selectedProjectId === projectId) setSelectedProjectId("all");
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete project");
    }
  }

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    const targetProject =
      taskProjectId || (selectedProjectId !== "all" ? selectedProjectId : projects[0]?.id);
    if (!targetProject) {
      setError("Create a project first before adding tasks.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await api.createTask(org.id, {
        project_id: targetProject,
        title: taskTitle.trim(),
        description: taskDesc.trim() || undefined,
        priority: taskPriority,
      });
      if (taskStatus !== "todo") {
        await api.updateTask(org.id, created.id, { status: taskStatus });
      }
      setTaskTitle("");
      setTaskDesc("");
      setTaskStatus("todo");
      setShowTaskModal(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create task");
    } finally {
      setBusy(false);
    }
  }

  function openCreateTaskForColumn(status: TaskStatus) {
    if (!canWrite) return;
    if (projects.length === 0) {
      setShowProjectModal(true);
      return;
    }
    setTaskProjectId(selectedProjectId !== "all" ? selectedProjectId : (projects[0]?.id ?? ""));
    setTaskStatus(status);
    setShowTaskModal(true);
  }

  async function handleStatusChange(taskId: string, status: TaskStatus) {
    setError(null);
    try {
      await api.updateTask(org.id, taskId, { status });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update task");
    }
  }

  async function handleDeleteTask(taskId: string) {
    setError(null);
    try {
      await api.deleteTask(org.id, taskId);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete task");
    }
  }

  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTask) return;
    setBusy(true);
    setError(null);
    try {
      await api.updateTask(org.id, editingTask.id, {
        title: editingTask.title.trim(),
        description: editingTask.description ?? "",
        priority: editingTask.priority,
        status: editingTask.status,
      });
      setEditingTask(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save task");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProject(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProject) return;
    setBusy(true);
    setError(null);
    try {
      await api.updateProject(org.id, editingProject.id, {
        name: editingProject.name.trim(),
        description: editingProject.description ?? "",
        status: editingProject.status,
      });
      setEditingProject(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save project");
    } finally {
      setBusy(false);
    }
  }

  async function handleDownload(attachmentId: string) {
    setError(null);
    try {
      const res = await api.presignDownload(org.id, attachmentId);
      window.open(res.download_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed");
    }
  }

  async function handleFileUpload(projectId: string, file: File) {
    setError(null);
    setUploadMsg(null);
    try {
      const presigned = await api.presignUpload(org.id, {
        filename: file.name,
        content_type: file.type || "text/plain",
        size_bytes: file.size || 1,
        project_id: projectId,
      });
      const putRes = await fetch(presigned.upload_url, {
        method: "PUT",
        headers: { "Content-Type": file.type || "text/plain" },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error(`MinIO upload failed (${putRes.status})`);
      }
      setUploads((prev) => [{ id: presigned.attachment_id, filename: file.name }, ...prev]);
      setUploadMsg(`Uploaded "${file.name}" to MinIO (${presigned.object_key})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Projects &amp; Tasks</h1>
          <p className="page-subtitle">
            Tenant-scoped workstreams in <strong>{org.name}</strong> ({projects.length} projects,{" "}
            {tasks.length} tasks)
          </p>
        </div>
        {canWrite && (
          <div style={{ display: "flex", gap: 10 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowProjectModal(true)}
            >
              <FolderKanban size={15} />
              New Project
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={projects.length === 0}
              onClick={() => openCreateTaskForColumn("todo")}
            >
              <Plus size={15} />
              New Task
            </button>
          </div>
        )}
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {uploadMsg && (
        <div className="alert alert-success" role="status" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <CheckCircle2 size={15} />
          <span>{uploadMsg}</span>
        </div>
      )}

      {/* Project Filter Strip */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 20 }}>
        <button
          type="button"
          className={`btn btn-sm ${selectedProjectId === "all" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setSelectedProjectId("all")}
        >
          All Projects ({tasks.length})
        </button>
        {projects.map((p) => {
          const count = tasks.filter((t) => t.project_id === p.id).length;
          return (
            <div
              key={p.id}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                background:
                  selectedProjectId === p.id ? "var(--accent-soft)" : "var(--bg-elevated)",
                border: `1px solid ${
                  selectedProjectId === p.id ? "var(--accent)" : "var(--border-strong)"
                }`,
                borderRadius: 8,
                padding: "3px 6px",
              }}
            >
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{
                  color: selectedProjectId === p.id ? "var(--accent-hover)" : "var(--ink)",
                  fontWeight: 600,
                }}
                onClick={() => setSelectedProjectId(p.id)}
              >
                {p.name} ({count})
                {p.status === "archived" && (
                  <span className="badge badge-neutral" style={{ marginLeft: 6 }}>
                    archived
                  </span>
                )}
              </button>
              {canWrite && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  title="Edit or archive project" aria-label="Edit or archive project"
                  onClick={() => setEditingProject(p)}
                  style={{ padding: "2px 4px" }}
                >
                  <Pencil size={13} />
                </button>
              )}
              {canWrite && (
                <label
                  title="Upload file to project (MinIO)" aria-label="Upload file to project (MinIO)"
                  style={{ cursor: "pointer", padding: "2px 4px", color: "var(--ink-muted)" }}
                >
                  <Upload size={13} />
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.txt,.csv"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFileUpload(p.id, f);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
              {canDeleteProject && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  title="Delete project" aria-label="Delete project"
                  onClick={() => void handleDeleteProject(p.id)}
                  style={{ padding: "2px 4px" }}
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {uploads.length > 0 && (
        <div className="card" style={{ marginBottom: 20, padding: 14 }}>
          <strong style={{ fontSize: 13 }}>Uploaded this session</strong>
          <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none" }}>
            {uploads.map((u) => (
              <li
                key={u.id}
                style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, padding: "3px 0" }}
              >
                <Paperclip size={13} />
                <span>{u.filename}</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void handleDownload(u.id)}
                >
                  <Download size={13} />
                  Download
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Kanban Board */}
      <div className="kanban-grid">
        {COLUMNS.map((col) => {
          const colTasks = visibleTasks.filter((t) => t.status === col.key);
          return (
            <div
              key={col.key}
              className={`kanban-col ${dragOverCol === col.key ? "is-drag-over" : ""}`}
              onDragOver={(e) => {
                if (!canWrite) return;
                e.preventDefault();
                if (dragOverCol !== col.key) setDragOverCol(col.key);
              }}
              onDragLeave={() => {
                if (dragOverCol === col.key) setDragOverCol(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverCol(null);
                const id = e.dataTransfer.getData("text/plain") || draggedTaskId;
                setDraggedTaskId(null);
                if (id && canWrite) {
                  const task = tasks.find((t) => t.id === id);
                  if (task && task.status !== col.key) {
                    void handleStatusChange(id, col.key);
                  }
                }
              }}
            >
              <div className="kanban-col-header">
                <span>{col.label}</span>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  {canWrite && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: "2px 6px" }}
                      title={`Add task to ${col.label}`}
                      aria-label={`Add task to ${col.label}`}
                      onClick={() => openCreateTaskForColumn(col.key)}
                    >
                      <Plus size={13} />
                    </button>
                  )}
                  <span className={`badge ${col.badge}`}>{colTasks.length}</span>
                </div>
              </div>
              {colTasks.length === 0 ? (
                canWrite ? (
                  <button
                    type="button"
                    className="kanban-empty-btn"
                    onClick={() => openCreateTaskForColumn(col.key)}
                  >
                    <Plus size={14} />
                    <span>{projects.length === 0 ? "Create a project first" : "Add task"}</span>
                  </button>
                ) : (
                  <div className="kanban-empty-btn is-readonly">No tasks</div>
                )
              ) : (
                colTasks.map((task) => (
                  <div
                    key={task.id}
                    className="task-card"
                    draggable={canWrite}
                    onDragStart={(e) => {
                      setDraggedTaskId(task.id);
                      e.dataTransfer.setData("text/plain", task.id);
                    }}
                    onDragEnd={() => {
                      setDraggedTaskId(null);
                      setDragOverCol(null);
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 6,
                      }}
                    >
                      <span className={`badge ${PRIORITY_BADGE[task.priority]}`}>
                        {task.priority}
                      </span>
                      <span className="mono" style={{ fontSize: 10.5, color: "var(--ink-muted)" }}>
                        {projectMap.get(task.project_id)?.name ?? "Project"}
                      </span>
                    </div>
                    <h4 className="task-title">{task.title}</h4>
                    {task.description && <p className="task-desc">{task.description}</p>}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 6,
                        marginTop: 8,
                        paddingTop: 8,
                        borderTop: "1px solid var(--border)",
                      }}
                    >
                      {canWrite ? (
                        <select
                          className="select"
                          style={{ padding: "4px 6px", fontSize: 11.5 }}
                          value={task.status}
                          onChange={(e) =>
                            void handleStatusChange(task.id, e.target.value as TaskStatus)
                          }
                        >
                          <option value="todo">To Do</option>
                          <option value="in_progress">In Progress</option>
                          <option value="done">Done</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      ) : (
                        <span className="badge badge-neutral">{task.status}</span>
                      )}
                      {canWrite && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Edit task" aria-label="Edit task"
                          onClick={() => setEditingTask(task)}
                        >
                          <Pencil size={13} />
                        </button>
                      )}
                      {canWrite && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Delete task" aria-label="Delete task"
                          onClick={() => void handleDeleteTask(task.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          );
        })}
      </div>

      {projects.length === 0 && (
        <div className="card" style={{ marginTop: 20, textAlign: "center", padding: 36 }}>
          <Paperclip size={24} style={{ color: "var(--ink-muted)", marginBottom: 8 }} />
          <h3 style={{ margin: "0 0 6px" }}>No projects in {org.name} yet</h3>
          <p style={{ margin: "0 0 16px", color: "var(--ink-muted)", fontSize: 13.5 }}>
            Create your first project to organize tasks and upload attachments.
          </p>
          {canWrite && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowProjectModal(true)}
            >
              <Plus size={15} />
              Create First Project
            </button>
          )}
        </div>
      )}

      {/* New Project Modal */}
      {showProjectModal && (
        <div className="modal-backdrop" onClick={() => setShowProjectModal(false)}>
          <div className="modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2 className="serif-title" style={{ margin: "0 0 16px", fontSize: 28 }}>
              New Project
            </h2>
            <form onSubmit={handleCreateProject}>
              <label className="field"><span className="field-label">Project name</span><input
                  className="input"
                  placeholder="Core Platform v2"
                  value={projName}
                  onChange={(e) => setProjName(e.target.value)}
                  required
                  minLength={2}
                /></label>
              <label className="field"><span className="field-label">Description</span><textarea
                  className="textarea"
                  rows={3}
                  placeholder="Optional scope or milestone notes"
                  value={projDesc}
                  onChange={(e) => setProjDesc(e.target.value)}
                /></label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowProjectModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? "Creating..." : "Create Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Task Modal */}
      {showTaskModal && (
        <div className="modal-backdrop" onClick={() => setShowTaskModal(false)}>
          <div className="modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2 className="serif-title" style={{ margin: "0 0 16px", fontSize: 28 }}>
              New Task
            </h2>
            <form onSubmit={handleCreateTask}>
              <label className="field"><span className="field-label">Project</span><select
                  className="select"
                  value={taskProjectId}
                  onChange={(e) => setTaskProjectId(e.target.value)}
                  required
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select></label>
              <label className="field"><span className="field-label">Task title</span><input
                  className="input"
                  placeholder="Configure webhook signing"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  required
                /></label>
              <label className="field"><span className="field-label">Status</span><select
                  className="select"
                  value={taskStatus}
                  onChange={(e) => setTaskStatus(e.target.value as TaskStatus)}
                >
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="done">Done</option>
                  <option value="cancelled">Cancelled</option>
                </select></label>
              <label className="field"><span className="field-label">Priority</span><select
                  className="select"
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select></label>
              <label className="field"><span className="field-label">Description</span><textarea
                  className="textarea"
                  rows={3}
                  placeholder="Details or acceptance criteria"
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                /></label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowTaskModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? "Creating..." : "Create Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Task Modal */}
      {editingTask && (
        <div className="modal-backdrop" onClick={() => setEditingTask(null)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Edit task"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="serif-title" style={{ margin: "0 0 16px", fontSize: 28 }}>
              Edit Task
            </h2>
            <form onSubmit={handleSaveTask}>
              <label className="field">
                <span className="field-label">Title</span>
                <input
                  className="input"
                  value={editingTask.title}
                  onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
                  required
                  maxLength={200}
                />
              </label>
              <label className="field">
                <span className="field-label">Status</span>
                <select
                  className="select"
                  value={editingTask.status}
                  onChange={(e) =>
                    setEditingTask({ ...editingTask, status: e.target.value as TaskStatus })
                  }
                >
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="done">Done</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </label>
              <label className="field">
                <span className="field-label">Priority</span>
                <select
                  className="select"
                  value={editingTask.priority}
                  onChange={(e) =>
                    setEditingTask({ ...editingTask, priority: e.target.value as TaskPriority })
                  }
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>
              <label className="field">
                <span className="field-label">Description</span>
                <textarea
                  className="textarea"
                  rows={3}
                  value={editingTask.description ?? ""}
                  onChange={(e) => setEditingTask({ ...editingTask, description: e.target.value })}
                />
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditingTask(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? "Saving..." : "Save Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Project Modal */}
      {editingProject && (
        <div className="modal-backdrop" onClick={() => setEditingProject(null)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Edit project"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="serif-title" style={{ margin: "0 0 16px", fontSize: 28 }}>
              Edit Project
            </h2>
            <form onSubmit={handleSaveProject}>
              <label className="field">
                <span className="field-label">Name</span>
                <input
                  className="input"
                  value={editingProject.name}
                  onChange={(e) => setEditingProject({ ...editingProject, name: e.target.value })}
                  required
                  minLength={2}
                  maxLength={160}
                />
              </label>
              <label className="field">
                <span className="field-label">Status</span>
                <select
                  className="select"
                  value={editingProject.status}
                  onChange={(e) =>
                    setEditingProject({
                      ...editingProject,
                      status: e.target.value as Project["status"],
                    })
                  }
                >
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </select>
              </label>
              <label className="field">
                <span className="field-label">Description</span>
                <textarea
                  className="textarea"
                  rows={3}
                  value={editingProject.description ?? ""}
                  onChange={(e) =>
                    setEditingProject({ ...editingProject, description: e.target.value })
                  }
                />
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingProject(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? "Saving..." : "Save Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
