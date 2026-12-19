# School Management API — Laravel 12 + MySQL

This replaces the Node/Express + MongoDB backend in `../src/backend`. The React UI in `../src` is unchanged and
talks to this API through the Vite proxy (`/api` → `http://127.0.0.1:8000`).

## Run it (XAMPP)

1. Start **MySQL** in the XAMPP Control Panel. (Apache is only needed for phpMyAdmin.)
2. Create the database once (or in phpMyAdmin: New → `school_management`, collation `utf8mb4_unicode_ci`):
   ```
   C:\xampp\mysql\bin\mysql.exe -uroot -e "CREATE DATABASE IF NOT EXISTS school_management CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
   ```
3. Build the tables and demo data:
   ```
   C:\xampp\php\php.exe artisan migrate:fresh --seed
   ```
4. Start the API:  `C:\xampp\php\php.exe artisan serve --host=127.0.0.1 --port=8000`
5. Start the React UI from `../src`:  `npm install` then `npm run dev` → http://localhost:5173

Demo logins (password = `DEMO_PASSWORD` in `.env`): `admin@learnova.example`, `teacher1..3@learnova.example`,
`student1..12@learnova.example`, `parent1..3@learnova.example`.

View or edit the data in phpMyAdmin: http://localhost/phpmyadmin → database `school_management`.

## What maps to what

| MongoDB collection | MySQL table | Notes |
|---|---|---|
| users | `users` | `linkedStudentIds` (parent → children) is a JSON column |
| students, teachers, classes, schools | same names (`classes` model is `SchoolClass`) | |
| attendances, fees, results, exams, timetables | same names | foreign keys to students / teachers / exams |
| events | `events` | `photos`, `highlights`, `pendingDeletes` are JSON columns; photo files in `storage/app/private/events` |
| applications | `applications` | `history` is a JSON column |
| notifications, learningresources | `notifications`, `learning_resources` | |
| teacherattendances / teachersalaries / teacherpayables | `teacher_attendances`, `teacher_salaries`, `teacher_payables` | `payments` is a JSON column |

Columns keep the original camelCase names and every response still includes `_id` (as a string), so the React
code works without changes. Mongo `__v`/ObjectIds become auto-increment ids.

## Code layout

- `routes/api.php` — every endpoint, same URLs as Express; `jwt`, `jwt:admin`, `jwt:teacher` middleware
- `app/Http/Middleware/RequireAuth.php` — Bearer JWT (HS256, 1 day, invalidated by `sessionVersion`)
- `app/Http/Controllers/*` — one controller per old Express router
- `app/Support/*` — notifications, account-link checks, event visibility, photo re-encoding (GD → WEBP)
- `database/migrations/2026_01_01_000000_create_school_tables.php` — the whole schema
- `database/seeders/DatabaseSeeder.php` — port of `seed.js`

## Behaviour changes vs. the Express version

- `/api/teacher-payroll/*` now works. The React Teacher Payroll page called it, but the Express app never mounted
  that router. Salary generation also included every teacher (the old filter used a `Teacher.isActive` field that
  does not exist, so it would have matched none).
- Deleting a student, teacher or exam also deletes its dependent rows (fees, attendance, results, timetable periods,
  salaries) via foreign keys; user account links are set to NULL. MongoDB previously left orphans.
- Event photos are stored on local disk only (the Vercel Blob option is not ported).
