const express = require("express");
const router = express.Router();
const Timetable = require("../models/Timetable");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const { notifyUsers, usersForStudents } = require("../utils/notifications");

const verifyAdmin = async (req, res, next) => {
  try {
    const auth = req.headers.authorization || "";
    if (!auth.startsWith("Bearer ")) return res.status(401).json({ message: "Admin login is required" });
    const decoded = jwt.verify(auth.slice(7), process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user || user.role !== "admin") return res.status(403).json({ message: "Only admin can manage the timetable" });
    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired login session" });
  }
};


async function notifyTimetable(entry, title) {
  const students = await Student.find({ className: `${entry.className}-${entry.section}` }).select("_id");
  const linked = await usersForStudents(students.map(student => student._id));
  const teacher = await Teacher.findOne({ name: entry.teacher }).select("_id email");
  const teacherUsers = teacher ? await User.find({ role: "teacher", isActive: true, $or: [{ linkedTeacherId: teacher._id }, { email: String(teacher.email || "").toLowerCase() }] }).select("_id") : [];
  await notifyUsers([...linked.map(user => user._id), ...teacherUsers.map(user => user._id)], {
    title, message: `${entry.subject} timetable: ${entry.day}, ${entry.startTime}-${entry.endTime}, Class ${entry.className}-${entry.section}.`,
    section: "timetable", relatedType: "timetable", relatedId: entry._id, actionUrl: "/timetable"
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

// Create a period and prevent overlapping periods for the same class or teacher.
router.post("/", verifyAdmin, async (req, res) => {
  try {
    const { className, section, day, subject, teacher, startTime, endTime } = req.body;
    if (!className || !section || !day || !subject || !teacher || !startTime || !endTime) {
      return res.status(400).json({ message: "Please fill all required fields" });
    }
    if (startTime >= endTime) {
      return res.status(400).json({ message: "End time must be later than start time" });
    }
    const overlap = {
      day,
      startTime: { $lt: endTime },
      endTime: { $gt: startTime }
    };
    const classConflict = await Timetable.findOne({ ...overlap, className, section });
    if (classConflict) {
      return res.status(409).json({ message: `This class already has ${classConflict.subject} during that time` });
    }
    const teacherConflict = await Timetable.findOne({ ...overlap, teacher });
    if (teacherConflict) {
      return res.status(409).json({ message: `Teacher is already assigned to ${teacherConflict.className} (${teacherConflict.section}) during that time` });
    }
    if (req.body.roomNumber?.trim()) {
      const roomConflict = await Timetable.findOne({ ...overlap, roomNumber: req.body.roomNumber.trim() });
      if (roomConflict) return res.status(409).json({ message: `Room ${req.body.roomNumber} is already booked during that time` });
    }
    const entry = await Timetable.create(req.body);
    await notifyTimetable(entry, "New timetable period");
    res.status(201).json({ message: "Timetable period added successfully", entry });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.put("/:id", verifyAdmin, async (req, res) => {
  try {
    const { className, section, day, startTime, endTime, teacher } = req.body;
    if (startTime && endTime && startTime >= endTime) {
      return res.status(400).json({ message: "End time must be later than start time" });
    }
    if (className && section && day && startTime && endTime && teacher) {
      const overlap = { day, startTime: { $lt: endTime }, endTime: { $gt: startTime }, _id: { $ne: req.params.id } };
      const classConflict = await Timetable.findOne({ ...overlap, className, section });
      if (classConflict) return res.status(409).json({ message: `This class already has ${classConflict.subject} during that time` });
      const teacherConflict = await Timetable.findOne({ ...overlap, teacher });
      if (teacherConflict) return res.status(409).json({ message: `Teacher is already assigned to ${teacherConflict.className} (${teacherConflict.section}) during that time` });
      if (req.body.roomNumber?.trim()) {
        const roomConflict = await Timetable.findOne({ ...overlap, roomNumber: req.body.roomNumber.trim() });
        if (roomConflict) return res.status(409).json({ message: `Room ${req.body.roomNumber} is already booked during that time` });
      }
    }
    const entry = await Timetable.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!entry) return res.status(404).json({ message: "Timetable entry not found" });
    await notifyTimetable(entry, "Timetable updated");
    res.json({ message: "Timetable updated successfully", entry });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.delete("/:id", verifyAdmin, async (req, res) => {
  try {
    const entry = await Timetable.findByIdAndDelete(req.params.id);
    if (!entry) return res.status(404).json({ message: "Timetable entry not found" });
    res.json({ message: "Timetable entry deleted successfully" });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

module.exports = router;
