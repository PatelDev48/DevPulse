import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard, UsersRound, LogOut, ChevronLeft, Sun, Moon } from "lucide-react";
import Brand from "../Brand/Brand";
import { useAuth } from "../../context/AuthContext";
import "./Navbar.css";

export default function Navbar({ collapsed, onToggle, theme, onThemeToggle }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const teamsActive = pathname === "/team" || pathname.startsWith("/teams/");
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";
  const themeLabel = `Switch to ${theme === "dark" ? "light" : "dark"} theme`;

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <aside className={`workspace-sidebar${collapsed ? " is-collapsed" : ""}`}>
      <div className="sidebar-head">
        <Brand to="/dashboard" />
        <button className="sidebar-button sidebar-toggle" type="button" title={toggleLabel} aria-label={toggleLabel}
          aria-expanded={!collapsed} onClick={onToggle}><ChevronLeft size={22} /></button>
      </div>
      <nav className="dashboard-nav" aria-label="Primary navigation">
        <NavLink className="nav-link" to="/dashboard" aria-label="Dashboard" title="Dashboard"><LayoutDashboard size={21} /><span>Dashboard</span></NavLink>
        <Link className={`nav-link${teamsActive ? " active" : ""}`} aria-current={teamsActive ? "page" : undefined} aria-label="Teams & projects" title="Teams & projects" to="/team"><UsersRound size={21} /><span>Teams & projects</span></Link>
      </nav>
      <div className="workspace-account">
        <strong title={user?.email}>{user?.name || "Your account"}</strong>
        <button className="sidebar-button" type="button" title={themeLabel} aria-label={themeLabel} onClick={onThemeToggle}>{theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}</button>
        <button className="sidebar-button" type="button" title="Log out" aria-label="Log out" onClick={handleLogout}><LogOut size={20} /></button>
      </div>
    </aside>
  );
}
