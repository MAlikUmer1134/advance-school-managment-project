import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import "./UserManagement.css";

const API = "/api";
const emptyForm = { name: "", email: "", password: "", role: "teacher", rollNumber: "", className: "", phone: "", address: "", linkedStudentId: "", linkedStudentIds: [], linkedTeacherId: "" };

export default function UserManagement() {
  const [users, setUsers] = useState([]);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const token = sessionStorage.getItem("token") || localStorage.getItem("token");
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" }), [token]);

  const loadData = async () => {
    setLoading(true); setError("");
    try {
      const [userRes, studentRes, teacherRes] = await Promise.all([
        fetch(`${API}/users`, { headers }), fetch(`${API}/students`), fetch(`${API}/teachers`, { headers: { Authorization: `Bearer ${sessionStorage.getItem("token") || localStorage.getItem("token")}` } })
      ]);
      const userData = await userRes.json();
      const studentData = await studentRes.json();
      const teacherData = await teacherRes.json();
      if (!userRes.ok) throw new Error(userData.message || "Unable to load accounts.");
      if (!studentRes.ok) throw new Error(studentData.message || "Unable to load students.");
      if (!teacherRes.ok) throw new Error(teacherData.message || "Unable to load teachers.");
      setUsers(Array.isArray(userData) ? userData : userData.users || []);
      setStudents(Array.isArray(studentData) ? studentData : studentData.students || []);
      setTeachers(Array.isArray(teacherData) ? teacherData : teacherData.teachers || []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadData(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e) => {
    e.preventDefault(); setError(""); setSuccess(""); setSaving(true);
    try {
      const response = await fetch(`${API}/users`, { method: "POST", headers, body: JSON.stringify(form) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to create account.");
      setSuccess(`Account created for ${data.user.name}. Please securely share the login credentials.`);
      setForm(emptyForm);
      await loadData();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const linkStudent = async (user, linkedStudentId) => {
    if (!linkedStudentId) return;
    setError(""); setSuccess("");
    try {
      const response = await fetch(`${API}/users/${user._id}/link-student`, { method: "PATCH", headers, body: JSON.stringify({ linkedStudentId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to link student record.");
      setSuccess(`${user.name} has been linked to ${data.user.linkedStudentId?.name || "the student record"}.`);
      await loadData();
    } catch (err) { setError(err.message); }
  };

  const linkTeacher = async (user, linkedTeacherId) => {
    if (!linkedTeacherId) return;
    setError(""); setSuccess("");
    try {
      const response = await fetch(`${API}/users/${user._id}/link-teacher`, { method: "PATCH", headers, body: JSON.stringify({ linkedTeacherId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to link teacher profile.");
      setSuccess(`${user.name} has been linked to ${data.user.linkedTeacherId?.name || "the teacher profile"}.`);
      await loadData();
    } catch (err) { setError(err.message); }
  };

  const unlinkChild = async (user, child) => {
    const confirmed = await window.__appConfirm(`Remove ${child.name}'s access from ${user.name}'s parent account? The student record itself will NOT be deleted.`);
    if (!confirmed) return;
    setError(""); setSuccess("");
    try {
      const response = await fetch(`${API}/users/${user._id}/linked-students/${child._id}`, { method: "DELETE", headers });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to remove child access.");
      setSuccess(`${child.name}'s access has been removed from ${user.name}'s parent account.`);
      await loadData();
    } catch (err) { setError(err.message); }
  };

  const toggleStatus = async (user) => {
    setError(""); setSuccess("");
    try {
      const response = await fetch(`${API}/users/${user._id}/status`, { method: "PATCH", headers, body: JSON.stringify({ isActive: !user.isActive }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to update account.");
      setSuccess(`${user.name}'s account is now ${data.isActive ? "active" : "inactive"}.`);
      await loadData();
    } catch (err) { setError(err.message); }
  };

  const roleLabel = role => role.charAt(0).toUpperCase() + role.slice(1);

  return <main className="user-management-page">
    <header className="um-header"><div><Link to="/admin-dashboard">← Back to Dashboard</Link><h1>User Management</h1><p>Create login accounts for existing students, teachers and parents.</p></div><button onClick={loadData} className="um-refresh">↻ Refresh</button></header>
    {error && <div className="um-alert error">{error}</div>}{success && <div className="um-alert success">{success}</div>}
    <section className="um-layout">
      <form className="um-card um-form" onSubmit={submit}>
        <h2>Create New Account</h2><p className="um-muted">Only the school administrator can create accounts.</p>
        <label>Full Name<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Enter full name" /></label>
        <label>Email Address<input required type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="name@school.com" /></label>
        <label>Temporary Password<input required minLength={8} type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="At least 8 characters" /></label>
        <label>Account Role<select value={form.role} onChange={e => setForm({ ...form, role: e.target.value, linkedStudentId: "", linkedStudentIds: [], linkedTeacherId: "" })}><option value="teacher">Teacher</option><option value="student">Student</option><option value="parent">Parent</option></select></label>
        {form.role === "student" && <>
          <label>Select Existing Student Record<select required value={form.linkedStudentId} onChange={e => {
            const selected = students.find(student => student._id === e.target.value);
            setForm({ ...form, linkedStudentId: e.target.value, name: selected?.name || "", email: selected?.email || "" });
          }}><option value="">Select student from Student Management</option>{students.filter(student => !users.some(user => user.role === "student" && (user.linkedStudentId?._id === student._id || user.email?.toLowerCase() === student.email?.toLowerCase()))).map(student => <option key={student._id} value={student._id}>{student.name} — {student.rollNumber} ({student.className})</option>)}</select></label>
          <small className="um-cell-help">Student ka record pehle se Student Management mein hona chahiye. Yahan sirf uska login account create hoga.</small>
        </>}
        {form.role === "teacher" && <label>Link Teacher Login to Teacher Management Profile<select required value={form.linkedTeacherId} onChange={e => { const selected = teachers.find(t => t._id === e.target.value); setForm({ ...form, linkedTeacherId: e.target.value, name: selected?.name || form.name, email: selected?.email || form.email }); }}><option value="">Select teacher profile</option>{teachers.map(teacher => <option key={teacher._id} value={teacher._id}>{teacher.name} — {teacher.subject} · {teacher.email}</option>)}</select><small>Select the existing Teacher Management profile. Name and email will be filled automatically.</small></label>}
        {form.role === "parent" && <label>Link Parent to Children (Select multiple)<select required multiple size={Math.min(Math.max(students.length, 3), 7)} value={form.linkedStudentIds} onChange={e => setForm({ ...form, linkedStudentIds: Array.from(e.target.selectedOptions, option => option.value) })}>{students.map(student => <option key={student._id} value={student._id}>{student.name} — {student.rollNumber} ({student.className})</option>)}</select><small>Hold Ctrl (Windows) or Command (Mac) to select more than one child.</small></label>}
        <button className="um-submit" disabled={saving}>{saving ? "Creating account..." : "Create Account"}</button>
      </form>
      <section className="um-card um-list-card"><div className="um-list-heading"><div><h2>Existing Accounts</h2><p className="um-muted">{users.length} accounts in the system</p></div></div>
        {loading ? <p className="um-muted">Loading accounts...</p> : users.length === 0 ? <p className="um-muted">No accounts found.</p> : <div className="um-table-wrap"><table className="um-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Linked Profile / Student</th><th>Status</th><th>Action</th></tr></thead><tbody>{users.map(user => <tr key={user._id}><td>{user.name}</td><td>{user.email}</td><td><span className={`um-role ${user.role}`}>{roleLabel(user.role)}</span></td><td>{user.role === "parent" ? <><div className="um-linked-children">{[...(user.linkedStudentIds || []), ...(user.linkedStudentId && !(user.linkedStudentIds || []).some(s => s._id === user.linkedStudentId._id) ? [user.linkedStudentId] : [])].map(child => <span className="um-linked-child" key={child._id}><span>{child.name}</span><button type="button" title={`Remove ${child.name} access`} aria-label={`Remove ${child.name} from ${user.name}`} onClick={() => unlinkChild(user, child)}>×</button></span>)}</div><select aria-label={`Add child for ${user.name}`} defaultValue="" onChange={e => linkStudent(user, e.target.value)}><option value="">+ Add another child</option>{students.filter(student => !(user.linkedStudentIds || []).some(child => child._id === student._id) && user.linkedStudentId?._id !== student._id).map(student => <option key={student._id} value={student._id}>{student.name} ({student.rollNumber})</option>)}</select><small className="um-cell-help">Use × to remove incorrect access. This does not delete the student record.</small></> : user.role === "teacher" ? (user.linkedTeacherId?.name || <select aria-label={`Link teacher profile for ${user.name}`} defaultValue="" onChange={e => linkTeacher(user, e.target.value)}><option value="">Not linked — select teacher profile</option>{teachers.filter(teacher => teacher.email?.toLowerCase() === user.email?.toLowerCase()).map(teacher => <option key={teacher._id} value={teacher._id}>{teacher.name} ({teacher.subject})</option>)}</select>) : user.role === "student" ? (user.linkedStudentId?.name || <select aria-label={`Link student for ${user.name}`} defaultValue="" onChange={e => linkStudent(user, e.target.value)}><option value="">Not linked — select</option>{students.map(student => <option key={student._id} value={student._id}>{student.name} ({student.rollNumber})</option>)}</select>) : "—"}</td><td><span className={user.isActive ? "um-active" : "um-inactive"}>{user.isActive ? "Active" : "Inactive"}</span></td><td>{user.role === "admin" ? <span className="um-muted">Protected</span> : <button className="um-status-btn" onClick={() => toggleStatus(user)}>{user.isActive ? "Deactivate" : "Activate"}</button>}</td></tr>)}</tbody></table></div>}
      </section>
    </section>
    <aside className="um-note"><strong>Security reminder:</strong> Give each person their own login details. Do not share one account between multiple people. Teacher accounts must be linked to their matching Teacher Management profile. Parent accounts can be linked to multiple student records and can view only those linked children’s school information in the Parent Portal. Use the × beside a linked child to remove incorrect access; this only unlinks the child and never deletes the Student Management record.</aside>
  </main>;
}
