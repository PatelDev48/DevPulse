import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "../components/Navbar/Navbar";
import "./DashboardLayout.css";

// Shared shell for authenticated/app pages: renders the Navbar once, then the
// active route's content via <Outlet />.
export default function DashboardLayout() {
  const { pathname } = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem("devpulse-sidebar") === "collapsed");
  const [theme, setTheme] = useState(() => localStorage.getItem("devpulse-theme") || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  useEffect(() => { localStorage.setItem("devpulse-theme", theme); }, [theme]);
  useEffect(() => { localStorage.setItem("devpulse-sidebar", sidebarCollapsed ? "collapsed" : "open"); }, [sidebarCollapsed]);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className={`dashboard-shell${sidebarCollapsed ? " is-collapsed" : ""}`} data-theme={theme}>
      <a className="skip-link" href="#workspace-content">Skip to content</a>
      <Navbar collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((value) => !value)}
        theme={theme} onThemeToggle={() => setTheme((value) => value === "dark" ? "light" : "dark")} />
      <main id="workspace-content" className="workspace-main" tabIndex={-1}><div className="workspace-content"><Outlet /></div></main>
    </div>
  );
}
