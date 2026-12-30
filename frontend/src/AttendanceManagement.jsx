
import React, { useEffect, useState } from "react";
import "./AttendanceManagement.css";

const STUDENT_API = "/api/students";
const ATTENDANCE_API = "/api/attendance";
const CLASS_API = "/api/classes";

function AttendanceManagement() {
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [records, setRecords] = useState([]);

  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSection, setSelectedSection] = useState("");
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().split("T")[0]
  );

  const [attendance, setAttendance] = useState({});
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  // Fetch Students and Classes
  const fetchData = async () => {
    try {
      const [studentRes, classRes] = await Promise.all([
        fetch(STUDENT_API),
        fetch(CLASS_API)
      ]);

      if (!studentRes.ok || !classRes.ok) {
        throw new Error("Failed to load data");
      }

      const studentData = await studentRes.json();
      const classData = await classRes.json();

      const studentList = Array.isArray(studentData)
        ? studentData
        : studentData.students || studentData.data || [];

      const classList = Array.isArray(classData)
        ? classData
        : classData.classes || classData.data || [];

      setStudents(Array.isArray(studentList) ? studentList : []);
      setClasses(Array.isArray(classList) ? classList : []);
    } catch (error) {
      window.__appToast(error.message);
    }
  };

  // Fetch Attendance Records
  const fetchRecords = async () => {
    try {
      const response = await fetch(ATTENDANCE_API);
      if (!response.ok) throw new Error("Failed to load attendance");

      const data = await response.json();
      setRecords(data);
    } catch (error) {
      window.__appToast(error.message);
    }
  };

  useEffect(() => {
    fetchData();
    fetchRecords();
  }, []);


// Get class name and section from student record
const getStudentClassInfo = (student) => {
  const value = (student.className || "").trim();
  const parts = value.split("-");

  return {
    className: parts[0].trim(),
    section: parts[1]?.trim() || ""
  };
};

// Combine classes from Classes and Students collections
const allClassNames = [
  ...new Set([
    ...classes.map((item) => item.className.trim()),
    ...students.map((item) => getStudentClassInfo(item).className)
  ])
];

const classOrder = [
  "Playgroup", "Nursery", "KG",
  "1", "2", "3", "4", "5",
  "6", "7", "8", "9", "10"
];

const sortedClasses = allClassNames.sort(
  (a, b) => classOrder.indexOf(a) - classOrder.indexOf(b)
);

// Get sections from both collections
const sections = [
  ...new Set([
    ...classes
      .filter((item) => item.className === selectedClass)
      .map((item) => item.section),

    ...students
      .map((student) => getStudentClassInfo(student))
      .filter((item) => item.className === selectedClass)
      .map((item) => item.section)
  ])
].filter(Boolean);

