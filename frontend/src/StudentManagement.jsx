
import { useEffect, useState } from "react";
import "./StudentManagement.css";

const API_URL = "/api/students";

function StudentManagement() {
  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(() => new URLSearchParams(window.location.search).get("add") === "1");
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const emptyForm = {
    name: "",
    email: "",
    rollNumber: "",
    className: "",
    monthlyFee: "",
    phone: "",
    address: ""
  };

  const [form, setForm] = useState(emptyForm);
  const [createLoginAccount, setCreateLoginAccount] = useState(false);
  const [accountPassword, setAccountPassword] = useState("");

  // Fetch students from the school database
  const fetchStudents = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(API_URL);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not load students");
      }

      setStudents(data.students || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStudents();
  }, []);

  // Handle form inputs
  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  // Add or update student
  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const url = editingId
        ? `${API_URL}/${editingId}`
        : API_URL;

      const method = editingId ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(editingId ? form : {
          ...form,
          createLoginAccount,
          accountPassword
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Operation failed");
      }

      window.__appToast(data.message || "Student saved successfully.");
      setForm(emptyForm);
      setCreateLoginAccount(false);
      setAccountPassword("");
      setShowForm(false);
      setEditingId(null);
      fetchStudents();
    } catch (err) {
      window.__appToast(err.message);
    }
  };

  // Open edit form
  const handleEdit = (student) => {
    setForm({
      name: student.name || "",
      email: student.email || "",
      rollNumber: student.rollNumber || "",
      className: student.className || "",
      monthlyFee: student.monthlyFee ?? "",
      phone: student.phone || "",
      address: student.address || ""
    });

    setCreateLoginAccount(false);
    setAccountPassword("");
    setEditingId(student._id);
    setShowForm(true);
  };

  // Delete student
  const handleDelete = async (id) => {
    const confirmDelete = await window.__appConfirm(
      "Are you sure you want to delete this student?"
    );

    if (!confirmDelete) return;

    try {
      const response = await fetch(`${API_URL}/${id}`, {
        method: "DELETE"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Delete failed");
      }

      fetchStudents();
    } catch (err) {
      window.__appToast(err.message);
    }
  };

  // Search students
  const filteredStudents = students.filter((student) => {
    const searchText = search.trim().toLowerCase();

    return (
      student.name?.toLowerCase().includes(searchText) ||
      student.rollNumber?.toLowerCase().includes(searchText) ||
      student.className?.toLowerCase().includes(searchText) ||
      student.email?.toLowerCase().includes(searchText)
    );
  });

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
    setCreateLoginAccount(false);
    setAccountPassword("");
  };

  return (
    <div className="student-page">

      <div className="student-heading">
        <div>
          <span className="page-label">ACADEMIC MANAGEMENT</span>
          <h1>Student Management</h1>
          <p>Manage student records, admissions and information.</p>
        </div>

        <button
          className="add-student-btn"
          onClick={() => {
            setEditingId(null);
            setForm(emptyForm);
            setCreateLoginAccount(false);
            setAccountPassword("");
            setShowForm(true);
          }}
        >
          + Add New Student
        </button>
      </div>

      {/* Statistics */}
      <div className="student-stats">

        <div className="student-stat-card">
          <div className="stat-symbol blue-symbol">♙</div>
          <div>
            <span>Total Students</span>
            <h2>{students.length}</h2>
            <small>Registered students</small>
          </div>
        </div>

        <div className="student-stat-card">
          <div className="stat-symbol purple-symbol">▤</div>
          <div>
            <span>Classes</span>
            <h2>
              {new Set(students.map((s) => s.className)).size}
            </h2>
            <small>Different classes</small>
          </div>
        </div>

      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <div className="student-form-card">
          <div className="form-heading">
            <div>
              <h2>{editingId ? "Edit Student" : "Add New Student"}</h2>
              <p>Enter the student's information below.</p>
            </div>

            <button aria-label="Close student form" className="close-form-btn" onClick={closeForm}>
              ✕
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="student-form-grid">

              <div className="form-field">
                <label>Student Name *</label>
                <input
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  autoFocus aria-label="Full name" placeholder="Enter full name"
                  required
                />
              </div>

              <div className="form-field">
                <label>Email Address *</label>
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="student@example.com"
                  required
                />
              </div>

              <div className="form-field">
                <label>Roll Number *</label>
                <input
                  name="rollNumber"
                  value={form.rollNumber}
                  onChange={handleChange}
                  placeholder="e.g. STU001"
                  required
                />
              </div>

              <div className="form-field">
                <label>Class *</label>
              <select
              
                name="className"
                value={form.className}
                onChange={handleChange}
                required
              >
                <option value="">Select Class</option>
                <option value="Playgroup-A">Playgroup-A</option>
                <option value="Nursery-A">Nursery-A</option>
                <option value="KG-A">KG-A</option>
                <option value="1-A">1-A</option>
                <option value="2-A">2-A</option>
                <option value="3-A">3-A</option>
                <option value="4-A">4-A</option>
                <option value="5-A">5-A</option>
                <option value="6-A">6-A</option>
                <option value="7-A">7-A</option>
                <option value="8-A">8-A</option>
                <option value="9-A">9-A</option>
                <option value="9-B">9-B</option>
                <option value="10-A">10-A</option>
                <option value="10-B">10-B</option>
              </select>
              </div>

              <div className="form-field">
                <label>Monthly Fee (Rs.) *</label>
                <input
                  type="number"
                  name="monthlyFee"
                  min="0"
                  value={form.monthlyFee}
                  onChange={handleChange}
                  placeholder="Enter monthly fee amount"
                  required
                />
                <small>Monthly fee is used to automatically create each month's fee record.</small>
              </div>

              <div className="form-field">
                <label>Phone Number</label>
                <input
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="Enter phone number"
                />
              </div>

              <div className="form-field">
                <label>Address</label>
                <input
                  name="address"
                  value={form.address}
                  onChange={handleChange}
                  placeholder="Enter address"
                />
              </div>

            </div>

            {!editingId && (
              <div className="student-account-option">
                <label className="student-account-checkbox">
                  <input
                    type="checkbox"
                    checked={createLoginAccount}
                    onChange={(e) => {
                      setCreateLoginAccount(e.target.checked);
                      if (!e.target.checked) setAccountPassword("");
                    }}
                  />
                  <span>
                    <strong>Create Student Login Account</strong>
                    <small>Student ko apne portal mein login karne ki access dein.</small>
                  </span>
                </label>
                {createLoginAccount && (
                  <div className="form-field student-account-password">
                    <label>Temporary Login Password *</label>
                    <input
                      type="password"
                      value={accountPassword}
                      onChange={(e) => setAccountPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      minLength={8}
                      required
                    />
                    <small>Student login ke liye ye password use karega.</small>
                  </div>
                )}
              </div>
            )}

            <div className="form-actions">
              <button
                type="button"
                className="cancel-btn"
                onClick={closeForm}
              >
                Cancel
              </button>

              <button type="submit" className="save-student-btn">
                {editingId ? "Update Student" : "Save Student"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Student List */}
      <div className="student-list-card">

        <div className="list-heading">
          <div>
            <h2>All Students</h2>
            <p>View and manage all registered students.</p>
          </div>

          <div className="student-search">
            <span>⌕</span>
            <input
              type="search" aria-label="Search students" placeholder="Search students…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {error && (
          <div className="student-error">
            {error}
            <button onClick={fetchStudents}>Retry</button>
          </div>
        )}

        <div className="student-table-wrapper">
          <table className="student-table">
            <thead>
              <tr>
                <th>STUDENT</th>
                <th>ROLL NUMBER</th>
                <th>CLASS</th>
                <th>MONTHLY FEE</th>
                <th>PHONE</th>
                <th>ADDRESS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="empty-message">
                    Loading students...
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan="7" className="empty-message">
                    {search.trim() ? <>No matching students. <button type="button" className="lv-clear" onClick={()=>setSearch("")}>Clear search</button></> : "No students yet. Select Add New Student to get started."}
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student) => (
                  <tr key={student._id}>
                    <td>
                      <div className="student-name-cell">
                        <div className="student-avatar">
                          {student.name?.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <strong>{student.name}</strong>
                          <small>{student.email}</small>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="roll-badge">
                        {student.rollNumber}
                      </span>
                    </td>

                    <td>{student.className}</td>
                    <td>Rs. {Number(student.monthlyFee || 0).toLocaleString("en-PK")}</td>
                    <td>{student.phone || "—"}</td>
                    <td>{student.address || "—"}</td>

                    <td>
                      <div className="student-actions">
                        <button
                          className="edit-action"
                          onClick={() => handleEdit(student)}
                          title="Edit student"
                        >
                          Edit
                        </button>

                        <button
                          className="delete-action"
                          onClick={() => handleDelete(student._id)}
                          title="Delete student"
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

        <div className="student-list-footer">
          Showing {filteredStudents.length} of {students.length} students
        </div>

      </div>
    </div>
  );
}

export default StudentManagement;



