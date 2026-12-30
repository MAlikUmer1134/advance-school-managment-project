import { Link, useOutletContext } from "react-router-dom";
import { useEffect, useState } from "react";
import { Users, GraduationCap, School, ClipboardCheck, ArrowRight, UserPlus, NotebookPen, Megaphone, ChevronDown, CalendarDays } from "lucide-react";
const API = "/api";

export default function AdminDashboard() {
  const token = sessionStorage.getItem("token") || localStorage.getItem("token");
  const notificationData = useOutletContext();
  const [failed,setFailed] = useState(false);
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
    schoolName: "School overview",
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
          !attendanceRes.ok || !schoolRes.ok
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
            schoolName: schoolData.schoolName || "School overview",
            address: schoolData.address || "",
            phone: schoolData.phone || "",
            email: schoolData.email || ""
          });
        }

      } catch (error) {
        setFailed(true); console.error(error);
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


  const cards = [
    ["Students",students.length,"students",Users],
    ["Teachers",teachers.length,"teachers",GraduationCap],
    ["Classes",classes.length,"classes",School],
    ["Attendance today",todayAttendance.length ? attendancePercentage+"%" : "—","attendance",ClipboardCheck]
  ];
  const actions = [
    ["students?add=1","Add student",UserPlus],
    ["teachers?add=1","Add teacher",GraduationCap],
    ["attendance","Mark attendance",ClipboardCheck],
    ["results","Enter results",NotebookPen]
  ];
  const link = path=>"/admin-dashboard/"+path;
  if(failed) return <main className="lv-home"><section role="alert"><h2>Could not load school records</h2><p>Check your connection and try again.</p><button onClick={()=>window.location.reload()}>Retry</button></section></main>;
  return <main className="lv-home">
    <div className="lv-title"><div><h1>{school.schoolName}</h1>
      <p>{[school.address,school.phone,school.email].filter(Boolean).join(" · ")}</p></div>
      <span><CalendarDays size={17}/>{new Date().toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",year:"numeric"})}</span>
    </div>
    <div className="lv-metrics">
      {cards.map(([label,value,path,_Icon])=><Link to={link(path)} key={path}>
        <_Icon size={21}/><span>{label}</span><strong>{loading?"…":value}</strong>
      </Link>)}
    </div>
    <div className="lv-pair">
      <section><div className="lv-heading"><h2>Recent students</h2><Link to={link("students")}>View all <ArrowRight size={15}/></Link></div>
        {loading ? <p role="status">Loading students…</p> : recentStudents.length ?
          recentStudents.map(student=><div key={student._id} className="lv-person">
            <b>{student.name.trim().split(/\s+/).map(w=>w[0]).join("").slice(0,2).toUpperCase()}</b>
            <strong>{student.name}</strong><span>Class {student.className}</span>
          </div>) :
          <div className="lv-empty"><Users size={27}/><strong>No students yet</strong>
          <p>{classes.length?"Register a student to see them here.":"Create a class before adding your first student."}</p>
          <Link to={link(classes.length?"students?add=1":"classes")}>{classes.length?"Add student":"Set up classes"} <ArrowRight size={15}/></Link></div>}
      </section>
      <section><h2>Quick actions</h2>
        {actions.map(([path,label,_Icon])=><Link className="lv-action" key={path} to={link(path)}><_Icon size={18}/>{label}<ArrowRight size={16}/></Link>)}
      </section>
    </div>
    <section>
      <div className="lv-heading"><h2>Today’s attendance</h2><Link to={link("attendance")}>Attendance <ArrowRight size={15}/></Link></div>
      {!todayAttendance.length ? <p>{loading?"Loading…":"No attendance recorded today."}</p> :
        <><progress max="100" value={attendancePercentage} aria-label="Present or late"/>
        <p>Present {presentCount} · Late {lateCount} · Absent {absentCount}</p></>}
    </section>
    <details className="lv-compose"><summary><Megaphone size={19}/>Send a school notice<ChevronDown size={17}/></summary>
      <form onSubmit={sendSchoolNotice}>
        <label>Send to<select value={noticeForm.audience} onChange={e=>setNoticeForm({...noticeForm,audience:e.target.value})}>
          <option value="All">All students, parents and teachers</option><option>Teachers</option><option>Students</option><option>Parents</option>
        </select></label>
        <label>Title<input required maxLength={120} value={noticeForm.title} onChange={e=>setNoticeForm({...noticeForm,title:e.target.value})}/></label>
        <label>Message<textarea required rows={3} maxLength={1500} value={noticeForm.message} onChange={e=>setNoticeForm({...noticeForm,message:e.target.value})}/></label>
        <button disabled={sendingNotice}>{sendingNotice?"Sending…":"Send notice"}</button>
        <p role="status">{noticeStatus}</p>
      </form>
    </details>
  </main>;
}
