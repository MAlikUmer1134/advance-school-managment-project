const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const router = express.Router();

// Public self-registration is intentionally disabled. Admin creates school accounts.
router.post("/register", (_req, res) => {
  return res.status(403).json({ message: "Self-registration is disabled. Please contact your school administrator." });
});

router.post("/login", async (req, res) => {
  try {
    const email = String(req.body.email || "").toLowerCase().trim();
    const password = String(req.body.password || "");
    if (!email || !password) return res.status(400).json({ message: "Email and password are required." });

    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    if (!user.isActive) return res.status(403).json({ message: "Your account is inactive. Please contact the school administrator." });
    if (user.role === "parent" && !(user.linkedStudentIds?.length || user.linkedStudentId)) {
      return res.status(403).json({ message: "Your parent account is not linked to a student. Please contact the school administrator." });
    }

    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: "1d" });
    return res.json({
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        linkedStudentId: user.linkedStudentId || null,
        linkedStudentIds: user.linkedStudentIds || (user.linkedStudentId ? [user.linkedStudentId] : []),
        linkedTeacherId: user.linkedTeacherId || null
      }
    });
  } catch (error) {
    console.error("LOGIN ERROR:", error);
    return res.status(500).json({ message: "Login failed" });
  }
});

module.exports = router;
