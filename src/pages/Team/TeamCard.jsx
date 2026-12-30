import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import Button from "../../components/Button/Button";
import { ProgressRing, StageBar, StageLegend } from "../../components/Charts/Charts";
import { useTeamWork } from "../../hooks/useTeamWork";
import { boardPath, isOpen, plural } from "../../services/workService";
import TeamInvitation from "./TeamInvitation";

const PERSON_LIMIT = 8;
const NOBODY = "";

// First names are enough unless two members share one.
function shortNames(members) {
  const first = members.map((member) => member.name.split(" ")[0]);
  return Object.fromEntries(members.map((member, index) => [member.userId, first.filter((name) => name === first[index]).length > 1 ? member.name : first[index]]));
}

function balance(members, names, load) {
  const counts = members.map((member) => load[member.userId].length);
  const max = Math.max(...counts), min = Math.min(...counts);
  if (max === 0) return "Nobody has open tasks right now.";
  if (members.length === 1) return `${names[members[0].userId]} has ${plural(max, "open task")}.`;
  const top = members.filter((member, index) => counts[index] === max).map((member) => names[member.userId]);
  if (max - min <= 1) return top.length === 1 ? `Work is well shared. ${top[0]} has one more than the rest.` : "Work is well shared.";
  if (top.length === 1) return `${top[0]} has the most to do.`;
  return top.length === 2 ? `${top.join(" and ")} have the most to do.` : `${top.length} people share the most to do.`;
}

export default function TeamCard({ team, onShowMembers }) {
  const { work, loadError, saveError, reload, assignTask } = useTeamWork(team.id);
  const created = new Date(team.createdAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  return <li className="team-row">
    <div className="team-row-head">
      <div className="team-row-title"><h3>{team.name}</h3>
        <p>{work && `${plural(work.members.length, "member")}, ${plural(work.projects.length, "active project")}, `}{work ? "created" : "Created"} <time dateTime={team.createdAt}>{created}</time></p></div>
      <Button variant="secondary" aria-haspopup="dialog" aria-label={`View members of ${team.name}`} onClick={onShowMembers}>Members</Button>
      <Button variant="secondary" to={`/teams/${team.id}/projects`} aria-label={`View projects for ${team.name}`}>Projects</Button>
      {team.role === "OWNER" && <TeamInvitation team={team} />}
    </div>
    {loadError ? <div className="team-load-error"><p className="team-error" role="alert">{loadError}</p><Button onClick={reload}>Try again</Button></div>
      : !work ? <p role="status">Loading the team&apos;s work...</p>
        : work.projects.length === 0 ? <div className="team-panel"><h4>No active projects yet.</h4><p>{team.role === "OWNER" ? "Create one from Projects to start adding tasks." : "Your team owner can create the first one."}</p></div> : <>
          <Workload work={work} saveError={saveError} onAssign={assignTask} />
          <div className="team-projects">{work.projects.map((project) => {
            const tasks = work.tasks.filter((task) => task.projectId === project.id);
            const done = tasks.filter((task) => !isOpen(task)).length;
            return <Link key={project.id} className="team-project" to={boardPath(team.id, project.id)}>
              <ProgressRing done={done} total={tasks.length} size={104} stroke={14} />
              <span><strong>{project.name}</strong><span>{tasks.length ? `${done} of ${tasks.length} done` : "No tasks yet"}</span><StageBar tasks={tasks} /></span>
            </Link>;
          })}</div>
        </>}
  </li>;
}

function Workload({ work, saveError, onAssign }) {
  const [selectedId, setSelectedId] = useState("");
  const [last, setLast] = useState(null);
  const [expanded, setExpanded] = useState([]);
  const [over, setOver] = useState(null);
  const held = useRef(null);
  const names = shortNames(work.members);
  const open = work.tasks.filter(isOpen);
  const load = Object.fromEntries(work.members.map((member) => [member.userId, open.filter((task) => task.assigneeId === member.userId)]));
  const unassigned = open.filter((task) => !load[task.assigneeId]);
  const people = [...work.members.map((member) => ({ id: member.userId, name: names[member.userId], tasks: load[member.userId] })),
    ...(open.length ? [{ id: NOBODY, name: "Unassigned", tasks: unassigned }] : [])];
  const selected = open.find((task) => task.id === selectedId);

  const give = async (id, personId) => {
    const task = open.find((item) => item.id === id);
    setSelectedId("");
    if (!task || (task.assigneeId || NOBODY) === personId) return;
    if (await onAssign(task, personId || null)) setLast({ id, title: task.title, from: task.assigneeId || NOBODY, to: personId });
  };
  const undo = async () => {
    const task = open.find((item) => item.id === last.id);
    if (task && await onAssign(task, last.from || null)) setLast(null);
  };

  return <div className="team-panel">
    <div><h4 aria-live="polite">{balance(work.members, names, load)}</h4>
      {open.length > 0 && <p>Drag a task to someone else, or click it and choose who takes it.</p>}</div>
    {saveError && <p className="team-error" role="alert">{saveError}</p>}
    <ul className="team-people">{people.map((person) => {
      const visible = expanded.includes(person.id) ? person.tasks : person.tasks.slice(0, PERSON_LIMIT);
      return <li key={person.id || "unassigned"} className={over === person.id ? "is-over" : undefined}
        onDragOver={(event) => { if (held.current) { event.preventDefault(); setOver(person.id); } }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOver(null); }}
        onDrop={(event) => { event.preventDefault(); setOver(null); if (held.current) give(held.current, person.id); held.current = null; }}>
        <span className="team-person"><strong>{person.name}</strong><span>{person.tasks.length} open</span></span>
        <div className="team-blocks">{visible.map((task) => <button type="button" key={task.id} draggable className={`work-block work-block--${task.status}`}
          aria-pressed={selectedId === task.id} onClick={() => setSelectedId(selectedId === task.id ? "" : task.id)}
          onDragStart={(event) => { held.current = task.id; event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", task.id); }}
          onDragEnd={() => { held.current = null; setOver(null); }}><span>{task.title}</span></button>)}
          {person.tasks.length > visible.length && <button type="button" className="text-button" onClick={() => setExpanded([...expanded, person.id])}>Show {person.tasks.length - visible.length} more</button>}
        </div>
      </li>;
    })}</ul>
    {open.length > 0 && <div className="team-panel-foot">
      {selected ? <div className="team-give" role="group" aria-label="Choose who takes this task"><span>Give “{selected.title}” to</span>
        {people.filter((person) => person.id !== (load[selected.assigneeId] ? selected.assigneeId : NOBODY)).map((person) => <Button key={person.id || "unassigned"} onClick={() => give(selected.id, person.id)}>{person.id ? person.name : "No one"}</Button>)}</div>
        : last ? <p role="status">“{last.title}” {last.to ? `now belongs to ${names[last.to]}` : "has no owner now"}. <button type="button" className="text-button" onClick={undo}>Undo</button></p>
          : <StageLegend blocks />}
    </div>}
  </div>;
}
