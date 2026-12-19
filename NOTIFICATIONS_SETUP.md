# Notification System Setup & Testing

The notification system is integrated with the existing school-management-system backend and React dashboards. It does not require an additional npm package or a third-party notification provider.

## What is included

- A central notification API with per-user ownership, read/unread state, section category, and related record metadata.
- A notification bell on Admin, Teacher, Student, and Parent dashboards.
- Unread counts beside relevant dashboard menu items.
- A live refresh every 15 seconds, plus refresh when the dashboard tab regains focus.
- Teacher and Admin **Applications** pending counts. Admin count includes applications forwarded by teachers.
- Notifications in the relevant section for applications, fees, attendance, results/exams, learning materials, timetable, events, and school notices.
- Admin can send a notice to all students/parents/teachers or to one role group.
- Browser notifications after the user explicitly enables them in the notification bell.

## Browser notification behaviour

1. Log in to the dashboard.
2. Open the bell icon and press **Enable**.
3. Allow notifications in the browser permission prompt.
4. Keep the dashboard open in a browser tab. If the tab is in the background and a new notification arrives, the browser can show a desktop notification.
5. Clicking the desktop notification returns to the dashboard and opens its relevant section.

Browser notifications work on `localhost` and secure HTTPS origins in supported browsers. They require user permission. This implementation supports background tabs while the dashboard is running; it does not deliver push notifications after the browser has been fully closed. That would require a service worker push subscription and VAPID keys configured for deployment.

## API endpoints

All endpoints below require a valid logged-in bearer token unless stated otherwise.

- `GET /api/notifications` — latest notifications for the logged-in user.
- `GET /api/notifications/unread-counts` — unread total and counts by section.
- `PATCH /api/notifications/:id/read` — mark one notification as read.
- `PATCH /api/notifications/read-all` — mark all notifications as read.
- `POST /api/notifications/notice` — Admin-only school notice. Body: `{ "title": "...", "message": "...", "audience": "All" }`; audience can be `All`, `Teachers`, `Students`, or `Parents`.
- `GET /api/applications/pending-count` — count pending applications for the logged-in Teacher or Admin.

## Suggested testing sequence

1. Start MongoDB and the backend, then start the Vite frontend.
2. Log in as Teacher. Leave the dashboard open and enable browser notifications.
3. Log in as Student or Parent in a separate browser/profile and submit an application to the Teacher.
4. Return to the Teacher dashboard. The Applications menu should show a pending count, and the bell should show the new application. With the Teacher tab in the background, a browser notification should also appear.
5. Open Applications as Teacher and respond. The Student/Parent should see an Applications notification and a status update.
6. Forward an application to Admin. Admin's Applications pending count should include the forwarded application.
7. As Teacher, publish a learning material or schedule a quiz. Linked students and parents should see the corresponding section count and update.
8. As Admin, publish an event or update the timetable. Relevant users should receive the event/timetable notification.
9. As Admin, record a fee payment or generate a monthly fee. Linked Student/Parent accounts should see the update under Fees. Test overdue reminders using the existing Fees Management workflow.
10. As Admin, use **Send School Notice** to test messages to all users or a selected role.

## Notes

- Parent notifications are sent to the parent account linked to the relevant child; parent accounts with multiple linked children can receive notices for any of those children.
- Student and Parent accounts receive alerts only for their linked student record(s).
- Attendance alerts are generated for Absent/Late statuses to avoid unnecessary messages for every Present mark.
- Existing application notification endpoints remain available for compatibility with the Application Center.
