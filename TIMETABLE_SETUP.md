# Timetable access and migration

Only administrators can access the school-wide timetable at `/admin-dashboard/timetable` or through `/api/timetable`. Class and school management endpoints also require an administrator. The old public timetable link has been removed. Teachers, parents and students see their authorized schedules inside their dashboards.

## Before enabling existing accounts

1. Back up the account, teacher and timetable collections. Check that each teacher account has one distinct, valid `linkedTeacherId`. Resolve duplicate or incorrect links against authoritative school records. The app refuses ambiguous links. Changing an existing link requires a separately reviewed data correction.
2. In Admin ? User Management, link each unlinked teacher account to its verified Teacher Management record. Matching name and email are consistency checks during setup only.
3. In Admin ? Timetable, edit each period marked **link required**. Verify the teacher against the school roster, select the profile, and save. The API stores its ID and a display name. Name-only periods grant no teacher permissions and do not appear as application recipients. Never bulk-link by name or email.
4. Verify students use the existing combined class and section format, such as `6-A`. Check scheduled periods for overlaps, especially when older rows are still unlinked. Audit historical exam assignments separately. Existing grades and attendance records are preserved.
5. Use synthetic accounts in a preview to confirm the expected roster, application inbox, attendance and marks for two different sections and two teachers sharing a display name. Test a removed assignment and an unlinked account. Confirm parents can select only linked children.

The timetable API checks overlapping periods for class, teacher ID and room. The server uses the teacher ID on new writes and ignores client-supplied teacher names. Editing a name does not transfer access.

## Local development

Keep real settings in `backend/.env`. See [deployment notes](DEPLOYMENT.md) for configuration. Run the local API in `backend` with `npm run dev` and Vite from the root with `npm run dev`. Use only a disposable database for testing.
