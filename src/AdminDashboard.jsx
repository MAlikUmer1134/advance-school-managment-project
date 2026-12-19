
import "./AdminDashboard.css";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import NotificationBell from "./NotificationBell";
import useNotifications from "./hooks/useNotifications";

const API = "/api";

export default function AdminDashboard() {
  const navigate = useNavigate();
  const token = sessionStorage.getItem("token") || localStorage.getItem("token");
  const notificationData = useNotifications(token, "admin", item => {
    const paths = { applications: "/admin-dashboard/applications", fees: "/admin-dashboard/fees", events: "/admin-dashboard/events", results: "/admin-dashboard/results", timetable: "/admin-dashboard/timetable", attendance: "/admin-dashboard/attendance", notices: "/admin-dashboard" };
    navigate(paths[item.section] || "/admin-dashboard");
  });
  const [noticeForm, setNoticeForm] = useState({ title: "", message: "", audience: "All" });
  const [noticeStatus, setNoticeStatus] = useState("");
  const [sendingNotice, setSendingNotice] = useState(false);

  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [loading, setLoading] = useState(true);

  // School Information
  const [school, setSchool] = useState({
    schoolName: "School MS",
    address: "",
    phone: "",
    email: ""
  });

  // Today's date
  const today = (() => {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  })();

  // Fetch Dashboard and School Data
  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const [
          studentRes,
          teacherRes,
          classRes,
          attendanceRes,
          schoolRes
        ] = await Promise.all([
          fetch(`${API}/students`),
          fetch(`${API}/teachers`, { headers: { Authorization: `Bearer ${sessionStorage.getItem("token") || localStorage.getItem("token")}` } }),
          fetch(`${API}/classes`),
          fetch(`${API}/attendance`),
          fetch(`${API}/school`)
        ]);

        if (
          !studentRes.ok ||
          !teacherRes.ok ||
          !classRes.ok ||
          !attendanceRes.ok
        ) {
          throw new Error("Failed to fetch dashboard data");
        }

        const [
          studentData,
          teacherData,
          classData,
          attendanceData,
          schoolData
        ] = await Promise.all([
          studentRes.json(),
          teacherRes.json(),
          classRes.json(),
          attendanceRes.json(),
          schoolRes.ok ? schoolRes.json() : Promise.resolve({})
        ]);

        const getArray = (data, key) => {
          if (Array.isArray(data)) return data;
          if (Array.isArray(data?.[key])) return data[key];
          return [];
        };

        setStudents(getArray(studentData, "students"));
        setTeachers(getArray(teacherData, "teachers"));
        setClasses(getArray(classData, "classes"));
        setAttendance(getArray(attendanceData, "attendance"));

        if (schoolData && schoolData._id) {
          setSchool({
            schoolName: schoolData.schoolName || "School MS",
            address: schoolData.address || "",
            phone: schoolData.phone || "",
            email: schoolData.email || ""
          });
        }

      } catch (error) {
        console.error("Dashboard loading error:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  // Today's Attendance
  const todayAttendance = attendance.filter(
    (item) => item.date === today
  );

  const presentCount = todayAttendance.filter(
    (item) => item.status === "Present"
  ).length;

  const absentCount = todayAttendance.filter(
    (item) => item.status === "Absent"
  ).length;

  const lateCount = todayAttendance.filter(
    (item) => item.status === "Late"
  ).length;

  const attendancePercentage =
    todayAttendance.length > 0
      ? Math.round(
          ((presentCount + lateCount) / todayAttendance.length) * 100
        )
      : 0;

  // Recent Students
  const recentStudents = [...students]
    .sort(
      (a, b) =>
        new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    )
    .slice(0, 4);

  const sendSchoolNotice = async event => {
    event.preventDefault(); setNoticeStatus(""); setSendingNotice(true);
    try {
      const response = await fetch(`${API}/notifications/notice`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(noticeForm) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to send notice.");
      setNoticeStatus(result.message || "Notice sent successfully."); setNoticeForm({ title: "", message: "", audience: "All" });
      notificationData.refreshNotifications();
    } catch (error) { setNoticeStatus(error.message); }
    finally { setSendingNotice(false); }
  };

  // Logout
  const handleLogout = () => {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/");
  };

  return (
    <div className="AdminDashboard">

      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="logo-icon">🎓</div>
          <div>
            <h2>{school.schoolName}</h2>
            <span>Management System</span>
          </div>
        </div>

        <nav className="sidebar-menu">
          <Link to="/admin-dashboard" className="active">
            <span>🏠</span> Dashboard
          </Link>

          <Link to="/admin-dashboard/students">
            <span>👨‍🎓</span> Students
          </Link>

          <Link to="/admin-dashboard/teachers">
            <span>👨‍🏫</span> Teachers
          </Link>

          <Link to="/admin-dashboard/classes">
            <span>🏫</span> Classes
          </Link>

          <Link to="/admin-dashboard/attendance">
            <span>📋</span> Attendance
          </Link>

          <Link to="/admin-dashboard/timetable">
            <span>🗓️</span> Timetable
          </Link>

          <Link to="/admin-dashboard/events">
            <span>🎉</span> Events & Gallery
          </Link>

          <Link to="/admin-dashboard/fees">
            <span>💰</span> Fees Management
          </Link>

          <Link to="/admin-dashboard/exams">
            <span>📝</span> Exam Management
          </Link>

          <Link to="/admin-dashboard/results">
            <span>📊</span> Exam & Results
          </Link>

          <Link to="/admin-dashboard/applications">
            <span>✉</span> Applications {notificationData.pendingApplications > 0 && <b className="admin-nav-count">{notificationData.pendingApplications > 99 ? "99+" : notificationData.pendingApplications}</b>}
          </Link>

          <Link to="/admin-dashboard/users">
            <span>👥</span> User Management
          </Link>

          <Link to="/admin-dashboard/reports"><span>▥</span> Reports & Analytics</Link>
          <Link to="/admin-dashboard/settings">
            <span>⚙️</span> Settings
          </Link>
        </nav>

        <button className="logout-btn" onClick={handleLogout}>
          <span>🚪</span> Logout
        </button>
      </aside>

      {/* Main Content */}
      <main className="main-content">

        {/* Topbar */}
        <header className="topbar">
          <div>
            <h1 className="record-color">Admin Dashboard</h1>
            <div className="school-contact-info">
              <p style={{ color: "red" }}>Welcome to {school.schoolName}</p>

              {school.address && <small>📍 {school.address}</small>}

              {school.phone && <small>📞 {school.phone}</small>}

              {school.email && <small>✉️ {school.email}</small>}
            </div>
          </div>

          <div className="admin-profile">
            <NotificationBell data={notificationData} onOpen={item => {
              const paths = { applications: "/admin-dashboard/applications", fees: "/admin-dashboard/fees", events: "/admin-dashboard/events", results: "/admin-dashboard/results", timetable: "/admin-dashboard/timetable", attendance: "/admin-dashboard/attendance" };
              navigate(paths[item.section] || "/admin-dashboard");
            }} />
            <div className="profile-avatar">A</div>
            <div className="profile-info">
              <strong>Administrator</strong>
              <span style={{ color: "red" }}>Admin</span>
            </div>
          </div>
        </header>

        <section className="admin-notice-composer">
          <div><h3>Send School Notice</h3><p>Send a dashboard and browser notification to selected school users.</p></div>
          <form onSubmit={sendSchoolNotice}>
            <input required maxLength="120" placeholder="Notice title" value={noticeForm.title} onChange={event => setNoticeForm(current => ({ ...current, title: event.target.value }))} />
            <textarea required maxLength="1500" rows="2" placeholder="Write your notice..." value={noticeForm.message} onChange={event => setNoticeForm(current => ({ ...current, message: event.target.value }))} />
            <div><select value={noticeForm.audience} onChange={event => setNoticeForm(current => ({ ...current, audience: event.target.value }))}><option value="All">All students, parents & teachers</option><option value="Teachers">Teachers</option><option value="Students">Students</option><option value="Parents">Parents</option></select><button type="submit" disabled={sendingNotice}>{sendingNotice ? "Sending..." : "Send Notice"}</button></div>
            {noticeStatus && <small role="status">{noticeStatus}</small>}
          </form>
        </section>

        {/* Statistics */}
        <section className="stats-grid">

          <div className="stat-card">
            <div className="stat-icon students-icon">👨‍🎓</div>
            <div>
              <span>Total Students</span>
              <h2 className="record-color">{loading ? "..." : students.length}</h2>
              <small>Registered students</small>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon teachers-icon">👨‍🏫</div>
            <div>
              <span>Total Teachers</span>
              <h2 className="record-color">{loading ? "..." : teachers.length}</h2>
              <small>Registered teachers</small>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon classes-icon">🏫</div>
            <div>
              <span>Total Classes</span>
              <h2 className="record-color">{loading ? "..." : classes.length}</h2>
              <small>Created class sections</small>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon attendance-icon">📅</div>
            <div>
              <span>Today's Attendance</span>
              <h2 className="record-color">{loading ? "..." : `${attendancePercentage}%`}</h2>
              <small>{todayAttendance.length} attendance records</small>
            </div>
          </div>

        </section>

        {/* Dashboard Grid */}
        <section className="AdminDashboard-grid">

          {/* Recent Students */}
          <div className="AdminDashboard-card recent-card">
            <div className="card-header">
              <div>
                <h3>Recent Students</h3>
                <p>Recently added students</p>
              </div>

              <Link to="/admin-dashboard/students" className="view-btn">
                View All
              </Link>
            </div>

            <div className="student-list">

              {loading ? (
                <p>Loading students...</p>
              ) : recentStudents.length > 0 ? (
                recentStudents.map((student) => (
                  <div className="student-row" key={student._id}>
                    <div className="student-avatar">
                      {student.name
                        ?.split(" ")
                        .map((word) => word[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>

                    <div className="student-details">
                      <strong>{student.name}</strong>
                      <span>
                        Class {student.className || "Not assigned"}
                      </span>
                    </div>

                    <span className="status active-status">
                      Active
                    </span>
                  </div>
                ))
              ) : (
                <p>No students registered yet.</p>
              )}

            </div>
          </div>

          {/* Quick Actions */}
          <div className="AdminDashboard-card">
            <div className="card-header">
              <div>
                <h3>Quick Actions</h3>
                <p>Common management tasks</p>
              </div>
            </div>

            <div className="quick-actions">

              <Link to="/admin-dashboard/students">
                <span>➕</span>
                <div>
                  <strong>Add Student</strong>
                  <small>Register new student</small>
                </div>
              </Link>

              <Link to="/admin-dashboard/teachers">
                <span>👨‍🏫</span>
                <div>
                  <strong>Add Teacher</strong>
                  <small>Register new teacher</small>
                </div>
              </Link>

              <Link to="/admin-dashboard/attendance">
                <span>📅</span>
                <div>
                  <strong>Mark Attendance</strong>
                  <small>Record student attendance</small>
                </div>
              </Link>

              <Link to="/admin-dashboard/results">
                <span>📝</span>
                <div>
                  <strong>Add Result</strong>
                  <small>Enter examination results</small>
                </div>
              </Link>

            </div>
          </div>

        </section>

        {/* Attendance Overview */}
        <section className="AdminDashboard-card attendance-card">

          <div className="card-header">
            <div>
              <h3>Attendance Overview</h3>
              <p>Today's student attendance</p>
            </div>

            <span className="attendance-percentage">
              {loading ? "..." : `${attendancePercentage}%`}
            </span>
          </div>

          <div className="progress-container">
            <div className="progress-bar">
              <div
                className="progress-fill"
                style={{ width: `${attendancePercentage}%` }}
              ></div>
            </div>
          </div>

          <div className="attendance-info">
            <div>
              <span className="dot present"></span>
              Present
              <strong>{loading ? "..." : presentCount}</strong>
            </div>

            <div>
              <span className="dot absent"></span>
              Absent
              <strong>{loading ? "..." : absentCount}</strong>
            </div>

            <div>
              <span className="dot late"></span>
              Late
              <strong>{loading ? "..." : lateCount}</strong>
            </div>
          </div>

        </section>

        <footer className="AdminDashboard-footer">
          © 2026 {school.schoolName}. All Rights Reserved.
        </footer>

      </main>
    </div>
  );
}
