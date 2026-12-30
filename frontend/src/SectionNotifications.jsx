import "./SectionNotifications.css";

export default function SectionNotifications({ notifications = [], section, onRead }) {
  if (!section || section === "applications") return null;
  const items = notifications.filter(item => !item.isRead && (item.section || "general") === section).slice(0, 4);
  if (!items.length) return null;
  return <section className="section-notifications" aria-label="New section notifications">
    <div className="section-notifications-heading"><strong>New updates in this section</strong><span>{items.length} unread</span></div>
    {items.map(item => <article key={item._id} className="section-notification-item"><div><b>{item.title}</b><p>{item.message}</p><small>{new Date(item.createdAt).toLocaleString()}</small></div><button type="button" onClick={() => onRead?.(item._id)}>Mark read</button></article>)}
  </section>;
}
