const express = require("express");
const { isObjectIdOrHexString } = require("mongoose");
const { decode } = require("../utils/eventPhotos");
const { publicFilter, isPublic, canView } = require("../utils/eventAccess");
const requireAuth = require("../middleware/requireAuth");
const Event = require("../models/Event");
const requireAdmin = require("../middleware/requireAdmin");
const User = require("../models/User");
const Student = require("../models/Student");
const Timetable = require("../models/Timetable");
const { notifyUsers, usersForStudents } = require("../utils/notifications");

const router = express.Router();

router.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

const storageUnavailable = res => res.status(503).json({
  message: "Photo storage is unavailable. Check the storage configuration."
});

async function checkPhotos(req, res, next) {
  const images = req.body?.images;
  if (images === undefined || (Array.isArray(images) && !images.length)) return next();
  if (!req.app.locals.photoStore.writable) return storageUnavailable(res);
  if (!Array.isArray(images) || images.length !== 1) {
    return res.status(400).json({ message: "Send one image per request." });
  }
  try {
    res.locals.image = await decode(images[0]);
  } catch (error) {
    if (error.code === "IMAGE_PROCESSOR_UNAVAILABLE") {
      return res.status(503).json({ message: "Photo processing is unavailable." });
    }
    return res.status(400).json({ message: "Use a valid still JPG, PNG, GIF or WEBP up to 2 MB, 16 megapixels and 8192 pixels per side." });
  }
  next();
}

async function notifyEventAudience(event, title = "New school event") {
  if (event.status !== "Published") return;
  const roleMap = { All: ["student", "parent", "teacher"], Students: ["student"], Parents: ["parent"], Teachers: ["teacher"] };
  const roles = roleMap[event.audience] || roleMap.All;
  let recipients = [];
  if (roles.includes("student") || roles.includes("parent")) {
    const grade = event.className.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const studentQuery = event.className === "All Classes" ? {} : {
      className: new RegExp("^" + grade + "(?:-[^-]+)?$")
    };
    const students = await Student.find(studentQuery).select("_id");
    const linked = await usersForStudents(students.map(student => student._id), roles.filter(role => ["student", "parent"].includes(role)));
    recipients.push(...linked.map(user => user._id));
  }
  if (roles.includes("teacher")) {
    const filter = { role: "teacher", isActive: true };
    if (event.className !== "All Classes") {
      const ids = await Timetable.distinct("teacherId", { className: event.className });
      filter.linkedTeacherId = { $in: ids.filter(Boolean) };
    } else if (!isPublic(event)) {
      filter.linkedTeacherId = { $ne: null };
    }
    const teachers = await User.find(filter).select("_id");
    recipients.push(...teachers.map(user => user._id));
  }
  await notifyUsers(recipients, { title, message: isPublic(event) ? `${event.title} · ${new Date(event.eventDate).toLocaleDateString()} · ${event.venue}` : "Check your dashboard for an event update.", section: "events", relatedType: "event", relatedId: event._id, actionUrl: isPublic(event) ? "/events" : "" });
}

router.get("/public", async (_req, res) => {
  const events = await Event.find({ ...publicFilter }).select("-createdBy -__v").sort({ eventDate: 1, createdAt: -1 });
  res.json({ events });
});

router.get("/", requireAdmin, async (req, res) => {
  const events = await Event.find().sort({ eventDate: -1, createdAt: -1 });
  res.json({ events, photoStorageAvailable: req.app.locals.photoStore.writable });
});

// Check the current event on every request, even for previously public photos.
router.get("/:id/photos/:filename", async (req, res, next) => {
  if (!isObjectIdOrHexString(req.params.id)) return res.sendStatus(404);
  const event = await Event.findById(req.params.id);
  if (!event) return res.sendStatus(404);
  res.locals.event = event;
  // Mongo defaults must not turn an incomplete legacy record into a public photo.
  if (event.deletionPending || ["audience", "status", "className"].some(key => event.$isDefault(key))) {
    return requireAdmin(req, res, next);
  }
  if (isPublic(event)) return next();
  return requireAuth(req, res, next);
}, async (req, res) => {
  const event = res.locals.event;
  if (!await canView(event, req.user)) return res.sendStatus(403);
  const photo = event.photos.find(p => p.filename === req.params.filename);
  if (!photo) return res.sendStatus(404);
  const image = await req.app.locals.photoStore.read(photo);
  if (!image) return res.sendStatus(404);
  res.set("Content-Security-Policy", "default-src 'none'; sandbox");
  res.type(image.type).send(image.bytes);
});

