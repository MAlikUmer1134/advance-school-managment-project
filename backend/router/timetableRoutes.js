const express = require("express");
const router = express.Router();
const Timetable = require("../models/Timetable");
const { isObjectIdOrHexString } = require("mongoose");
const User = require("../models/User");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const { notifyUsers, usersForStudents } = require("../utils/notifications");

// The entire router is admin-only in app.js. Resolve names on the server.
async function periodInput(body) {
  if (!isObjectIdOrHexString(body.teacherId)) return null;
  const teacher = await Teacher.findById(body.teacherId).select("name");
  if (!teacher) return null;
  const fields = ["className", "section", "day", "subject", "startTime", "endTime"];
  if (fields.some(key => typeof body[key] !== "string" || !body[key].trim())) return null;
  const data = Object.fromEntries(fields.map(key => [key, body[key].trim()]));
  return { ...data, teacherId: teacher._id, teacher: teacher.name, roomNumber: String(body.roomNumber || "").trim() };
}

async function notifyTimetable(entry, title) {
  const students = await Student.find({ className: `${entry.className}-${entry.section}` }).select("_id");
  const linked = await usersForStudents(students.map(student => student._id));
  const teacherUsers = entry.teacherId ? await User.find({
    role: "teacher", isActive: true, linkedTeacherId: entry.teacherId
  }).select("_id") : [];
  await notifyUsers([...linked.map(user => user._id), ...teacherUsers.map(user => user._id)], {
    title, message: `${entry.subject} timetable: ${entry.day}, ${entry.startTime}-${entry.endTime}, Class ${entry.className}-${entry.section}.`,
    section: "timetable", relatedType: "timetable", relatedId: entry._id, actionUrl: ""
  });
}

// List timetable entries. Optional filters: className, section, day.
router.get("/", async (req, res) => {
  try {
    const filter = {};
    ["className", "section", "day"].forEach((key) => {
      if (req.query[key]) filter[key] = req.query[key];
    });
    const entries = await Timetable.find(filter).sort({ day: 1, startTime: 1 });
    res.json(entries);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch timetable", error: error.message });
  }
});

async function savePeriod(req, res) {
  const data = await periodInput(req.body);
  if (!data) return res.status(400).json({ message: "Complete all fields and select a valid teacher." });
  const { day, startTime, endTime, teacherId, className, section, roomNumber } = data;
  if (startTime >= endTime) return res.status(400).json({ message: "End time must be later than start time." });
  const conflicts = [{ className, section }, { teacherId }];
  if (roomNumber) conflicts.push({ roomNumber });
  const overlap = { day, startTime: { $lt: endTime }, endTime: { $gt: startTime }, $or: conflicts };
  if (req.params.id) overlap._id = { $ne: req.params.id };
  if (await Timetable.exists(overlap)) {
    return res.status(409).json({ message: "A period overlaps for this class, teacher or room." });
  }
  const entry = req.params.id
    ? await Timetable.findByIdAndUpdate(req.params.id, { $set: data }, { returnDocument: "after", runValidators: true })
    : await Timetable.create(data);
  if (!entry) return res.status(404).json({ message: "Timetable entry not found." });
  await notifyTimetable(entry, req.params.id ? "Timetable updated" : "New timetable period");
  res.status(req.params.id ? 200 : 201).json({ message: "Timetable period saved.", entry });
}

router.post("/", savePeriod);
router.put("/:id", savePeriod);

router.delete("/:id", async (req, res) => {
  try {
    const entry = await Timetable.findByIdAndDelete(req.params.id);
    if (!entry) return res.status(404).json({ message: "Timetable entry not found" });
    res.json({ message: "Timetable entry deleted successfully" });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

module.exports = router;
