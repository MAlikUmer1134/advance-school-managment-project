# Timetable module setup

The timetable module adds a weekly class schedule to the existing React + Express + MongoDB project.

## New files
- `backend/models/Timetable.js` — timetable MongoDB model
- `backend/router/timetableRoutes.js` — timetable API, validation and admin-only write access
- `src/TimetableManagement.jsx` — timetable create/edit/view interface
- `src/TimetableManagement.css` — timetable styles

## Existing files updated
- `backend/server.js` — mounts `/api/timetable`
- `src/App.jsx` — adds `/timetable` and `/admin-dashboard/timetable` routes
- `src/AdminDashboard.jsx` — adds Timetable in the admin sidebar
- `src/Login.jsx` — adds a public View Timetable link
- `src/StudentDashboard.jsx` and `src/TeacherDashboard.jsx` — add timetable links

## Features
- Admin can create, edit and delete timetable periods.
- Anyone can open `/timetable`, filter by class, section and day, and print the schedule.
- Periods store class, section, day, subject, teacher, start/end time and optional room.
- API rejects overlapping periods for the same class, teacher, or room.
- Only an authenticated admin can create, edit or delete entries; timetable reading is public.

## Run
1. Keep your existing `backend/.env` file private. If setting up a fresh copy, copy `.env.example` to `.env` and enter your own MongoDB URI and JWT secret.
2. In `backend`, run `node server.js`.
3. In the project root, run `npm install` if dependencies are not installed, then `npm run dev`.
4. Open `/timetable` to view the schedule. Admin login exposes the management form.

Note: This environment could not complete a Vite production build because the uploaded `node_modules` folder is missing Vite/Rolldown's platform-specific optional native binding. JSX and backend JavaScript syntax checks passed; run `npm install` on your computer to restore the correct dependencies before building.
