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

router.get("/me", requireAuth, async (req, res) => {
  if (req.user.role !== "student") return res.status(403).json({ message: "Student account required." });
  if (!req.user.linkedStudentId) return res.status(409).json({ message: "Your login account is not linked to a Student Management record. Please ask the administrator to link your account." });
  try {
    const student = await Student.findById(req.user.linkedStudentId).select("name email rollNumber className phone address");
    if (!student) return res.status(404).json({ message: "Linked student record was not found. Please contact the administrator." });

    // Student records store values such as "1-A", while the timetable stores
    // className="1" and section="A" separately.
    const classParts = (student.className || "").split("-").map(part => part.trim());
    const timetableClass = classParts.length > 1 ? classParts.slice(0, -1).join("-") : student.className;
    const section = classParts.length > 1 ? classParts[classParts.length - 1] : "";
    const [attendance, fees, results, timetable, events, exams, resources] = await Promise.all([
      Attendance.find({ studentId: student._id }).sort({ date: -1 }).limit(100),
      Fee.find({ studentId: student._id }).sort({ year: -1, createdAt: -1 }),
      Result.find({ studentId: student._id }).sort({ createdAt: -1 }),
      section ? Timetable.find({ className: timetableClass, section }).select("className section subject teacher day startTime endTime roomNumber").sort({ day: 1, startTime: 1 }) : [],
      Event.find({ status: "Published", audience: { $in: ["All", "Students"] }, $or: [{ className: "All Classes" }, { className: timetableClass }] }).sort({ eventDate: 1 }).limit(12),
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
      student,
      summary: { attendanceRate, present, absent, late, attendanceCount: attendance.length, totalFees, paidFees, remainingFees: Math.max(0, totalFees - paidFees), resultCount: results.length },
      attendance,
      fees,
      results,
      exams,
      resources,
      timetable,
      events
    });
  } catch (error) {
    console.error("STUDENT PORTAL ERROR:", error);
    res.status(500).json({ message: "Unable to load student dashboard data." });
  }
});

module.exports = router;
