import { Outlet } from "react-router-dom";
import DashboardNotifications from "./DashboardNotifications";

export default function AdminNotificationsLayout() {
  return <><DashboardNotifications role="admin" /><Outlet /></>;
}
