module.exports = ({students,teachers,fees,attendance,results,month}) => {
 const sum=(rows,key)=>rows.reduce((n,r)=>n+Number(r[key]||0),0);
 const classes=[...new Set(students.map(s=>s.className))].sort().map(name=>{
  const ids=new Set(students.filter(s=>s.className===name).map(s=>String(s._id)));
  const a=attendance.filter(r=>ids.has(String(r.studentId))), f=fees.filter(r=>ids.has(String(r.studentId))), grades=results.filter(r=>ids.has(String(r.studentId)));
  return {name,students:ids.size,attendance:a.length?Math.round(100*a.filter(r=>r.status!=='Absent').length/a.length):null,paid:sum(f,'paidAmount'),outstanding:sum(f,'remainingAmount'),averageGrade:grades.length?Math.round(sum(grades,'percentage')/grades.length):null};
 });
 return {month,attendanceRate:attendance.length?Math.round(100*attendance.filter(r=>r.status==='Present'||r.status==='Late').length/attendance.length):null,averageGrade:results.length?Math.round(sum(results,'percentage')/results.length):null,students:students.length,teachers:teachers.length,salaryBudget:sum(teachers,'monthlySalary'),billed:sum(fees,'totalFee'),paid:sum(fees,'paidAmount'),outstanding:sum(fees,'remainingAmount'),classes};
};
