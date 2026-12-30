import { Link } from "react-router-dom";
import ApplicationCenter from "./ApplicationCenter";
import "./ApplicationManagement.css";

export default function ApplicationManagement() {
  return <main className="admin-applications-page">
    <header><div><span>ADMINISTRATION</span><h1>Application Management</h1><p>Review student, parent and teacher applications.</p></div><Link to="/admin-dashboard">Back to Dashboard</Link></header>
    <ApplicationCenter role="admin" />
  </main>;
}
