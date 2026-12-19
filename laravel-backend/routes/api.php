<?php

use App\Http\Controllers as C;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

// Same URL contract as the original Express backend (all under /api).

Route::get('/health', fn () => response()->json(['status' => 'ok']));
Route::get('/ready', function () {
    try { DB::select('select 1'); return response()->json(['status' => 'ready']); }
    catch (\Throwable) { return response()->json(['status' => 'unavailable'], 503); }
});

Route::post('/auth/register', [C\AuthController::class, 'register']);
Route::post('/auth/login', [C\AuthController::class, 'login']);

// Public events and authorised photo delivery (auth decided per event inside the controller).
Route::get('/events/public', [C\EventController::class, 'publicIndex']);
Route::get('/events/{id}/photos/{filename}', [C\EventController::class, 'photo']);

// ---------- Any signed-in account ----------
Route::middleware('jwt')->group(function () {
    Route::get('/profile/me', [C\ProfileController::class, 'show']);
    Route::put('/profile/me', [C\ProfileController::class, 'update']);
    Route::put('/profile/change-password', [C\ProfileController::class, 'changePassword']);

    Route::get('/student-portal/me', [C\PortalController::class, 'student']);
    Route::get('/parent-portal/me', [C\PortalController::class, 'parent']);

    Route::prefix('applications')->controller(C\ApplicationController::class)->group(function () {
        Route::get('/options', 'options');
        Route::post('/', 'store');
        Route::get('/mine', 'mine');
        Route::get('/inbox', 'inbox');
        Route::get('/pending-count', 'pendingCount');
        Route::get('/notifications', 'notifications');
        Route::patch('/notifications/{id}/read', 'readNotification');
        Route::patch('/{id}/respond', 'respond');
        Route::post('/{id}/appeal', 'appeal');
        Route::patch('/{id}/update', 'resubmit');
    });

    Route::prefix('notifications')->controller(C\NotificationController::class)->group(function () {
        Route::post('/notice', 'notice');
        Route::get('/', 'index');
        Route::get('/unread-counts', 'unreadCounts');
        Route::patch('/read-all', 'readAll');
        Route::patch('/{id}/read', 'read');
    });
});

// ---------- Teacher portal ----------
Route::middleware('jwt:teacher')->prefix('teacher-portal')->controller(C\TeacherPortalController::class)->group(function () {
    Route::get('/me', 'me');
    Route::get('/attendance/records', 'attendanceRecords');
    Route::get('/attendance', 'attendance');
    Route::post('/attendance', 'saveAttendance');
    Route::post('/quizzes', 'quiz');
    Route::post('/results', 'result');
    Route::post('/resources', 'storeResource');
    Route::delete('/resources/{id}', 'destroyResource');
});

// ---------- Administrator only ----------
Route::middleware('jwt:admin')->group(function () {
    Route::get('/reports', [C\ReportController::class, 'index']);

    Route::prefix('users')->controller(C\UserController::class)->group(function () {
        Route::get('/', 'index');
        Route::post('/', 'store');
        Route::delete('/{id}/linked-students/{studentId}', 'unlinkStudent');
        Route::patch('/{id}/link-student', 'linkStudent');
        Route::patch('/{id}/link-teacher', 'linkTeacher');
        Route::patch('/{id}/status', 'status');
    });

    Route::prefix('students')->controller(C\StudentController::class)->group(function () {
        Route::post('/', 'store');
        Route::post('/bulk', 'bulk');
        Route::get('/', 'index');
        Route::put('/{id}', 'update');
        Route::delete('/{id}', 'destroy');
    });

    Route::prefix('teachers')->controller(C\TeacherController::class)->group(function () {
        Route::post('/', 'store');
        Route::get('/', 'index');
        Route::put('/{id}', 'update');
        Route::delete('/{id}', 'destroy');
    });

    Route::prefix('classes')->controller(C\ClassController::class)->group(function () {
        Route::post('/', 'store');
        Route::get('/', 'index');
        Route::put('/{id}', 'update');
        Route::delete('/{id}', 'destroy');
    });

    Route::prefix('attendance')->controller(C\AttendanceController::class)->group(function () {
        Route::post('/', 'store');
        Route::get('/', 'index');
        Route::get('/filter', 'filter');
        Route::put('/{id}', 'update');
        Route::delete('/{id}', 'destroy');
    });

    Route::prefix('fees')->controller(C\FeeController::class)->group(function () {
        Route::post('/generate-month', 'generateMonth');
        Route::post('/send-reminders', 'sendReminders');
        Route::post('/', 'store');
        Route::get('/', 'index');
        Route::get('/student/{studentId}', 'byStudent');
        Route::put('/{id}', 'update');
        Route::delete('/{id}', 'destroy');
    });

    Route::prefix('exams')->controller(C\ExamController::class)->group(function () {
        Route::post('/', 'store');
        Route::get('/', 'index');
        Route::get('/{id}', 'show');
        Route::put('/{id}', 'update');
        Route::delete('/{id}', 'destroy');
    });

    Route::prefix('results')->controller(C\ResultController::class)->group(function () {
        Route::post('/', 'store');
        Route::get('/', 'index');
        Route::get('/student/{studentId}', 'byStudent');
        Route::put('/{id}', 'update');
        Route::delete('/{id}', 'destroy');
    });

    Route::get('/school', [C\SchoolController::class, 'show']);
    Route::post('/school', [C\SchoolController::class, 'store']);
    Route::put('/school', [C\SchoolController::class, 'update']);

    Route::prefix('timetable')->controller(C\TimetableController::class)->group(function () {
        Route::get('/', 'index');
        Route::post('/', 'save');
        Route::put('/{id}', 'save');
        Route::delete('/{id}', 'destroy');
    });

    Route::prefix('events')->controller(C\EventController::class)->group(function () {
        Route::get('/', 'index');
        Route::post('/', 'store');
        Route::put('/{id}', 'update');
        Route::post('/{id}/cleanup', 'retryCleanup');
        Route::delete('/{id}/photos/{filename}', 'destroyPhoto');
        Route::delete('/{id}', 'destroy');
    });

    // The React Teacher Payroll page calls these; they were never mounted in the Express app.
    Route::prefix('teacher-payroll')->controller(C\TeacherPayrollController::class)->group(function () {
        Route::get('/attendance', 'attendance');
        Route::post('/attendance', 'saveAttendance');
        Route::delete('/attendance/{id}', 'destroyAttendance');
        Route::get('/salaries', 'salaries');
        Route::post('/salaries/generate', 'generate');
        Route::put('/salaries/{id}', 'updateSalary');
        Route::post('/salaries/{id}/payment', 'payment');
        Route::post('/salaries/{id}/advance', 'advance');
        Route::get('/reports/monthly', 'monthly');
        Route::get('/payables', 'payables');
        Route::post('/payables', 'storePayable');
        Route::post('/payables/{id}/payment', 'payablePayment');
        Route::delete('/payables/{id}', 'destroyPayable');
    });
});

Route::fallback(fn () => response()->json(['message' => 'Unknown API route.'], 404));
