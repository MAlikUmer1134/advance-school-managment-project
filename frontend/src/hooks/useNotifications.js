import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const API = "/api";

export default function useNotifications(token, role, onOpen) {
  const [notifications, setNotifications] = useState([]);
  const [serverUnreadBySection, setServerUnreadBySection] = useState(null);
  const [pendingApplications, setPendingApplications] = useState(0);
  const [permission, setPermission] = useState(() => (typeof window !== "undefined" && "Notification" in window ? window.Notification.permission : "unsupported"));
  const firstLoad = useRef(true);
  const notificationsRef = useRef([]);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const response = await fetch(`${API}/notifications?limit=80`, { headers: { Authorization: `Bearer ${token}` } });
      if (response.ok) {
        const items = await response.json();
        const safeItems = Array.isArray(items) ? items : [];
        if (!firstLoad.current && typeof document !== "undefined" && document.hidden && permission === "granted" && "Notification" in window) {
          const oldIds = new Set(notificationsRef.current.map(item => item._id));
          safeItems.filter(item => !item.isRead && !oldIds.has(item._id)).slice(0, 3).forEach(item => {
            try {
              const notice = new window.Notification(item.title || "School update", { body: item.message, tag: item._id, icon: "/favicon.svg" });
              notice.onclick = () => {
                window.focus();
                fetch(`${API}/notifications/${item._id}/read`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
                onOpenRef.current?.(item);
                notice.close();
              };
            } catch (notificationError) { console.warn("Browser notification could not be displayed:", notificationError); }
          });
        }
        notificationsRef.current = safeItems;
        setNotifications(safeItems);
        firstLoad.current = false;
        const countResponse = await fetch(`${API}/notifications/unread-counts`, { headers: { Authorization: `Bearer ${token}` } });
        if (countResponse.ok) {
          const countData = await countResponse.json();
          setServerUnreadBySection(countData.bySection || {});
        }
      }
    } catch (error) { console.warn("Notification refresh failed:", error); }

    if (["teacher", "admin"].includes(role)) {
      try {
        const response = await fetch(`${API}/applications/pending-count`, { headers: { Authorization: `Bearer ${token}` } });
        if (response.ok) { const result = await response.json(); setPendingApplications(Number(result.count) || 0); }
      } catch (error) { console.warn("Pending application count refresh failed:", error); }
    }
  }, [token, role, permission]);

  useEffect(() => {
    firstLoad.current = true;
    load();
    const timer = window.setInterval(load, 15000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", onFocus); };
  }, [load]);

  const requestPermission = useCallback(async () => {
    if (!("Notification" in window)) { setPermission("unsupported"); return "unsupported"; }
    const next = await window.Notification.requestPermission();
    setPermission(next);
    return next;
  }, []);

  const markRead = useCallback(async id => {
    if (!id) return;
    try {
      const response = await fetch(`${API}/notifications/${id}/read`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` } });
      if (response.ok) {
        const existing = notificationsRef.current.find(item => item._id === id);
        notificationsRef.current = notificationsRef.current.map(item => item._id === id ? { ...item, isRead: true } : item);
        setNotifications(current => current.map(item => item._id === id ? { ...item, isRead: true } : item));
        if (existing && !existing.isRead) setServerUnreadBySection(current => current ? { ...current, [existing.section || "general"]: Math.max(0, (current[existing.section || "general"] || 0) - 1) } : current);
      }
    } catch (error) { console.warn("Could not mark notification as read:", error); }
  }, [token]);

  const markAllRead = useCallback(async () => {
    try {
      const response = await fetch(`${API}/notifications/read-all`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` } });
      if (response.ok) {
        notificationsRef.current = notificationsRef.current.map(item => ({ ...item, isRead: true }));
        setNotifications(current => current.map(item => ({ ...item, isRead: true })));
        setServerUnreadBySection({});
      }
    } catch (error) { console.warn("Could not mark notifications as read:", error); }
  }, [token]);

  const unreadBySection = useMemo(() => serverUnreadBySection || notifications.reduce((counts, item) => {
    if (!item.isRead) { const key = item.section || "general"; counts[key] = (counts[key] || 0) + 1; }
    return counts;
  }, {}), [serverUnreadBySection, notifications]);
  const unreadTotal = Object.values(unreadBySection).reduce((sum, count) => sum + count, 0);

  return { notifications, unreadBySection, unreadTotal, pendingApplications, permission, requestPermission, markRead, markAllRead, refreshNotifications: load };
}
