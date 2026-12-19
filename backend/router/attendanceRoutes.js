
const express = require("express");
const router = express.Router();
const Attendance = require("../models/Attendance");
const { notifyUsers, usersForStudents } = require("../utils/notifications");

// Mark Attendance
router.post("/", async (req, res) => {
  try {
    const { studentId, studentName, rollNumber, className, section, date, status } = req.body;

    if (!studentId || !studentName || !rollNumber || !className || !section || !date || !status) {
      return res.status(400).json({
        message: "All required fields must be provided"
      });
    }

    if (!["Present", "Absent", "Late"].includes(status)) {
      return res.status(400).json({
        message: "Invalid attendance status"
      });
    }

    const attendance = await Attendance.create({
      studentId,
      studentName,
      rollNumber,
      className,
      section,
      date,
      status
    });
    if (["Absent", "Late"].includes(status)) {
      const recipients = await usersForStudents([studentId]);
      await notifyUsers(recipients.map(user => user._id), { title: status === "Absent" ? "Student marked absent" : "Student marked late", message: `${studentName} was marked ${status.toLowerCase()} on ${date}.`, section: "attendance", relatedType: "attendance", relatedId: attendance._id, actionUrl: "/attendance" });
    }

    res.status(201).json({
      message: "Attendance marked successfully",
      attendance
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Get All Attendance
router.get("/", async (req, res) => {
  try {
    const records = await Attendance.find().sort({ date: -1 });
    res.status(200).json(records);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get Attendance by Date and Class
router.get("/filter", async (req, res) => {
  try {
    const { date, className, section } = req.query;
    const filter = {};

    if (date) filter.date = date;
    if (className) filter.className = className;
    if (section) filter.section = section;

    const records = await Attendance.find(filter).sort({ date: -1 });

    res.status(200).json(records);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Update Attendance
router.put("/:id", async (req, res) => {
  try {
    const updatedRecord = await Attendance.findByIdAndUpdate(
      req.params.id,
      req.body,
      { returnDocument: "after", runValidators: true }
    );

    if (!updatedRecord) {
      return res.status(404).json({ message: "Attendance record not found" });
    }

    res.status(200).json({
      message: "Attendance updated successfully",
      attendance: updatedRecord
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Delete Attendance
router.delete("/:id", async (req, res) => {
  try {
    const deletedRecord = await Attendance.findByIdAndDelete(req.params.id);

    if (!deletedRecord) {
      return res.status(404).json({ message: "Attendance record not found" });
    }

    res.status(200).json({
      message: "Attendance deleted successfully"
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

module.exports = router;
