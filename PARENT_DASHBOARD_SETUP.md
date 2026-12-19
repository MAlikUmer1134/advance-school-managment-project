# Parent Portal — Multiple Children

The Parent Portal is available at `/parent-dashboard` and requires a Parent login.

## Parent account setup
1. Log in with the Admin account and open **User Management**.
2. Create a new account and select **Parent** as the role.
3. In **Link Parent to Children**, select one or more student records. On Windows, hold **Ctrl** while selecting multiple children.
4. Save the account and provide the parent with their own login email and password.
5. For an existing Parent account, use **+ Add another child** in the Linked Student column to link additional children. Existing single-child parent accounts continue to work.

## Parent Portal features
- Dashboard overview and attendance summary for the selected child
- Child profile details
- Attendance history
- Exam results and grades
- Class timetable
- Fee statements and payment status
- Published school events for `All` or `Parents` audiences
- Child selector in the Parent Portal to switch between linked children

## Data access
The server reads the list of linked student IDs from the authenticated parent account. When a parent switches children, the API verifies that the selected student belongs to that parent's linked-child list. A parent cannot access an unrelated student's records by changing the request.

## Run the project
Keep your existing `backend/.env` file. Start the backend with `cd backend`, `npm install`, then `node server.js`. Start the frontend from the project root with `npm install` and `npm run dev`.

## Remove incorrect child access
1. In **User Management**, find the relevant Parent account.
2. In the **Linked Student** column, click the `×` button beside the child who should no longer be visible to that parent.
3. Confirm the prompt. The child is removed from that parent's access list only; the Student Management record, attendance, fees, results, and other school records are not deleted.
4. The parent will no longer be able to open that child's information in the Parent Portal. Other linked children remain accessible.
