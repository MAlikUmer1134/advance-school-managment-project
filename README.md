> **Backend moved to Laravel 12 + MySQL.** See [DEPLOYMENT_LARAVEL.md](DEPLOYMENT_LARAVEL.md) to set up and deploy it. The old Express/MongoDB code in `backend/` is kept for reference only.

# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Events & Parent Photo Gallery

- Admin opens **Events & Gallery** from the dashboard sidebar.
- Create an event with title, description, category, date, time, venue, audience, class/group, highlights and up to 10 photos.
- Set visibility to **Published** to show it in the parent-facing gallery. Draft events remain admin-only.
- Parents can open `/events` or use the Events & Photo Gallery link on the login page. No parent account is required to view published events whose audience is set to **All** or **Parents**.
- Only authenticated admin users can create, update or delete events. Event images are stored in `backend/uploads/events`.
- Supported images: JPG, PNG, WEBP and GIF; maximum 2MB per photo and 10 photos per upload.


## Account Profile & Password Settings

Students, parents, teachers and administrators can update their own account name and email from their profile/settings area. Student, parent and teacher users can open **My Profile** from their dashboard sidebar. Administrators can use **Settings → Profile Settings**.

Each user can change their password by entering the current password, a new password and confirmation. New passwords must contain at least 8 characters. Passwords are hashed on the server; users cannot view or retrieve existing passwords. Profile endpoints require the logged-in user's bearer token and only update that user's account. Student and teacher account name/email changes are also synchronized to the linked school profile. Changes to academic/teaching fields such as class, roll number, subject and qualification remain administrator-managed.
