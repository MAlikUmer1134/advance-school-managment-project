
import React, { useEffect, useState } from "react";
import "./ClassManagement.css";

const API_URL = "/api/classes";

function ClassManagement() {
  const [classes, setClasses] = useState([]);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState(null);

  const [formData, setFormData] = useState({
    className: "",
    section: "",
    classTeacher: "",
    roomNumber: "",
    capacity: 40
  });

  // Fetch Classes
  const fetchClasses = async () => {
    try {
      const response = await fetch(API_URL);
      if (!response.ok) throw new Error("Failed to load classes");

      const data = await response.json();
      setClasses(data);
    } catch (error) {
      window.__appToast(error.message);
    }
  };

  useEffect(() => {
    fetchClasses();
  }, []);

  // Handle Input
  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  // Add or Update Class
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
        body: JSON.stringify({
          ...formData,
          capacity: Number(formData.capacity)
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Operation failed");
      }

      window.__appToast(editingId ? "Class updated successfully!" : "Class added successfully!");

      resetForm();
      fetchClasses();
    } catch (error) {
      window.__appToast(error.message);
    }
  };

  // Reset Form
  const resetForm = () => {
    setFormData({
      className: "",
      section: "",
      classTeacher: "",
      roomNumber: "",
      capacity: 40
    });
    setEditingId(null);
  };

  // Edit Class
  const handleEdit = (item) => {
    setFormData({
      className: item.className,
      section: item.section,
      classTeacher: item.classTeacher || "",
      roomNumber: item.roomNumber || "",
      capacity: item.capacity || 40
    });

    setEditingId(item._id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Delete Class
  const handleDelete = async (id) => {
    if (!await window.__appConfirm("Are you sure you want to delete this class?")) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/${id}`, {
        method: "DELETE"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Delete failed");
      }

      window.__appToast("Class deleted successfully!");
      fetchClasses();
    } catch (error) {
      window.__appToast(error.message);
    }
  };

  // Search
  const filteredClasses = classes.filter((item) =>
    `${item.className} ${item.section} ${item.classTeacher} ${item.roomNumber}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="class-page">
      <div className="class-header">
        <div>
          <h1>Class Management</h1>
          <p>Manage school classes and sections</p>
        </div>
        <span className="class-total">
          Total Classes: {classes.length}
        </span>
      </div>

      {/* Add / Edit Form */}
      <div className="class-form-card">
        <h2>{editingId ? "Update Class" : "Add New Class"}</h2>

        <form onSubmit={handleSubmit}>
          <div className="class-form-grid">
            <input
              type="text"
              name="className"
              placeholder="Class Name (e.g. 10)"
              value={formData.className}
              onChange={handleChange}
              required
            />

            <input
              type="text"
              name="section"
              placeholder="Section (e.g. A)"
              value={formData.section}
              onChange={handleChange}
              required
            />

            <input
              type="text"
              name="classTeacher"
              placeholder="Class Teacher"
              value={formData.classTeacher}
              onChange={handleChange}
            />

            <input
              type="text"
              name="roomNumber"
              placeholder="Room Number"
              value={formData.roomNumber}
              onChange={handleChange}
            />

            <input
              type="number"
              name="capacity"
              placeholder="Student Capacity"
              min="1"
              value={formData.capacity}
              onChange={handleChange}
              required
            />
          </div>

          <div className="class-form-actions">
            <button type="submit" className="class-save-btn">
              {editingId ? "Update Class" : "Add Class"}
            </button>

            {editingId && (
              <button
                type="button"
                className="class-cancel-btn"
                onClick={resetForm}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Class List */}
      <div className="class-table-card">
        <div className="class-table-header">
          <h2>All Classes</h2>

          <input
            type="text"
            placeholder="Search classes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="class-table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Class</th>
                <th>Section</th>
                <th>Class Teacher</th>
                <th>Room</th>
                <th>Capacity</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredClasses.length > 0 ? (
                filteredClasses.map((item) => (
                  <tr key={item._id}>
                    <td>{item.className}</td>
                    <td>{item.section}</td>
                    <td>{item.classTeacher || "-"}</td>
                    <td>{item.roomNumber || "-"}</td>
                    <td>{item.capacity}</td>
                    <td>
                      <button
                        className="class-edit-btn"
                        onClick={() => handleEdit(item)}
                      >
                        Edit
                      </button>

                      <button
                        className="class-delete-btn"
                        onClick={() => handleDelete(item._id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="class-empty">
                    No classes found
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

export default ClassManagement;
