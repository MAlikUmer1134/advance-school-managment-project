
import { useEffect, useState } from "react";
import "./TeacherManagement.css";

const API_URL = "/api/teachers";

const authHeaders = () => ({ Authorization: `Bearer ${sessionStorage.getItem("token") || localStorage.getItem("token")}` });
const money = amount => `Rs. ${Number(amount || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;

function TeacherManagement() {
  const emptyForm = {
    name: "",
    email: "",
    phone: "",
    subject: "",
    qualification: "",
    address: "", monthlySalary: "", employmentType: "Unspecified", joiningDate: "", salaryNotes: "", createLoginAccount: false, password: ""
  };

  const [teachers, setTeachers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(() => new URLSearchParams(window.location.search).get("add") === "1");
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hasAccount, setHasAccount] = useState(false);

  const fetchTeachers = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(API_URL, { headers: authHeaders() });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not load teachers");
      }

      setTeachers(data.teachers || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeachers();
  }, []);

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.type === "checkbox" ? e.target.checked : e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const url = editingId
        ? `${API_URL}/${editingId}`
        : API_URL;

      const response = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: {
          ...authHeaders(), "Content-Type": "application/json"
        },
        body: JSON.stringify({ ...form, password: form.createLoginAccount ? form.password : undefined })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Operation failed");
      }

      closeForm();
      await fetchTeachers();
      window.__appToast(editingId ? "Teacher updated successfully!" : "Teacher added successfully!");
    } catch (err) {
      window.__appToast(err.message);
    }
  };

  const handleEdit = (teacher) => {
    setForm({
      name: teacher.name || "",
      email: teacher.email || "",
      phone: teacher.phone || "",
      subject: teacher.subject || "",
      qualification: teacher.qualification || "",
      address: teacher.address || "",
      monthlySalary: teacher.monthlySalary ?? "", employmentType: teacher.employmentType || "Unspecified", joiningDate: teacher.joiningDate?.slice(0, 10) || "", salaryNotes: teacher.salaryNotes || "", createLoginAccount: false, password: ""
    });

    setHasAccount(teacher.loginStatus !== "No account");
    setEditingId(teacher._id);
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    if (!await window.__appConfirm("Are you sure you want to delete this teacher?")) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/${id}`, {
        method: "DELETE", headers: authHeaders()
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Delete failed");
      }

      await fetchTeachers();
      window.__appToast("Teacher deleted successfully!");
    } catch (err) {
      window.__appToast(err.message);
    }
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
    setHasAccount(false);
  };

  const filteredTeachers = teachers.filter((teacher) => {
    const text = search.trim().toLowerCase();

    return (
      teacher.name?.toLowerCase().includes(text) ||
      teacher.email?.toLowerCase().includes(text) ||
      teacher.subject?.toLowerCase().includes(text) ||
      teacher.phone?.toLowerCase().includes(text)
    );
  });

  const uniqueSubjects = new Set(
    teachers.map((teacher) => teacher.subject)
  ).size;

  return (
    <div className="teacher-page">

      {/* Header */}
      <div className="teacher-heading">
        <div>
          <span className="teacher-label">ACADEMIC MANAGEMENT</span>
          <h1>Teacher Management</h1>
          <p>Manage your school's teachers and their information.</p>
        </div>

        <button
          className="add-teacher-btn"
          onClick={() => {
            setForm(emptyForm);
    setHasAccount(false);
            setEditingId(null);
            setShowForm(true);
          }}
        >
          + Add New Teacher
        </button>
      </div>

      {/* Statistics */}
      <div className="teacher-stats">

        <div className="teacher-stat-card">
          <div className="teacher-stat-icon teacher-blue">♙</div>
          <div>
            <span>Total Teachers</span>
            <h2>{teachers.length}</h2>
            <small>Registered teachers</small>
          </div>
        </div>

        <div className="teacher-stat-card">
          <div className="teacher-stat-icon teacher-purple">▤</div>
          <div>
            <span>Subjects</span>
            <h2>{uniqueSubjects}</h2>
            <small>Different subjects</small>
          </div>
        </div>

        <div className="teacher-stat-card">
          <div className="teacher-stat-icon teacher-green">Rs</div>
          <div><span>Monthly salary budget</span><h2>{money(teachers.reduce((sum, t) => sum + Number(t.monthlySalary || 0), 0))}</h2><small>All registered teachers</small></div>
        </div>
      </div>

      {/* Add/Edit Form */}
      {showForm && (
        <div className="teacher-form-card">

          <div className="teacher-form-heading">
            <div>
              <h2>{editingId ? "Edit Teacher" : "Add New Teacher"}</h2>
              <p>Enter teacher information below.</p>
            </div>

            <button
              aria-label="Close teacher form" className="teacher-close-btn"
              onClick={closeForm}
            >
              ✕
            </button>
          </div>

          <form onSubmit={handleSubmit}>

            <div className="teacher-form-grid">

              <div className="teacher-field">
                <label>Teacher Name *</label>
                <input
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  autoFocus aria-label="Full name" placeholder="Enter full name"
                  required
                />
              </div>

              <div className="teacher-field">
                <label>Email Address *</label>
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="teacher@school.com"
                  required
                />
              </div>

              <div className="teacher-field">
                <label>Phone Number *</label>
                <input
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="Enter phone number"
                  required
                />
              </div>

              <div className="teacher-field">
                <label>Subject *</label>
                <input
                  name="subject"
                  value={form.subject}
                  onChange={handleChange}
                  placeholder="e.g. Mathematics"
                  required
                />
              </div>

              <div className="teacher-field">
                <label>Qualification *</label>
                <input
                  name="qualification"
                  value={form.qualification}
                  onChange={handleChange}
                  placeholder="e.g. MSc Mathematics"
                  required
                />
              </div>

              <div className="teacher-field">
                <label>Address</label>
                <input
                  name="address"
                  value={form.address}
                  onChange={handleChange}
                  placeholder="Enter address"
                />
              </div>

              <div className="teacher-field"><label>Monthly Salary (Rs.)</label><input type="number" min="0" step="0.01" name="monthlySalary" value={form.monthlySalary} onChange={handleChange} /></div>
              <div className="teacher-field"><label>Employment Type</label><select name="employmentType" value={form.employmentType} onChange={handleChange}>{["Unspecified", "Full-time", "Part-time", "Contract", "Visiting"].map(type => <option key={type}>{type}</option>)}</select></div>
              <div className="teacher-field"><label>Joining Date</label><input type="date" name="joiningDate" value={form.joiningDate} onChange={handleChange} /></div>
              <div className="teacher-field"><label>Salary Notes</label><textarea name="salaryNotes" value={form.salaryNotes} onChange={handleChange} /></div>
              <div className="teacher-field">{hasAccount ? <label>Login account already linked</label> : <label className="teacher-login-check"><input type="checkbox" name="createLoginAccount" checked={form.createLoginAccount} onChange={handleChange} /> Create Teacher Login Account</label>}</div>
              {form.createLoginAccount && !hasAccount && <div className="teacher-field"><label>Login Password *</label><input type="password" name="password" autoComplete="new-password" minLength={8} maxLength={72} required value={form.password} onChange={handleChange} /><small>Teacher will log in using the email above.</small></div>}
            </div>

            <div className="teacher-form-actions">
              <button
                type="button"
                className="teacher-cancel-btn"
                onClick={closeForm}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="teacher-save-btn"
              >
                {editingId ? "Update Teacher" : "Save Teacher"}
              </button>
            </div>

          </form>
        </div>
      )}

      {/* Teacher List */}
      <div className="teacher-list-card">

        <div className="teacher-list-heading">
          <div>
            <h2>All Teachers</h2>
            <p>View and manage registered teachers.</p>
          </div>

          <div className="teacher-search">
            <span>⌕</span>
            <input
              type="search" aria-label="Search teachers" placeholder="Search teachers…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {error && (
          <div className="teacher-error">
            {error}
            <button onClick={fetchTeachers}>Retry</button>
          </div>
        )}

        <div className="teacher-table-wrapper">
          <table className="teacher-table">

            <thead>
              <tr>
                <th>TEACHER</th>
                <th>PHONE</th>
                <th>SUBJECT</th>
                <th>QUALIFICATION</th>
                <th>ADDRESS</th>
                <th>MONTHLY SALARY</th><th>LOGIN ACCOUNT</th><th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>

              {loading ? (
                <tr>
                  <td colSpan="8" className="teacher-empty">
                    Loading teachers...
                  </td>
                </tr>
              ) : filteredTeachers.length === 0 ? (
                <tr>
                  <td colSpan="8" className="teacher-empty">
                    {search.trim() ? <>No matching teachers. <button type="button" className="lv-clear" onClick={()=>setSearch("")}>Clear search</button></> : "No teachers yet. Select Add New Teacher to get started."}
                  </td>
                </tr>
              ) : (
                filteredTeachers.map((teacher) => (
                  <tr key={teacher._id}>

                    <td>
                      <div className="teacher-name-cell">
                        <div className="teacher-avatar">
                          {teacher.name?.charAt(0).toUpperCase()}
                        </div>

                        <div>
                          <strong>{teacher.name}</strong>
                          <small>{teacher.email}</small>
                        </div>
                      </div>
                    </td>

                    <td>{teacher.phone || "—"}</td>

                    <td>
                      <span className="subject-badge">
                        {teacher.subject}
                      </span>
                    </td>

                    <td>{teacher.qualification}</td>
                    <td>{teacher.address || "—"}</td>
                    <td>{money(teacher.monthlySalary)}</td><td>{teacher.loginStatus || "No account"}</td>

                    <td>
                      <div className="teacher-actions">

                        <button
                          className="teacher-edit-btn"
                          onClick={() => handleEdit(teacher)}
                        >
                          Edit
                        </button>

                        <button
                          className="teacher-delete-btn"
                          onClick={() => handleDelete(teacher._id)}
                        >
                          Delete
                        </button>

                      </div>
                    </td>

                  </tr>
                ))
              )}

            </tbody>

          </table>
        </div>

        <div className="teacher-footer">
          Showing {filteredTeachers.length} of {teachers.length} teachers
        </div>

      </div>

    </div>
  );
}

export default TeacherManagement;



