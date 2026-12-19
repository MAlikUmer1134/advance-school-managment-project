
const express = require("express");
const router = express.Router();
const Class = require("../models/Class");

// Add New Class
router.post("/", async (req, res) => {
  try {
    const newClass = new Class(req.body);
    const savedClass = await newClass.save();

    res.status(201).json({
      message: "Class added successfully",
      class: savedClass
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Get All Classes
router.get("/", async (req, res) => {
  try {
    const classes = await Class.find();
    res.status(200).json(classes);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Update Class
router.put("/:id", async (req, res) => {
  try {
    const updatedClass = await Class.findByIdAndUpdate(
      req.params.id,
      req.body,
      { returnDocument: "after", runValidators: true }
    );

    if (!updatedClass) {
      return res.status(404).json({ message: "Class not found" });
    }

    res.status(200).json({
      message: "Class updated successfully",
      class: updatedClass
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Delete Class
router.delete("/:id", async (req, res) => {
  try {
    const deletedClass = await Class.findByIdAndDelete(req.params.id);

    if (!deletedClass) {
      return res.status(404).json({ message: "Class not found" });
    }

    res.status(200).json({ message: "Class deleted successfully" });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

module.exports = router;
