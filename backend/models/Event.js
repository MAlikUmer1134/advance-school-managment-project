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
    // A durable outbox in the same atomic write as the visible photo list.
    pendingDeletes: [{ filename: String, storage: String }],
    deletionPending: { type: Boolean, default: false },
    photos: [{ url: String, filename: String, storage: { type: String, enum: ["blob", "local"] } }],
    status: { type: String, enum: ["Draft", "Published"], default: "Draft" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true, optimisticConcurrency: true }
);

// Never serialize a legacy URL or a Blob location, including in portal responses.
eventSchema.set("toJSON", {
  transform(_doc, event) {
    event.cleanupPending = Boolean(event.pendingDeletes?.length || event.deletionPending);
    delete event.pendingDeletes;
    event.photos = (event.photos || []).map(({ filename }) => ({
      filename,
      url: "/api/events/" + event._id + "/photos/" + encodeURIComponent(filename)
    }));
    return event;
  }
});

module.exports = mongoose.model("Event", eventSchema);
