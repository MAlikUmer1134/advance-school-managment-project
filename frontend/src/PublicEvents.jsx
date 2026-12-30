import campus from "./school-life.svg";
import EventPhoto from "./EventPhoto";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import "./PublicEvents.css";

const API = "/api";

export default function ParentDashboard() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    fetch(`${API}/events/public`)
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Unable to load school events.");
        setEvents(data.events || []);
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const visibleEvents = useMemo(() => {
    const now = new Date(); now.setHours(0, 0, 0, 0);
    return events.filter(event => {
      const date = new Date(event.eventDate); date.setHours(0, 0, 0, 0);
      const matchesDate = filter === "All" || (filter === "Upcoming" ? date >= now : date < now);
      const term = search.trim().toLowerCase();
      const matchesSearch = !term || `${event.title} ${event.description} ${event.category} ${event.venue} ${event.className || "All Classes"}`.toLowerCase().includes(term);
      return matchesDate && matchesSearch;
    });
  }, [events, filter, search]);

  const formatTime = (time) => {
    if (!time) return "";
    const [hour, minute] = time.split(":").map(Number);
    const suffix = hour >= 12 ? "PM" : "AM";
    return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${suffix}`;
  };

  return (
    <main className="parent-events-page">
      <header className="parent-events-hero">
        <div className="parent-hero-top"><div className="parent-brand-mark">✦</div><Link to="/" className="parent-login-link">School Login →</Link></div>
        <div className="parent-hero-copy"><span>LEARNOVA  /  SCHOOL LIFE</span><h1>School events<br /><em>&amp; gallery</em></h1><p>Explore upcoming activities and browse photos from our classrooms, sports days and celebrations.</p></div>
        <img className="school-illustration" src={campus} alt="" />
      </header>

      <section className="parent-events-content">
        <div className="parent-events-heading"><div><span className="parent-section-kicker">SCHOOL CALENDAR</span><h2>Events & highlights</h2><p>Search by class, event or venue.</p></div><div className="parent-events-total"><strong>{events.length}</strong><span>Published events</span></div></div>
        <div className="parent-event-tools"><div className="parent-filter-tabs">{["All", "Upcoming", "Past"].map(item => <button key={item} className={filter === item ? "active" : ""} onClick={() => setFilter(item)}>{item}</button>)}</div><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search school events..." aria-label="Search school events" /></div>

        {loading ? <div className="parent-events-empty">Loading school events...</div> : error ? <div className="parent-events-empty">{error}</div> : visibleEvents.length === 0 ? <div className="parent-events-empty"><span>✧</span><h3>{events.length ? "No matching events" : "Our next event will appear here"}</h3><p>{events.length ? <button className="clear-event-search" onClick={() => {setSearch("");setFilter("All")}}>Clear filters</button> : "Check back soon for announcements and photos."}</p></div> : (
          <div className="parent-event-grid">{visibleEvents.map(event => (
            <article className="parent-event-card" key={event._id}>
              <button className="parent-event-image" onClick={() => setSelected(event)} aria-label={`View ${event.title}`}>
                {event.photos?.[0]?.url ? <EventPhoto src={event.photos[0].url} alt={event.title} /> : <div className="parent-image-placeholder"><span>✦</span><small>{event.category}</small></div>}
                <span className="parent-image-count">▧ {event.photos?.length || 0}</span>
              </button>
              <div className="parent-event-card-body"><div className="parent-event-meta"><span>{event.category} · {event.className || "All Classes"}</span><span>{new Date(event.eventDate).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</span></div><h3>{event.title}</h3><p className="parent-event-description">{event.description}</p><div className="parent-event-location">⌖ {event.venue}</div><button className="parent-read-more" onClick={() => setSelected(event)}>Explore event <span>↗</span></button></div>
            </article>
          ))}</div>
        )}
      </section>
      <footer className="parent-events-footer"><div className="parent-footer-mark">✦</div><div><strong>Every child. Every achievement. Every memory.</strong><p>Thank you for being part of our school community.</p></div><Link to="/">School Portal</Link></footer>

      {selected && <div className="parent-event-modal-backdrop" role="presentation" onClick={() => setSelected(null)}><section className="parent-event-modal" role="dialog" aria-modal="true" aria-label={selected.title} onClick={e => e.stopPropagation()}><button aria-label="Close event" className="parent-modal-close" onClick={() => setSelected(null)}>×</button><div className="parent-modal-heading"><span>{selected.category} · {new Date(selected.eventDate).toLocaleDateString()}</span><h2>{selected.title}</h2><p>{selected.venue}{selected.startTime ? ` · ${formatTime(selected.startTime)}` : ""}{selected.endTime ? ` – ${formatTime(selected.endTime)}` : ""}</p></div><p className="parent-modal-description">{selected.description}</p>{selected.highlights?.length > 0 && <div className="parent-modal-highlights"><h3>Event highlights</h3><ul>{selected.highlights.map((point, i) => <li key={i}>{point}</li>)}</ul></div>}{selected.photos?.length > 0 && <div className="parent-modal-gallery"><h3>Photo gallery</h3><div>{selected.photos.map(photo => <EventPhoto key={photo.filename} src={photo.url} alt={`${selected.title} photo`} />)}</div></div>}</section></div>}
    </main>
  );
}

