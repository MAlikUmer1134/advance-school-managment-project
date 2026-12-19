import { Navigate, Outlet, useLocation } from "react-router-dom";
import AdminNotificationDock from "./AdminNotificationDock";

export default function ProtectedRoute({ allowedRoles }) {
  const location = useLocation();
  const token = sessionStorage.getItem("token") || localStorage.getItem("token");
  const rawUser = sessionStorage.getItem("user") || localStorage.getItem("user");
  let user = null;
  try { user = rawUser ? JSON.parse(rawUser) : null; } catch { user = null; }

  if (!token || !user) return <Navigate to="/" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const destinations = {
      admin: "/admin-dashboard",
      teacher: "/teacher-dashboard",
      student: "/student-dashboard",
      parent: "/parent-dashboard"
    };
    return <Navigate to={destinations[user.role] || "/"} replace />;
  }
  const showAdminDock = allowedRoles?.includes("admin") && location.pathname.startsWith("/admin-dashboard") && location.pathname !== "/admin-dashboard";
  return <>{showAdminDock && <AdminNotificationDock />}<Outlet /></>;
}
