# Deploying the Laravel + MySQL version

The backend now lives in `laravel-backend/` (Laravel 12, PHP 8.2+, MySQL/MariaDB). The React UI at the repo root is
unchanged and calls the API at `/api/...`. The old Node/Express + MongoDB code in `backend/` and `api/` is kept for
reference only and is **not** used.

```
repo/
├── src/, index.html, vite.config.js   React UI (build with npm)
├── laravel-backend/                   Laravel API (serves /api/*)
└── backend/, api/                     old Express + MongoDB (not deployed)
```

---

## 1. Requirements

| Tool | Version | Notes |
|---|---|---|
| PHP | 8.2 or newer | extensions: `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `gd` (with WEBP, for event photos), `curl`, `zip` |
| Composer | 2.x | https://getcomposer.org |
| MySQL / MariaDB | MySQL 5.7+ / MariaDB 10.4+ | XAMPP's MariaDB works |
| Node.js | 20+ | only to build the React UI |

On Windows, XAMPP provides PHP, MySQL and phpMyAdmin (`C:\xampp\php\php.exe`, `C:\xampp\mysql\bin\mysql.exe`).

---

## 2. Local setup (development)

```bash
# 1. Database (or in phpMyAdmin: New → school_management, collation utf8mb4_unicode_ci)
mysql -uroot -e "CREATE DATABASE school_management CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"

# 2. Backend
cd laravel-backend
composer install
cp .env.example .env
php artisan key:generate
#   edit .env: DB_* values, JWT_SECRET (32+ random chars), DEMO_PASSWORD (for demo accounts)
php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"   # prints a value for JWT_SECRET
php artisan migrate --seed        # creates all tables + demo data
php artisan serve --host=127.0.0.1 --port=8000

# 3. Frontend (new terminal, repo root)
npm install
npm run dev                        # http://localhost:5173, proxies /api → 127.0.0.1:8000
```

Demo accounts (password = `DEMO_PASSWORD`): `admin@learnova.example`, `teacher1..3@learnova.example`,
`student1..12@learnova.example`, `parent1..3@learnova.example`.

The data can be viewed and edited in phpMyAdmin → database `school_management`.

---

## 3. Production deployment (Linux server, Nginx + PHP-FPM)

The React app and the API must be served from the **same domain** because the UI calls relative `/api/...` URLs and
only attaches the login token to same-origin requests.

### 3.1 Backend

```bash
cd /var/www/school/laravel-backend
composer install --no-dev --optimize-autoloader
cp .env.example .env
php artisan key:generate
```

Edit `.env`:

```
APP_ENV=production
APP_DEBUG=false
APP_URL=https://your-domain.com
DB_HOST=...  DB_DATABASE=school_management  DB_USERNAME=...  DB_PASSWORD=...
JWT_SECRET=<64 random hex chars>
DEMO_PASSWORD=            # leave empty in production
```

```bash
php artisan migrate --force          # tables only; do NOT run --seed in production
php artisan config:cache
php artisan route:cache
chown -R www-data:www-data storage bootstrap/cache
chmod -R 775 storage bootstrap/cache
```

Create the first administrator (self-registration is disabled):

```bash
php artisan tinker
>>> App\Models\User::create(['name'=>'Administrator','email'=>'admin@your-school.com','password'=>Hash::make('a-strong-password'),'role'=>'admin']);
```

### 3.2 Frontend

```bash
cd /var/www/school
npm ci
npm run build        # output in dist/
```

### 3.3 Nginx

```nginx
server {
    server_name your-domain.com;
    root /var/www/school/dist;
    index index.html;
    client_max_body_size 4m;           # event photo uploads (base64, ≤ 2 MB image)

    # Laravel API
    location /api/ {
        root /var/www/school/laravel-backend/public;
        try_files $uri /index.php?$query_string;
    }
    location = /index.php {
        root /var/www/school/laravel-backend/public;
        fastcgi_pass unix:/run/php/php8.2-fpm.sock;
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root/index.php;
    }

    # React single-page app
    location / {
        try_files $uri /index.html;
    }
}
```

Add HTTPS with `certbot --nginx -d your-domain.com`.

### 3.4 Shared hosting / cPanel (alternative)

1. Upload `laravel-backend/` outside `public_html`, run `composer install --no-dev` (or upload `vendor/`).
2. Copy the contents of `dist/` into `public_html/`.
3. Point `public_html/api` to Laravel: copy `laravel-backend/public/index.php` into `public_html/api/index.php`, fix the
   two `require` paths to the backend folder, and add an `.htaccess` that rewrites everything to `index.php`.
4. Add an `.htaccess` in `public_html/` that rewrites unknown paths to `index.html` (React routing).
5. Create the MySQL database in cPanel and import the schema with `php artisan migrate --force` (SSH),
   or export the tables from a local phpMyAdmin and import them.

### 3.5 Windows + XAMPP (single school PC)

Use the local setup above. To serve a built UI without Node: `npm run build`, then run
`php artisan serve --host=0.0.0.0 --port=8000` and serve `dist/` with Apache (`C:\xampp\htdocs`) using a reverse proxy
for `/api` (`mod_proxy`: `ProxyPass /api http://127.0.0.1:8000/api`).

