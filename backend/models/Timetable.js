const mongoose = require("mongoose");

const timetableSchema = new mongoose.Schema({
  className: { type: String, required: true, trim: true },
  section: { type: String, required: true, trim: true },
  day: {
    type: String,
    required: true,
    enum: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
  },
  subject: { type: String, required: true, trim: true },
  // Display name is only a snapshot. Unlinked legacy periods confer no access.
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", required: true, index: true },
  teacher: { type: String, required: true, trim: true },
  startTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  endTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  roomNumber: { type: String, default: "", trim: true }
}, { timestamps: true });

timetableSchema.index({ className: 1, section: 1, day: 1, startTime: 1 });
module.exports = mongoose.model("Timetable", timetableSchema);
