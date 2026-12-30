import { taskStatuses } from "../../services/taskService";
import { percentage } from "../../services/workService";
import "./Charts.css";

export function ProgressRing({ done, total, size = 156, stroke = 20 }) {
  const radius = (size - stroke) / 2 - 2;
  const length = 2 * Math.PI * radius;
  const label = total ? `${percentage(done, total)}%` : "0%";
  return <div className="ring" style={{ width: size, height: size, fontSize: size * .22 }} role="img" aria-label={total ? `${label} done, ${done} of ${total} tasks` : "No tasks yet"}>
    <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} />
      <circle className="ring-value" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke}
        strokeDasharray={`${total ? done / total * length : 0} ${length + 1}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
    <span aria-hidden="true">{label}</span>
  </div>;
}

// One bar per project, split by stage. Done comes first, so it grows from the left.
export function StageBar({ tasks }) {
  const parts = [...taskStatuses].reverse().map(([status, label]) => ({ status, label, count: tasks.filter((task) => task.status === status).length }));
  return <div className="stage-bar" role="img" aria-label={tasks.length ? parts.map((part) => `${part.label}: ${part.count}`).join(", ") : "No tasks yet"}>
    {parts.filter((part) => part.count).map((part) => <span key={part.status} className={`stage-color stage-color--${part.status}`} style={{ width: `${part.count / tasks.length * 100}%` }} />)}
  </div>;
}

export function StageLegend({ blocks = false }) {
  return <div className="stage-legend">{taskStatuses.filter(([status]) => !blocks || status !== "DONE").map(([status, label]) =>
    <span key={status}><i aria-hidden="true" className={blocks ? `work-block--${status}` : `stage-color--${status}`} />{label}</span>)}</div>;
}
