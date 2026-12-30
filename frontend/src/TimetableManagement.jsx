import {printSection} from "./printSection";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import "./TimetableManagement.css";

const API = "/api";
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const emptyForm = { className: "", section: "", day: "Monday", subject: "", teacherId: "", startTime: "08:00", endTime: "08:40", roomNumber: "" };

export default function TimetableManagement() {
  const [entries, setEntries] = useState([]);
  const storedUser = sessionStorage.getItem("user") || localStorage.getItem("user");
  let currentUser = null;
  try { currentUser = storedUser ? JSON.parse(storedUser) : null; } catch { currentUser = null; }
  const isAdmin = currentUser?.role === "admin";
  const [groups, setGroups] = useState([]);
  const classes = useMemo(() => {
    const defaults = ["Playgroup", "Nursery", "KG", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];
    const options = new Map();
    function add(className, section) {
      if (className && section) options.set(JSON.stringify([className, section]), {className, section});
    }
    defaults.forEach(name => add(name, "A"));
    for (const name of ["9", "10"]) add(name, "B");
    for (const group of [...groups, ...entries]) add(group.className, group.section);
    return [...options.values()];
  }, [groups, entries]);
  const [teachers, setTeachers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [filterClass, setFilterClass] = useState("All");
  const [filterSection, setFilterSection] = useState("All");
  const [filterDay, setFilterDay] = useState("All");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [timeRes, classRes, teacherRes] = await Promise.all([
        fetch(`${API}/timetable`), fetch(`${API}/classes?timetableOptions=1`), isAdmin ? fetch(`${API}/teachers`) : Promise.resolve({ ok: true, json: async () => [] })
      ]);
      if (!timeRes.ok || !classRes.ok || !teacherRes.ok) throw new Error("Unable to load timetable data. Check that backend is running.");
      const [timeData, classData, teacherData] = await Promise.all([timeRes.json(), classRes.json(), teacherRes.json()]);
      setEntries(Array.isArray(timeData) ? timeData : timeData.entries || []);
      setGroups(Array.isArray(classData) ? classData : classData.classes || []);
      setTeachers(Array.isArray(teacherData) ? teacherData : teacherData.teachers || []);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [isAdmin]);

  useEffect(() => { loadData(); }, [loadData]);

  const sections = useMemo(() => classes.filter(c => c.className === form.className).map(c => c.section), [classes, form.className]);
  const filteredEntries = useMemo(() => entries.filter(item =>
    (filterClass === "All" || item.className === filterClass) &&
    (filterSection === "All" || item.section === filterSection) &&
    (filterDay === "All" || item.day === filterDay)
  ).sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.startTime.localeCompare(b.startTime)), [entries, filterClass, filterSection, filterDay]);

  const updateForm = (key, value) => setForm(prev => ({ ...prev, [key]: value }));
  const resetForm = () => { setForm(emptyForm); setEditingId(null); };

  const handleSubmit = async (e) => {
    e.preventDefault(); setError(""); setMessage("");
    if (!form.className || !form.section) { setError("Please select a class and section."); return; }
    if (form.startTime >= form.endTime) { setError("End time must be later than start time."); return; }
    setSaving(true);
    try {
      const token = sessionStorage.getItem("token") || localStorage.getItem("token");
      const response = await fetch(editingId ? `${API}/timetable/${editingId}` : `${API}/timetable`, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(form)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not save timetable period");
      setMessage(data.message || "Saved successfully"); resetForm(); await loadData();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };

  const editEntry = (item) => {
    setEditingId(item._id);
    setForm({ className: item.className, section: item.section, day: item.day, subject: item.subject, teacherId: item.teacherId || "", startTime: item.startTime, endTime: item.endTime, roomNumber: item.roomNumber || "" });
    setMessage(""); setError(""); window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteEntry = async (id) => {
    if (!await window.__appConfirm("Are you sure you want to delete this timetable period?")) return;
    try {
      const token = sessionStorage.getItem("token") || localStorage.getItem("token");
      const response = await fetch(`${API}/timetable/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Delete failed");
      setMessage(data.message); await loadData();
    } catch (e) { setError(e.message); }
  };

  const uniqueClasses = [...new Set(classes.map(c => c.className))];
  const filterSections = filterClass === "All" ? [...new Set(classes.map(c => c.section))] : classes.filter(c => c.className === filterClass).map(c => c.section);

  return <div className="timetable-page">
    <aside className="tt-sidebar">
      <h2>🎓 School MS</h2><p>Management System</p>
      <Link to={isAdmin ? "/admin-dashboard" : "/"}>{isAdmin ? "← Back to Dashboard" : "← Back to Login"}</Link>
    </aside>
    <main className="tt-main">
      <header className="tt-header"><div><h1>Class Timetable</h1><p>Create, update and view weekly class schedules</p></div><span className="tt-count">{entries.length} periods</span></header>
      {message && <div className="tt-success">{message}</div>}
      {error && <div className="tt-error">{error}</div>}

      {isAdmin && <section className="tt-card">
        <h2>{editingId ? "Edit Timetable Period" : "Add Timetable Period"}</h2>
        <form className="tt-form" onSubmit={handleSubmit}>
          <label>Class *<select value={form.className} onChange={e => { updateForm("className", e.target.value); updateForm("section", ""); }} required><option value="">Select class</option>{uniqueClasses.map(name => <option key={name} value={name}>{name}</option>)}</select></label>
          <label>Section *<select value={form.section} onChange={e => updateForm("section", e.target.value)} required disabled={!form.className}><option value="">Select section</option>{sections.map(section => <option key={section} value={section}>{section}</option>)}</select></label>
          <label>Day *<select value={form.day} onChange={e => updateForm("day", e.target.value)}>{DAYS.map(day => <option key={day}>{day}</option>)}</select></label>
          <label>Subject *<input value={form.subject} onChange={e => updateForm("subject", e.target.value)} placeholder="e.g. Mathematics" required /></label>
          <label>Teacher *<select value={form.teacherId} onChange={e => updateForm("teacherId", e.target.value)} required><option value="">Select teacher</option>{teachers.map(t => <option key={t._id} value={t._id}>{t.name} ({t.email}) — {t.subject}</option>)}</select></label>
          <label>Start Time *<input type="time" value={form.startTime} onChange={e => updateForm("startTime", e.target.value)} required /></label>
          <label>End Time *<input type="time" value={form.endTime} onChange={e => updateForm("endTime", e.target.value)} required /></label>
          <label>Room Number<input value={form.roomNumber} onChange={e => updateForm("roomNumber", e.target.value)} placeholder="Optional" /></label>
          <div className="tt-form-actions"><button type="submit" disabled={saving}>{saving ? "Saving..." : editingId ? "Update Period" : "Add Period"}</button>{editingId && <button type="button" className="tt-cancel" onClick={resetForm}>Cancel</button>}</div>
        </form>
        <small className="tt-note">Overlapping periods are blocked for the same class, teacher, or room.</small>
      </section>}

      <section className="tt-card">
        <div className="tt-list-heading"><div><h2>Weekly Timetable</h2><p>Choose a class to see its schedule. This timetable is available to everyone; only admin can make changes.</p></div><div className="tt-toolbar"><button className="tt-refresh" disabled={loading || !filteredEntries.length} onClick={() => printSection(".tt-table-wrap", "Weekly timetable", "Class: "+filterClass+"   ·   Section: "+filterSection+"   ·   Day: "+filterDay)}>⎙ Print</button><button className="tt-refresh" onClick={loadData}>↻ Refresh</button></div></div>
        <div className="tt-filters">
          <label>Class<select value={filterClass} onChange={e => { setFilterClass(e.target.value); setFilterSection("All"); }}><option>All</option>{uniqueClasses.map(c => <option key={c}>{c}</option>)}</select></label>
          <label>Section<select value={filterSection} onChange={e => setFilterSection(e.target.value)}><option>All</option>{filterSections.map(s => <option key={s}>{s}</option>)}</select></label>
          <label>Day<select value={filterDay} onChange={e => setFilterDay(e.target.value)}><option>All</option>{DAYS.map(d => <option key={d}>{d}</option>)}</select></label>
        </div>
        {loading ? <p className="tt-empty">Loading timetable...</p> : filteredEntries.length === 0 ? <p className="tt-empty">No timetable periods found for this selection.</p> : <div className="tt-table-wrap"><table className="tt-table"><thead><tr><th>Day</th><th>Time</th><th>Class</th><th>Subject</th><th>Teacher</th><th>Room</th>{isAdmin && <th>Actions</th>}</tr></thead><tbody>{filteredEntries.map(item => <tr key={item._id}><td><strong>{item.day}</strong></td><td>{item.startTime} – {item.endTime}</td><td>{item.className} ({item.section})</td><td>{item.subject}</td><td>{item.teacher}{!item.teacherId && " (link required)"}</td><td>{item.roomNumber || "—"}</td>{isAdmin && <td className="tt-actions"><button onClick={() => editEntry(item)}>Edit</button><button className="tt-delete" onClick={() => deleteEntry(item._id)}>Delete</button></td>}</tr>)}</tbody></table></div>}
      </section>
    </main>
  </div>;
}
