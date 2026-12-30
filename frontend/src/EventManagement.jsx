import EventPhoto from "./EventPhoto";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import "./EventManagement.css";

const API = "/api";
const emptyForm = {
  title: "", description: "", category: "Academic", eventDate: "",
  startTime: "", endTime: "", venue: "", audience: "All",
  className: "All Classes", highlights: "", status: "Draft"
};

export default function EventManagement() {
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [photoStorageAvailable, setPhotoStorageAvailable] = useState(false);
  const [photos, setPhotos] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const token = sessionStorage.getItem("token") || localStorage.getItem("token");
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);

  const loadEvents = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API}/events`, { headers });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not load events.");
      setPhotoStorageAvailable(data.photoStorageAvailable === true);
      setEvents(data.events || []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [headers]);

  useEffect(() => { loadEvents(); }, [loadEvents]);

  const updateField = (e) => setForm(current => ({ ...current, [e.target.name]: e.target.value }));
  const resetForm = () => { setForm(emptyForm); setPhotos([]); setEditingId(null); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(""); setNotice("");
    if (!form.title.trim() || !form.description.trim() || !form.eventDate || !form.venue.trim()) {
      setError("Please fill in event title, description, date and venue."); return;
    }
    try {
      setSaving(true);
      const existing = events.find(event => event._id === editingId);
      if (photos.length + (existing?.photos?.length || 0) > 10 ||
          photos.some(file => file.size > 2 * 1024 * 1024)) {
        throw new Error("Use at most 10 photos per event, each 2 MB or smaller.");
      }
      // One base64 image per request stays below the default function body limit.
      // Apply audience changes before attaching any photos to an existing event.
      let id = editingId;
      let saved = 0;
      try {
        for (let index = 0; index < Math.max(1, photos.length); index++) {
          const file = photos[index];
          const images = file ? [await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve({ type: file.type, data: reader.result });
            reader.onerror = () => reject(new Error("Could not read photo."));
            reader.readAsDataURL(file);
          })] : [];
          const response = await fetch(API + "/events" + (id ? "/" + id : ""), {
            method: id ? "PUT" : "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify(index === 0 ? { ...form, images } : { images })
          });
          const data = await response.json();
          if (!response.ok) throw new Error(data.message || "Unable to save event.");
          id = data.event._id;
          saved++;
        }
      } catch (err) {
        if (saved) {
          setEditingId(id);
          setPhotos(photos.slice(saved));
          await loadEvents();
          throw new Error("Event saved with " + saved + " new photos. Retry the remaining photos. " + err.message);
        }
        throw err;
      }
      setNotice("Event saved."); resetForm(); await loadEvents();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const editEvent = (event) => {
    setEditingId(event._id);
    setForm({
      title: event.title || "", description: event.description || "", category: event.category || "Other",
      eventDate: event.eventDate ? new Date(event.eventDate).toISOString().slice(0, 10) : "",
      startTime: event.startTime || "", endTime: event.endTime || "", venue: event.venue || "",
      audience: event.audience || "All", className: event.className || "All Classes",
      highlights: (event.highlights || []).join("\n"), status: event.status || "Draft"
    });
    setPhotos([]); window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteEvent = async (event) => {
    if (!await window.__appConfirm(`Delete "${event.title}" and its photos?`)) return;
    try {
      const response = await fetch(`${API}/events/${event._id}`, { method: "DELETE", headers });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to delete event.");
      setNotice(data.message); await loadEvents();
    } catch (err) { setError(err.message); }
  };

  const retryCleanup = async event => {
    try {
      const response = await fetch(API + "/events/" + event._id + "/cleanup", { method: "POST", headers });
      if (!response.ok) throw new Error("Could not retry cleanup. Refresh and try again.");
      setNotice((await response.json()).message);
      await loadEvents();
    } catch (err) { setError(err.message); }
  };

  const removePhoto = async (event, filename) => {
    try {
      const response = await fetch(`${API}/events/${event._id}/photos/${encodeURIComponent(filename)}`, { method: "DELETE", headers });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to remove photo.");
      setNotice(data.message); await loadEvents();
    } catch (err) { setError(err.message); }
  };

  return (
    <div className="event-admin-page">
      <header className="event-admin-header">
        <div><p className="event-eyebrow">SCHOOL COMMUNITY</p><h1>Events & Photo Gallery</h1><p>Create memorable school updates for parents and students.</p></div>
        <Link to="/admin-dashboard" className="event-back-link">← Dashboard</Link>
      </header>

      <section className="event-form-card">
        <div className="event-section-heading"><div><span className="event-step">{editingId ? "EDIT EVENT" : "NEW EVENT"}</span><h2>{editingId ? "Update event details" : "Create a school event"}</h2></div><span className="event-form-icon">✦</span></div>
        {error && <div className="event-alert error">{error}</div>}
        {notice && <div className="event-alert success">{notice}</div>}
        <form onSubmit={handleSubmit}>
          <div className="event-form-grid">
            <label className="event-field full"><span>Event title *</span><input name="title" value={form.title} onChange={updateField} placeholder="e.g. Annual Sports Day 2026" maxLength="120" required /></label>
            <label className="event-field full"><span>Description *</span><textarea name="description" value={form.description} onChange={updateField} placeholder="Tell parents what the event is about, what students will experience and any important instructions..." rows="4" maxLength="3000" required /></label>
            <label className="event-field"><span>Event category</span><select name="category" value={form.category} onChange={updateField}>{["Academic", "Sports", "Cultural", "Celebration", "Meeting", "Trip", "Other"].map(v => <option key={v}>{v}</option>)}</select></label>
            <label className="event-field"><span>Event date *</span><input type="date" name="eventDate" value={form.eventDate} onChange={updateField} required /></label>
            <label className="event-field"><span>Start time</span><input type="time" name="startTime" value={form.startTime} onChange={updateField} /></label>
            <label className="event-field"><span>End time</span><input type="time" name="endTime" value={form.endTime} onChange={updateField} /></label>
            <label className="event-field"><span>Venue *</span><input name="venue" value={form.venue} onChange={updateField} placeholder="School auditorium / Ground" required /></label>
            <label className="event-field"><span>Audience</span><select name="audience" value={form.audience} onChange={updateField}>{["All", "Students", "Parents", "Teachers"].map(v => <option key={v}>{v}</option>)}</select></label>
            {form.audience === "All" && form.className.trim() === "All Classes" && (
              <p>Publishing this event will make its details and photos visible to the public.</p>
            )}
            <label className="event-field"><span>Class / Group</span><input name="className" value={form.className} onChange={updateField} placeholder="All Classes" /></label>
            <label className="event-field full"><span>Event highlights (one point per line)</span><textarea name="highlights" value={form.highlights} onChange={updateField} placeholder={"Student performances\nPrize distribution\nRefreshments for guests"} rows="3" /></label>
            {photoStorageAvailable ? (
              <label className="event-field full"><span>Event photos (up to 10 images, max 2MB each)</span><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={e => setPhotos(Array.from(e.target.files || []).slice(0, 10))} /><small>Use clear, respectful photos. Still JPG, PNG, WEBP and GIF up to 16 megapixels are supported. Each photo must be 2MB or smaller.</small><small>Before publishing children’s photos, make sure the school has the required parent/guardian permission.</small>{photos.length > 0 && <small>{photos.length} new photo(s) selected</small>}</label>
            ) : <p>Photo storage is unavailable. You can save events without adding photos.</p>}
            <label className="event-field"><span>Visibility</span><select name="status" value={form.status} onChange={updateField}><option>Draft</option><option>Published</option></select><small>Only published events appear in the parent gallery.</small></label>
          </div>
          <div className="event-form-actions"><button className="event-save-btn" type="submit" disabled={saving}>{saving ? "Saving..." : editingId ? "Update Event" : "Create Event"}</button>{editingId && <button className="event-cancel-btn" type="button" onClick={resetForm}>Cancel edit</button>}</div>
        </form>
      </section>

      <section className="event-list-section">
        <div className="event-list-heading"><div><span className="event-step">EVENT LIBRARY</span><h2>All school events</h2></div><span className="event-count">{events.length} total</span></div>
        {loading ? <p className="event-empty">Loading events...</p> : events.length === 0 ? <div className="event-empty">No events added yet. Create your first school event above.</div> : (
          <div className="event-admin-list">{events.map(event => (
            <article className="event-admin-item" key={event._id}>
              <div className="event-admin-thumb">{event.photos?.[0]?.url ? <EventPhoto src={event.photos[0].url} alt={event.title} /> : <span>🎉</span>}</div>
              <div className="event-admin-info"><div className="event-item-meta"><span>{event.category}</span><span className={event.status === "Published" ? "published" : "draft"}>{event.status}</span></div><h3>{event.title}</h3><p>{new Date(event.eventDate).toLocaleDateString()} · {event.venue} · {event.photos?.length || 0} photos</p></div>
              <div className="event-item-actions">{event.cleanupPending && <button onClick={() => retryCleanup(event)}>Retry storage cleanup</button>}
                <button disabled={event.deletionPending} onClick={() => editEvent(event)}>Edit</button><button className="delete" onClick={() => deleteEvent(event)}>Delete</button></div>
              {event.photos?.length > 0 && <div className="event-existing-photos">{event.photos.map(photo => <div key={photo.filename}><EventPhoto src={photo.url} alt="Event" /><button type="button" title="Remove photo" onClick={() => removePhoto(event, photo.filename)}>×</button></div>)}</div>}
            </article>
          ))}</div>
        )}
      </section>
      <p className="event-parent-preview">Parent-facing preview: <Link to="/parent-dashboard" target="_blank">Open Events Gallery ↗</Link></p>
    </div>
  );
}
