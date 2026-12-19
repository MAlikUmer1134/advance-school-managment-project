const express = require("express");
const bcrypt = require("bcryptjs");
const requireAuth = require("../middleware/requireAuth");
const User = require("../models/User");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");

const router = express.Router();
router.use(requireAuth);

// Every authenticated role can view and update their own account only.
router.get("/me", async (req, res) => {
  res.status(200).json({
    name: req.user.name,
    email: req.user.email,
    role: req.user.role
  });
});

router.put("/me", async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();

    if (!name || !email) {
      return res.status(400).json({ message: "Name and email are required." });
    }
    if (name.length > 100) {
      return res.status(400).json({ message: "Name cannot exceed 100 characters." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }

    const duplicate = await User.findOne({ email, _id: { $ne: req.user._id } }).select("_id");
    if (duplicate) return res.status(409).json({ message: "This email address is already in use." });

    req.user.name = name;
    req.user.email = email;
    await req.user.save();

    // Keep the linked school record consistent for student and teacher accounts.
    if (req.user.role === "student" && req.user.linkedStudentId) {
      await Student.findByIdAndUpdate(req.user.linkedStudentId, { name, email });
    }
    if (req.user.role === "teacher" && req.user.linkedTeacherId) {
      await Teacher.findByIdAndUpdate(req.user.linkedTeacherId, { name, email });
    }

    res.status(200).json({
      message: "Profile updated successfully.",
      user: { name: req.user.name, email: req.user.email, role: req.user.role }
    });
  } catch (error) {
    console.error("PROFILE UPDATE ERROR:", error);
    res.status(500).json({ message: "Profile update failed. Please try again." });
  }
});

router.put("/change-password", async (req, res) => {
  try {
    const currentPassword = String(req.body.currentPassword || "");
    const newPassword = String(req.body.newPassword || "");
    const confirmPassword = String(req.body.confirmPassword || "");

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({ message: "Please complete all password fields." });
    }
    if (newPassword.length < 8 || Buffer.byteLength(newPassword) > 72) {
      return res.status(400).json({ message: "New password must be at least 8 characters and at most 72 bytes." });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ message: "New password and confirmation do not match." });
    }
    const account = await User.findById(req.user._id);
    if (!account || !(await bcrypt.compare(currentPassword, account.password))) {
      return res.status(400).json({ message: "Your current password is incorrect." });
    }
    if (await bcrypt.compare(newPassword, account.password)) {
      return res.status(400).json({ message: "Please choose a password different from your current password." });
    }

    account.password = await bcrypt.hash(newPassword, 12);
    account.$inc("sessionVersion", 1);
    await account.save();
    res.status(200).json({ message: "Password changed successfully. Please sign in again." });
  } catch (error) {
    console.error("PASSWORD CHANGE ERROR:", error);
    res.status(500).json({ message: "Password change failed. Please try again." });
  }
});

module.exports = router;
