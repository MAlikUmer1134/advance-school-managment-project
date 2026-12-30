import { useEffect, useState } from "react";
import "./PortalDashboardSlider.css";

const slides = [
  { tag: "YOUR SCHOOL, ONE PLACE", title: "Stay connected with school life", text: "Find important updates, schedules and information from your dashboard.", icon: "✦" },
  { tag: "LEARN · GROW · ACHIEVE", title: "Every day is a new opportunity", text: "Keep track of learning progress, attendance and upcoming activities.", icon: "📚" },
  { tag: "IMPORTANT UPDATES", title: "Never miss what matters", text: "Check announcements, events and the latest school information anytime.", icon: "🔔" }
];

export default function PortalDashboardSlider({ role = "student" }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setIndex(current => (current + 1) % slides.length), 5000);
    return () => window.clearInterval(timer);
  }, []);
  const slide = slides[index];
  return <section className={`portal-slider portal-slider-${role}`} aria-label="Dashboard highlights">
    <div className="portal-slider-copy"><span>{slide.tag}</span><h2>{slide.title}</h2><p>{slide.text}</p></div>
    <div className="portal-slider-art" aria-hidden="true">{slide.icon}</div>
    <div className="portal-slider-controls"><button type="button" aria-label="Previous slide" onClick={() => setIndex(current => (current + slides.length - 1) % slides.length)}>‹</button><div>{slides.map((item, i) => <button type="button" key={item.tag} aria-label={`Show slide ${i + 1}`} className={index === i ? "active" : ""} onClick={() => setIndex(i)} />)}</div><button type="button" aria-label="Next slide" onClick={() => setIndex(current => (current + 1) % slides.length)}>›</button></div>
  </section>;
}
