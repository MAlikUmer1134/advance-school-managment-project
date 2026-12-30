<?php

use App\Http\Controllers\Academic;
use App\Http\Controllers\Accounts;
use App\Http\Controllers\Finance;
use App\Http\Controllers\Gallery;
use App\Http\Controllers\Messages;
use App\Http\Controllers\Owner;
use App\Http\Controllers\Portal;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::get('health', fn () => ['status' => 'ok']);
Route::get('ready', function () {
    try {
        DB::select('select 1');

        return ['status' => 'ready'];
    } catch (Throwable) {
        return response()->json(['status' => 'unavailable'], 503);
    }
});
Route::post('auth/register', fn () => abort(403, 'Please contact your school administrator.'));
Route::post('auth/login', [Accounts::class, 'login']);
Route::get('events/public', [Gallery::class, 'published']);
Route::get('events/{id}/photos/{filename}', [Gallery::class, 'photo']);
Route::middleware(['auth:sanctum', 'access'])->group(function () {
    Route::get('profile/me', [Accounts::class, 'profile']);
    Route::put('profile/me', [Accounts::class, 'profile']);
    Route::put('profile/change-password', [Accounts::class, 'password']);
    foreach (['student', 'parent', 'teacher'] as $role) {
        Route::get("$role-portal/me", [Portal::class, $role])->middleware('access:'.$role);
    }
    Route::prefix('teacher-portal')->middleware('access:teacher')->group(function () {
        Route::get('attendance/records', [Portal::class, 'records']);
        Route::get('attendance', [Portal::class, 'records']);
        Route::post('attendance', [Portal::class, 'mark']);
        Route::post('quizzes', [Portal::class, 'quiz']);
        Route::post('results', [Portal::class, 'marks']);
        Route::post('resources', [Portal::class, 'resource']);
        Route::delete('resources/{id}', [Portal::class, 'remove']);
    });
    Route::controller(Messages::class)->group(function () {
        Route::post('notifications/notice', 'notice')->middleware('access:admin');
        Route::get('notifications', 'list');
        Route::get('notifications/unread-counts', 'counts');
        Route::patch('notifications/{id}/read', 'read');
        Route::patch('notifications/read-all', 'allRead');
        Route::get('applications/options', 'options');
        Route::post('applications', 'submit');
        Route::get('applications/mine', 'mine');
        Route::get('applications/inbox', 'inbox');
        Route::get('applications/pending-count', 'pending');
        Route::patch('applications/{id}/respond', 'respond');
        Route::post('applications/{id}/appeal', 'appeal');
        Route::get('applications/notifications', 'list');
        Route::patch('applications/notifications/{id}/read', 'read');
        Route::patch('applications/{id}/update', 'edit');
    });
    Route::middleware('access:admin')->group(function () {
        Route::controller(Accounts::class)->group(function () {
            Route::get('users', 'index');
            Route::post('users', 'create');
            Route::delete('users/{id}/linked-students/{studentId}', 'link');
            foreach (['link-student', 'link-teacher', 'status'] as $path) {
                Route::patch("users/{id}/$path", 'link');
            }
        });
        Route::controller(Academic::class)->group(function () {
            Route::get('school', 'school');
            Route::put('school', 'school');
            Route::post('school', 'school');
            Route::post('students/bulk', 'bulk');
            Route::get('attendance/filter', 'index');
            Route::get('exams/{id}', 'exam');
            Route::get('results/student/{id}', 'index');
            Route::get('fees/student/{id}', 'index');
            foreach (['students', 'teachers', 'classes', 'attendance', 'exams', 'timetable', 'fees', 'results'] as $path) {
                Route::get($path, 'index');
                Route::post($path, 'save');
                Route::put("$path/{id}", 'save');
                Route::delete("$path/{id}", 'remove');
            }
        });
        Route::controller(Finance::class)->group(function () {
            Route::get('reports', 'report');
            Route::post('fees/generate-month', 'generate');
            Route::post('fees/send-reminders', 'reminders');
            Route::prefix('teacher-payroll')->group(function () {
                Route::post('expenses', 'expense');
                Route::put('expenses/{id}', 'expense');
                Route::delete('expenses/{id}', 'expense');
                Route::get('attendance', 'attendance');
                Route::post('attendance', 'attendance');
                Route::delete('attendance/{id}', 'remove');
                Route::get('salaries', 'salaries');
                Route::post('salaries/generate', 'calculate');
                Route::put('salaries/{id}', 'adjust');
                Route::post('salaries/{id}/payment', 'payment');
                Route::post('salaries/{id}/advance', 'payment');
                Route::get('reports/monthly', 'salaries');
                Route::get('payables', 'payables');
                Route::post('payables', 'payables');
                Route::post('payables/{id}/payment', 'payment');
                Route::delete('payables/{id}', 'remove');
            });
        });
        Route::controller(Gallery::class)->group(function () {
            Route::get('events', 'index');
            Route::post('events', 'save');
            Route::put('events/{id}', 'save');
            Route::post('events/{id}/cleanup', 'cleanup');
            Route::delete('events/{id}/photos/{filename}', 'remove');
            Route::delete('events/{id}', 'remove');
        });
    });
});

Route::get('site', fn () => abort(404))->name('site');
Route::prefix('owner')->name('owner.')->controller(Owner::class)->group(function () {
    Route::post('login', 'login')->name('login');
    Route::post('account', 'account')->name('account');
    Route::post('logout-all', 'logoutAll')->name('logout-all');
    Route::post('logout', 'logout')->name('logout');
    Route::get('/', 'index')->name('index');
    Route::get('{slug}/backup', 'backup')->name('backup');
    Route::post('create', 'create')->name('create');
    Route::post('{slug}/{action}', 'change')->whereIn('action', ['edit', 'reset', 'block', 'pay', 'open'])->name('change');
});