async function saveEvent(req, res) {
  const creating = req.method === "POST";
  const event = creating ? new Event({ createdBy: req.user.id }) : await Event.findById(req.params.id);
  if (!event) return res.sendStatus(404);
  if (event.deletionPending) return res.status(409).json({ message: "This event is awaiting deletion." });
  const wasPublished = event.status === "Published";
  const fields = ["title", "description", "category", "eventDate", "startTime", "endTime", "venue", "audience", "className", "status"];
  for (const field of fields) {
    if (req.body[field] !== undefined) event[field] = req.body[field];
  }
  if (req.body.highlights !== undefined) {
    event.highlights = String(req.body.highlights).split("\n").map(item => item.trim()).filter(Boolean);
  }
  await event.validate();
  const store = req.app.locals.photoStore;
  let uploaded;
  if (res.locals.image) {
    if (event.photos.length >= 10) return res.status(400).json({ message: "Maximum 10 photos per event." });
    uploaded = await store.save(res.locals.image);
    event.photos.push(uploaded);
  }
  try {
    await event.save();
  } catch (error) {
    // A network timeout can occur after a successful commit. Never remove a
    // potentially referenced file unless the primary confirms it is unreferenced.
    if (uploaded && !await Event.exists({ "photos.filename": uploaded.filename })) {
      await store.remove(uploaded);
    }
    throw error;
  }
  if (event.status === "Published" && (!wasPublished || fields.some(key => req.body[key] !== undefined))) {
    try {
      await notifyEventAudience(event, wasPublished ? "School event updated" : "New school event");
    } catch {
      console.warn("Event saved but notifications failed.");
    }
  }
  res.status(creating ? 201 : 200).json({ event, message: creating ? "Event created." : "Event updated." });
}

router.post("/", requireAdmin, checkPhotos, saveEvent);
router.put("/:id", requireAdmin, checkPhotos, saveEvent);

// Persist removal of the reference before touching storage. Concurrent updates
// fail the version check. Replaying an interrupted cleanup is safe for unique keys.
async function cleanup(event, store, res) {
  try {
    for (const photo of event.pendingDeletes) await store.remove(photo);
    if (event.deletionPending) {
      const result = await Event.deleteOne({ _id: event._id, __v: event.__v, deletionPending: true });
      if (!result.deletedCount) throw new Error("Deletion conflict");
      return res.json({ message: "Event deleted." });
    }
    event.pendingDeletes = [];
    await event.save();
    return res.json({ message: "Photo cleanup complete.", event });
  } catch {
    return res.status(202).json({ message: "Hidden from viewers. Retry storage cleanup in Events." });
  }
}

router.post("/:id/cleanup", requireAdmin, async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) return res.sendStatus(404);
  if (!event.deletionPending && !event.pendingDeletes.length) return res.sendStatus(409);
  return cleanup(event, req.app.locals.photoStore, res);
});

router.delete("/:id/photos/:filename", requireAdmin, async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) return res.sendStatus(404);
  const photo = event.photos.find(item => item.filename === req.params.filename);
  if (!photo) return res.sendStatus(404);
  const store = req.app.locals.photoStore;
  if (!store.available(photo)) return storageUnavailable(res);
  event.pendingDeletes.push({ filename: photo.filename, storage: photo.storage });
  event.photos = event.photos.filter(item => item.filename !== req.params.filename);
  await event.save();
  return cleanup(event, store, res);
});

router.delete("/:id", requireAdmin, async (req, res) => {
  const event = await Event.findById(req.params.id);
  if (!event) return res.sendStatus(404);
  const store = req.app.locals.photoStore;
  if (!event.photos.every(store.available)) return storageUnavailable(res);
  event.pendingDeletes.push(...event.photos.map(({ filename, storage }) => ({ filename, storage })));
  event.photos = [];
  event.status = "Draft";
  event.deletionPending = true;
  await event.save();
  return cleanup(event, store, res);
});

router.use((error, _req, res, _next) => {
  const status = { ValidationError: 400, CastError: 400, VersionError: 409 }[error.name] || 500;
  res.status(status).json({ message: status === 400 ? "Invalid event data." : "Event operation failed. Refresh and retry." });
});

module.exports = router;
