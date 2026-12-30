import { Bell } from "lucide-react";
import { useState } from "react";
import "./NotificationBell.css";

const dateLabel = value => value ? new Date(value).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";

export default function NotificationBell({ data, onOpen }) {
  const [open, setOpen] = useState(false);
  const { notifications = [], unreadTotal = 0, permission, requestPermission, markRead, markAllRead } = data || {};
  const openItem = async item => {
    if (!item.isRead) await markRead(item._id);
    setOpen(false);
    onOpen?.(item);
  };
  return <div className="notification-bell-wrap">
    <button className="notification-bell-button" type="button" aria-label="Notifications" onClick={() => setOpen(value => !value)}>
      <Bell size={19} aria-hidden="true"/>{unreadTotal > 0 && <b>{unreadTotal > 99 ? "99+" : unreadTotal}</b>}
    </button>
    {open && <>
      <button className="notification-dismiss-layer" aria-label="Close notifications" onClick={() => setOpen(false)} />
      <section className="notification-popover">
        <header><div><strong>Notifications</strong><small>{unreadTotal} unread</small></div><button type="button" onClick={markAllRead} disabled={!unreadTotal}>Mark all read</button></header>
        {permission === "default" && <div className="notification-permission"><span>Get browser alerts when this dashboard is in another tab.</span><button type="button" onClick={requestPermission}>Enable</button></div>}
        {permission === "denied" && <p className="notification-permission-note">Browser alerts are blocked. Allow notifications for this site in your browser settings.</p>}
        {permission === "unsupported" && <p className="notification-permission-note">This browser does not support desktop notifications.</p>}
        <div className="notification-items">{notifications.slice(0, 12).map(item => <button type="button" key={item._id} className={`notification-item ${item.isRead ? "read" : "unread"}`} onClick={() => openItem(item)}><span className="notification-item-dot"/><span className="notification-item-copy"><strong>{item.title}</strong><span>{item.message}</span><small>{dateLabel(item.createdAt)}</small></span></button>)}{!notifications.length && <p className="notification-empty">You are all caught up.</p>}</div>
      </section>
    </>}
  </div>;
}

