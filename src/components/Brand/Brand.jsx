import { Link } from "react-router-dom";

export default function Brand({ to = "/", compact = false }) {
  return <Link className={`brand${compact ? " brand--compact" : ""}`} to={to} aria-label="DevPulse home">
    <svg className="brand-mark" width="34" height="34" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">
      <path d="M7 4H13L31 32L13 60H7A3 3 0 0 1 4 57V7A3 3 0 0 1 7 4Z" />
      <path d="M22 4H32A28 28 0 0 1 32 60H22L40 32Z" />
    </svg>
    <span>DevPulse</span>
  </Link>;
}
