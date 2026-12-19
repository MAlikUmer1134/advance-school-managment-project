const mongoose = require("mongoose");
const Notification = require("../models/Notification");
const User = require("../models/User");

async function notifyUsers(userIds, payload = {}) {
  const ids = [...new Set((userIds || []).filter(Boolean).map(String))]
    .filter(id => mongoose.Types.ObjectId.isValid(id));
  if (!ids.length) return [];
  const docs = ids.map(userId => ({
    userId,
    title: payload.title || "School update",
    message: payload.message || "You have a new update.",
    section: payload.section || "general",
    relatedType: payload.relatedType || "",
    relatedId: payload.relatedId || null,
    actionUrl: payload.actionUrl || "",
    applicationId: payload.applicationId || (payload.relatedType === "application" ? payload.relatedId : null)
  }));
  return Notification.insertMany(docs);
}

async function usersForStudents(studentIds, roles = ["student", "parent"]) {
  const ids = [...new Set((studentIds || []).filter(Boolean).map(String))];
  if (!ids.length) return [];
  return User.find({ isActive: true, role: { $in: roles }, $or: [
    { linkedStudentId: { $in: ids } },
    { linkedStudentIds: { $in: ids } }
  ] }).select("_id role linkedStudentId linkedStudentIds");
}

module.exports = { notifyUsers, usersForStudents };
