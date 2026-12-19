<?php

namespace Database\Seeders;

use App\Models\Attendance;
use App\Models\Event;
use App\Models\Exam;
use App\Models\Fee;
use App\Models\Result;
use App\Models\School;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\Teacher;
use App\Models\Timetable;
use App\Models\User;
use App\Support\ClassName;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

// Port of backend/seed.js. Run: php artisan db:seed  (password comes from DEMO_PASSWORD in .env)
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $plain = env('DEMO_PASSWORD');
        if (!trim((string) $plain)) throw new \RuntimeException('Set DEMO_PASSWORD in .env before seeding.');
        if (User::exists()) throw new \RuntimeException('Seed requires an empty database; existing accounts are never overwritten.');
        $password = Hash::make($plain);
        $account = fn ($name, $email, $role, $links = []) => User::create(['name' => $name, 'email' => $email, 'password' => $password, 'role' => $role] + $links);

        $account('Demo Administrator', 'admin@learnova.example', 'admin');
        School::create(['schoolName' => 'Learnova Academy', 'address' => 'Demo Campus, Lahore', 'email' => 'office@learnova.example']);
        $names = ['Ayesha Khan', 'Bilal Ahmed', 'Sara Ali', 'Hamza Malik', 'Noor Fatima', 'Usman Raza', 'Hira Shah', 'Zain Iqbal', 'Mariam Hassan', 'Ali Abbas', 'Amna Tariq', 'Omar Farooq'];
        $now = now(); $month = $now->format('F'); $year = $now->year; $date = $now->format('Y-m-d');

        for ($c = 0; $c < 3; $c++) {
            $className = (string) (6 + $c); $section = 'A'; $subject = ['Mathematics', 'Science', 'English'][$c];
            $teacher = Teacher::create(['name' => ['Sana Ahmed', 'Ahmed Raza', 'Maha Ali'][$c], 'email' => 'teacher' . ($c + 1) . '@learnova.example',
                'phone' => '03000000000', 'subject' => $subject, 'qualification' => 'Masters', 'monthlySalary' => 45000 + $c * 5000,
                'employmentType' => 'Full-time', 'joiningDate' => "$year-01-01"]);
            $account($teacher->name, $teacher->email, 'teacher', ['linkedTeacherId' => $teacher->id]);
            SchoolClass::create(['className' => $className, 'section' => $section, 'classTeacher' => $teacher->name, 'roomNumber' => (string) (101 + $c), 'capacity' => 30]);
            foreach (['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as $day) {
                Timetable::create(['className' => $className, 'section' => $section, 'day' => $day, 'subject' => $subject, 'teacherId' => $teacher->id,
                    'teacher' => $teacher->name, 'startTime' => '08:00', 'endTime' => '08:45', 'roomNumber' => (string) (101 + $c)]);
            }
            $exam = Exam::create(['examName' => 'Term Assessment', 'subject' => $subject, 'className' => $className, 'section' => $section,
                'examDate' => $now, 'totalMarks' => 100, 'teacherIds' => [$teacher->id]]);
            for ($j = 0; $j < 4; $j++) {
                $i = $c * 4 + $j;
                $student = Student::create(['name' => $names[$i], 'email' => 'student' . ($i + 1) . '@learnova.example', 'rollNumber' => 'LN-' . (1001 + $i),
                    'className' => "$className-$section", 'monthlyFee' => 6000 + $c * 500]);
                $account($student->name, $student->email, 'student', ['linkedStudentId' => $student->id]);
                if ($j === 0) $account("Guardian of {$student->name}", 'parent' . ($c + 1) . '@learnova.example', 'parent', ['linkedStudentIds' => [$student->id]]);
                $base = ['studentId' => $student->id, 'studentName' => $student->name, 'rollNumber' => $student->rollNumber, 'className' => $className, 'section' => $section];
                $total = $student->monthlyFee; $paid = $j === 0 ? 0 : ($j === 1 ? 3000 : $total);
                Fee::create($base + ['month' => $month, 'year' => $year, 'totalFee' => $total, 'paidAmount' => $paid, 'remainingAmount' => $total - $paid,
                    'status' => $paid == $total ? 'Paid' : ($paid ? 'Partial' : 'Pending'), 'dueDate' => $now->copy()->day(25)]);
                Attendance::create($base + ['date' => $date, 'status' => $j === 0 ? 'Absent' : ($j === 1 ? 'Late' : 'Present')]);
                $marks = 65 + $j * 10;
                Result::create($base + ['examId' => $exam->id, 'examName' => $exam->examName, 'subject' => $subject, 'totalMarks' => 100,
                    'obtainedMarks' => $marks, 'percentage' => $marks, 'grade' => ClassName::grade($marks)]);
            }
        }
        Event::create(['title' => 'Science Exhibition', 'description' => 'Explore student science projects and creative experiments.', 'category' => 'Academic',
            'eventDate' => now()->addDays(7), 'venue' => 'Main Hall', 'audience' => 'All', 'status' => 'Published', 'highlights' => [], 'photos' => [], 'pendingDeletes' => []]);
        $this->command?->info('Demo data created. Password for every demo account is DEMO_PASSWORD in .env.');
    }
}
