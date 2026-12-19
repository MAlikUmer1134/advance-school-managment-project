const express = require("express");
const path = require("path");
const fs = require("fs");
const Event = require("../models/Event");
const requireAdmin = require("../middleware/requireAdmin");
const User = require("../models/User");
const Student = require("../models/Student");
const { notifyUsers, usersForStudents } = require("../utils/notifications");

const router = express.Router();
const uploadDir = path.join(__dirname, "..", "uploads", "events");
fs.mkdirSync(uploadDir, { recursive: true });
const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];


async function notifyEventAudience(event, title = "New school event") {
  if (event.status !== "Published") return;
  const roleMap = { All: ["student", "parent", "teacher"], Students: ["student"], Parents: ["parent"], Teachers: ["teacher"] };
  const roles = roleMap[event.audience] || roleMap.All;
  let recipients = [];
  if (roles.includes("student") || roles.includes("parent")) {
    const studentQuery = event.className && event.className !== "All Classes" ? { className: event.className } : {};
    const students = await Student.find(studentQuery).select("_id");
    const linked = await usersForStudents(students.map(student => student._id), roles.filter(role => ["student", "parent"].includes(role)));
    recipients.push(...linked.map(user => user._id));
  }
  if (roles.includes("teacher")) {
    const teachers = await User.find({ role: "teacher", isActive: true }).select("_id");
    recipients.push(...teachers.map(user => user._id));
  }
  await notifyUsers(recipients, { title, message: `${event.title} · ${new Date(event.eventDate).toLocaleDateString()} · ${event.venue}`, section: "events", relatedType: "event", relatedId: event._id, actionUrl: "/events" });
}

async function savePhotos(images, req) {
  if (!Array.isArray(images) || images.length === 0) return [];
  if (images.length > 10) throw new Error("You can upload up to 10 photos at a time.");
  const saved = [];
  for (const image of images) {
    if (!image || !allowedTypes.includes(image.type) || typeof image.data !== "string") {
      throw new Error("Only JPG, PNG, WEBP and GIF images are allowed.");
    }
    const base64 = image.data.includes(",") ? image.data.split(",")[1] : image.data;
    const buffer = Buffer.from(base64, "base64");
    if (!buffer.length || buffer.length > 2 * 1024 * 1024) throw new Error("Each photo must be 2MB or smaller.");
    const extension = ({ "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" })[image.type];
    const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`;
    await fs.promises.writeFile(path.join(uploadDir, filename), buffer);
    saved.push({ url: `${req.protocol}://${req.get("host")}/uploads/events/${filename}`, filename });
  }
  return saved;
}

router.get("/public", async (_req, res) => {
  try {
    const events = await Event.find({ status: "Published", audience: { $in: ["All", "Parents"] } }).sort({ eventDate: 1, createdAt: -1 });
    res.json({ events });
  } catch (error) {
    res.status(500).json({ message: "Unable to load events.", error: error.message });
  }
});

router.get("/", requireAdmin, async (_req, res) => {
  try {
    const events = await Event.find().sort({ eventDate: -1, createdAt: -1 });
    res.json({ events });
  } catch (error) {
    res.status(500).json({ message: "Unable to load events.", error: error.message });
  }
});

router.post("/", requireAdmin, async (req, res) => {
  try {
    const { title, description, category, eventDate, startTime, endTime, venue, audience, className, highlights, status, images } = req.body;
    if (!title || !description || !eventDate || !venue) {
      return res.status(400).json({ message: "Title, description, date and venue are required." });
    }
    const photos = await savePhotos(images, req);
    const parsedHighlights = typeof highlights === "string" ? highlights.split("\n").map(item => item.trim()).filter(Boolean) : [];
    const event = await Event.create({
      title, description, category, eventDate, startTime, endTime, venue, audience, className,
      highlights: parsedHighlights, status: status === "Published" ? "Published" : "Draft",
      photos, createdBy: req.user.id
    });
    await notifyEventAudience(event);
    res.status(201).json({ message: "Event created successfully.", event });
  } catch (error) {
    res.status(400).json({ message: "Unable to create event.", error: error.message });
  }
});

router.put("/:id", requireAdmin, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: "Event not found." });
    const wasPublished = event.status === "Published";
    const fields = ["title", "description", "category", "eventDate", "startTime", "endTime", "venue", "audience", "className"];
    fields.forEach(field => { if (req.body[field] !== undefined) event[field] = req.body[field]; });
    if (req.body.status) event.status = req.body.status === "Published" ? "Published" : "Draft";
    if (req.body.highlights !== undefined) event.highlights = req.body.highlights.split("\n").map(item => item.trim()).filter(Boolean);
    event.photos.push(...await savePhotos(req.body.images, req));
    await event.save();
    if (event.status === "Published" && (!wasPublished || ["title", "description", "eventDate", "venue", "startTime", "endTime", "audience", "className"].some(field => req.body[field] !== undefined))) await notifyEventAudience(event, wasPublished ? "School event updated" : "New school event");
    res.json({ message: "Event updated successfully.", event });
  } catch (error) {
    res.status(400).json({ message: "Unable to update event.", error: error.message });
  }
});

router.delete("/:id/photos/:filename", requireAdmin, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: "Event not found." });
    const photo = event.photos.find(item => item.filename === req.params.filename);
    if (!photo) return res.status(404).json({ message: "Photo not found." });
    const filePath = path.join(uploadDir, path.basename(photo.filename));
    if (fs.existsSync(filePath)) await fs.promises.unlink(filePath);
    event.photos = event.photos.filter(item => item.filename !== req.params.filename);
    await event.save();
    res.json({ message: "Photo removed.", event });
  } catch (error) {
    res.status(500).json({ message: "Unable to remove photo.", error: error.message });
  }
});

router.delete("/:id", requireAdmin, async (req, res) => {
  try {
    const event = await Event.findByIdAndDelete(req.params.id);
    if (!event) return res.status(404).json({ message: "Event not found." });
    for (const photo of event.photos) {
      const filePath = path.join(uploadDir, path.basename(photo.filename || ""));
      if (photo.filename && fs.existsSync(filePath)) await fs.promises.unlink(filePath);
    }
    res.json({ message: "Event deleted successfully." });
  } catch (error) {
    res.status(500).json({ message: "Unable to delete event.", error: error.message });
  }
});

module.exports = router;
