import { NavLink, Outlet } from "react-router-dom";
import "./Layout.css";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", end: true },
  { to: "/report", label: "Report signal" },
  { to: "/matches", label: "Match review" },
  { to: "/audit", label: "Audit trail" },
];

export default function Layout() {
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">SX</div>
          <div className="brand-text">
            <div className="brand-name">Sentinel Exchange</div>
            <div className="brand-sub">Hospital coordination layer</div>
          </div>
        </div>
        <nav className="nav">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="status-dot" />
          API connected
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
