const mongoose = require("mongoose");
const notificationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  section: { type: String, default: "general", index: true },
  relatedType: { type: String, default: "" },
  relatedId: { type: mongoose.Schema.Types.ObjectId, default: null },
  actionUrl: { type: String, default: "" },
  applicationId: { type: mongoose.Schema.Types.ObjectId, ref: "Application", default: null },
  isRead: { type: Boolean, default: false, index: true }
}, { timestamps: true });
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
module.exports = mongoose.model("Notification", notificationSchema);
