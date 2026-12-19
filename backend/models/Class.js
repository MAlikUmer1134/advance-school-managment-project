
const mongoose = require("mongoose");

const classSchema = new mongoose.Schema(
  {
    className: {
      type: String,
      required: true,
      trim: true
    },
    section: {
      type: String,
      required: true,
      trim: true
    },
    classTeacher: {
      type: String,
      default: ""
    },
    roomNumber: {
      type: String,
      default: ""
    },
    capacity: {
      type: Number,
      default: 40
    }
  },
  { timestamps: true }
);

classSchema.index({ className: 1, section: 1 }, { unique: true });

module.exports = mongoose.model("Class", classSchema);
