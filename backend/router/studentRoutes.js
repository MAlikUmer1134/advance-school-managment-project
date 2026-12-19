
const express = require("express");
const router = express.Router();
const Student = require("../models/Student");
const User = require("../models/User");
const bcrypt = require("bcryptjs");

// 1. ADD NEW STUDENT (optionally create the student's login account)
router.post("/", async (req, res) => {
  let savedStudent = null;
  let createdUser = null;
  try {
    const { name, email, rollNumber, className, monthlyFee = 0, phone, address,
      createLoginAccount, accountPassword } = req.body;

    const normalizedEmail = String(email || "").toLowerCase().trim();
    if (createLoginAccount) {
      if (typeof accountPassword !== "string" || accountPassword.length < 8 || Buffer.byteLength(accountPassword) > 72) {
        return res.status(400).json({ message: "Login password must be at least 8 characters and at most 72 bytes." });
      }
      if (await User.findOne({ email: normalizedEmail })) {
        return res.status(409).json({ message: "This email already has a login account. You can manage or link it from User Management." });
      }
    }

    const student = new Student({
      name, email: normalizedEmail, rollNumber, className, monthlyFee: Number(monthlyFee) || 0, phone, address
    });
    savedStudent = await student.save();

    if (createLoginAccount) {
      createdUser = await User.create({
        name: savedStudent.name,
        email: savedStudent.email,
        password: await bcrypt.hash(accountPassword, 10),
        role: "student",
        linkedStudentId: savedStudent._id
      });
    }

    res.status(201).json({
      message: createLoginAccount
        ? "Student and login account created successfully."
        : "Student added successfully",
      student: savedStudent,
      loginAccountCreated: Boolean(createdUser)
    });
  } catch (error) {
    if (createdUser?._id) await User.findByIdAndDelete(createdUser._id).catch(() => {});
    if (savedStudent?._id) await Student.findByIdAndDelete(savedStudent._id).catch(() => {});
    res.status(400).json({
      message: error.code === 11000
        ? "This student email or Roll Number already exists. Check the details."
        : (error.message || "Failed to add student")
    });
  }
});

// 2. BULK ADD MULTIPLE STUDENTS
router.post("/bulk", async (req, res) => {
  try {
    const students = req.body;

    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({
        message: "Please provide an array of students"
      });
    }

    const savedStudents = await Student.insertMany(students);

    res.status(201).json({
      message: "Students added successfully",
      totalStudents: savedStudents.length,
      students: savedStudents
    });

  } catch (error) {
    res.status(400).json({
      message: "Failed to add students",
      error: error.message
    });
  }
});

// 3. GET ALL STUDENTS
router.get("/", async (req, res) => {
  try {
    const students = await Student.find();

    res.status(200).json({
      message: "Students fetched successfully",
      students
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch students",
      error: error.message
    });
  }
});

// 4. UPDATE STUDENT
router.put("/:id", async (req, res) => {
  try {
    const updatedStudent = await Student.findByIdAndUpdate(
      req.params.id,
      req.body,
      { returnDocument: "after", runValidators: true }
    );

    if (!updatedStudent) {
      return res.status(404).json({
        message: "Student not found"
      });
    }

    res.status(200).json({
      message: "Student updated successfully",
      student: updatedStudent
    });
  } catch (error) {
    res.status(400).json({
      message: "Failed to update student",
      error: error.message
    });
  }
});

// 5. DELETE STUDENT
router.delete("/:id", async (req, res) => {
  try {
    const deletedStudent = await Student.findByIdAndDelete(
      req.params.id
    );

    if (!deletedStudent) {
      return res.status(404).json({
        message: "Student not found"
      });
    }

    res.status(200).json({
      message: "Student deleted successfully"
    });
  } catch (error) {
    res.status(400).json({
      message: "Failed to delete student",
      error: error.message
    });
  }
});

module.exports = router;
