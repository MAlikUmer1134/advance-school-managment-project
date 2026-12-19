# Student Dashboard Setup

The Student Dashboard now uses the Student Management record linked to the logged-in student account.

## Create a new student login

1. Open **Student Management** and create the student record first.
2. Make sure the student's email address is correct. This email is used as the login email.
3. Open **User Management**.
4. Create a new account and select the **Student** role.
5. Select the matching Student Management record from **Link Student Login to Student Record**.
6. Use the same email address as the selected student record and set a password of at least 8 characters.
7. Give the login credentials to that student.

## Link an existing student login

1. Open **User Management**.
2. Find the existing account whose role is **Student**.
3. In the **Linked Student** column, choose the matching student record.
4. The login email must match the email saved in Student Management. If it does not, update the email in the appropriate record/account first.

## Student dashboard sections

- Dashboard overview
- My Profile
- My Attendance
- My Results
- My Timetable
- My Fees
- School Events

Student data is loaded from the authenticated `/api/student-portal/me` endpoint using the linked Student Management record. The student cannot choose another student ID in this endpoint.

## Run the project

Keep your existing `backend/.env` file; it is not included in this ZIP.

Backend terminal:

```bash
cd backend
npm install
node server.js
```

Frontend terminal, from the project root:

```bash
npm install
npm run dev
```

Then log in using a linked Student account.

## Important

This update implements the Student Portal endpoint and account-to-student linking. It does not yet complete the full role-based security audit of every existing API route. Before production deployment, all existing student, attendance, fee, result, event, timetable and other APIs should be reviewed and protected with role-specific permissions.
