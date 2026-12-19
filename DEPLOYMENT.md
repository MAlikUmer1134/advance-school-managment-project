# Release checklist

## Runtime and configuration

Use the repository root on Vercel, Node.js 22 or newer, the Vite preset, and the commands in `vercel.json`. Retain platform-specific optional dependencies for Sharp. Run the backend tests, root lint and production build before release. The backend development script uses Node watch mode. The API entry is `api/index.js`. Only the development server opens a listening socket.

Use separate preview and production resources. Configure these names server-side. Never expose them through Vite variables.

- `MONGODB_URI` must point to the intended database with restricted credentials and approved network access.
- `JWT_SECRET` must be a unique, high-entropy secret of at least 32 characters. The template is rejected. Existing tokens without a session version require reauthentication. Removing a child link invalidates parent sessions and hides earlier inbox items, including items for other children, because older notifications cannot always be attributed to a single child. No notification records are erased. Password changes and account status changes revoke previous tokens.
- `BLOB_READ_WRITE_TOKEN` must belong to a **private** Blob store. Missing storage disables cloud uploads. The development server falls back to local files only when that token is unset.
- `CLIENT_ORIGIN` is optional for same-origin deployment. Use an exact approved origin if cross-origin access is required. `PORT` is local only. Never run the demo seed on production data.

## Data preparation

Complete the [teacher and timetable migration](TIMETABLE_SETUP.md) before opening access. Verify MongoDB index creation, including the TTL index on the login attempt expiry field. Login limits use fixed 15-minute windows with 10 attempts per normalized account and 100 per client address. Account counters clear on successful login. Review the address threshold for shared school networks and verify proxy headers in preview.

Legacy local photos are not bundled. Back up originals, verify consent, validate and sanitize each retained image before copying it to private storage. Associate unique event filenames with the corresponding photo records and mark their storage as Blob only after verifying the copy. Reconcile missing or invalid files separately. Do not import the historical ZIP as production content.

New photos are still images, up to 2 MiB per request before Base64 encoding, 16 megapixels, 8192 pixels per side and 10 per event. The server normalizes to WebP, strips metadata and limits the longest side to 2560 pixels. Only published events for everyone across all classes are public. A change of audience cannot retract copies previously downloaded.

Photo deletion hides references and records pending work in the same event before removing files. Failed cleanup remains visible to administrators under Events ? Retry storage cleanup. Review outstanding cleanup and unreferenced private objects after storage outages. An ambiguous upload failure can leave an orphan when the database is unavailable.

## Preview setup after approval

1. Start with a clean checkout of the reviewed commit on Node 22.x. The patched lockfiles target Mongoose 9 and MongoDB driver 7. In an isolated environment run `npm ci`, `npm ci --prefix backend`, `npm test --prefix backend`, `npm run lint` and `npm run build`. Run `npm audit` and `npm audit --prefix backend`. Do not continue on installation or test failures. Verify Linux Sharp can decode, sanitize and re-encode a synthetic image. Do not rely on tests with previously installed modules.
2. Use a Vercel project with deployment protection enabled for previews. Set the root to the repository root, use the Vite preset and select Node 22.x. Keep the install and build commands in `vercel.json`. Do not use an import that would automatically release main to production.
3. Scope the required settings above to **Preview** only. Use an isolated test database with synthetic fixtures for all roles, a unique test signing secret and a separate private Blob store. Configure approved database network access for this environment. Leave `CLIENT_ORIGIN` unset for same-origin requests. Do not populate production settings, run the demo seed automatically or copy local uploads.
4. With an approved Vercel CLI in that checkout, run `vercel link` and confirm the project and team. Run `vercel deploy` without a production flag. Verify the result is a protected Preview deployment. No Git push is required for this path.

## Preview checks

Check `/api/health` for liveness and `/api/ready` for database connectivity. Neither tests Blob. Verify direct dashboard refresh, API paths and query strings, administrator-only endpoints, protected images, role changes, session revocation, upload and cleanup using synthetic data. Validate Linux Sharp loading and network access. Payroll remains outside the enabled release. Review the existing public repository archive separately before publishing any sensitive material.
