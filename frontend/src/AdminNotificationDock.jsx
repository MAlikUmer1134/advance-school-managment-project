import { useNavigate } from "react-router-dom";
import NotificationBell from "./NotificationBell";
import useNotifications from "./hooks/useNotifications";
import "./AdminNotificationDock.css";

export default function AdminNotificationDock() {
  const navigate = useNavigate();
  const token = sessionStorage.getItem("token") || localStorage.getItem("token");
  const data = useNotifications(token, "admin", item => openSection(item.section));
  function openSection(section) {
    const paths = { applications: "/admin-dashboard/applications", fees: "/admin-dashboard/fees", events: "/admin-dashboard/events", results: "/admin-dashboard/results", timetable: "/admin-dashboard/timetable", attendance: "/admin-dashboard/attendance" };
    navigate(paths[section] || "/admin-dashboard");
  }
  return <div className="admin-notification-dock"><NotificationBell data={data} onOpen={item => openSection(item.section)} /></div>;
}