// Filter students
const filteredStudents = students.filter((student) => {
  const info = getStudentClassInfo(student);

  return (
    info.className === selectedClass &&
    info.section === selectedSection
  );
});

  // Mark Attendance
  const markAttendance = (studentId, status) => {
    setAttendance((previous) => ({
      ...previous,
      [studentId]: status
    }));
  };

  // Save Attendance
  const saveAttendance = async () => {
    if (!selectedClass || !selectedSection || !selectedDate) {
      window.__appToast("Please select class, section and date");
      return;
    }

    if (filteredStudents.length === 0) {
      window.__appToast("No students found in this class");
      return;
    }

    const missing = filteredStudents.filter(
      (student) => !attendance[student._id]
    );

    if (missing.length > 0) {
      window.__appToast("Please mark attendance for all students first");
      return;
    }

    setLoading(true);

    try {
      for (const student of filteredStudents) {
        const payload = {
          studentId: student._id,
          studentName: student.name,
          rollNumber: student.rollNumber,
          className: selectedClass,
          section: selectedSection,
          date: selectedDate,
          status: attendance[student._id]
        };

        const existingRecord = records.find(
          (record) =>
            record.studentId === student._id &&
            record.date === selectedDate
        );

        const response = await fetch(
          existingRecord
            ? `${ATTENDANCE_API}/${existingRecord._id}`
            : ATTENDANCE_API,
          {
            method: existingRecord ? "PUT" : "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify(payload)
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Attendance save failed");
        }
      }

      window.__appToast("Attendance saved successfully!");

      setAttendance({});
      fetchRecords();
    } catch (error) {
      window.__appToast(error.message);
    } finally {
      setLoading(false);
    }
  };

  // Load Existing Attendance for Selected Date
  useEffect(() => {
    const saved = {};
    if (selectedClass && selectedSection && selectedDate) {
      for (const record of records) {
        if (record.date === selectedDate && record.className === selectedClass &&
            record.section === selectedSection) {
          saved[record.studentId] = record.status;
        }
      }
    }
    setAttendance(saved);
  }, [selectedClass, selectedSection, selectedDate, records]);

  // Search Attendance Records
  const filteredRecords = records.filter((record) =>
    `${record.studentName} ${record.rollNumber} ${record.className} ${record.section}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const presentCount = filteredStudents.filter(
    (student) => attendance[student._id] === "Present"
  ).length;

  const absentCount = filteredStudents.filter(
    (student) => attendance[student._id] === "Absent"
  ).length;

  const lateCount = filteredStudents.filter(
    (student) => attendance[student._id] === "Late"
  ).length;

  return (
    <div className="attendance-page">

      <div className="attendance-header">
        <div>
          <h1>Attendance Management</h1>
          <p>Manage and track student attendance</p>
        </div>

        <div className="attendance-date">
          {selectedDate}
        </div>
      </div>

      {/* Statistics */}
      <div className="attendance-stats">
        <div className="attendance-stat-card">
          <h3>{filteredStudents.length}</h3>
          <p>Total Students</p>
        </div>

        <div className="attendance-stat-card present">
          <h3>{presentCount}</h3>
          <p>Present</p>
        </div>

        <div className="attendance-stat-card absent">
          <h3>{absentCount}</h3>
          <p>Absent</p>
        </div>

        <div className="attendance-stat-card late">
          <h3>{lateCount}</h3>
          <p>Late</p>
        </div>
      </div>

      {/* Filters */}
      <div className="attendance-card">
        <h2>Select Class and Date</h2>

        <div className="attendance-filters">
          
          <select
            value={selectedClass}
            onChange={(e) => {
              setSelectedClass(e.target.value);
              setSelectedSection("");
              setAttendance({});
            }}
          >
            <option value="">Select Class</option>

            {sortedClasses.map((className) => (
              <option key={className} value={className}>
                {["Playgroup", "Nursery", "KG"].includes(className)
                  ? className
                  : `Class ${className}`}
              </option>
            ))}
          </select>


          <select
            value={selectedSection}
            onChange={(e) => {
              setSelectedSection(e.target.value);
              setAttendance({});
            }}
            disabled={!selectedClass}
          >
            <option value="">Select Section</option>

            {sections.map((section) => (
              <option key={section} value={section}>
                Section {section}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </div>
      </div>

      {/* Mark Attendance */}
      <div className="attendance-card">
        <div className="attendance-card-header">
          <h2>Mark Student Attendance</h2>
          <span>{filteredStudents.length} Students</span>
        </div>

        <div className="attendance-table-wrapper">
          <table className="attendance-table">
            <thead>
              <tr>
                <th>Student Name</th>
                <th>Roll Number</th>
                <th>Class</th>
                <th>Attendance Status</th>
              </tr>
            </thead>

            <tbody>
              {selectedClass && selectedSection ? (
                filteredStudents.length > 0 ? (
                  filteredStudents.map((student) => (
                    <tr key={student._id}>
                      <td>{student.name}</td>
                      <td>{student.rollNumber}</td>
                      <td>{selectedClass}-{selectedSection}</td>

                      <td>
                        <div className="attendance-buttons">
                          {["Present", "Absent", "Late"].map((status) => (
                            <button
                              key={status}
                              type="button"
                              className={`status-btn ${status.toLowerCase()} ${
                                attendance[student._id] === status
                                  ? "active"
                                  : ""
                              }`}
                              onClick={() =>
                                markAttendance(student._id, status)
                              }
                            >
                              {status}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="4">
                      No students found in this class.
                    </td>
                  </tr>
                )
              ) : (
                <tr>
                  <td colSpan="4">
                    Please select a class and section first.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <button
          className="save-attendance-btn"
          onClick={saveAttendance}
          disabled={loading}
        >
          {loading ? "Saving..." : "Save Attendance"}
        </button>
      </div>

      {/* Attendance Records */}
      <div className="attendance-card">
        <div className="attendance-card-header">
          <h2>Attendance Records</h2>

          <input
            type="text"
            placeholder="Search student..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="attendance-table-wrapper">
          <table className="attendance-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Roll Number</th>
                <th>Class</th>
                <th>Date</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {filteredRecords.length > 0 ? (
                filteredRecords.map((record) => (
                  <tr key={record._id}>
                    <td>{record.studentName}</td>
                    <td>{record.rollNumber}</td>
                    <td>{record.className}-{record.section}</td>
                    <td>{record.date}</td>
                    <td>
                      <span
                        className={`record-status ${record.status.toLowerCase()}`}
                      >
                        {record.status}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5">No attendance records found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}

export default AttendanceManagement;
