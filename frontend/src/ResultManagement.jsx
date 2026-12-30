
import React, { useEffect, useState } from "react";
import "./ResultManagement.css";

const API = "/api";

function ResultManagement() {
  const [students, setStudents] = useState([]);
  const [exams, setExams] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  const [form, setForm] = useState({
    examId: "",
    studentId: "",
    obtainedMarks: "",
    remarks: ""
  });

  // Load all data
  const fetchData = async () => {
    try {
      setLoading(true);

      const [studentRes, examRes, resultRes] = await Promise.all([
        fetch(`${API}/students`),
        fetch(`${API}/exams`),
        fetch(`${API}/results`)
      ]);

      if (!studentRes.ok || !examRes.ok || !resultRes.ok) {
        throw new Error("Failed to load data");
      }

      const studentData = await studentRes.json();
      const examData = await examRes.json();
      const resultData = await resultRes.json();

      setStudents(
        Array.isArray(studentData)
          ? studentData
          : studentData.students || studentData.data || []
      );

      setExams(
        Array.isArray(examData)
          ? examData
          : examData.exams || examData.data || []
      );

      setResults(
        Array.isArray(resultData)
          ? resultData
          : resultData.results || resultData.data || []
      );

    } catch (error) {
      console.error(error);
      window.__appToast("Data load nahi ho saka. Backend check karein.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Get student class and section
  const getStudentClassInfo = (student) => {
    const value = (student.className || "").trim();
    const parts = value.split("-");

    return {
      className: parts[0]?.trim() || "",
      section: parts[1]?.trim() || ""
    };
  };

  // Selected exam
  const selectedExam = exams.find(
    (exam) => exam._id === form.examId
  );

  // Students belonging to selected exam
  const filteredStudents = selectedExam
    ? students.filter((student) => {
        const info = getStudentClassInfo(student);

        return (
          info.className === selectedExam.className &&
          info.section === selectedExam.section
        );
      })
    : [];

  // Calculate percentage and grade for preview
  const calculateGrade = (obtained, total) => {
    if (
      obtained === "" ||
      !Number.isFinite(Number(obtained)) ||
      !total
    ) {
      return { percentage: 0, grade: "-" };
    }

    const percentage = Number(
      ((Number(obtained) / Number(total)) * 100).toFixed(2)
    );

    let grade;

    if (percentage >= 90) grade = "A+";
    else if (percentage >= 80) grade = "A";
    else if (percentage >= 70) grade = "B";
    else if (percentage >= 60) grade = "C";
    else if (percentage >= 50) grade = "D";
    else grade = "F";

    return { percentage, grade };
  };

  const preview = calculateGrade(
    form.obtainedMarks,
    selectedExam?.totalMarks
  );

  // Add result
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!selectedExam || !form.studentId) {
      window.__appToast("Please select an exam and student");
      return;
    }

    const marks = Number(form.obtainedMarks);

    if (
      form.obtainedMarks === "" ||
      !Number.isFinite(marks) ||
      marks < 0 ||
      marks > selectedExam.totalMarks
    ) {
      window.__appToast("Please enter valid obtained marks");
      return;
    }

    try {
      const response = await fetch(`${API}/results`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          studentId: form.studentId,
          examId: form.examId,
          obtainedMarks: marks,
          remarks: form.remarks
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Result could not be saved");
      }

      window.__appToast("Result added successfully!");

      setForm({
        examId: form.examId,
        studentId: "",
        obtainedMarks: "",
        remarks: ""
      });

      fetchData();

    } catch (error) {
      window.__appToast(error.message);
    }
  };

  // Update result
  const handleUpdate = async (result) => {
    const amount = await window.__appPrompt(
      `Enter new obtained marks for ${result.studentName}:`,
      result.obtainedMarks
    );

    if (amount === null) return;

    const marks = Number(amount);

    if (
      amount.trim() === "" ||
      !Number.isFinite(marks) ||
      marks < 0 ||
      marks > result.totalMarks
    ) {
      window.__appToast("Please enter valid marks");
      return;
    }

    try {
      const response = await fetch(
        `${API}/results/${result._id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            obtainedMarks: marks,
            remarks: result.remarks
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Update failed");
      }

      window.__appToast("Result updated successfully!");
      fetchData();

    } catch (error) {
      window.__appToast(error.message);
    }
  };

  // Delete result
  const handleDelete = async (id) => {
    if (!await window.__appConfirm("Are you sure you want to delete this result?")) {
      return;
    }

    try {
      const response = await fetch(`${API}/results/${id}`, {
        method: "DELETE"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Delete failed");
      }

      window.__appToast("Result deleted successfully!");
      fetchData();

    } catch (error) {
      window.__appToast(error.message);
    }
  };

  // Search results
  const filteredResults = results.filter((result) => {
    const value = search.toLowerCase();

    return (
      result.studentName?.toLowerCase().includes(value) ||
      result.rollNumber?.toLowerCase().includes(value) ||
      result.subject?.toLowerCase().includes(value) ||
      result.examName?.toLowerCase().includes(value)
    );
  });

  // Statistics
  const totalResults = results.length;

  const averagePercentage = totalResults
    ? (
        results.reduce(
          (sum, result) => sum + Number(result.percentage || 0),
          0
        ) / totalResults
      ).toFixed(2)
    : 0;

  const passedStudents = results.filter(
    (result) => Number(result.percentage) >= 50
  ).length;

  const failedStudents = totalResults - passedStudents;

  return (
    <div className="result-page">

      {/* Header */}
      <div className="result-header">
        <div>
          <h1>Exam & Results Management</h1>
          <p>Manage student marks, percentages and grades</p>
        </div>
      </div>

      {/* Statistics */}
      <div className="result-stats">

        <div className="result-stat-card">
          <h3>Total Results</h3>
          <h2>{totalResults}</h2>
        </div>

        <div className="result-stat-card">
          <h3>Average Percentage</h3>
          <h2>{averagePercentage}%</h2>
        </div>

        <div className="result-stat-card">
          <h3>Passed Students</h3>
          <h2>{passedStudents}</h2>
        </div>

        <div className="result-stat-card">
          <h3>Failed Students</h3>
          <h2>{failedStudents}</h2>
        </div>

      </div>

      {/* Add Result Form */}
      <div className="result-form-card">

        <h2>Add Student Result</h2>

        <form onSubmit={handleSubmit}>

          <div className="result-form-grid">

            <div className="result-field">
              <label>Select Exam</label>

              <select
                value={form.examId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    examId: e.target.value,
                    studentId: ""
                  })
                }
                required
              >
                <option value="">Select Exam</option>

                {exams.map((exam) => (
                  <option key={exam._id} value={exam._id}>
                    {exam.examName} - {exam.subject} (
                    {exam.className}-{exam.section})
                  </option>
                ))}
              </select>
            </div>

            <div className="result-field">
              <label>Select Student</label>

              <select
                value={form.studentId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    studentId: e.target.value
                  })
                }
                required
                disabled={!form.examId}
              >
                <option value="">Select Student</option>

                {filteredStudents.map((student) => (
                  <option key={student._id} value={student._id}>
                    {student.name} ({student.rollNumber})
                  </option>
                ))}
              </select>
            </div>

            <div className="result-field">
              <label>Total Marks</label>

              <input
                type="number"
                value={selectedExam?.totalMarks || ""}
                readOnly
                placeholder="Select exam first"
              />
            </div>

            <div className="result-field">
              <label>Obtained Marks</label>

              <input
                type="number"
                min="0"
                max={selectedExam?.totalMarks || undefined}
                placeholder="Enter obtained marks"
                value={form.obtainedMarks}
                onChange={(e) =>
                  setForm({
                    ...form,
                    obtainedMarks: e.target.value
                  })
                }
                required
              />
            </div>

            <div className="result-field">
              <label>Percentage</label>

              <input
                type="text"
                value={
                  form.obtainedMarks === ""
                    ? ""
                    : `${preview.percentage}%`
                }
                readOnly
                placeholder="Automatic"
              />
            </div>

            <div className="result-field">
              <label>Grade</label>

              <input
                type="text"
                value={
                  form.obtainedMarks === ""
                    ? ""
                    : preview.grade
                }
                readOnly
                placeholder="Automatic"
              />
            </div>

            <div className="result-field">
              <label>Remarks</label>

              <input
                type="text"
                placeholder="Good performance"
                value={form.remarks}
                onChange={(e) =>
                  setForm({
                    ...form,
                    remarks: e.target.value
                  })
                }
              />
            </div>

          </div>

          {form.examId && filteredStudents.length === 0 && (
            <p className="result-info">
              Is exam ki class aur section mein koi student nahi mila.
              Student ka className example: 10-A hona chahiye.
            </p>
          )}

          <button
            type="submit"
            className="add-result-btn"
            disabled={filteredStudents.length === 0}
          >
            + Save Result
          </button>

        </form>

      </div>

      {/* Results Table */}
      <div className="result-table-card">

        <div className="result-table-header">
          <h2>Student Results</h2>

          <input
            type="text"
            placeholder="Search student, roll no, subject..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="result-table-wrapper">

          <table className="result-table">

            <thead>
              <tr>
                <th>Student Name</th>
                <th>Roll Number</th>
                <th>Exam</th>
                <th>Subject</th>
                <th>Class</th>
                <th>Total Marks</th>
                <th>Obtained</th>
                <th>Percentage</th>
                <th>Grade</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>

              {loading ? (
                <tr>
                  <td colSpan="10">Loading results...</td>
                </tr>
              ) : filteredResults.length === 0 ? (
                <tr>
                  <td colSpan="10">No results found</td>
                </tr>
              ) : (
                filteredResults.map((result) => (
                  <tr key={result._id}>

                    <td>{result.studentName}</td>

                    <td>{result.rollNumber}</td>

                    <td>{result.examName}</td>

                    <td>{result.subject}</td>

                    <td>
                      {result.className}-{result.section}
                    </td>

                    <td>{result.totalMarks}</td>

                    <td>{result.obtainedMarks}</td>

                    <td>{result.percentage}%</td>

                    <td>
                      <span
                        className={`result-grade grade-${result.grade?.toLowerCase().replace("+", "plus")}`}
                      >
                        {result.grade}
                      </span>
                    </td>

                    <td>
                      <div className="result-actions">

                        <button
                          className="result-edit-btn"
                          onClick={() => handleUpdate(result)}
                        >
                          Update
                        </button>

                        <button
                          className="result-delete-btn"
                          onClick={() => handleDelete(result._id)}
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

      </div>

    </div>
  );
}

export default ResultManagement;
