const express = require("express");
const router = express.Router();
const requireAuth = require("../middleware/requireAuth");
const Student = require("../models/Student");
const Attendance = require("../models/Attendance");
const Fee = require("../models/Fee");
const Result = require("../models/Result");
const Timetable = require("../models/Timetable");
const Event = require("../models/Event");
const Exam = require("../models/Exam");
const LearningResource = require("../models/LearningResource");

// Parent can access only students explicitly linked to their own account.
router.get("/me", requireAuth, async (req, res) => {
  if (req.user.role !== "parent") return res.status(403).json({ message: "Parent account required." });
  try {
    const linkedIds = [...new Set([
      ...(req.user.linkedStudentIds || []).map(id => String(id)),
      ...(req.user.linkedStudentId ? [String(req.user.linkedStudentId)] : [])
    ])];
    if (!linkedIds.length) return res.status(409).json({ message: "Your parent account is not linked to any student. Please ask the school administrator to link your children." });

    const children = await Student.find({ _id: { $in: linkedIds } }).select("name email rollNumber className phone address").sort({ name: 1 });
    if (!children.length) return res.status(404).json({ message: "No linked student records were found. Please contact the school administrator." });

    const requestedId = req.query.studentId ? String(req.query.studentId) : String(children[0]._id);
    if (!linkedIds.includes(requestedId)) return res.status(403).json({ message: "You are not authorized to view this student." });
    const student = children.find(child => String(child._id) === requestedId);
    if (!student) return res.status(404).json({ message: "The selected child record was not found." });

    const classParts = (student.className || "").split("-").map(part => part.trim());
    const timetableClass = classParts.length > 1 ? classParts.slice(0, -1).join("-") : student.className;
    const section = classParts.length > 1 ? classParts[classParts.length - 1] : "";
    const [attendance, fees, results, timetable, events, exams, resources] = await Promise.all([
      Attendance.find({ studentId: student._id }).sort({ date: -1 }).limit(100),
      Fee.find({ studentId: student._id }).sort({ year: -1, createdAt: -1 }),
      Result.find({ studentId: student._id }).sort({ createdAt: -1 }),
      section ? Timetable.find({ className: timetableClass, section }).select("className section subject teacher day startTime endTime roomNumber").sort({ day: 1, startTime: 1 }) : [],
      Event.find({ status: "Published", audience: { $in: ["All", "Parents"] }, $or: [{ className: "All Classes" }, { className: timetableClass }] }).sort({ eventDate: 1 }).limit(12),
      Exam.find({ className: timetableClass, section }).sort({ examDate: 1 }),
      LearningResource.find({ className: timetableClass, section, isPublished: true }).sort({ createdAt: -1 })
    ]);

    const present = attendance.filter(item => item.status === "Present").length;
    const late = attendance.filter(item => item.status === "Late").length;
    const absent = attendance.filter(item => item.status === "Absent").length;
    const attendanceRate = attendance.length ? Math.round(((present + late) / attendance.length) * 100) : 0;
    const totalFees = fees.reduce((sum, item) => sum + Number(item.totalFee || 0), 0);
    const paidFees = fees.reduce((sum, item) => sum + Number(item.paidAmount || 0), 0);

    res.json({
      children,
      student,
      summary: { attendanceRate, present, absent, late, attendanceCount: attendance.length, totalFees, paidFees, remainingFees: Math.max(0, totalFees - paidFees), resultCount: results.length },
      attendance, fees, results, timetable, events, exams, resources
    });
  } catch (error) {
    console.error("PARENT PORTAL ERROR:", error);
    res.status(500).json({ message: "Unable to load parent dashboard data." });
  }
});

module.exports = router;
