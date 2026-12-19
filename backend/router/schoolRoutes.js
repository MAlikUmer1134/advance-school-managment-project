
const express = require("express");
const router = express.Router();
const School = require("../models/School");

// GET: School information
router.get("/", async (req, res) => {
  try {
    let school = await School.findOne();

    res.status(200).json(school || {});
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch school information",
      error: error.message
    });
  }
});

// POST: Add school information
router.post("/", async (req, res) => {
  try {
    const { schoolName, address, phone, email } = req.body;

    if (!schoolName || !schoolName.trim()) {
      return res.status(400).json({
        message: "School name is required"
      });
    }

    const existingSchool = await School.findOne();

    if (existingSchool) {
      return res.status(409).json({
        message: "School information already exists. Use PUT to update."
      });
    }

    const school = await School.create({
      schoolName,
      address,
      phone,
      email
    });

    res.status(201).json({
      message: "School information saved successfully",
      school
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to save school information",
      error: error.message
    });
  }
});

// PUT: Update school information
router.put("/", async (req, res) => {
  try {
    const { schoolName, address, phone, email } = req.body;

    if (!schoolName || !schoolName.trim()) {
      return res.status(400).json({
        message: "School name is required"
      });
    }

    const school = await School.findOneAndUpdate(
      {},
      { schoolName, address, phone, email },
      {
        returnDocument: "after",
        runValidators: true,
        upsert: true,
        setDefaultsOnInsert: true
      }
    );

    res.status(200).json({
      message: "School information updated successfully",
      school
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to update school information",
      error: error.message
    });
  }
});

module.exports = router;
