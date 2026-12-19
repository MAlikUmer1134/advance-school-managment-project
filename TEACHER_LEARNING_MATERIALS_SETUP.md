# Teacher Learning Materials & Exam Visibility

## Teacher learning materials
- Teacher Dashboard now has a **Learning Materials** section.
- A teacher can publish a Quiz, Presentation, Assignment, Study Material, or Video link.
- The teacher must choose a class, section, and subject already assigned to them in Timetable Management.
- Published material is visible in the matching Student Dashboard and Parent Dashboard.
- The teacher can remove their own published material.
- For presentations/PDFs, upload the file to Google Drive or OneDrive, set sharing to allow the intended school audience to view it, and paste its HTTPS share link. Quiz websites and YouTube links can also be used.

## Admin-created exams
- When Admin creates or edits an exam, the backend matches its class, section, and subject with Timetable Management and saves the matching teacher profile IDs in `teacherIds`.
- The matching teacher sees the exam in Teacher Dashboard > My Results and can enter marks for their assigned students.
- Students and parents see scheduled exams for the child's class under My Results / Academic Results.
- Existing exams without `teacherIds` remain visible to a teacher when their class, section, and subject match their timetable. Edit and save an older exam in Exam Management to populate its teacherIds field.

## Run
Use your existing `backend/.env` file. In backend run `npm install` (if needed), then `node server.js`. In project root run `npm install` (if needed), then `npm run dev`.