---

## 4. Updating an existing deployment

```bash
git pull
cd laravel-backend && composer install --no-dev --optimize-autoloader
php artisan migrate --force && php artisan config:cache && php artisan route:cache
cd .. && npm ci && npm run build
```

Back up first: `mysqldump school_management > backup.sql` (or phpMyAdmin → Export).

---

## 5. Fixed issues to know about ⚠️

These came up during the MongoDB → MySQL conversion. Keep them in mind when changing the schema or models.

### 5.1 MariaDB reset event/exam dates on every edit

**Problem:** MariaDB (XAMPP) silently adds `DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` to the first
`NOT NULL TIMESTAMP` column of a table. `events.eventDate` and `exams.examDate` were `TIMESTAMP NOT NULL`, so any
update to an event or exam (e.g. changing the venue) overwrote its date with "now".

**Fix:** all business dates (`eventDate`, `examDate`, `dueDate`, `paymentDate`, `appealedAt`, `notificationsAfter`) are
`DATETIME`. Only `createdAt` / `updatedAt` use `TIMESTAMP`.

**Rule:** never add a new `->timestamp(...)` column for a business date in a migration; use `->dateTime(...)`.

### 5.2 React id comparisons failed with numeric MySQL ids

**Problem:** MongoDB ObjectIds reached the browser as strings, and the React code compares ids strictly, e.g.
`students.find(s => s._id === form.studentId)` where `form.studentId` is a `<select>` value (always a string). MySQL
auto-increment ids are integers, so these lookups silently failed (e.g. "Please select a student" when adding a fee).

**Fix:** `App\Models\BaseModel::stringIds()` converts `id`, `_id`, every `...Id` field, every `...Ids` array and
`createdBy` / `byUserId` to strings in all JSON responses. All models extend `BaseModel`.

**Rule:** any hand-built JSON containing ids must also send them as strings (wrap with `BaseModel::stringIds([...])`
or cast with `(string)`). On the PHP side, compare ids as integers (`(int) $request->input('studentId')`).

---

## 6. Other differences from the Express version

- `/api/teacher-payroll/*` works now (the React page called it, but Express never mounted that router).
- Deleting a student, teacher or exam also deletes its dependent rows (fees, attendance, results, timetable,
  salaries) through foreign keys; account links are set to NULL.
- Event photos are stored in `laravel-backend/storage/app/private/events` (Vercel Blob is not supported).
  Back up that folder together with the database.
- Login is limited to 10 attempts per account and 100 per IP every 15 minutes (Laravel cache, `CACHE_STORE=file`).

## 7. Troubleshooting

| Symptom | Check |
|---|---|
| `Service error.` on every request | `storage/logs/laravel.log`; `.env` DB values; `php artisan config:clear` |
| `JWT_SECRET must be at least 32 characters` | set `JWT_SECRET` in `.env`, then `php artisan config:cache` |
| 401 right after login | the server clock, and that `JWT_SECRET` is the same on every server |
| Event photo upload returns 503 | PHP `gd` extension with WEBP support (`php -r "var_dump(function_exists('imagewebp'));"`) |
| Pages show 0 records briefly | Fees page runs fee generation on load; `php artisan serve` handles one request at a time — use PHP-FPM in production |
