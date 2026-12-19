const express = require("express");
const cors = require("cors");
const { connectDatabase } = require("./database");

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
app.locals.photoStore = require("./utils/eventPhotos").photoStore();

app.disable("x-powered-by");
if (process.env.CLIENT_ORIGIN) app.use(cors({ origin: process.env.CLIENT_ORIGIN }));
app.use((_req, res, next) => { res.setHeader("X-Content-Type-Options", "nosniff"); res.setHeader("Referrer-Policy", "same-origin"); next(); });
const admin = require("./middleware/requireAdmin");
app.use("/api", (_req, res, next) => { res.set("Cache-Control", "private, no-store"); next(); });
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
// Health is a liveness probe. Data routes fail closed until configuration and MongoDB are ready.
app.use("/api", async (_req, res, next) => {
  try {
    const driver = await connectDatabase();
    res.locals.database = driver.connection.db;
  } catch {
    return res.status(503).json({ message: "Service temporarily unavailable." });
  }
  next();
});
app.get("/api/ready", async (_req, res) => {
  try {
    await res.locals.database.command({ ping: 1 });
    res.json({ status: "ready" });
  } catch {
    res.status(503).json({ status: "unavailable" });
  }
});
app.use("/api/reports", admin, require("./router/reportRoutes"));
app.use("/api/events", express.json({ limit: "3mb" }));
app.use(express.json({ limit: "1mb" }));
app.use("/api/students", admin, studentRoutes);
app.use("/api/teachers", teacherRoutes);
app.use("/api/classes", admin, classRoutes);
app.use("/api/attendance", admin, attendanceRoutes);
app.use("/api/fees", admin, feeRoutes);
app.use("/api/exams", admin, examRoutes);
app.use("/api/results", admin, resultRoutes);
app.use("/api/school", admin, schoolRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/timetable", admin, timetableRoutes);
app.use("/api/events", eventRoutes);


// Authentication routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/student-portal", studentPortalRoutes);
app.use("/api/parent-portal", require("./router/parentPortalRoutes"));
app.use("/api/teacher-portal", teacherPortalRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/notifications", notificationRoutes);

app.use("/api", (_req, res) => res.status(404).json({ message: "Unknown API route." }));

app.use((error, _req, res, _next) => {
  const status = error.type === "entity.too.large" ? 413 : error.type === "entity.parse.failed" ? 400 : 500;
  res.status(status).json({ message: status === 500 ? "Service error." : "Invalid request body or size." });
});

module.exports = app;
