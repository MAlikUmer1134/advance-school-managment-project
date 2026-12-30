# Learnova school management system

React 19 and Vite frontend with a Laravel 13 API and MySQL database. Includes school accounts, classes, attendance, quizzes, results, fee reports, payroll, applications and multi-school administration.

## Local development for one school

Use PHP 8.3 or newer with PDO MySQL, Composer, MySQL and a recent Node.js LTS release.

1. Create a new empty MySQL database. In backend, copy .env.example to .env and set the database name, port and credentials. Leave PLATFORM_DOMAIN blank.
2. Set ADMIN_EMAIL and a unique ADMIN_PASSWORD (12–72 bytes) for initial setup.
3. In backend run these commands in order.

    composer install  
    php artisan key:generate  
    php artisan migrate --seed  
    php artisan serve

4. Remove the initial admin password from .env after seeding. In another terminal open frontend, run npm ci and then npm run dev.
5. Visit http://localhost:5173 and log in. Vite forwards API requests to http://127.0.0.1:8000.

This source branch excludes live databases, private uploads, credentials and compiled distributions.
