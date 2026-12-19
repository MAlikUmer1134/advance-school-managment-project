
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const dns = require("dns");

dns.setServers(["8.8.8.8", "8.8.4.4"]);

require("dotenv").config();

// Import Authentication Routes
const authRoutes = require("./router/authRoutes");
const userRoutes = require("./router/userRoutes");
const studentPortalRoutes = require("./router/studentPortalRoutes");
const studentRoutes = require("./router/studentRoutes");
const teacherRoutes = require("./router/teacherRoutes");
const classRoutes = require("./router/classRoutes");
const attendanceRoutes = require("./router/attendanceRoutes");
const feeRoutes = require("./router/feeRoutes");
const examRoutes = require("./router/examRoutes");
const resultRoutes = require("./router/resultRoutes");
const schoolRoutes = require("./router/schoolRoutes");
const profileRoutes = require("./router/profileRoutes");
const timetableRoutes = require("./router/timetableRoutes");
const eventRoutes = require("./router/eventRoutes");
const teacherPortalRoutes = require("./router/teacherPortalRoutes");
const applicationRoutes = require("./router/applicationRoutes");
const notificationRoutes = require("./router/notificationRoutes");

const app = express();

app.disable("x-powered-by");
app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use((_req, res, next) => { res.setHeader("X-Content-Type-Options", "nosniff"); res.setHeader("Referrer-Policy", "same-origin"); next(); });
const admin = require("./middleware/requireAdmin");
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api/reports", admin, require("./router/reportRoutes"));
app.use(express.json({ limit: "32mb" }));
app.use("/api/students", admin, studentRoutes);
app.use("/api/teachers", teacherRoutes);
app.use("/api/classes", (req,res,next) => req.method === "GET" ? next() : admin(req,res,next), classRoutes);
app.use("/api/attendance", admin, attendanceRoutes);
app.use("/api/fees", admin, feeRoutes);
app.use("/api/exams", admin, examRoutes);
app.use("/api/results", admin, resultRoutes);
app.use("/api/school", (req,res,next) => req.method === "GET" ? next() : admin(req,res,next), schoolRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/timetable", (req,res,next) => req.method === "GET" ? next() : admin(req,res,next), timetableRoutes);
app.use("/api/events", eventRoutes);
app.use("/uploads", express.static(require("path").join(__dirname, "uploads")));

// Authentication routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/student-portal", studentPortalRoutes);
app.use("/api/parent-portal", require("./router/parentPortalRoutes"));
app.use("/api/teacher-portal", teacherPortalRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/notifications", notificationRoutes);

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error("Set JWT_SECRET to at least 32 characters in backend/.env");

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    console.log("MongoDB Connected");

    app.listen(process.env.PORT || 5000, () => {
      console.log("Server running on port 5000");
    });
  })
  .catch((error) => {
    console.error("Database connection failed:", error);
  });
