import "./Workspace.css";
import "./LocalPolish.css";
import Workspace from "./Workspace";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Login from "./Login";
import AdminDashboard from "./AdminDashboard";
import TeacherDashboard from "./TeacherDashboard";
import StudentDashboard from "./StudentDashboard";
import StudentManagement from "./StudentManagement";
import {lazy, Suspense} from "react";
import TeacherManagement from "./TeacherManagement";
import ClassManagement from "./ClassManagement";
import AttendanceManagement from "./AttendanceManagement";
import FeesManagement from "./FeesManagement";
import ResultManagement from "./ResultManagement";
import ExamManagement from "./ExamManagement";
import Settings from "./Settings";
import TimetableManagement from "./TimetableManagement";
import EventManagement from "./EventManagement";
import ParentDashboard from "./ParentDashboard";
import PublicEvents from "./PublicEvents";
import UserManagement from "./UserManagement";
import ApplicationManagement from "./ApplicationManagement";
import Reports from "./Reports";
import ProtectedRoute from "./ProtectedRoute";
import UXProvider from "./UXProvider";

const TeacherPayroll = lazy(() => import("./TeacherPayroll"));
function App() {
  return (
    <UXProvider><BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        {/* Public read-only pages */}
        <Route path="/events" element={<PublicEvents />} />

        {/* Admin-only pages */}
        <Route element={<ProtectedRoute allowedRoles={["admin"]} />}><Route element={<Workspace />}>
          <Route path="/admin-dashboard" element={<AdminDashboard />} />
          <Route path="/admin-dashboard/reports" element={<Reports />} />
          <Route path="/admin-dashboard/users" element={<UserManagement />} />
          <Route path="/admin-dashboard/payroll" element={<Suspense fallback={<p>Loading payroll…</p>}><TeacherPayroll /></Suspense>} />
          <Route path="/admin-dashboard/teachers" element={<TeacherManagement />} />
          <Route path="/admin-dashboard/students" element={<StudentManagement />} />
          <Route path="/admin-dashboard/classes" element={<ClassManagement />} />
          <Route path="/admin-dashboard/attendance" element={<AttendanceManagement />} />
          <Route path="/admin-dashboard/fees" element={<FeesManagement />} />
          <Route path="/admin-dashboard/results" element={<ResultManagement />} />
          <Route path="/admin-dashboard/exams" element={<ExamManagement />} />
          <Route path="/admin-dashboard/timetable" element={<TimetableManagement />} />
          <Route path="/admin-dashboard/events" element={<EventManagement />} />
          <Route path="/admin-dashboard/settings" element={<Settings />} />
          <Route path="/admin-dashboard/applications" element={<ApplicationManagement />} /></Route>
        </Route>

        {/* Role-specific dashboard routes */}
        <Route element={<ProtectedRoute allowedRoles={["teacher"]} />}>
          <Route path="/teacher-dashboard" element={<TeacherDashboard />} />
        </Route>
        <Route element={<ProtectedRoute allowedRoles={["student"]} />}>
          <Route path="/student-dashboard" element={<StudentDashboard />} />
        </Route>
        <Route element={<ProtectedRoute allowedRoles={["parent"]} />}>
          <Route path="/parent-dashboard" element={<ParentDashboard />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter></UXProvider>
  );
}

export default App;

