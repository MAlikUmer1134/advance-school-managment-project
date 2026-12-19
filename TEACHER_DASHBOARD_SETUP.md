# Teacher Dashboard Setup

The Teacher Portal is available at `/teacher-dashboard` and is restricted to active accounts with the `teacher` role.

## 1. Create the teacher profile first

1. Sign in as Admin.
2. Open **Teacher Management** and add the teacher's profile.
3. Use the teacher's correct full name and email address.
4. Open **User Management** and create a Teacher login account.
5. The login account name and email must match the Teacher Management profile.

The Teacher Portal requires an explicit account link to one Teacher Management record. Identity and assignments use record IDs. A matching email or display name alone grants no access.

## 2. Assign timetable periods

In **Timetable Management**, assign the teacher to each class, section, day, subject and time. The Teacher Portal derives the teacher's assigned classes and subjects from these timetable entries.

## 3. Teacher features

- Dashboard overview and today's timetable
- My Classes and students in assigned classes
- Attendance marking for assigned classes only; saving again for the same date updates the existing attendance record
- Marks entry for exams that match the teacher's assigned class, section and timetable subject
- Weekly timetable
- Published events for All or Teachers audience
- Teacher profile details

## 4. Run the project

Keep the original `backend/.env` file. From the `backend` folder run `npm install` and `node server.js`. From the project root run `npm install` and `npm run dev`.

## Access boundary

The new `/api/teacher-portal` endpoints require a valid login and teacher role. Attendance and marks submissions are checked against the authenticated teacher's timetable assignments. This does not constitute a full security audit of every pre-existing API route in the application.

## Link Teacher Login with Teacher Management

1. Add the teacher profile first in Teacher Management.
2. Open Admin > User Management and choose Teacher as the account role.
3. Select the matching Teacher Management profile. The name and email are filled automatically; create the login with a password of at least 8 characters.
4. For an existing teacher login, use the `Not linked — select teacher profile` dropdown in the Linked Profile / Student column. The teacher profile email and login email must match.
5. Verify each existing period in Timetable Management. Select the correct teacher for each row marked **link required**, then save. See [the migration checklist](TIMETABLE_SETUP.md).

If the existing teacher login email differs from the Teacher Management email, update one of them so both match before linking.
