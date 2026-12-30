import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Brand from "../components/Brand/Brand";
import "../styles/public.css";

export default function AuthLayout({ children, signup = false }) {
  return <main className="auth-page">
    <header className="public-header"><Brand /><Link className="public-back" to="/"><ArrowLeft size={18} />Back to home</Link></header>
    <div className="auth-body"><section className="auth-card" aria-label={signup ? "Signup form" : "Login form"}>{children}</section>
      <aside className="auth-editorial" aria-label="DevPulse workspace preview">
        <h2>A little clarity.<br />A lot of progress.</h2>
        <figure><img src="/workspace-preview.png" width="1440" height="1024" alt="DevPulse dashboard showing an example workspace" /><figcaption>Example workspace</figcaption></figure>
      </aside>
    </div>
  </main>;
}
