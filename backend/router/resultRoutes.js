
const express = require("express");
const router = express.Router();

const Result = require("../models/Result");
const { notifyUsers, usersForStudents } = require("../utils/notifications");
const Student = require("../models/Student");
const Exam = require("../models/Exam");
const mongoose = require("mongoose");

// Calculate percentage and grade
const calculateResult = (obtainedMarks, totalMarks) => {
  const percentage = Number(
    ((obtainedMarks / totalMarks) * 100).toFixed(2)
  );

  let grade;

  if (percentage >= 90) {
    grade = "A+";
  } else if (percentage >= 80) {
    grade = "A";
  } else if (percentage >= 70) {
    grade = "B";
  } else if (percentage >= 60) {
    grade = "C";
  } else if (percentage >= 50) {
    grade = "D";
  } else {
    grade = "F";
  }

  return { percentage, grade };
};

// ADD RESULT
router.post("/", async (req, res) => {
  try {
    const { studentId, examId, obtainedMarks, remarks } = req.body;

    if (!studentId || !examId || obtainedMarks === undefined) {
      return res.status(400).json({
        message: "Student ID, Exam ID and obtained marks are required"
      });
    }

    if (
      !mongoose.Types.ObjectId.isValid(studentId) ||
      !mongoose.Types.ObjectId.isValid(examId)
    ) {
      return res.status(400).json({
        message: "Invalid Student ID or Exam ID"
      });
    }

    const student = await Student.findById(studentId);
    const exam = await Exam.findById(examId);

    if (!student || !exam) {
      return res.status(404).json({
        message: "Student or Exam not found"
      });
    }

    // Check student's class and section
    const parts = (student.className || "").split("-");

    const studentClass = parts[0]?.trim();
    const studentSection = parts[1]?.trim();

    if (
      studentClass !== exam.className ||
      studentSection !== exam.section
    ) {
      return res.status(400).json({
        message: "This student does not belong to the exam class and section"
      });
    }

    const marks = Number(obtainedMarks);

    if (
      !Number.isFinite(marks) ||
      marks < 0 ||
      marks > exam.totalMarks
    ) {
      return res.status(400).json({
        message: "Obtained marks must be between 0 and total marks"
      });
    }

    const { percentage, grade } = calculateResult(
      marks,
      exam.totalMarks
    );

    const newResult = await Result.create({
      studentId: student._id,
      examId: exam._id,
      studentName: student.name,
      rollNumber: student.rollNumber,
      examName: exam.examName,
      subject: exam.subject,
      className: exam.className,
      section: exam.section,
      totalMarks: exam.totalMarks,
      obtainedMarks: marks,
      percentage,
      grade,
      remarks: remarks || ""
    });

    const linkedUsers = await usersForStudents([student._id]);
    await notifyUsers(linkedUsers.map(user => user._id), { title: "Exam result published", message: `${exam.examName} result for ${student.name}: ${marks}/${exam.totalMarks} (${grade}).`, section: "results", relatedType: "result", relatedId: newResult._id, actionUrl: "/results" });
    res.status(201).json({
      message: "Result added successfully",
      result: newResult
    });

  } catch (error) {
    res.status(400).json({
      message: error.code === 11000
        ? "Result already exists for this student and exam"
        : error.message
    });
  }
});

// GET ALL RESULTS
router.get("/", async (req, res) => {
  try {
    const results = await Result.find().sort({
      createdAt: -1
    });

    res.status(200).json(results);

  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

// GET RESULTS BY STUDENT
router.get("/student/:studentId", async (req, res) => {
  try {
    const results = await Result.find({
      studentId: req.params.studentId
    }).sort({ createdAt: -1 });

    res.status(200).json(results);

  } catch (error) {
    res.status(400).json({
      message: error.message
    });
  }
});

// UPDATE RESULT
router.put("/:id", async (req, res) => {
  try {
    const result = await Result.findById(req.params.id);

    if (!result) {
      return res.status(404).json({
        message: "Result not found"
      });
    }

    const marks = Number(req.body.obtainedMarks);

    if (
      req.body.obtainedMarks === undefined ||
      !Number.isFinite(marks) ||
      marks < 0 ||
      marks > result.totalMarks
    ) {
      return res.status(400).json({
        message: "Please enter valid obtained marks"
      });
    }

    const { percentage, grade } = calculateResult(
      marks,
      result.totalMarks
    );

    result.obtainedMarks = marks;
    result.percentage = percentage;
    result.grade = grade;

    if (req.body.remarks !== undefined) {
      result.remarks = req.body.remarks;
    }

    await result.save();
    const linkedUsers = await usersForStudents([result.studentId]);
    await notifyUsers(linkedUsers.map(user => user._id), { title: "Exam result updated", message: `${result.examName} result has been updated: ${marks}/${result.totalMarks} (${grade}).`, section: "results", relatedType: "result", relatedId: result._id, actionUrl: "/results" });

    res.status(200).json({
      message: "Result updated successfully",
      result
    });

  } catch (error) {
    res.status(400).json({
      message: error.message
    });
  }
});

// DELETE RESULT
router.delete("/:id", async (req, res) => {
  try {
    const deletedResult = await Result.findByIdAndDelete(
      req.params.id
    );

    if (!deletedResult) {
      return res.status(404).json({
        message: "Result not found"
      });
    }

    res.status(200).json({
      message: "Result deleted successfully"
    });

  } catch (error) {
    res.status(400).json({
      message: error.message
    });
  }
});

module.exports = router;
