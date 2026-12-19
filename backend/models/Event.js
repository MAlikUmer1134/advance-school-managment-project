const mongoose = require("mongoose");

const eventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 3000 },
    category: {
      type: String,
      enum: ["Academic", "Sports", "Cultural", "Celebration", "Meeting", "Trip", "Other"],
      default: "Other"
    },
    eventDate: { type: Date, required: true },
    startTime: { type: String, trim: true },
    endTime: { type: String, trim: true },
    venue: { type: String, trim: true, required: true },
    audience: {
      type: String,
      enum: ["All", "Students", "Parents", "Teachers"],
      default: "All"
    },
    className: { type: String, trim: true, default: "All Classes" },
    highlights: [{ type: String, trim: true }],
    photos: [{ url: String, filename: String }],
    status: { type: String, enum: ["Draft", "Published"], default: "Draft" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Event", eventSchema);
