import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useRef, useEffect } from "react";
import { BookOpen, LayoutDashboard, Users, GraduationCap, School, ClipboardCheck, CalendarDays, Images, Wallet, FileText, ChartColumn, Inbox, UserRoundCog, Settings, LogOut, Menu, X, Banknote, NotebookPen } from "lucide-react";
import NotificationBell from "./NotificationBell";
import useNotifications from "./hooks/useNotifications";

const groups = [
  ["", [["", "Overview", LayoutDashboard]]],
  ["School", [["students","Students",Users],["teachers","Teachers",GraduationCap],["classes","Classes",School],["attendance","Attendance",ClipboardCheck],["timetable","Timetable",CalendarDays],["exams","Exams",NotebookPen],["results","Results",FileText]]],
  ["Management", [["fees","Fees",Wallet],["payroll","Teacher payroll",Banknote],["applications","Applications",Inbox],["events","Events & gallery",Images],["reports","Reports",ChartColumn]]],
  ["Account", [["users","Users",UserRoundCog],["settings","Settings",Settings]]]
];
const root = "/admin-dashboard";
function Navigation({pending,close}) {
  const navigate = useNavigate();
  function logout(){
    if(window.schoolSite?.mode==="owner"){window.location.replace("/");return}
    for (const store of [sessionStorage,localStorage]) {
      store.removeItem("token");
      store.removeItem("user");
    }
    navigate("/",{replace:true});
  }
  return <>
    <div className="lv-brand">{window.schoolSite?.logo?<img width="36" height="36" alt="" src={window.schoolSite.logo}/>:<BookOpen size={24}/>}{window.schoolSite?.name||"Learnova"}{close && <button aria-label="Close menu" onClick={close}><X/></button>}</div>
    <nav aria-label="School navigation">
      {groups.map(([title,items])=><div key={title}>
        {title && <small>{title}</small>}
        {items.map(([path,label,_Icon])=><NavLink key={path} end to={path ? root+"/"+path : root} onClick={close}>
          <_Icon size={18} aria-hidden="true"/>{label}
          {path==="applications" && pending>0 && <b>{pending}</b>}
        </NavLink>)}
      </div>)}
    </nav>
    <button className="lv-exit" onClick={logout}><LogOut size={17}/>Sign out</button>
  </>;
}

export default function Workspace(){
  const menu=useRef(null);
  const {pathname}=useLocation();
  const navigate=useNavigate();
  const open=item=>navigate(root+ (["applications","fees","events","results","timetable","attendance"].includes(item.section)?"/"+item.section:""));
  const token=sessionStorage.getItem("token") || localStorage.getItem("token");
  const notifications=useNotifications(token,"admin",open);
  useEffect(()=>{window.scrollTo(0,0);menu.current?.close();},[pathname]);
  return <div className="lv-shell">
    <aside className="lv-side"><Navigation pending={notifications.pendingApplications}/></aside>
    <dialog ref={menu} className="lv-drawer" onClick={e=>{if(e.target===menu.current)menu.current.close();}}>
      <div><Navigation pending={notifications.pendingApplications} close={()=>menu.current.close()}/></div>
    </dialog>
    <div className="lv-work">
      <div className="lv-bar">
        <button className="lv-menu" aria-label="Open menu" onClick={()=>menu.current.showModal()}><Menu size={22}/></button>
        <span>School administration</span>
        <NotificationBell data={notifications} onOpen={open}/>
        <strong>Administrator</strong>
      </div>
      <Outlet context={notifications}/>
    </div>
  </div>;
}

