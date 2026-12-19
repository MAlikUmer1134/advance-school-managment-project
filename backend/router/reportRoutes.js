const router = require('express').Router();
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const Fee = require('../models/Fee');
const Attendance = require('../models/Attendance');
const Result = require('../models/Result');
const summarize = require('../utils/reportSummary');
router.get('/', async (req,res) => {
 try {
  const month = String(req.query.month || new Date().toISOString().slice(0,7));
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({message:'Invalid month'});
  const [year,m] = month.split('-').map(Number);
  const monthName = new Date(Date.UTC(year,m-1,1)).toLocaleString('en-US',{month:'long',timeZone:'UTC'});
  const [students,teachers,fees,attendance,results] = await Promise.all([Student.find().lean(),Teacher.find().lean(),Fee.find({year,month:monthName}).lean(),Attendance.find({date:{$regex:'^'+month}}).lean(),Result.find().lean()]);
  res.json(summarize({students,teachers,fees,attendance,results,month}));
 } catch(e) { console.error('Report generation failed:',e); res.status(500).json({message:'Unable to generate report. Check the backend database connection and server logs.'}); }
});
module.exports=router;
