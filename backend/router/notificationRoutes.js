const { inboxScope } = require("../utils/accountAccess");
const express = require("express");
const mongoose = require("mongoose");
const requireAuth = require("../middleware/requireAuth");
const Notification = require("../models/Notification");
const User = require("../models/User");
const { notifyUsers } = require("../utils/notifications");

const router = express.Router();
router.use(requireAuth);

router.post("/notice", async (req, res) => {
  try {
    if (req.user.role !== "admin") return res.status(403).json({ message: "Only Admin can send school notices." });
    const title = String(req.body.title || "").trim();
    const message = String(req.body.message || "").trim();
    const audience = String(req.body.audience || "All");
    const rolesByAudience = { All: ["student", "parent", "teacher"], Students: ["student"], Parents: ["parent"], Teachers: ["teacher"] };
    if (!title || !message) return res.status(400).json({ message: "Notice title and message are required." });
    if (!rolesByAudience[audience]) return res.status(400).json({ message: "Invalid notice audience." });
    const recipients = await User.find({ isActive: true, role: { $in: rolesByAudience[audience] } }).select("_id");
    await notifyUsers(recipients.map(user => user._id), { title, message, section: "overview", relatedType: "notice", actionUrl: "/" });
    res.status(201).json({ message: `Notice sent to ${recipients.length} account(s).`, sent: recipients.length });
  } catch { res.status(500).json({ message: "Unable to send school notice." }); }
});

router.get("/", async (req, res) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 60));
    const items = await Notification.find(inboxScope(req.user)).sort({ createdAt: -1 }).limit(limit).lean();
    const normalized = items.map(item => ({ ...item, section: item.section || (String(item.title || "").toLowerCase().includes("fee") ? "fees" : String(item.title || "").toLowerCase().includes("application") ? "applications" : "overview") }));
    res.json(normalized);
  } catch { res.status(500).json({ message: "Unable to load notifications." }); }
});

router.get("/unread-counts", async (req, res) => {
  try {
    const unread = await Notification.find({ ...inboxScope(req.user), isRead: false }).select("section title").lean();
    const bySection = {};
    unread.forEach(item => {
      const title = String(item.title || "").toLowerCase();
      const section = item.section || (title.includes("fee") ? "fees" : title.includes("application") ? "applications" : "overview");
      bySection[section] = (bySection[section] || 0) + 1;
    });
    res.json({ total: unread.length, bySection });
  } catch { res.status(500).json({ message: "Unable to load notification counts." }); }
});

router.patch("/:id/read", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid notification." });
    const item = await Notification.findOneAndUpdate({ _id: req.params.id, ...inboxScope(req.user) }, { $set: { isRead: true } }, { returnDocument: "after" });
    if (!item) return res.status(404).json({ message: "Notification not found." });
    res.json(item);
  } catch { res.status(400).json({ message: "Unable to update notification." }); }
});

router.patch("/read-all", async (req, res) => {
  try {
    const result = await Notification.updateMany({ ...inboxScope(req.user), isRead: false }, { $set: { isRead: true } });
    res.json({ message: "All notifications marked as read.", modifiedCount: result.modifiedCount });
  } catch { res.status(500).json({ message: "Unable to update notifications." }); }
});

module.exports = router;
