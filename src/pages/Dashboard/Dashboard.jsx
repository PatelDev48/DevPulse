import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import Button from "../../components/Button/Button";
import { ProgressRing, StageBar, StageLegend } from "../../components/Charts/Charts";
import { useAuth } from "../../context/AuthContext";
import { useTeamWork } from "../../hooks/useTeamWork";
import { listTeams } from "../../services/teamService";
import { taskStatuses } from "../../services/taskService";
import { boardPath, daysSinceUpdate, isOpen, percentage, plural, updatedText } from "../../services/workService";
import "./Dashboard.css";

const COLUMN_LIMIT = 6;
const SIGNAL_LIMIT = 3;
const stageName = Object.fromEntries(taskStatuses);
const order = taskStatuses.map(([status]) => status);
const nextStage = (status) => order[order.indexOf(status) + 1];
const stepLabel = { TODO: "Start work", IN_PROGRESS: "Send to review", IN_REVIEW: "Mark done" };
const priorityRank = { HIGH: 0, MEDIUM: 1, LOW: 2 };
const ages = [["Today", 0, 0], ["1–2 days", 1, 2], ["3–6 days", 3, 6], ["7+ days", 7, Infinity]];

export default function Dashboard() {
  const { token, logout, user } = useAuth();
  const [teams, setTeams] = useState([]);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const expireSession = useEffectEvent(() => logout());
  useEffect(() => {
    let active = true;
    listTeams(token).then((result) => {
      if (active) { setTeams(result); setSelected(result[0]?.id || ""); }
    }).catch((failure) => {
      if (!active) return;
      if (failure.status === 401) expireSession();
      else setError(failure.message || "Unable to load teams.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token, attempt]);

  const firstName = user?.name?.split(" ")[0];
  if (loading) return <p role="status">Loading your workspace...</p>;
  if (error) return <Feedback message={error} onRetry={() => { setError(""); setLoading(true); setAttempt((value) => value + 1); }} />;
  if (teams.length === 0) return <Empty title="Start with a team." text="Create one, invite your teammates, then add a project." to="/team" action="Create a team" />;
  return <TeamDashboard key={selected} teamId={selected} teams={teams} onTeamChange={setSelected} firstName={firstName} />;
}

function Feedback({ message, onRetry }) {
  return <section className="dash-feedback"><h1 className="page-title">Dashboard</h1><p role="alert">{message}</p><Button onClick={onRetry}>Try again</Button></section>;
}

function Empty({ title, text, to, action }) {
  return <section className="dash-feedback"><h1 className="page-title">{title}</h1><p>{text}</p><Button to={to}>{action}</Button></section>;
}

function TeamDashboard({ teamId, teams, onTeamChange, firstName }) {
  const { user } = useAuth();
  const { work, loading, loadError, saveError, reload, moveTask, assignTask } = useTeamWork(teamId);
  const [scope, setScope] = useState("team");
  const [projectId, setProjectId] = useState("");
  const [focus, setFocus] = useState("");
  const [lastMove, setLastMove] = useState(null);

  const filters = <div className="dash-filters">
    <select aria-label="Team" value={teamId} onChange={(event) => onTeamChange(event.target.value)}>
      {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select>
    <select aria-label="Project" value={projectId} disabled={!work} onChange={(event) => setProjectId(event.target.value)}>
      <option value="">All active projects</option>{work?.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select>
    <button type="button" className="dash-refresh" title="Refresh dashboard" aria-label="Refresh dashboard" disabled={loading} onClick={() => { setLastMove(null); reload(); }}><RefreshCw size={19} /></button>
  </div>;

  if (!work) return <section className="dash-page">
    <p className="dash-welcome">Welcome back{firstName ? `, ${firstName}` : ""}.</p>{filters}
    {loadError ? <div className="dash-feedback"><p role="alert">{loadError}</p><Button onClick={reload}>Try again</Button></div> : <p role="status">Loading dashboard...</p>}
  </section>;

  const names = Object.fromEntries(work.members.map((member) => [member.userId, member.name.split(" ")[0]]));
  const projectNames = Object.fromEntries(work.projects.map((project) => [project.id, project.name]));
  const inProject = work.tasks.filter((task) => !projectId || task.projectId === projectId);
  const tasks = inProject.filter((task) => scope === "team" || task.assigneeId === user.id)
    .map((task) => ({ ...task, days: daysSinceUpdate(task), owner: task.assigneeId ? names[task.assigneeId] || "Former member" : "Unassigned" }));
  const open = tasks.filter(isOpen).sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || b.days - a.days);
  const done = tasks.length - open.length;

  const change = async (task, status) => {
    const original = work.tasks.find((item) => item.id === task.id);
    if (!original || original.status === status) return;
    if (await moveTask(original, status)) setLastMove({ id: task.id, title: task.title, from: original.status, to: status });
  };
  const undo = async () => {
    const task = work.tasks.find((item) => item.id === lastMove.id);
    if (task && await moveTask(task, lastMove.from)) setLastMove(null);
  };

  return <section className="dash-page">
    <header className="dash-heading">
      <div><p className="dash-welcome">Welcome back{firstName ? `, ${firstName}` : ""}.</p>
        <h1 className="page-title"><span>{open.length ? `${plural(open.length, "open task")}.` : "No open tasks."}</span><span>{done.toLocaleString()} of {tasks.length.toLocaleString()} done.</span></h1></div>
      <ProgressRing done={done} total={tasks.length} />
    </header>
    <div className="dash-toolbar">
      <div className="dash-tabs" role="group" aria-label="Whose work to show">
        <button type="button" aria-pressed={scope === "personal"} onClick={() => setScope("personal")}>My work</button>
        <button type="button" aria-pressed={scope === "team"} onClick={() => setScope("team")}>Team overview</button>
      </div>{filters}
    </div>
    {saveError && <p className="dash-error" role="alert">{saveError}</p>}
    {work.projects.length === 0 ? <div className="dash-panel dash-start"><h2 className="panel-title">This team has no active projects yet.</h2><Button to={`/teams/${teamId}/projects`}>Go to projects</Button></div> : <>
      <div className="dash-stages">{taskStatuses.map(([status, label]) => {
        const count = tasks.filter((task) => task.status === status).length;
        const share = `${percentage(count, tasks.length)}%`;
        return <button type="button" key={status} className="dash-stage" aria-pressed={focus === status} title={focus === status ? "Show every stage" : `Highlight ${label} on the board`}
          onClick={() => setFocus(focus === status ? "" : status)}>
          <span className="dash-stage-name">{label}</span>
          <span className="dash-stage-count"><strong>{count.toLocaleString()}</strong><span>{share}</span></span>
          <span className="dash-stage-track" aria-hidden="true"><span className={`stage-color--${status}`} style={{ width: share }} /></span>
        </button>;
      })}</div>
      <Signals open={open} scope={scope} teamId={teamId} onMove={change} onTake={(task) => assignTask(work.tasks.find((item) => item.id === task.id), user.id)} />
      <WorkBoard key={`${scope}/${projectId}`} tasks={tasks} open={open} scope={scope} focus={focus} teamId={teamId} projectNames={projectNames} lastMove={lastMove} onMove={change} onUndo={undo} />
      <div className="dash-details">
        <LastUpdates open={open} />
        <section className="dash-panel"><h2 className="panel-title">Project progress</h2>
          <ul className="dash-projects">{work.projects.filter((project) => !projectId || project.id === projectId).map((project) => {
            const list = work.tasks.filter((task) => task.projectId === project.id);
            return <li key={project.id}><div><Link to={boardPath(teamId, project.id)}>{project.name}</Link><span>{list.filter((task) => !isOpen(task)).length} of {list.length} done</span></div><StageBar tasks={list} /></li>;
          })}</ul>
          <div className="dash-panel-foot"><StageLegend /><Link to={`/teams/${teamId}/projects`}>Manage projects</Link></div>
        </section>
      </div>
    </>}
  </section>;
}

function Signals({ open, scope, teamId, onMove, onTake }) {
  const [picked, setPicked] = useState("");
  const team = scope === "team";
  const signals = [
    { key: "quiet", name: "No updates in 7+ days", none: "No open tasks have gone unchanged for 7 days.", tasks: open.filter((task) => task.days >= 7).sort((a, b) => b.days - a.days) },
    { key: "high", name: "High priority", none: "No high-priority tasks are open.", tasks: open.filter((task) => task.priority === "HIGH") },
    { key: "review", name: team ? "Waiting in review" : "Your tasks in review", none: "No tasks are waiting in review.", tasks: open.filter((task) => task.status === "IN_REVIEW") },
    ...(team ? [{ key: "unassigned", name: "Unassigned", none: "Every open task has an owner.", tasks: open.filter((task) => !task.assigneeId) }] : []),
  ];
  if (!signals.some((signal) => signal.tasks.length)) return <section className="dash-signals"><h2>Nothing needs you right now.</h2></section>;
  const current = signals.find((signal) => signal.key === picked) || signals.find((signal) => signal.tasks.length);
  const action = (task) => current.key === "unassigned" ? ["Assign to me", () => onTake(task)] : [stepLabel[task.status], () => onMove(task, nextStage(task.status))];
  const about = (task) => `${task.owner}, ${stageName[task.status]}, ${updatedText(task.days)}`;
  const only = current.tasks.length === 1 ? current.tasks[0] : null;
  return <section className="dash-signals" aria-labelledby="dash-signals-heading">
    <h2 id="dash-signals-heading">See what needs your attention.</h2>
    <div className="dash-signals-body">
      <div className="dash-signal-list">{signals.map((signal) => <button type="button" key={signal.key} aria-pressed={signal === current}
        className={signal.key === "quiet" && signal.tasks.length ? "is-warning" : undefined} onClick={() => setPicked(signal.key)}><strong>{signal.tasks.length}</strong><span>{signal.name}</span></button>)}</div>
      <div className="dash-signal-detail" aria-live="polite">
        {only ? <div className="dash-signal-one"><h3><Link to={boardPath(teamId, only.projectId)}>{only.title}</Link></h3><p>{about(only)}</p><Button onClick={action(only)[1]}>{action(only)[0]}</Button></div>
          : current.tasks.length === 0 ? <p>{current.none}</p> : <>
            <ul>{current.tasks.slice(0, SIGNAL_LIMIT).map((task) => <li key={task.id}><div><Link to={boardPath(teamId, task.projectId)}>{task.title}</Link><span>{about(task)}</span></div>
              <Button variant="secondary" aria-label={`${action(task)[0]}: ${task.title}`} onClick={action(task)[1]}>{action(task)[0]}</Button></li>)}</ul>
            {current.tasks.length > SIGNAL_LIMIT && <p>And {current.tasks.length - SIGNAL_LIMIT} more on the board below.</p>}
          </>}
      </div>
    </div>
  </section>;
}

function WorkBoard({ tasks, open, scope, focus, teamId, projectNames, lastMove, onMove, onUndo }) {
  const [expanded, setExpanded] = useState([]);
  const [over, setOver] = useState("");
  const held = useRef(null);
  const done = tasks.filter((task) => task.status === "DONE").sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return <section className="dash-board" aria-label="Task board">
    <div className="dash-board-message"><p aria-live="polite">{lastMove ? `“${lastMove.title}” moved to ${stageName[lastMove.to]}.` : tasks.length ? "Click a task to move it forward." : "No tasks here yet. Open a project to add one."}</p>
      {lastMove && <button type="button" className="text-button" onClick={onUndo}>Undo</button>}</div>
    <div className="dash-columns">{taskStatuses.map(([status, label]) => {
      const list = status === "DONE" ? done : open.filter((task) => task.status === status);
      const visible = expanded.includes(status) ? list : list.slice(0, COLUMN_LIMIT);
      return <section key={status} aria-label={label} className={`${focus && focus !== status ? "is-faded" : ""}${over === status ? " is-over" : ""}`}
        onDragOver={(event) => { if (held.current) { event.preventDefault(); setOver(status); } }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOver(""); }}
        onDrop={(event) => { event.preventDefault(); setOver(""); if (held.current) onMove(held.current, status); held.current = null; }}>
        <h2><i aria-hidden="true" className={`stage-color--${status}`} />{label}</h2>
        <ul>{visible.map((task) => {
          const high = task.priority === "HIGH" && status !== "DONE";
          const note = [scope === "team" ? task.owner : "", high ? "High priority" : ""].filter(Boolean).join(", ");
          return <li key={task.id} className={`dash-task${lastMove?.id === task.id ? " has-landed" : ""}`} draggable
            onDragStart={(event) => { held.current = task; event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", task.id); }}
            onDragEnd={() => { held.current = null; setOver(""); }}>
            {status === "DONE" ? <Link className="dash-task-main" to={boardPath(teamId, task.projectId)}>{task.title}</Link>
              : <button type="button" className="dash-task-main" aria-label={`Move “${task.title}” to ${stageName[nextStage(status)]}`} title={`Move to ${stageName[nextStage(status)]}`} onClick={() => onMove(task, nextStage(status))}>{task.title}</button>}
            {note && <span className={high ? "is-high" : undefined}>{note}</span>}
            <Link className="dash-task-project" draggable={false} to={boardPath(teamId, task.projectId)}>{projectNames[task.projectId]}</Link>
          </li>;
        })}</ul>
        {list.length > visible.length && <button type="button" className="text-button" onClick={() => setExpanded([...expanded, status])}>Show {list.length - visible.length} more</button>}
      </section>;
    })}</div>
  </section>;
}

function LastUpdates({ open }) {
  const [picked, setPicked] = useState(null);
  const groups = ages.map(([label, from, to]) => ({ label, tasks: open.filter((task) => task.days >= from && task.days <= to).sort((a, b) => b.days - a.days) }));
  const top = Math.max(1, ...groups.map((group) => group.tasks.length));
  const oldest = groups.reduce((found, group, index) => group.tasks.length ? index : found, 0);
  const current = picked ?? oldest;
  const titles = groups[current].tasks.map((task) => task.title);
  return <section className="dash-panel"><h2 className="panel-title">Last update on open tasks</h2>
    <div className="dash-ages">{groups.map((group, index) => <button type="button" key={group.label} aria-pressed={index === current} aria-label={`${group.label}: ${plural(group.tasks.length, "task")}`} onClick={() => setPicked(index)}>
      <span className="dash-age-plot"><strong>{group.tasks.length}</strong><i style={{ height: `${Math.max(3, group.tasks.length / top * 100)}%` }} /></span><span>{group.label}</span></button>)}</div>
    <p className="dash-age-tasks" aria-live="polite"><strong>{groups[current].label}:</strong> {titles.length ? titles.slice(0, 3).join(", ") + (titles.length > 3 ? ` and ${titles.length - 3} more` : "") : "no open tasks"}</p>
  </section>;
}
