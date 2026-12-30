import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "./DashboardNotifications.css";

const API = "/api/notifications";
const adminPaths = {
  applications: "/admin-dashboard/applications", fees: "/admin-dashboard/fees", events: "/admin-dashboard/events",
  timetable: "/admin-dashboard/timetable", attendance: "/admin-dashboard/attendance", results: "/admin-dashboard/results",
  resources: "/admin-dashboard", exams: "/admin-dashboard/exams", overview: "/admin-dashboard", students: "/admin-dashboard/students",
  teachers: "/admin-dashboard/teachers", classes: "/admin-dashboard/classes", users: "/admin-dashboard/users", settings: "/admin-dashboard/settings"
};

export default function DashboardNotifications({ role = "student", section = "overview", onNavigate }) {
  const navigate = useNavigate();
  const location = useLocation();
  const token = sessionStorage.getItem("token") || localStorage.getItem("token");
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [showComposer, setShowComposer] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeMessage, setNoticeMessage] = useState("");
  const [noticeRole, setNoticeRole] = useState("teacher");
  const [noticeSection, setNoticeSection] = useState("overview");
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState("");

  const activeSection = useMemo(() => {
    if (role !== "admin") return section;
    const suffix = location.pathname.split("/").filter(Boolean).at(-1);
    const map = { applications: "applications", fees: "fees", events: "events", timetable: "timetable", attendance: "attendance", results: "results", exams: "exams", students: "students", teachers: "teachers", classes: "classes", users: "users", settings: "settings" };
    return map[suffix] || "overview";
  }, [role, section, location.pathname]);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const response = await fetch(`${API}?limit=60`, { headers: { Authorization: `Bearer ${token}` } });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to load notifications.");
      setItems(Array.isArray(result.notifications) ? result.notifications : []);
      setUnreadCount(Number(result.unreadCount || 0));
      setError("");
    } catch (err) { setError(err.message); }
  }, [token]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 30000);
    return () => window.clearInterval(timer);
  }, [load]);

  const markRead = async item => {
    if (!item.isRead) {
      try {
        const response = await fetch(`${API}/${item._id}/read`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` } });
        if (!response.ok) throw new Error("Unable to mark notification as read.");
        setItems(current => current.map(n => n._id === item._id ? { ...n, isRead: true } : n));
        setUnreadCount(count => Math.max(0, count - 1));
      } catch (err) { setError(err.message); }
    }
    const target = item.section || item.link || "overview";
    setOpen(false);
    if (role === "admin") navigate(adminPaths[target] || "/admin-dashboard");
    else if (onNavigate) onNavigate(target);
  };

  const markAllRead = async () => {
    try {
      const response = await fetch(`${API}/read-all`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Unable to update notifications.");
      setItems(current => current.map(n => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) { setError(err.message); }
  };

  const sectionItems = items.filter(item => (item.section || "overview") === activeSection).slice(0, 4);
  const sendNotice = async event => {
    event.preventDefault(); setSending(true); setError(""); setSuccess("");
    try {
      const response = await fetch(`${API}/broadcast`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ title: noticeTitle, message: noticeMessage, recipientRole: noticeRole, section: noticeSection }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to send notice.");
      setSuccess(result.message); setNoticeTitle(""); setNoticeMessage(""); setShowComposer(false); await load();
    } catch (err) { setError(err.message); }
    finally { setSending(false); }
  };
  return <div className="dashboard-notification-wrap">
    <div className="dashboard-notification-toolbar">
      <button className={`dashboard-notification-bell ${unreadCount ? "has-unread" : ""}`} onClick={() => setOpen(value => !value)} aria-label="Open notifications">
        <span>🔔</span><b>Notifications</b>{unreadCount > 0 && <i>{unreadCount > 99 ? "99+" : unreadCount}</i>}
      </button>
      <button className="dashboard-notification-refresh" onClick={load} title="Refresh notifications">↻</button>
      {role === "admin" && <button className="dashboard-notification-send" onClick={() => setShowComposer(value => !value)}>＋ Send Notice</button>}
      {open && <div className="dashboard-notification-dropdown">
        <div className="dashboard-notification-dropdown-head"><div><strong>Notifications</strong><small>{unreadCount} unread</small></div>{unreadCount > 0 && <button onClick={markAllRead}>Mark all read</button>}</div>
        {error && <p className="dashboard-notification-error">{error}</p>}
        {items.length ? items.slice(0, 12).map(item => <button key={item._id} className={`dashboard-notification-item ${item.isRead ? "read" : "unread"}`} onClick={() => markRead(item)}>
          <span className="dashboard-notification-item-title">{item.title}</span><span>{item.message}</span><small>{(item.section || "overview").replace(/^./, c => c.toUpperCase())} · {new Date(item.createdAt).toLocaleString()}</small>
        </button>) : <p className="dashboard-notification-empty">You are all caught up.</p>}
      </div>}
    </div>
    {role === "admin" && showComposer && <form className="dashboard-notice-composer" onSubmit={sendNotice}>
      <strong>Send a school notice</strong>
      <input value={noticeTitle} onChange={event => setNoticeTitle(event.target.value)} placeholder="Notice title" maxLength={120} required />
      <textarea value={noticeMessage} onChange={event => setNoticeMessage(event.target.value)} placeholder="Write your message..." maxLength={2000} rows={3} required />
      <div><label>Send to<select value={noticeRole} onChange={event => setNoticeRole(event.target.value)}><option value="teacher">All Teachers</option><option value="student">All Students</option><option value="parent">All Parents</option></select></label><label>Open section<select value={noticeSection} onChange={event => setNoticeSection(event.target.value)}>{[["overview","Dashboard"],["applications","Applications"],["fees","Fees"],["events","Events"],["timetable","Timetable"],["attendance","Attendance"],["results","Results"],["resources","Learning Materials"],["exams","Exams"]].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
      <button type="submit" disabled={sending}>{sending ? "Sending..." : "Send Notice"}</button>
    </form>}
    {success && <p className="dashboard-notification-success">{success}</p>}
    {sectionItems.length > 0 && <section className="dashboard-section-alerts" aria-label="Notifications for this section">
      <div className="dashboard-section-alerts-heading"><strong>Recent activity in {activeSection.replace(/^./, c => c.toUpperCase())}</strong><span>{sectionItems.filter(item => !item.isRead).length} unread</span></div>
      {sectionItems.map(item => <button key={item._id} onClick={() => markRead(item)}><span><b>{item.title}</b><small>{item.message}</small></span><em>View →</em></button>)}
    </section>}
  </div>;
}
