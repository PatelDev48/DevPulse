import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { listTasks, updateTask, updateTaskStatus } from "../services/taskService";
import { loadTeamWork } from "../services/workService";

const accessChanged = "This project or your access changed. Refresh to see the latest.";

// Loads one team's work and saves task changes, showing them immediately and undoing them if saving fails.
export function useTeamWork(teamId) {
  const { token, logout } = useAuth();
  const [work, setWork] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const saving = useRef(new Set());
  const expireSession = useEffectEvent(() => logout());

  useEffect(() => {
    let active = true;
    loadTeamWork(teamId, token).then((result) => { if (active) setWork(result); }).catch((failure) => {
      if (!active) return;
      if (failure.status === 401) expireSession();
      else {
        setWork(null);
        setLoadError(failure.status === 403 ? "You no longer have access to this team." : failure.message || "Unable to load this team's work.");
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [teamId, token, attempt]);

  const reload = () => { setLoadError(""); setSaveError(""); setLoading(true); setAttempt((value) => value + 1); };

  const replaceTask = (task) => setWork((current) => current && ({
    ...current, tasks: current.tasks.map((item) => item.id === task.id ? { ...item, ...task } : item),
  }));

  const save = async (task, change, request) => {
    if (saving.current.has(task.id)) return false;
    saving.current.add(task.id);
    setSaveError("");
    replaceTask({ ...task, ...change, updatedAt: new Date().toISOString() });
    try {
      replaceTask(await request());
      return true;
    } catch (failure) {
      replaceTask(task);
      if (failure.status === 401) logout();
      else setSaveError([403, 404, 409].includes(failure.status) ? accessChanged : failure.message || "Unable to save the task.");
      return false;
    } finally {
      saving.current.delete(task.id);
    }
  };

  const moveTask = (task, status) => save(task, { status }, () => updateTaskStatus(teamId, task.projectId, task.id, status, token));

  // The API replaces the whole task, so start from its latest saved version to keep a teammate's recent edits.
  const assignTask = (task, assigneeId) => save(task, { assigneeId }, async () => {
    const latest = (await listTasks(teamId, task.projectId, token)).find((item) => item.id === task.id);
    if (!latest) throw Object.assign(new Error(accessChanged), { status: 404 });
    const { title, description, status, priority } = latest;
    return updateTask(teamId, task.projectId, task.id, { title, description, status, priority, assigneeId }, token);
  });

  return { work, loading, loadError, saveError, reload, moveTask, assignTask };
}
