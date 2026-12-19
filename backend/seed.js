require('dotenv').config();
const mongoose=require('mongoose'),bcrypt=require('bcryptjs');
const model=n=>require('./models/'+n);
async function main(){
 if(!process.env.MONGODB_URI)throw Error('Set MONGODB_URI first');
 if(!process.env.DEMO_PASSWORD?.trim())throw Error("Set DEMO_PASSWORD in backend/.env before seeding.");
 await mongoose.connect(process.env.MONGODB_URI);
 if(await model('User').exists({}))throw Error('Seed requires an empty demo database; existing accounts are never overwritten.');
 const password=await bcrypt.hash(process.env.DEMO_PASSWORD,10);
 const account=(name,email,role,links={})=>model('User').create({name,email,password,role,...links});
 await account('Demo Administrator','admin@learnova.example','admin');
 await model('School').create({schoolName:'Learnova Academy',address:'Demo Campus, Lahore',email:'office@learnova.example'});
 const names=['Ayesha Khan','Bilal Ahmed','Sara Ali','Hamza Malik','Noor Fatima','Usman Raza','Hira Shah','Zain Iqbal','Mariam Hassan','Ali Abbas','Amna Tariq','Omar Farooq'];
 const now=new Date(),month=now.toLocaleString('en-US',{month:'long'}),year=now.getFullYear(),date=now.toISOString().slice(0,10);
 for(let c=0;c<3;c++){
  const className=String(6+c),section='A',subject=['Mathematics','Science','English'][c];
  const teacher=await model('Teacher').create({name:['Sana Ahmed','Ahmed Raza','Maha Ali'][c],email:`teacher${c+1}@learnova.example`,phone:'03000000000',subject,qualification:'Masters',monthlySalary:45000+c*5000,employmentType:'Full-time',joiningDate:new Date(year,0,1)});
  await account(teacher.name,teacher.email,'teacher',{linkedTeacherId:teacher._id});
  await model('Class').create({className,section,classTeacher:teacher.name,roomNumber:String(101+c),capacity:30});
  for(const day of ['Monday','Tuesday','Wednesday','Thursday','Friday'])await model('Timetable').create({className,section,day,subject,teacherId:teacher._id,teacher:teacher.name,startTime:'08:00',endTime:'08:45',roomNumber:String(101+c)});
  const exam=await model('Exam').create({examName:'Term Assessment',subject,className,section,examDate:now,totalMarks:100,teacherIds:[teacher._id]});
  for(let j=0;j<4;j++){
   const i=c*4+j,student=await model('Student').create({name:names[i],email:`student${i+1}@learnova.example`,rollNumber:`LN-${1001+i}`,className:`${className}-${section}`,monthlyFee:6000+c*500});
   await account(student.name,student.email,'student',{linkedStudentId:student._id});
   if(j===0)await account(`Guardian of ${student.name}`,`parent${c+1}@learnova.example`,'parent',{linkedStudentIds:[student._id]});
   const base={studentId:student._id,studentName:student.name,rollNumber:student.rollNumber,className,section};
   const totalFee=student.monthlyFee,paidAmount=j===0?0:j===1?3000:totalFee;
   await model('Fee').create({...base,month,year,totalFee,paidAmount,remainingAmount:totalFee-paidAmount,status:paidAmount===totalFee?'Paid':paidAmount?'Partial':'Pending',dueDate:new Date(year,now.getMonth(),25)});
   await model('Attendance').create({...base,date,status:j===0?'Absent':j===1?'Late':'Present'});
   const obtainedMarks=65+j*10;
   await model('Result').create({...base,examId:exam._id,examName:exam.examName,subject,totalMarks:100,obtainedMarks,percentage:obtainedMarks,grade:obtainedMarks>=90?'A+':obtainedMarks>=80?'A':obtainedMarks>=70?'B':'C'});
  }
 }
 await model('Event').create({title:'Science Exhibition',description:'Explore student science projects and creative experiments.',category:'Academic',eventDate:new Date(Date.now()+7*86400000),venue:'Main Hall',audience:'All',status:'Published'});
 console.log("Demo data created. See START_HERE.md for account details.");
}
main().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>mongoose.disconnect());
