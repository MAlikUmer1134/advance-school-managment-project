<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Converted from the MongoDB (Mongoose) collections of the original Express backend.
// Column names stay camelCase so the React UI receives the same JSON field names.
return new class extends Migration
{
    private function stamps(Blueprint $t): void
    {
        $t->timestamp('createdAt')->nullable()->useCurrent();
        $t->timestamp('updatedAt')->nullable()->useCurrent()->useCurrentOnUpdate();
    }

    public function up(): void
    {
        Schema::create('schools', function (Blueprint $t) {
            $t->id();
            $t->string('schoolName');
            $t->string('address')->default('');
            $t->string('phone')->default('');
            $t->string('email')->default('');
            $this->stamps($t);
        });

        Schema::create('students', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->string('email')->unique();
            $t->string('rollNumber')->unique();
            $t->string('className')->index(); // e.g. "6-A"
            $t->decimal('monthlyFee', 12, 2)->default(0);
            $t->string('phone')->nullable();
            $t->string('address')->nullable();
            $this->stamps($t);
        });

        Schema::create('teachers', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->string('email')->unique();
            $t->string('phone');
            $t->string('subject');
            $t->string('qualification');
            $t->decimal('monthlySalary', 12, 2)->default(0);
            $t->enum('employmentType', ['Full-time', 'Part-time', 'Contract', 'Visiting', 'Unspecified'])->default('Unspecified');
            $t->date('joiningDate')->nullable();
            $t->text('salaryNotes')->nullable();
            $t->string('address')->nullable();
            $this->stamps($t);
        });

        Schema::create('users', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->string('email')->unique();
            $t->string('password');
            $t->enum('role', ['admin', 'teacher', 'student', 'parent'])->default('student')->index();
            $t->timestamp('notificationsAfter')->nullable();
            $t->unsignedInteger('sessionVersion')->default(0);
            $t->boolean('isActive')->default(true);
            $t->foreignId('linkedStudentId')->nullable()->constrained('students')->nullOnDelete();
            $t->json('linkedStudentIds')->nullable(); // parent accounts: array of student ids
            $t->foreignId('linkedTeacherId')->nullable()->constrained('teachers')->nullOnDelete();
            $this->stamps($t);
        });

        Schema::create('classes', function (Blueprint $t) {
            $t->id();
            $t->string('className');
            $t->string('section');
            $t->string('classTeacher')->default('');
            $t->string('roomNumber')->default('');
            $t->unsignedInteger('capacity')->default(40);
            $this->stamps($t);
            $t->unique(['className', 'section']);
        });

        Schema::create('attendances', function (Blueprint $t) {
            $t->id();
            $t->foreignId('studentId')->constrained('students')->cascadeOnDelete();
            $t->string('studentName');
            $t->string('rollNumber');
            $t->string('className');
            $t->string('section');
            $t->string('date', 10); // YYYY-MM-DD
            $t->enum('status', ['Present', 'Absent', 'Late']);
            $this->stamps($t);
            $t->unique(['studentId', 'date']);
            $t->index(['className', 'section', 'date']);
        });

        Schema::create('fees', function (Blueprint $t) {
            $t->id();
            $t->foreignId('studentId')->constrained('students')->cascadeOnDelete();
            $t->string('studentName');
            $t->string('rollNumber');
            $t->string('className');
            $t->string('section');
            $t->string('month');
            $t->unsignedSmallInteger('year');
            $t->decimal('totalFee', 12, 2);
            $t->decimal('paidAmount', 12, 2)->default(0);
            $t->decimal('remainingAmount', 12, 2);
            $t->enum('status', ['Paid', 'Pending', 'Partial'])->default('Pending');
            $t->timestamp('paymentDate')->nullable();
            $t->timestamp('dueDate')->nullable();
            $t->enum('paymentMethod', ['Cash', 'Bank Transfer', 'Online', 'Other'])->default('Cash');
            $this->stamps($t);
            $t->unique(['studentId', 'month', 'year']);
        });

        Schema::create('timetables', function (Blueprint $t) {
            $t->id();
            $t->string('className');
            $t->string('section');
            $t->enum('day', ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
            $t->string('subject');
            $t->foreignId('teacherId')->constrained('teachers')->cascadeOnDelete();
            $t->string('teacher');
            $t->string('startTime', 5);
            $t->string('endTime', 5);
            $t->string('roomNumber')->default('');
            $this->stamps($t);
            $t->index(['className', 'section', 'day', 'startTime']);
        });

        Schema::create('exams', function (Blueprint $t) {
            $t->id();
            $t->string('examName');
            $t->string('subject');
            $t->string('className');
            $t->string('section');
            $t->timestamp('examDate');
            $t->json('teacherIds')->nullable();
            $t->enum('examType', ['Exam', 'Quiz'])->default('Exam');
            $t->string('quizTime')->default('');
            $t->text('description')->nullable();
            $t->foreignId('createdByTeacherId')->nullable()->constrained('teachers')->nullOnDelete();
            $t->decimal('totalMarks', 8, 2);
            $this->stamps($t);
            $t->index(['className', 'section', 'subject']);
        });

        Schema::create('results', function (Blueprint $t) {
            $t->id();
            $t->foreignId('studentId')->constrained('students')->cascadeOnDelete();
            $t->foreignId('examId')->constrained('exams')->cascadeOnDelete();
            $t->string('studentName');
            $t->string('rollNumber');
            $t->string('examName');
            $t->string('subject');
            $t->string('className');
            $t->string('section');
            $t->decimal('totalMarks', 8, 2);
            $t->decimal('obtainedMarks', 8, 2);
            $t->decimal('percentage', 6, 2);
            $t->string('grade', 3);
            $t->text('remarks')->nullable();
            $this->stamps($t);
            $t->unique(['studentId', 'examId']);
        });

        Schema::create('events', function (Blueprint $t) {
            $t->id();
            $t->string('title', 120);
            $t->text('description');
            $t->enum('category', ['Academic', 'Sports', 'Cultural', 'Celebration', 'Meeting', 'Trip', 'Other'])->default('Other');
            $t->timestamp('eventDate');
            $t->string('startTime')->nullable();
            $t->string('endTime')->nullable();
            $t->string('venue');
            $t->enum('audience', ['All', 'Students', 'Parents', 'Teachers'])->default('All');
            $t->string('className')->default('All Classes');
            $t->json('highlights')->nullable();
            $t->json('photos')->nullable();          // [{filename, storage}]
            $t->json('pendingDeletes')->nullable();  // cleanup outbox
            $t->boolean('deletionPending')->default(false);
            $t->enum('status', ['Draft', 'Published'])->default('Draft');
            $t->foreignId('createdBy')->nullable()->constrained('users')->nullOnDelete();
            $this->stamps($t);
        });

        Schema::create('learning_resources', function (Blueprint $t) {
            $t->id();
            $t->string('title', 140);
            $t->enum('type', ['Quiz', 'Presentation', 'Assignment', 'Study Material', 'Video']);
            $t->text('description')->nullable();
            $t->string('className');
            $t->string('section');
            $t->string('subject');
            $t->string('resourceUrl', 2048);
            $t->foreignId('teacherId')->constrained('teachers')->cascadeOnDelete();
            $t->string('teacherName');
            $t->boolean('isPublished')->default(true);
            $this->stamps($t);
            $t->index(['className', 'section', 'isPublished']);
        });

        Schema::create('applications', function (Blueprint $t) {
            $t->id();
            $t->string('applicationNumber')->unique();
            $t->foreignId('applicantUserId')->constrained('users')->cascadeOnDelete();
            $t->string('applicantName');
            $t->enum('applicantRole', ['student', 'parent', 'teacher']);
            $t->foreignId('studentId')->nullable()->constrained('students')->nullOnDelete();
            $t->string('studentName')->default('');
            $t->enum('category', ['Leave', 'Fee Concession', 'Complaint', 'Request', 'Other'])->default('Other');
            $t->string('subject');
            $t->text('message');
            $t->string('attachmentUrl', 2048)->default('');
            $t->enum('receiverRole', ['teacher', 'admin'])->index();
            $t->foreignId('receiverTeacherId')->nullable()->constrained('teachers')->nullOnDelete();
            $t->string('receiverName')->default('');
            $t->enum('status', ['Pending', 'Under Review', 'Approved', 'Rejected', 'Changes Requested', 'Forwarded'])->default('Pending')->index();
            $t->text('response')->nullable();
            $t->json('history')->nullable();
            $t->timestamp('appealedAt')->nullable();
            $this->stamps($t);
        });

        Schema::create('notifications', function (Blueprint $t) {
            $t->id();
            $t->foreignId('userId')->constrained('users')->cascadeOnDelete();
            $t->string('title');
            $t->text('message');
            $t->string('section')->default('general')->index();
            $t->string('relatedType')->default('');
            $t->unsignedBigInteger('relatedId')->nullable();
            $t->string('actionUrl')->default('');
            $t->foreignId('applicationId')->nullable()->constrained('applications')->nullOnDelete();
            $t->boolean('isRead')->default(false);
            $this->stamps($t);
            $t->index(['userId', 'isRead', 'createdAt']);
        });

        Schema::create('teacher_attendances', function (Blueprint $t) {
            $t->id();
            $t->foreignId('teacherId')->constrained('teachers')->cascadeOnDelete();
            $t->string('teacherName')->nullable();
            $t->string('date', 10);
            $t->enum('status', ['Present', 'Absent', 'Leave', 'Unpaid Leave']);
            $t->string('note')->nullable();
            $this->stamps($t);
            $t->unique(['teacherId', 'date']);
        });

        Schema::create('teacher_salaries', function (Blueprint $t) {
            $t->id();
            $t->foreignId('teacherId')->constrained('teachers')->cascadeOnDelete();
            $t->string('teacherName');
            $t->string('email')->nullable();
            $t->string('month', 7); // YYYY-MM
            foreach (['basicSalary', 'bonus', 'deductions', 'unpaidDeduction', 'advanceRecovery', 'advanceGiven', 'grossSalary', 'netSalary', 'paidAmount'] as $c) {
                $t->decimal($c, 12, 2)->default(0);
            }
            $t->unsignedInteger('unpaidDays')->default(0);
            $t->enum('status', ['Pending', 'Partial', 'Paid'])->default('Pending');
            $t->text('notes')->nullable();
            $t->json('payments')->nullable();
            $this->stamps($t);
            $t->unique(['teacherId', 'month']);
        });

        Schema::create('teacher_payables', function (Blueprint $t) {
            $t->id();
            $t->foreignId('teacherId')->constrained('teachers')->cascadeOnDelete();
            $t->string('teacherName')->nullable();
            $t->string('title');
            $t->decimal('amount', 12, 2);
            $t->decimal('paidAmount', 12, 2)->default(0);
            $t->string('dueDate')->nullable();
            $t->text('notes')->nullable();
            $t->enum('status', ['Pending', 'Partial', 'Paid'])->default('Pending');
            $this->stamps($t);
        });
    }

    public function down(): void
    {
        foreach (['teacher_payables', 'teacher_salaries', 'teacher_attendances', 'notifications', 'applications',
            'learning_resources', 'events', 'results', 'exams', 'timetables', 'fees', 'attendances', 'classes',
            'users', 'teachers', 'students', 'schools'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
