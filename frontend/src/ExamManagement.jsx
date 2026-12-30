
import React, { useEffect, useState } from "react";
import "./ExamManagement.css";

const API = "/api/exams";

function ExamManagement() {
  const [exams, setExams] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");

  const initialForm = {
    examName: "",
    subject: "",
    className: "",
    section: "",
    examDate: "",
    totalMarks: ""
  };

  const [form, setForm] = useState(initialForm);

  // Fetch all exams
  const fetchExams = async () => {
    try {
      const response = await fetch(API);

      if (!response.ok) {
        throw new Error("Failed to load exams");
      }

      const data = await response.json();
      setExams(Array.isArray(data) ? data : data.exams || []);
    } catch (error) {
      console.error("Fetch error:", error);
      window.__appToast("Exams load nahi ho sake. Backend check karein.");
    }
  };

  useEffect(() => {
    fetchExams();
  }, []);

  // Input change
  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  // Add or Update Exam
  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const url = editingId ? `${API}/${editingId}` : API;
      const method = editingId ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ...form,
          totalMarks: Number(form.totalMarks)
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Operation failed");
      }

      window.__appToast(editingId ? "Exam updated successfully!" : "Exam added successfully!");

      setForm(initialForm);
      setEditingId(null);
      fetchExams();
    } catch (error) {
      console.error("Save error:", error);
      window.__appToast(error.message);
    }
  };

  // Edit Exam
  const handleEdit = (exam) => {
    setEditingId(exam._id);

    setForm({
      examName: exam.examName || "",
      subject: exam.subject || "",
      className: exam.className || "",
      section: exam.section || "",
      examDate: exam.examDate
        ? new Date(exam.examDate).toISOString().split("T")[0]
        : "",
      totalMarks: exam.totalMarks || ""
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Delete Exam
  const handleDelete = async (id) => {
    if (!await window.__appConfirm("Are you sure you want to delete this exam?")) {
      return;
    }

    try {
      const response = await fetch(`${API}/${id}`, {
        method: "DELETE"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Delete failed");
      }

      window.__appToast("Exam deleted successfully!");
      fetchExams();
    } catch (error) {
      console.error("Delete error:", error);
      window.__appToast(error.message);
    }
  };

  // Cancel edit
  const handleCancel = () => {
    setForm(initialForm);
    setEditingId(null);
  };

  const filteredExams = exams.filter((exam) =>
    `${exam.examName} ${exam.subject} ${exam.className} ${exam.section}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="exam-management">
      <div className="exam-header">
        <div>
          <h2>Exam Management</h2>
          <p>Create and manage school examinations</p>
        </div>
        <div className="exam-total">
          <h3>{exams.length}</h3>
          <span>Total Exams</span>
        </div>
      </div>

      {/* Exam Form */}
      <div className="exam-form-card">
        <h3>{editingId ? "Update Exam" : "Add New Exam"}</h3>

        <form onSubmit={handleSubmit}>
          <div className="exam-form-grid">
            <div className="exam-field">
              <label>Exam Name</label>
              <input
                type="text"
                name="examName"
                placeholder="e.g. Mid Term Exam"
                value={form.examName}
                onChange={handleChange}
                required
              />
            </div>

            <div className="exam-field">
              <label>Subject</label>
              <input
                type="text"
                name="subject"
                placeholder="e.g. Mathematics"
                value={form.subject}
                onChange={handleChange}
                required
              />
            </div>

            <div className="exam-field">
              <label>Class</label>
              <input
                type="text"
                name="className"
                placeholder="e.g. 10"
                value={form.className}
                onChange={handleChange}
                required
              />
            </div>

            <div className="exam-field">
              <label>Section</label>
              <input
                type="text"
                name="section"
                placeholder="e.g. A"
                value={form.section}
                onChange={handleChange}
                required
              />
            </div>

            <div className="exam-field">
              <label>Exam Date</label>
              <input
                type="date"
                name="examDate"
                value={form.examDate}
                onChange={handleChange}
                required
              />
            </div>

            <div className="exam-field">
              <label>Total Marks</label>
              <input
                type="number"
                name="totalMarks"
                placeholder="e.g. 100"
                min="1"
                value={form.totalMarks}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="exam-form-buttons">
            <button type="submit" className="exam-save-btn">
              {editingId ? "Update Exam" : "Add Exam"}
            </button>

            {editingId && (
              <button
                type="button"
                className="exam-cancel-btn"
                onClick={handleCancel}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Exam List */}
      <div className="exam-list-card">
        <div className="exam-list-header">
          <h3>All Examinations</h3>

          <input
            type="text"
            placeholder="Search exams..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="exam-table-wrapper">
          <table className="exam-table">
            <thead>
              <tr>
                <th>Exam Name</th>
                <th>Subject</th>
                <th>Class</th>
                <th>Section</th>
                <th>Date</th>
                <th>Total Marks</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredExams.length > 0 ? (
                filteredExams.map((exam) => (
                  <tr key={exam._id}>
                    <td>{exam.examName}</td>
                    <td>{exam.subject}</td>
                    <td>{exam.className}</td>
                    <td>{exam.section}</td>
                    <td>
                      {exam.examDate
                        ? new Date(exam.examDate).toLocaleDateString()
                        : "-"}
                    </td>
                    <td>{exam.totalMarks}</td>
                    <td>
                      <button
                        className="exam-edit-btn"
                        onClick={() => handleEdit(exam)}
                      >
                        Edit
                      </button>

                      <button
                        className="exam-delete-btn"
                        onClick={() => handleDelete(exam._id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="exam-empty">
                    No exams found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default ExamManagement;
