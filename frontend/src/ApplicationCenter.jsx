import { useCallback, useEffect, useMemo, useState } from "react";
import "./ApplicationCenter.css";

const API = "/api/applications";
const categories = ["Leave", "Fee Concession", "Complaint", "Request", "Other"];
const statusClass = value => String(value || "pending").toLowerCase().replaceAll(" ", "-");
const dateTime = value => value ? new Date(value).toLocaleString() : "—";

export default function ApplicationCenter({ role, studentId = "", studentName = "", children = [] }) {
  const token = sessionStorage.getItem("token") || localStorage.getItem("token");
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" }), [token]);
  const [mine, setMine] = useState([]);
  const [inbox, setInbox] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [editDrafts, setEditDrafts] = useState({});
  const [tab, setTab] = useState(role === "admin" || role === "teacher" ? "inbox" : "mine");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ category: "Leave", subject: "", message: "", attachmentUrl: "", receiverTeacherId: "" });
  const [notes, setNotes] = useState({});
  const [appealNotes, setAppealNotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const tasks = [fetch(`${API}/mine`, { headers }).then(r => r.json())];
      if (role === "teacher" || role === "admin") tasks.push(fetch(`${API}/inbox`, { headers }).then(r => r.json()));
      if (role === "student" || role === "parent") tasks.push(fetch(`${API}/options${role === "parent" && studentId ? `?studentId=${studentId}` : ""}`, { headers }).then(r => r.json()));
      tasks.push(fetch(`${API}/notifications`, { headers }).then(r => r.json()));
      const results = await Promise.all(tasks);
      if (results[0]?.message && !Array.isArray(results[0])) throw new Error(results[0].message);
      setMine(Array.isArray(results[0]) ? results[0] : []);
      if (role === "teacher" || role === "admin") {
        if (results[1]?.message && !Array.isArray(results[1])) throw new Error(results[1].message);
        setInbox(Array.isArray(results[1]) ? results[1] : []);
      }
      if (role === "student" || role === "parent") {
        const optionIndex = 1;
        if (results[optionIndex]?.message) throw new Error(results[optionIndex].message);
        setTeachers(results[optionIndex]?.teachers || []);
        if (role === "parent" && results[optionIndex]?.student?._id !== studentId) throw new Error("Selected child is not available for applications.");
      }
      const notificationIndex = results.length - 1;
      setNotifications(Array.isArray(results[notificationIndex]) ? results[notificationIndex] : []);
    } catch (e) { setError(e.message || "Unable to load applications."); }
    finally { setLoading(false); }
  }, [headers, role, studentId]);

  useEffect(() => { load(); }, [load]);

  const submit = async e => {
    e.preventDefault(); setSaving(true); setError(""); setSuccess("");
    try {
      const body = { ...form };
      if (role === "student") body.studentId = studentId;
      if (role === "parent") body.studentId = studentId;
      const response = await fetch(API, { method: "POST", headers, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to submit application.");
      setSuccess(result.message); setShowForm(false); setForm({ category: "Leave", subject: "", message: "", attachmentUrl: "", receiverTeacherId: "" }); await load();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };

  const respond = async (app, action) => {
    setSaving(true); setError(""); setSuccess("");
    try {
      const response = await fetch(`${API}/${app._id}/respond`, { method: "PATCH", headers, body: JSON.stringify({ action, note: notes[app._id] || "" }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.message || "Unable to respond.");
      setSuccess(result.message); await load();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };

  const markRead = async item => {
    try { await fetch(`${API}/notifications/${item._id}/read`, { method: "PATCH", headers }); setNotifications(items => items.map(n => n._id === item._id ? { ...n, isRead: true } : n)); } catch { /* Leave the notification unread until the next refresh. */ }
  };

  const updateApplication = async app => {
    const draft = editDrafts[app._id] || {}; setSaving(true); setError(""); setSuccess("");
    try { const response = await fetch(`${API}/${app._id}/update`, { method: "PATCH", headers, body: JSON.stringify({ subject: draft.subject || app.subject, message: draft.message || app.message, attachmentUrl: app.attachmentUrl || "" }) }); const result = await response.json(); if (!response.ok) throw new Error(result.message || "Unable to update application."); setSuccess(result.message); await load(); }
    catch (e) { setError(e.message); } finally { setSaving(false); }
  };

  const appeal = async app => {
    setSaving(true); setError(""); setSuccess("");
    try {
      const response = await fetch(`${API}/${app._id}/appeal`, { method: "POST", headers, body: JSON.stringify({ note: appealNotes[app._id] || "" }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.message || "Unable to appeal.");
      setSuccess(result.message); await load();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };

  const list = tab === "inbox" ? inbox : mine;
  const canCompose = ["student", "parent", "teacher"].includes(role);
  const heading = role === "admin" ? "All School Applications" : role === "teacher" ? "Application Desk" : "My Applications";

  return <div className="application-center">
    <div className="application-heading"><div><span className="application-eyebrow">SCHOOL COMMUNICATION</span><h2>{heading}</h2><p>{role === "admin" ? "Review and make final decisions on applications sent to school administration." : role === "teacher" ? "Review applications from your assigned students and parents, or write to the admin." : "Submit a request and follow every update until it is resolved."}</p></div>{canCompose && <button className="application-primary" onClick={() => { setShowForm(v => !v); setError(""); }}>{showForm ? "Close Form" : "+ New Application"}</button>}</div>
    {error && <div className="application-alert error">{error}</div>}{success && <div className="application-alert success">{success}</div>}
    {notifications.some(n => !n.isRead) && <section className="application-notifications"><div><b>New Notifications</b><span>{notifications.filter(n => !n.isRead).length} unread</span></div>{notifications.filter(n => !n.isRead).slice(0, 5).map(item => <button key={item._id} onClick={() => markRead(item)}><b>{item.title}</b><span>{item.message}</span><small>Mark as read · {dateTime(item.createdAt)}</small></button>)}</section>}
    {showForm && <form className="application-form" onSubmit={submit}>
      <h3>{role === "teacher" ? "New Application to Admin" : `New Application${role === "parent" && studentName ? ` for ${studentName}` : ""}`}</h3>
      {role === "parent" && children.length > 1 && <label>Child<select value={studentId} disabled><option value={studentId}>{studentName}</option></select><small>Change the selected child from the Parent Dashboard top bar.</small></label>}
      <div className="application-form-grid">
        <label>Application Category<select value={form.category} onChange={e => setForm(v => ({ ...v, category: e.target.value }))}>{categories.map(x => <option key={x}>{x}</option>)}</select></label>
        {role !== "teacher" && <label>Send To Teacher<select required value={form.receiverTeacherId} onChange={e => setForm(v => ({ ...v, receiverTeacherId: e.target.value }))}><option value="">Select assigned teacher</option>{teachers.map(t => <option key={t._id} value={t._id}>{t.name}{t.email ? ` (${t.email})` : ""}</option>)}</select></label>}
        <label className="application-wide">Subject<input required maxLength="150" value={form.subject} onChange={e => setForm(v => ({ ...v, subject: e.target.value }))} placeholder="e.g. Request for two days leave" /></label>
        <label className="application-wide">Application Details<textarea required rows="5" maxLength="5000" value={form.message} onChange={e => setForm(v => ({ ...v, message: e.target.value }))} placeholder="Write your application details clearly..." /></label>
        <label className="application-wide">Attachment Link (optional)<input type="url" value={form.attachmentUrl} onChange={e => setForm(v => ({ ...v, attachmentUrl: e.target.value }))} placeholder="https://... (Google Drive or document link)" /></label>
      </div>
      <button className="application-primary" type="submit" disabled={saving || (role !== "teacher" && !teachers.length)}>{saving ? "Submitting..." : "Submit Application"}</button>
      {role !== "teacher" && !teachers.length && <p className="application-muted">No assigned teacher was found for this student. Please contact the school admin.</p>}
    </form>}

    <div className="application-tabs">
      {(role === "admin" || role === "teacher") && <button className={tab === "inbox" ? "active" : ""} onClick={() => setTab("inbox")}>Received ({inbox.length})</button>}
      <button className={tab === "mine" ? "active" : ""} onClick={() => setTab("mine")}>{role === "teacher" ? "Sent to Admin" : role === "admin" ? "My Submissions" : "My Applications"} ({mine.length})</button>
      <button className="application-refresh" onClick={load}>↻ Refresh</button>
    </div>
    {loading ? <div className="application-empty">Loading applications...</div> : !list.length ? <div className="application-empty">No applications found in this section.</div> : <div className="application-list">{list.map(app => {
      const receiverCanAct = tab === "inbox" && ((role === "admin" && app.receiverRole === "admin") || (role === "teacher" && app.receiverRole === "teacher"));
      const canAppeal = tab === "mine" && app.applicantUserId === (JSON.parse(sessionStorage.getItem("user") || localStorage.getItem("user") || "{}")?.id) && app.status === "Rejected" && app.receiverRole === "teacher" && !app.appealedAt;
      const canUpdate = tab === "mine" && app.applicantUserId === (JSON.parse(sessionStorage.getItem("user") || localStorage.getItem("user") || "{}")?.id) && app.status === "Changes Requested";
      return <article className="application-card" key={app._id}>
        <div className="application-card-top"><div><span className="application-number">{app.applicationNumber || "Application"} · {app.category}</span><h3>{app.subject}</h3></div><span className={`application-status ${statusClass(app.status)}`}>{app.status}</span></div>
        <div className="application-meta"><span>From: <b>{app.applicantName}</b> ({app.applicantRole})</span>{app.studentName && <span>For: <b>{app.studentName}</b></span>}<span>To: <b>{app.receiverName || app.receiverRole}</b></span><span>{dateTime(app.createdAt)}</span></div>
        <p className="application-message">{app.message}</p>
        {app.attachmentUrl && <a className="application-attachment" href={app.attachmentUrl} target="_blank" rel="noreferrer">Open attachment ↗</a>}
        {app.response && <div className="application-response"><b>Latest response:</b> {app.response}</div>}
        {app.history?.length > 0 && <details className="application-history"><summary>Application History ({app.history.length})</summary><ol>{app.history.map((h, i) => <li key={`${app._id}-${i}`}><b>{h.action}</b><span>{h.byName} · {dateTime(h.at)}</span>{h.note && <p>{h.note}</p>}</li>)}</ol></details>}
        {receiverCanAct && <div className="application-action-area"><label>Response / Reason<textarea rows="2" value={notes[app._id] || ""} onChange={e => setNotes(v => ({ ...v, [app._id]: e.target.value }))} placeholder="Add a message for the applicant..." /></label><div className="application-actions"><button disabled={saving} onClick={() => respond(app, "Under Review")}>Under Review</button><button disabled={saving} className="approve" onClick={() => respond(app, "Approved")}>Approve</button><button disabled={saving} className="reject" onClick={() => respond(app, "Rejected")}>Reject</button><button disabled={saving} onClick={() => respond(app, "Changes Requested")}>Request Changes</button>{role === "teacher" && <button disabled={saving} onClick={() => respond(app, "Forwarded")}>Forward to Admin</button>}</div></div>}
        {canUpdate && <div className="application-action-area"><label>Update Subject<input value={editDrafts[app._id]?.subject ?? app.subject} onChange={e => setEditDrafts(v => ({ ...v, [app._id]: { ...(v[app._id] || {}), subject: e.target.value } }))} /></label><label>Update Details<textarea rows="3" value={editDrafts[app._id]?.message ?? app.message} onChange={e => setEditDrafts(v => ({ ...v, [app._id]: { ...(v[app._id] || {}), message: e.target.value } }))} /></label><button className="application-primary" disabled={saving} onClick={() => updateApplication(app)}>Update & Resubmit</button></div>}
        {canAppeal && <div className="application-action-area"><label>Reason for appeal<textarea rows="2" value={appealNotes[app._id] || ""} onChange={e => setAppealNotes(v => ({ ...v, [app._id]: e.target.value }))} placeholder="Explain why Admin should review this decision..." /></label><button className="application-primary" disabled={saving || !(appealNotes[app._id] || "").trim()} onClick={() => appeal(app)}>Appeal to Admin</button></div>}
      </article>;
    })}</div>}
  </div>;
}
