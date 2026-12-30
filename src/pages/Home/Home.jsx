import { useRef, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import Button from "../../components/Button/Button";
import Brand from "../../components/Brand/Brand";
import { useAuth } from "../../context/AuthContext";
import { authDestination } from "../../routes/authDestination";
import "../../styles/public.css";

const stages = ["To Do", "In Progress", "Done"];
const exampleTasks = [
  { id: 1, title: "Move sessions to Redis", stage: 0 },
  { id: 2, title: "Export tasks to CSV", stage: 0 },
  { id: 3, title: "Invite teammates by email", stage: 1 },
  { id: 4, title: "Password reset", stage: 2 },
];
const waitingTasks = [["Move sessions to Redis", 8], ["Export tasks to CSV", 5], ["Speed up the project list", 2]];

export default function Home() {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) {
    const next = new URLSearchParams(window.location.search).get("next");
    return <Navigate to={authDestination(next)} replace />;
  }
  return <div className="public-page">
    <header className="public-header"><Brand /><nav aria-label="Public navigation"><Link to="/login">Sign in</Link></nav></header>
    <main>
      <section className="landing-hero">
        <h1><span>Less chasing updates.</span><span>More meaningful progress.</span></h1>
        <Button to="/signup" className="landing-button">Create your account</Button>
        <ExampleBoard />
      </section>
      <section className="landing-principles" aria-label="What DevPulse does">
        <div><h2>Bring your team together.</h2><p>Shared projects, clear ownership, and a place for everyone&apos;s work.</p></div>
        <div><h2>Give work a little structure.</h2><p>From the first task to the final review, keep the whole project in view.</p></div>
        <div><h2>See what needs your attention.</h2><p>Your priorities and your team&apos;s progress, in one considered workspace.</p></div>
      </section>
      <WaitingTasks />
      <section className="landing-close"><h2>Make room for focus.</h2><Button to="/signup" className="landing-button">Start your workspace</Button></section>
    </main>
    <footer className="public-footer">Thoughtfully built for small engineering teams.</footer>
  </div>;
}

function ExampleBoard() {
  const [tasks, setTasks] = useState(exampleTasks);
  const [moved, setMoved] = useState(null);
  const held = useRef(null);
  const move = (id, stage) => {
    const task = tasks.find((item) => item.id === id);
    if (!task || task.stage === stage) return;
    setMoved(id);
    setTasks([...tasks.filter((item) => item.id !== id), { ...task, stage }]);
  };
  return <div className="landing-board">
    <p aria-live="polite">{tasks.every((task) => task.stage === 2) ? "All done. Nice work." : "Click a task to move it forward."}</p>
    <div className="landing-columns">{stages.map((name, stage) => <section key={name} aria-label={name}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => { event.preventDefault(); move(held.current, stage); held.current = null; }}>
      <h2>{name}</h2>
      {tasks.filter((task) => task.stage === stage).map((task) => <button type="button" key={task.id} draggable
        className={`landing-task${task.id === moved ? " has-landed" : ""}`} onClick={() => move(task.id, (stage + 1) % stages.length)}
        onDragStart={(event) => { held.current = task.id; event.dataTransfer.setData("text/plain", String(task.id)); }}>{task.title}</button>)}
    </section>)}</div>
  </div>;
}

function WaitingTasks() {
  const [limit, setLimit] = useState(7);
  return <section className="landing-waiting"><div>
    <label><span>Show me tasks with no update for {limit === 1 ? "1 day" : `${limit} days`}.</span>
      <input type="range" min="1" max="9" value={limit} onChange={(event) => setLimit(Number(event.target.value))} /></label>
    <ul>{waitingTasks.map(([title, days]) => <li key={title} className={days >= limit ? "is-waiting" : undefined}><span>{title}</span><span>{days} days</span></li>)}</ul>
  </div></section>;
}
