import PortalMenu from "./PortalMenu";
import EventPhoto from "./EventPhoto";
import { useEffect, useMemo, useState } from "react";
import AccountSettings from "./AccountSettings";
import { useNavigate } from "react-router-dom";
import "./StudentDashboard.css";
import "./ParentDashboard.css";
import ApplicationCenter from "./ApplicationCenter";
import NotificationBell from "./NotificationBell";
import useNotifications from "./hooks/useNotifications";
import SectionNotifications from "./SectionNotifications";

const API = "/api";
const menu = [
  ["overview", "▦", "Dashboard"],
  ["profile", "♙", "Child Profile"],
  ["attendance", "◷", "Attendance"],
  ["results", "★", "Academic Results"],
  ["resources", "▣", "Learning Materials"],
  ["timetable", "▦", "Class Timetable"],
  ["fees", "＄", "Fee Details"],
  ["events", "✦", "School Events"],
  ["applications", "✉", "Applications"]
];
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const money = value => `Rs. ${Number(value || 0).toLocaleString()}`;
const dateLabel = value => value ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";

export default function ParentDashboard() {
  const navigate = useNavigate();
  const [active, setActive] = useState("overview");
  const [data, setData] = useState(null);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const token = sessionStorage.getItem("token") || localStorage.getItem("token");
  const user = useMemo(() => {
    try { return JSON.parse(sessionStorage.getItem("user") || localStorage.getItem("user") || "null"); }
    catch { return null; }
  }, []);
  const notificationData = useNotifications(token, "parent", item => setActive(["overview", "profile", "attendance", "results", "resources", "timetable", "fees", "events", "applications", "classes", "quizzes"].includes(item.section) ? item.section : "overview"));
  const { notifications, unreadBySection } = notificationData;

  useEffect(() => {
    const load = async () => {
      try {
        const response = await fetch(`${API}/parent-portal/me${selectedStudentId ? `?studentId=${encodeURIComponent(selectedStudentId)}` : ""}`, { headers: { Authorization: `Bearer ${token}` } });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Unable to load the parent dashboard.");
        setData(result);
        if (!selectedStudentId && result.student?._id) setSelectedStudentId(result.student._id);
      } catch (err) { setError(err.message); }
      finally { setLoading(false); }
    };
    load();
  }, [token, selectedStudentId]);

  const logout = () => {
    sessionStorage.removeItem("token"); sessionStorage.removeItem("user");
    localStorage.removeItem("token"); localStorage.removeItem("user");
    navigate("/", { replace: true });
  };

  const periodsByDay = useMemo(() => {
    const grouped = {};
    days.forEach(day => { grouped[day] = (data?.timetable || []).filter(item => item.day === day); });
    return grouped;
  }, [data]);

  const pageTitle = menu.find(item => item[0] === active)?.[2] || "Dashboard";
  const student = data?.student;
  const summary = data?.summary || {};

  const renderContent = () => {
    if (loading) return <div className="student-state"><div className="student-loader"/>Loading your school information...</div>;
    if (error) return <div className="student-state student-error"><strong>We couldn't load your dashboard</strong><p>{error}</p>{error.toLowerCase().includes("not linked") && <p>Please ask your school administrator to link your login account to your Student Management record.</p>}<button onClick={() => window.location.reload()}>Try again</button></div>;

    if (active === "overview") return <>
      <section className="student-welcome"><div><span className="student-eyebrow">PARENT PORTAL</span><h2>Welcome, {user?.name || "Parent"}!</h2><p>Stay updated with your child’s attendance, results, timetable and fees.</p><div className="student-welcome-meta"><span>Class: {student?.className || "—"}</span><span>Roll No: {student?.rollNumber || "—"}</span></div></div><div className="student-welcome-art">✦</div></section>
      <section className="student-stat-grid">
        <article className="student-stat"><span className="stat-icon blue">◷</span><small>Attendance Rate</small><strong>{summary.attendanceRate || 0}%</strong><span className="stat-foot">Based on recorded attendance</span></article>
        <article className="student-stat"><span className="stat-icon green">✓</span><small>Present Days</small><strong>{summary.present || 0}</strong><span className="stat-foot">Late: {summary.late || 0}</span></article>
        <article className="student-stat"><span className="stat-icon violet">★</span><small>Published Results</small><strong>{summary.resultCount || 0}</strong><span className="stat-foot">Exam records</span></article>
        <article className="student-stat"><span className="stat-icon amber">＄</span><small>Remaining Fees</small><strong>{money(summary.remainingFees)}</strong><span className="stat-foot">Current fee balance</span></article>
      </section>
      <section className="student-overview-grid"><article className="student-panel"><div className="student-panel-heading"><div><h3>Recent Attendance</h3><p>Your latest attendance records</p></div><button onClick={() => setActive("attendance")}>View all →</button></div>{data.attendance.slice(0, 5).length ? <div className="student-compact-list">{data.attendance.slice(0, 5).map(item => <div className="student-compact-row" key={item._id}><span>{dateLabel(item.date)}</span><b className={`attendance-pill ${item.status.toLowerCase()}`}>{item.status}</b></div>)}</div> : <p className="student-empty">No attendance records available yet.</p>}</article>
      <article className="student-panel"><div className="student-panel-heading"><div><h3>Latest Results</h3><p>Your recent exam performance</p></div><button onClick={() => setActive("results")}>View all →</button></div>{data.results.slice(0, 4).length ? <div className="student-compact-list">{data.results.slice(0, 4).map(item => <div className="student-compact-row" key={item._id}><span>{item.subject} <small>{item.examName}</small></span><b className="result-grade">{item.grade} · {item.percentage}%</b></div>)}</div> : <p className="student-empty">No results have been published yet.</p>}</article></section>
      <section className="student-panel student-upcoming"><div className="student-panel-heading"><div><h3>School Updates</h3><p>Latest published events for your class</p></div><button onClick={() => setActive("events")}>Explore events →</button></div>{data.events.slice(0, 3).length ? <div className="student-event-strip">{data.events.slice(0, 3).map(event => <article key={event._id}><span>{event.category} · {dateLabel(event.eventDate)}</span><h4>{event.title}</h4><p>{event.venue}</p></article>)}</div> : <p className="student-empty">No published events for your class right now.</p>}</section>
    </>;

    if (active === "profile") return <><AccountSettings role="parent" /><section className="student-panel" style={{ marginTop: 20 }}><div className="student-panel-heading"><div><h3>Child Profile</h3><p>Your child’s school information (view only)</p></div></div><div className="student-profile-card"><div className="student-avatar">{student?.name?.charAt(0)?.toUpperCase() || "S"}</div><div><h2>{student?.name}</h2><p>{student?.className} · Roll No. {student?.rollNumber}</p></div></div><div className="student-detail-grid">{[["Full Name", student?.name], ["Roll Number", student?.rollNumber], ["Class", student?.className], ["Phone", student?.phone], ["Address", student?.address]].map(([label, value]) => <div key={label}><small>{label}</small><strong>{value || "Not provided"}</strong></div>)}</div><p className="student-info-note">You can update your parent account above. For changes to your child’s school records, contact the school office.</p></section></>;

    if (active === "attendance") return <section className="student-panel"><div className="student-panel-heading"><div><h3>Attendance Overview</h3><p>Your child’s attendance history recorded by the school</p></div><strong className="student-large-number">{summary.attendanceRate || 0}%</strong></div><div className="student-mini-stats"><span>Present <b>{summary.present || 0}</b></span><span>Absent <b>{summary.absent || 0}</b></span><span>Late <b>{summary.late || 0}</b></span></div><div className="student-table-wrap"><table className="student-table"><thead><tr><th>Date</th><th>Class</th><th>Status</th></tr></thead><tbody>{data.attendance.map(item => <tr key={item._id}><td>{dateLabel(item.date)}</td><td>{item.className}</td><td><b className={`attendance-pill ${item.status.toLowerCase()}`}>{item.status}</b></td></tr>)}</tbody></table>{!data.attendance.length && <p className="student-empty">No attendance records available yet.</p>}</div></section>;

    if (active === "results") return <section className="student-panel"><div className="student-panel-heading"><div><h3>Academic Results</h3><p>Your child’s marks and grades published by the school</p></div></div><div className="student-table-wrap"><table className="student-table"><thead><tr><th>Exam</th><th>Subject</th><th>Obtained</th><th>Total</th><th>Percentage</th><th>Grade</th></tr></thead><tbody>{data.results.map(item => <tr key={item._id}><td>{item.examName}</td><td>{item.subject}</td><td>{item.obtainedMarks}</td><td>{item.totalMarks}</td><td>{item.percentage}%</td><td><b className="result-grade">{item.grade}</b></td></tr>)}</tbody></table>{!data.results.length && <p className="student-empty">Your results will appear here after they are published.</p>}</div><h3 className="student-subheading">Upcoming Quizzes & Exams</h3><div className="student-resource-grid">{(data.exams || []).map(exam => <article key={exam._id}><span className="student-resource-type">{exam.examType === "Quiz" ? "Teacher Quiz" : "School Exam"}</span><h4>{exam.examName}</h4><p>{exam.subject} · Class {exam.className}-{exam.section}</p><strong>{dateLabel(exam.examDate)}{exam.quizTime ? ` · ${exam.quizTime}` : ""} · Total Marks: {exam.totalMarks}</strong>{exam.description && <p>{exam.description}</p>}</article>)}</div>{!data.exams?.length && <p className="student-empty">No exams have been scheduled for this class.</p>}</section>;

    if (active === "resources") return <section className="student-panel"><div className="student-panel-heading"><div><h3>Learning Materials</h3><p>Quizzes, presentations, assignments and study resources shared by your teachers</p></div></div><div className="student-resource-grid">{(data.resources || []).map(item => <article key={item._id}><span className="student-resource-type">{item.type} · {item.subject}</span><h4>{item.title}</h4><p>{item.description || "No additional instructions."}</p><small>Teacher: {item.teacherName} · {dateLabel(item.createdAt)}</small><a href={item.resourceUrl} target="_blank" rel="noreferrer">Open learning material ↗</a></article>)}</div>{!data.resources?.length && <p className="student-empty">No learning materials have been shared for this class yet.</p>}</section>;

    if (active === "timetable") return <section className="student-panel"><div className="student-panel-heading"><div><h3>Child’s Weekly Timetable</h3><p>Class schedule for {student?.className}</p></div></div><div className="student-day-grid">{days.map(day => <article key={day}><h4>{day}</h4>{periodsByDay[day]?.length ? periodsByDay[day].map(period => <div className="student-period" key={period._id}><b>{period.startTime} – {period.endTime}</b><strong>{period.subject}</strong><span>{period.teacher}{period.roomNumber ? ` · Room ${period.roomNumber}` : ""}</span></div>) : <p className="student-empty">No periods</p>}</article>)}</div></section>;

    if (active === "fees") return <section className="student-panel"><div className="student-panel-heading"><div><h3>Fee Details</h3><p>Your child’s fee statements and payment status</p></div></div>{notifications.filter(n => n.title?.toLowerCase().includes("fee") && !n.isRead).map(n => <div className="fee-reminder-notice" key={n._id}><strong>{n.title}</strong><p>{n.message}</p><small>{dateLabel(n.createdAt)}</small></div>)}<div className="student-mini-stats fee-stats"><span>Total Fees <b>{money(summary.totalFees)}</b></span><span>Paid <b>{money(summary.paidFees)}</b></span><span>Remaining <b>{money(summary.remainingFees)}</b></span></div><div className="student-table-wrap"><table className="student-table"><thead><tr><th>Month</th><th>Year</th><th>Due Date</th><th>Total</th><th>Paid</th><th>Remaining</th><th>Status</th></tr></thead><tbody>{data.fees.map(item => <tr key={item._id}><td>{item.month}</td><td>{item.year}</td><td>{dateLabel(item.dueDate)}</td><td>{money(item.totalFee)}</td><td>{money(item.paidAmount)}</td><td>{money(item.remainingAmount)}</td><td><b className={`fee-pill ${item.status.toLowerCase()}`}>{item.status}</b></td></tr>)}</tbody></table>{!data.fees.length && <p className="student-empty">No fee records available yet.</p>}</div><p className="student-info-note">This page is for viewing fee information. Please contact the school office for payments or corrections.</p></section>;

    if (active === "applications") return <ApplicationCenter role="parent" studentId={student?._id || ""} studentName={student?.name || ""} children={data?.children || []} />;

    if (active === "events") return <section className="student-panel"><div className="student-panel-heading"><div><h3>School Events</h3><p>Published events and activities for your class</p></div></div><div className="student-events-grid">{data.events.map(event => <article key={event._id}>{event.photos?.length ? event.photos.map(photo => <EventPhoto key={photo.filename} src={photo.url} alt={event.title}/>) : <div className="student-event-placeholder">✦</div>}<div><small>{event.category} · {dateLabel(event.eventDate)}</small><h4>{event.title}</h4><p>{event.description}</p><span>⌖ {event.venue}</span></div></article>)}</div>{!data.events.length && <p className="student-empty">No published events for your class right now.</p>}</section>;
    return null;
  };

  return <div className="student-app-shell parent-portal"><PortalMenu roleName="Parent"><aside className="student-sidebar"><div className="student-brand"><span>✦</span><div><strong>LEARNOVA</strong><small>PARENT PORTAL</small></div></div><div className="student-side-profile"><div className="student-side-avatar">{student?.name?.charAt(0)?.toUpperCase() || user?.name?.charAt(0)?.toUpperCase() || "S"}</div><div><strong>{student?.name || user?.name || "Student"}</strong><small>{student?.className || "Linked Child"}</small></div></div><nav className="student-nav"><small className="student-nav-label">MENU</small>{menu.map(([key, icon, label]) => <button key={key} className={active === key ? "active" : ""} onClick={() => setActive(key)}><span>{icon}</span>{label}{(unreadBySection[key] || 0) > 0 && <b className="student-nav-count">{unreadBySection[key] > 99 ? "99+" : unreadBySection[key]}</b>}</button>)}</nav><button className="student-logout" onClick={logout}><span>↪</span> Sign Out</button><div className="student-sidebar-footer">Learning today, leading tomorrow.</div></aside></PortalMenu><main className="student-main"><header className="student-topbar"><div><span>PARENT PORTAL</span><h1>{pageTitle}</h1></div><div className="student-top-user parent-top-controls">{data?.children?.length > 1 && <label className="parent-child-picker"><span>Viewing child</span><select value={selectedStudentId} onChange={e => { setLoading(true); setError(""); setSelectedStudentId(e.target.value); }} aria-label="Select child">{data.children.map(child => <option key={child._id} value={child._id}>{child.name} — {child.className}</option>)}</select></label>}<NotificationBell data={notificationData} onOpen={item => setActive(["overview", "profile", "attendance", "results", "resources", "timetable", "fees", "events", "applications", "classes", "quizzes"].includes(item.section) ? item.section : "overview")} /><div><strong>{user?.name || "Parent"}</strong><small>Parent Account · {data?.children?.length || 0} child{data?.children?.length === 1 ? "" : "ren"}</small></div><div className="student-top-avatar">{student?.name?.charAt(0)?.toUpperCase() || "S"}</div></div></header><div className="student-content"><SectionNotifications notifications={notifications} section={active} onRead={notificationData.markRead} />{renderContent()}</div><footer className="student-footer">© {new Date().getFullYear()} School Management System <span>Parent Portal</span></footer></main></div>;
}
