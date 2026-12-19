# Learnova Academy — professional edition

This upgrade retains the uploaded React/Express/MongoDB project and its existing four portals. It adds a consistent navy/teal theme, administrator reporting with CSV and print, demo records, API proxy and administrator guards for sensitive management routes. Public timetable and event pages remain public by design. The demo data is fictional.

## Setup (Node.js 22, MongoDB local or Atlas)
1. Extract the ZIP. Open a terminal in `school-management-system`.
2. Run `npm install`.
3. Open another terminal in `backend`, run `npm install`, copy `.env.example` to `.env`, and set your MongoDB URI and a random JWT secret (32+ characters). Use an empty demo database for seeding. Before seeding, set DEMO_PASSWORD in backend/.env to a unique password used only for this demo.
4. In backend run `npm run seed`, then `npm start`.
5. In the root terminal run `npm run dev`. Open http://localhost:5173.

Demo accounts use the DEMO_PASSWORD set when seeding.
- admin@learnova.example
- teacher1@learnova.example
- student1@learnova.example
- parent1@learnova.example

Never use demo credentials for a real deployment. Seed is intentionally refused if users already exist. If seeding is interrupted, use a new empty demo database. No existing database is modified by extracting the ZIP.

## Verification
Run `npm test` in backend for reporting unit tests. Manual smoke tests: login as each role, verify dashboard and linked records; as admin create/edit teacher and student, record attendance, generate fees, record results, export reports; as student/parent verify own records; verify non-admin receives 403 for /api/students. Test public timetable without logging in. Existing modules have not been fully integration-tested in this environment. Production deployment requires a reverse proxy for /api and /uploads, HTTPS, backup and a full security review.

Reference: OWASP Developer Guide access controls https://devguide.owasp.org/en/04-design/02-web-app-checklist/07-access-controls/ .

## Reporting repair
Open Admin Dashboard → Reports & Analytics. Select a month, refresh, export CSV or print. Requests explicitly send the admin login token; the Vite development and preview servers both proxy the API. If the report fails, use the displayed error and retry after restarting the backend or signing in again. Monthly fees are existing invoice records (generate them in Fees Management if missing); attendance is monthly, grades are all-time, and salary/enrollment are current. No database migration is required. Five automated tests passed using Node 22; full browser/MongoDB integration and frontend build could not be run in the offline environment because dependencies are not cached.
