import { listProjects } from "./projectService";
import { listMembers } from "./teamService";
import { listTasks } from "./taskService";

// Loads everything the dashboard and team cards show: active projects, their tasks, and the members.
export async function loadTeamWork(teamId, token) {
  const [allProjects, members] = await Promise.all([listProjects(teamId, token), listMembers(teamId, token)]);
  const projects = allProjects.filter((project) => !project.archivedAt);
  const lists = await Promise.all(projects.map((project) => listTasks(teamId, project.id, token)));
  const tasks = lists.flatMap((list, index) => list.filter((task) => task.projectId === projects[index].id));
  return { projects, members, tasks };
}

const DAY = 86400000;
const startOfDay = (value) => { const date = new Date(value); return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()); };

// Whole calendar days since the task was last changed, in the viewer's time zone.
export function daysSinceUpdate(task, now = new Date()) {
  return Math.max(0, Math.round((startOfDay(now) - startOfDay(task.updatedAt)) / DAY));
}

export function updatedText(days) {
  if (days === 0) return "updated today";
  return days === 1 ? "updated yesterday" : `updated ${days} days ago`;
}

export const percentage = (part, total) => total ? Math.round(part / total * 100) : 0;
export const isOpen = (task) => task.status !== "DONE";
export const boardPath = (teamId, projectId) => `/teams/${teamId}/projects/${projectId}/board`;
export const plural = (count, word) => `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;
