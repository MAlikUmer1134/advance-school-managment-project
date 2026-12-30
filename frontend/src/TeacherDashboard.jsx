import PortalMenu from "./PortalMenu";
import EventPhoto from "./EventPhoto";
import { useCallback, useEffect, useMemo, useState } from "react";
import AccountSettings from "./AccountSettings";
import { useNavigate } from "react-router-dom";
import "./TeacherDashboard.css";
import ApplicationCenter from "./ApplicationCenter";
import NotificationBell from "./NotificationBell";
import useNotifications from "./hooks/useNotifications";
import SectionNotifications from "./SectionNotifications";

const API = "/api/teacher-portal";
const today = () => new Date().toISOString().slice(0, 10);
const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function TeacherDashboard() {
  const navigate = useNavigate();
  const token = sessionStorage.getItem("token") || localStorage.getItem("token");
  const user = useMemo(() => {
    try { return JSON.parse(sessionStorage.getItem("user") || localStorage.getItem("user") || "{}"); }
    catch { return {}; }
  }, []);
  const [data, setData] = useState({ teacher: null, timetable: [], classes: [], students: [], exams: [], attendance: [], results: [], events: [], stats: {} });
  const [active, setActive] = useState("overview");
  const notificationData = useNotifications(token, "teacher", item => setActive(["overview", "profile", "attendance", "results", "resources", "timetable", "fees", "events", "applications", "classes", "quizzes"].includes(item.section) ? item.section : "overview"));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [selectedClass, setSelectedClass] = useState("");
  const [attendanceDate, setAttendanceDate] = useState(today());
  const [attendanceStatus, setAttendanceStatus] = useState({});
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [attendanceSearch, setAttendanceSearch] = useState("");
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [selectedExam, setSelectedExam] = useState("");
  const [marks, setMarks] = useState({});
  const [remarks, setRemarks] = useState({});
  const [savingStudent, setSavingStudent] = useState("");
  const [resourceForm, setResourceForm] = useState({ title: "", type: "Quiz", description: "", classKey: "", subject: "", resourceUrl: "" });
  const [savingResource, setSavingResource] = useState(false);
  const [quizForm, setQuizForm] = useState({ examName: "", classKey: "", subject: "", examDate: today(), quizTime: "", totalMarks: "20", description: "" });
  const [savingQuiz, setSavingQuiz] = useState(false);

  const headers = useMemo(() => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" }), [token]);
  const loadDashboard = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`${API}/me`, { headers });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to load teacher dashboard.");
      setData(result);
      if (result.classes?.length) setSelectedClass(current => current || `${result.classes[0].className}|||${result.classes[0].section}`);
      if (result.exams?.length) setSelectedExam(current => current || result.exams[0]._id);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [headers]);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  const classParts = selectedClass.split("|||");
  const currentClass = data.classes.find(item => item.className === classParts[0] && item.section === classParts[1]);
  const classStudents = data.students.filter(student => {
    const index = (student.className || "").lastIndexOf("-");
    return (student.className || "").slice(0, index) === classParts[0] && (student.className || "").slice(index + 1) === classParts[1];
  });
  const presentCount = classStudents.filter(student => attendanceStatus[student._id] === "Present").length;
  const absentCount = classStudents.filter(student => attendanceStatus[student._id] === "Absent").length;
  const lateCount = classStudents.filter(student => attendanceStatus[student._id] === "Late").length;
  const filteredAttendanceRecords = attendanceRecords.filter(record =>
    `${record.studentName || ""} ${record.rollNumber || ""} ${record.className || ""} ${record.section || ""}`.toLowerCase().includes(attendanceSearch.toLowerCase())
  );
  const currentExam = data.exams.find(exam => exam._id === selectedExam);
  const examStudents = currentExam ? data.students.filter(student => {
    const index = (student.className || "").lastIndexOf("-");
    return (student.className || "").slice(0, index) === currentExam.className && (student.className || "").slice(index + 1) === currentExam.section;
  }) : [];

  const attendanceClass = currentClass?.className;
  const attendanceSection = currentClass?.section;
  useEffect(() => {
    if (!attendanceClass || !attendanceSection || !attendanceDate || !token) return;
    let cancelled = false;
    const load = async () => {
      try {
        const params = new URLSearchParams({ className: attendanceClass, section: attendanceSection, date: attendanceDate });
        const response = await fetch(`${API}/attendance?${params}`, { headers });
        const records = await response.json();
        if (!response.ok) throw new Error(records.message || "Unable to load attendance records.");
        if (!cancelled) {
          const existing = {};
          records.forEach(record => { existing[record.studentId] = record.status; });
          setAttendanceStatus(existing);
        }
      } catch (err) { if (!cancelled) setError(err.message); }
    };
    load();
    return () => { cancelled = true; };
  }, [attendanceClass, attendanceSection, attendanceDate, headers, token]);

  const loadAttendanceHistory = useCallback(async () => {
    try {
      const response = await fetch(`${API}/attendance/records`, { headers });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to load attendance history.");
      setAttendanceRecords(Array.isArray(result) ? result : []);
    } catch (err) { setError(err.message); }
  }, [headers]);

  useEffect(() => { loadAttendanceHistory(); }, [loadAttendanceHistory]);

  const saveAttendance = async () => {
    if (!currentClass) return;
    const missing = classStudents.filter(student => !attendanceStatus[student._id]);
    if (missing.length) {
      setError(`Please mark attendance for all students. ${missing.length} student(s) are still unmarked.`);
      return;
    }
    setSavingAttendance(true); setError(""); setSuccess("");
    try {
      const records = classStudents.map(student => ({ studentId: student._id, status: attendanceStatus[student._id] }));
      const response = await fetch(`${API}/attendance`, { method: "POST", headers, body: JSON.stringify({ className: currentClass.className, section: currentClass.section, date: attendanceDate, records }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to save attendance.");
      setSuccess(result.message); await Promise.all([loadDashboard(), loadAttendanceHistory()]);
    } catch (err) { setError(err.message); }
    finally { setSavingAttendance(false); }
  };

  const saveResult = async student => {
    setSavingStudent(student._id); setError(""); setSuccess("");
    try {
      const response = await fetch(`${API}/results`, { method: "POST", headers, body: JSON.stringify({ studentId: student._id, examId: selectedExam, obtainedMarks: marks[student._id], remarks: remarks[student._id] || "" }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to save result.");
      setSuccess(`${student.name}: marks saved successfully.`); await loadDashboard();
    } catch (err) { setError(err.message); }
    finally { setSavingStudent(""); }
  };

  const scheduleQuiz = async event => {
    event.preventDefault(); setError(""); setSuccess(""); setSavingQuiz(true);
    const [className, section] = (quizForm.classKey || "").split("|||");
    try {
      const response = await fetch(`${API}/quizzes`, { method: "POST", headers, body: JSON.stringify({ examName: quizForm.examName, className, section, subject: quizForm.subject, examDate: quizForm.examDate, quizTime: quizForm.quizTime, totalMarks: quizForm.totalMarks, description: quizForm.description }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to schedule quiz.");
      setSuccess(result.message);
      setQuizForm(current => ({ ...current, examName: "", quizTime: "", description: "" }));
      await loadDashboard();
    } catch (err) { setError(err.message); }
    finally { setSavingQuiz(false); }
  };

  const publishResource = async event => {
    event.preventDefault(); setError(""); setSuccess(""); setSavingResource(true);
    const [className, section] = (resourceForm.classKey || "").split("|||");
    try {
      const response = await fetch(`${API}/resources`, { method: "POST", headers, body: JSON.stringify({ title: resourceForm.title, type: resourceForm.type, description: resourceForm.description, className, section, subject: resourceForm.subject, resourceUrl: resourceForm.resourceUrl }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to publish learning material.");
      setSuccess(result.message); setResourceForm({ title: "", type: "Quiz", description: "", classKey: resourceForm.classKey, subject: resourceForm.subject, resourceUrl: "" });
      await loadDashboard();
    } catch (err) { setError(err.message); }
    finally { setSavingResource(false); }
  };

  const removeResource = async id => {
    if (!await window.__appConfirm("Remove this learning material from student and parent portals?")) return;
    try { const response = await fetch(`${API}/resources/${id}`, { method: "DELETE", headers }); const result = await response.json(); if (!response.ok) throw new Error(result.message || "Unable to remove material."); setSuccess(result.message); await loadDashboard(); }
    catch (err) { setError(err.message); }
  };

  const logout = () => { sessionStorage.removeItem("token"); sessionStorage.removeItem("user"); localStorage.removeItem("token"); localStorage.removeItem("user"); navigate("/", { replace: true }); };
  const navItems = [
    ["overview", "⌂", "Dashboard"], ["classes", "▦", "My Classes"], ["attendance", "✓", "Attendance"],
    ["quizzes", "◷", "Quiz Schedule"], ["applications", "✉", "Applications"], ["results", "▤", "My Results"], ["resources", "▣", "Learning Materials"], ["timetable", "▦", "My Timetable"], ["events", "◇", "School Events"], ["profile", "○", "My Profile"]
  ];

  if (loading) return <div className="teacher-loading">Loading your teacher dashboard...</div>;

  return <div className="teacher-layout">
    <PortalMenu roleName="Teacher"><aside className="teacher-sidebar">
      <div className="teacher-brand"><div className="teacher-brand-icon">🎓</div><div><strong>School Portal</strong><span>Teacher Workspace</span></div></div>
      <div className="teacher-user"><div className="teacher-avatar">{(data.teacher?.name || user.name || "T").charAt(0).toUpperCase()}</div><div><strong>{data.teacher?.name || user.name || "Teacher"}</strong><span>Teacher Account</span></div></div>
      <nav className="teacher-nav">{navItems.map(([id, icon, label]) => { const count = id === "applications" ? notificationData.pendingApplications : (notificationData.unreadBySection[id] || 0); return <button key={id} className={active === id ? "active" : ""} onClick={() => { setActive(id); setError(""); setSuccess(""); }}><span>{icon}</span>{label}{count > 0 && <b className="teacher-nav-count">{count > 99 ? "99+" : count}</b>}</button>; })}</nav>
      <button className="teacher-logout" onClick={logout}>↪ Sign Out</button>
    </aside></PortalMenu>

    <main className="teacher-main">
      <header className="teacher-topbar"><div><span className="teacher-eyebrow">TEACHER PORTAL</span><h1>{navItems.find(item => item[0] === active)?.[2] || "Dashboard"}</h1></div><div className="teacher-top-actions"><span>{new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span><NotificationBell data={notificationData} onOpen={item => setActive(["overview", "profile", "attendance", "results", "resources", "timetable", "fees", "events", "applications", "classes", "quizzes"].includes(item.section) ? item.section : "overview")} /><button onClick={loadDashboard} title="Refresh dashboard">↻</button></div></header>
      <SectionNotifications notifications={notificationData.notifications} section={active} onRead={notificationData.markRead} />
      {error && <div className="teacher-alert error">{error}</div>}{success && <div className="teacher-alert success">{success}</div>}

      {active === "overview" && <>
        <section className="teacher-welcome"><div><span>WELCOME BACK</span><h2>{data.teacher?.name || user.name || "Teacher"}</h2><p>Here is your teaching activity and class overview.</p></div><div className="teacher-welcome-art">📚</div></section>
        <section className="teacher-stat-grid">
          <article><span className="stat-icon blue">▦</span><div><small>Assigned Classes</small><strong>{data.stats?.assignedClasses ?? data.classes.length}</strong></div></article>
          <article><span className="stat-icon purple">♙</span><div><small>Total Students</small><strong>{data.stats?.totalStudents ?? data.students.length}</strong></div></article>
          <article><span className="stat-icon orange">◷</span><div><small>Today's Classes</small><strong>{data.stats?.todayClasses ?? 0}</strong></div></article>
          <article><span className="stat-icon green">✓</span><div><small>Today's Attendance Marked</small><strong>{data.stats?.todayAttendance ?? 0}</strong></div></article>
        </section>
        <section className="teacher-panel"><div className="teacher-panel-heading"><div><h2>Today's Schedule</h2><p>Your timetable for today</p></div><button onClick={() => setActive("timetable")}>Full timetable →</button></div>
          {data.timetable.filter(item => item.day === new Date().toLocaleDateString("en-US", { weekday: "long" })).length ? <div className="teacher-schedule-list">{data.timetable.filter(item => item.day === new Date().toLocaleDateString("en-US", { weekday: "long" })).map(item => <div className="teacher-schedule-row" key={item._id}><strong>{item.startTime} – {item.endTime}</strong><div><b>{item.subject}</b><span>Class {item.className} - {item.section}{item.roomNumber ? ` · Room ${item.roomNumber}` : ""}</span></div></div>)}</div> : <p className="teacher-empty">No classes are scheduled for today.</p>}
        </section>
        <section className="teacher-panel"><div className="teacher-panel-heading"><div><h2>Upcoming School Events</h2><p>Published events for teachers</p></div><button onClick={() => setActive("events")}>View all →</button></div>
          {data.events.slice(0, 3).map(event => <div className="teacher-event-row" key={event._id}><div className="teacher-event-date">{new Date(event.eventDate).toLocaleDateString(undefined, { day: "2-digit", month: "short" })}</div><div><b>{event.title}</b><span>{event.venue} · {event.category}</span></div></div>)}{!data.events.length && <p className="teacher-empty">No published events yet.</p>}
        </section>
      </>}

      {active === "classes" && <section className="teacher-panel"><div className="teacher-panel-heading"><div><h2>My Assigned Classes</h2><p>Classes assigned to you in the school timetable</p></div></div>
        {data.classes.length ? <div className="teacher-class-grid">{data.classes.map(item => { const count = data.students.filter(student => { const i = student.className.lastIndexOf("-"); return student.className.slice(0, i) === item.className && student.className.slice(i + 1) === item.section; }).length; return <article key={`${item.className}-${item.section}`}><span className="class-card-icon">▦</span><h3>Class {item.className} - {item.section}</h3><p>{count} students</p><button onClick={() => { setSelectedClass(`${item.className}|||${item.section}`); setActive("attendance"); }}>Take attendance →</button></article>; })}</div> : <p className="teacher-empty">No classes assigned. Please ask admin to add your periods in Timetable Management.</p>}
        <h3 className="teacher-subheading">Students in your assigned classes</h3><div className="teacher-table-wrap"><table><thead><tr><th>Student</th><th>Roll Number</th><th>Class</th></tr></thead><tbody>{data.students.map(student => <tr key={student._id}><td>{student.name}</td><td>{student.rollNumber}</td><td>{student.className}</td></tr>)}</tbody></table>{!data.students.length && <p className="teacher-empty">No students found in your assigned classes.</p>}</div>
      </section>}

      {active === "attendance" && <>
        <section className="teacher-attendance-stats">
          <article><strong>{classStudents.length}</strong><span>Total Students</span></article>
          <article className="is-present"><strong>{presentCount}</strong><span>Present</span></article>
          <article className="is-absent"><strong>{absentCount}</strong><span>Absent</span></article>
          <article className="is-late"><strong>{lateCount}</strong><span>Late</span></article>
        </section>
        <section className="teacher-panel">
          <div className="teacher-panel-heading"><div><h2>Attendance Management</h2><p>Manage and track attendance for your assigned classes only</p></div><span className="teacher-attendance-date-chip">{attendanceDate}</span></div>
          <div className="teacher-attendance-filters">
            <label>Select Class<select value={selectedClass} onChange={e => { setSelectedClass(e.target.value); setAttendanceStatus({}); }}><option value="">Select class</option>{data.classes.map(item => <option key={`${item.className}-${item.section}`} value={`${item.className}|||${item.section}`}>Class {item.className} - {item.section}</option>)}</select></label>
            <label>Attendance Date<input type="date" value={attendanceDate} max={today()} onChange={e => setAttendanceDate(e.target.value)} /></label>
          </div>
        </section>
        <section className="teacher-panel">
          <div className="teacher-panel-heading"><div><h2>Mark Student Attendance</h2><p>{currentClass ? `Class ${currentClass.className} - ${currentClass.section} · ${classStudents.length} students` : "Select a class to view students"}</p></div></div>
          <div className="teacher-table-wrap"><table className="teacher-attendance-table"><thead><tr><th>Student Name</th><th>Roll Number</th><th>Class</th><th>Attendance Status</th></tr></thead><tbody>
            {currentClass ? classStudents.length ? classStudents.map(student => <tr key={student._id}><td>{student.name}</td><td>{student.rollNumber || "—"}</td><td>{currentClass.className}-{currentClass.section}</td><td><div className="teacher-attendance-buttons">{["Present", "Absent", "Late"].map(status => <button type="button" key={status} className={`teacher-status-btn ${status.toLowerCase()} ${attendanceStatus[student._id] === status ? "active" : ""}`} onClick={() => setAttendanceStatus(current => ({ ...current, [student._id]: status }))}>{status}</button>)}</div></td></tr>) : <tr><td colSpan="4">No students found in this class.</td></tr> : <tr><td colSpan="4">Please select a class first.</td></tr>}
          </tbody></table></div>
          <button className="teacher-primary-btn" disabled={savingAttendance || !classStudents.length} onClick={saveAttendance}>{savingAttendance ? "Saving..." : "Save Attendance"}</button>
        </section>
        <section className="teacher-panel">
          <div className="teacher-panel-heading teacher-attendance-record-heading"><div><h2>Attendance Records</h2><p>Search attendance history from your assigned classes</p></div><input type="search" value={attendanceSearch} onChange={e => setAttendanceSearch(e.target.value)} placeholder="Search student or roll number..." /></div>
          <div className="teacher-table-wrap"><table className="teacher-attendance-table"><thead><tr><th>Student</th><th>Roll Number</th><th>Class</th><th>Date</th><th>Status</th></tr></thead><tbody>
            {filteredAttendanceRecords.length ? filteredAttendanceRecords.map(record => <tr key={record._id}><td>{record.studentName}</td><td>{record.rollNumber || "—"}</td><td>{record.className}-{record.section}</td><td>{record.date}</td><td><span className={`teacher-record-status ${String(record.status).toLowerCase()}`}>{record.status}</span></td></tr>) : <tr><td colSpan="5">No attendance records found.</td></tr>}
          </tbody></table></div>
        </section>
      </>}

      {active === "quizzes" && <>
        <section className="teacher-panel">
          <div className="teacher-panel-heading"><div><h2>Schedule a Class Quiz</h2><p>Students and their linked parents will see the quiz date and details in their portals</p></div></div>
          <form className="teacher-resource-form" onSubmit={scheduleQuiz}>
            <label>Quiz Title<input required value={quizForm.examName} onChange={e => setQuizForm(v => ({ ...v, examName: e.target.value }))} placeholder="e.g. Mathematics Chapter 4 Quiz" /></label>
            <label>Assigned Class & Section<select required value={quizForm.classKey} onChange={e => { const [className, section] = e.target.value.split("|||"); const subjects = [...new Set(data.timetable.filter(p => p.className === className && p.section === section).map(p => p.subject))]; setQuizForm(v => ({ ...v, classKey: e.target.value, subject: subjects[0] || "" })); }}><option value="">Select class</option>{data.classes.map(item => <option key={`${item.className}-${item.section}`} value={`${item.className}|||${item.section}`}>Class {item.className} - {item.section}</option>)}</select></label>
            <label>Subject<select required value={quizForm.subject} onChange={e => setQuizForm(v => ({ ...v, subject: e.target.value }))}><option value="">Select subject</option>{[...new Set(data.timetable.filter(p => p.className === quizForm.classKey.split("|||")[0] && p.section === quizForm.classKey.split("|||")[1]).map(p => p.subject))].map(subject => <option key={subject}>{subject}</option>)}</select></label>
            <label>Quiz Date<input required type="date" min={today()} value={quizForm.examDate} onChange={e => setQuizForm(v => ({ ...v, examDate: e.target.value }))} /></label>
            <label>Quiz Time (optional)<input type="time" value={quizForm.quizTime} onChange={e => setQuizForm(v => ({ ...v, quizTime: e.target.value }))} /></label>
            <label>Total Marks<input required type="number" min="1" step="1" value={quizForm.totalMarks} onChange={e => setQuizForm(v => ({ ...v, totalMarks: e.target.value }))} /></label>
            <label className="resource-wide">Instructions (optional)<textarea rows="3" value={quizForm.description} onChange={e => setQuizForm(v => ({ ...v, description: e.target.value }))} placeholder="Chapters or topics students should prepare" /></label>
            <button className="teacher-primary-btn resource-wide" type="submit" disabled={savingQuiz || !data.classes.length}>{savingQuiz ? "Scheduling..." : "Schedule Quiz for Students & Parents"}</button>
          </form>
        </section>
        <section className="teacher-panel"><div className="teacher-panel-heading"><div><h2>My Scheduled Quizzes</h2><p>After conducting a quiz, open My Results to enter each student's marks</p></div></div>
          <div className="teacher-resource-grid">{data.exams.filter(item => item.examType === "Quiz" && String(item.createdByTeacherId || "") === String(data.teacher?._id)).map(item => <article key={item._id}><span className="resource-type">Quiz · Class {item.className}-{item.section}</span><h3>{item.examName}</h3><p>{item.subject} · {new Date(item.examDate).toLocaleDateString()} {item.quizTime ? `· ${item.quizTime}` : ""}</p><p>Total Marks: {item.totalMarks}</p>{item.description && <p>{item.description}</p>}<button type="button" className="teacher-save-small" onClick={() => { setSelectedExam(item._id); setActive("results"); }}>Enter Marks</button></article>)}</div>
          {!data.exams.some(item => item.examType === "Quiz" && String(item.createdByTeacherId || "") === String(data.teacher?._id)) && <p className="teacher-empty">You have not scheduled any quizzes yet.</p>}
        </section>
      </>}

      {active === "results" && <section className="teacher-panel"><div className="teacher-panel-heading"><div><h2>Enter Student Marks</h2><p>Only exams and quizzes for your assigned subjects and classes are available</p></div></div>
        <div className="teacher-filter-row"><label>Select Exam<select value={selectedExam} onChange={e => setSelectedExam(e.target.value)}><option value="">Select exam</option>{data.exams.map(exam => <option key={exam._id} value={exam._id}>{exam.examName} · {exam.subject} · Class {exam.className}-{exam.section}</option>)}</select></label></div>
        {currentExam && <><div className="teacher-exam-info"><b>{currentExam.examName}</b><span>{currentExam.examType === "Quiz" ? "Quiz" : "Exam"} · {currentExam.subject} · Total Marks: {currentExam.totalMarks} · {new Date(currentExam.examDate).toLocaleDateString()} {currentExam.quizTime ? `· ${currentExam.quizTime}` : ""}</span></div><div className="teacher-table-wrap"><table><thead><tr><th>Student</th><th>Roll Number</th><th>Obtained Marks / {currentExam.totalMarks}</th><th>Remarks</th><th>Action</th></tr></thead><tbody>{examStudents.map(student => <tr key={student._id}><td>{student.name}</td><td>{student.rollNumber}</td><td><input className="teacher-marks-input" type="number" min="0" max={currentExam.totalMarks} value={marks[student._id] ?? data.results.find(result => result.studentId === student._id && result.examId === currentExam._id)?.obtainedMarks ?? ""} onChange={e => setMarks(current => ({ ...current, [student._id]: e.target.value }))} placeholder="Marks" /></td><td><input className="teacher-remarks-input" value={remarks[student._id] ?? data.results.find(result => result.studentId === student._id && result.examId === currentExam._id)?.remarks ?? ""} onChange={e => setRemarks(current => ({ ...current, [student._id]: e.target.value }))} placeholder="Optional" /></td><td><button className="teacher-save-small" disabled={savingStudent === student._id || (marks[student._id] === undefined && !data.results.some(result => result.studentId === student._id && result.examId === currentExam._id)) || marks[student._id] === ""} onClick={() => saveResult(student)}>{savingStudent === student._id ? "Saving..." : "Save"}</button></td></tr>)}</tbody></table>{!examStudents.length && <p className="teacher-empty">No students found for this exam.</p>}</div></>}
        {!data.exams.length && <p className="teacher-empty">No exams or quizzes are available for your assigned subjects yet. You can schedule a quiz from Quiz Schedule.</p>}
        <h3 className="teacher-subheading">Recent Results</h3><div className="teacher-table-wrap"><table><thead><tr><th>Student</th><th>Exam</th><th>Subject</th><th>Marks</th><th>Grade</th></tr></thead><tbody>{data.results.map(result => <tr key={result._id}><td>{result.studentName}</td><td>{result.examName}</td><td>{result.subject}</td><td>{result.obtainedMarks}/{result.totalMarks}</td><td>{result.grade}</td></tr>)}</tbody></table>{!data.results.length && <p className="teacher-empty">No results entered yet.</p>}</div>
      </section>}

      {active === "resources" && <>
        <section className="teacher-panel"><div className="teacher-panel-heading"><div><h2>Publish Learning Material</h2><p>Create quizzes, presentations, assignments, videos or study material for your assigned class</p></div></div>
          <form className="teacher-resource-form" onSubmit={publishResource}>
            <label>Title<input required maxLength="140" value={resourceForm.title} onChange={e => setResourceForm(v => ({ ...v, title: e.target.value }))} placeholder="e.g. Chapter 3 Practice Quiz" /></label>
            <label>Material Type<select value={resourceForm.type} onChange={e => setResourceForm(v => ({ ...v, type: e.target.value }))}>{["Quiz", "Presentation", "Assignment", "Study Material", "Video"].map(type => <option key={type}>{type}</option>)}</select></label>
            <label>Assigned Class & Section<select required value={resourceForm.classKey} onChange={e => { const [className, section] = e.target.value.split("|||"); const subjects = [...new Set(data.timetable.filter(p => p.className === className && p.section === section).map(p => p.subject))]; setResourceForm(v => ({ ...v, classKey: e.target.value, subject: subjects[0] || "" })); }}><option value="">Select assigned class</option>{data.classes.map(item => <option key={`${item.className}-${item.section}`} value={`${item.className}|||${item.section}`}>Class {item.className} - {item.section}</option>)}</select></label>
            <label>Subject<select required value={resourceForm.subject} onChange={e => setResourceForm(v => ({ ...v, subject: e.target.value }))}><option value="">Select subject</option>{[...new Set(data.timetable.filter(p => p.className === resourceForm.classKey.split("|||")[0] && p.section === resourceForm.classKey.split("|||")[1]).map(p => p.subject))].map(subject => <option key={subject}>{subject}</option>)}</select></label>
            <label className="resource-wide">Resource Link (Google Drive, OneDrive, YouTube, quiz link etc.)<input required type="url" value={resourceForm.resourceUrl} onChange={e => setResourceForm(v => ({ ...v, resourceUrl: e.target.value }))} placeholder="https://..." /></label>
            <label className="resource-wide">Instructions / Description<textarea rows="3" value={resourceForm.description} onChange={e => setResourceForm(v => ({ ...v, description: e.target.value }))} placeholder="Tell students what to do or prepare." /></label>
            <button className="teacher-primary-btn resource-wide" type="submit" disabled={savingResource || !data.classes.length}>{savingResource ? "Publishing..." : "Publish for Students & Parents"}</button>
          </form>
        </section>
        <section className="teacher-panel"><div className="teacher-panel-heading"><div><h2>My Published Materials</h2><p>These are visible to students and parents of the selected class</p></div></div>
          <div className="teacher-resource-grid">{data.resources?.map(item => <article key={item._id}><span className="resource-type">{item.type} · Class {item.className}-{item.section}</span><h3>{item.title}</h3><p>{item.subject} · {new Date(item.createdAt).toLocaleDateString()}</p>{item.description && <p>{item.description}</p>}<div className="resource-actions"><a href={item.resourceUrl} target="_blank" rel="noreferrer">Open material ↗</a><button type="button" onClick={() => removeResource(item._id)}>Remove</button></div></article>)}</div>{!data.resources?.length && <p className="teacher-empty">You have not published any learning materials yet.</p>}
        </section>
      </>}

      {active === "timetable" && <section className="teacher-panel"><div className="teacher-panel-heading"><div><h2>My Weekly Timetable</h2><p>Only your assigned periods are shown</p></div></div><div className="teacher-table-wrap"><table><thead><tr><th>Day</th><th>Time</th><th>Class</th><th>Subject</th><th>Room</th></tr></thead><tbody>{[...data.timetable].sort((a,b) => weekdays.indexOf(a.day)-weekdays.indexOf(b.day) || a.startTime.localeCompare(b.startTime)).map(item => <tr key={item._id}><td>{item.day}</td><td>{item.startTime} - {item.endTime}</td><td>{item.className}-{item.section}</td><td>{item.subject}</td><td>{item.roomNumber || "—"}</td></tr>)}</tbody></table>{!data.timetable.length && <p className="teacher-empty">Your timetable has not been assigned yet.</p>}</div></section>}

      {active === "applications" && <ApplicationCenter role="teacher" />}

      {active === "events" && <section className="teacher-panel"><div className="teacher-panel-heading"><div><h2>School Events</h2><p>Published events visible to teachers</p></div></div><div className="teacher-event-grid">{data.events.map(event => <article key={event._id}><div className="event-date-chip">{new Date(event.eventDate).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</div><h3>{event.title}</h3><p>{event.description}</p><span>{event.category} · {event.venue}</span>{event.photos?.length > 0 && <div className="teacher-event-photos">{event.photos.slice(0, 3).map(photo => <EventPhoto key={photo.filename || photo.url} src={photo.url} alt={event.title} />)}</div>}</article>)}</div>{!data.events.length && <p className="teacher-empty">No published events available.</p>}</section>}

      {active === "profile" && <><AccountSettings role="teacher" /><section className="teacher-panel" style={{ marginTop: 20 }}><div className="teacher-panel-heading"><div><h2>Teaching Information</h2><p>Subject and professional details maintained by the school</p></div></div><div className="teacher-profile-grid">{[["Phone Number",data.teacher?.phone],["Subject",data.teacher?.subject],["Qualification",data.teacher?.qualification],["Address",data.teacher?.address || "Not provided"]].map(([label,value]) => <div key={label}><span>{label}</span><strong>{value || "—"}</strong></div>)}</div><p className="teacher-profile-note">You can update your account name, email and password above. For changes to subject, qualification or employment details, contact the school administrator.</p></section></>}
    </main>
  </div>;
}
