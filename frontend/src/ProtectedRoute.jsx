import { Navigate, Outlet } from "react-router-dom";


export default function ProtectedRoute({ allowedRoles }) {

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
  return <Outlet />;
}
