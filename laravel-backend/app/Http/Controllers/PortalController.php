<?php

namespace App\Http\Controllers;

use App\Models\Attendance;
use App\Models\Event;
use App\Models\Exam;
use App\Models\Fee;
use App\Models\LearningResource;
use App\Models\Result;
use App\Models\Student;
use App\Models\Timetable;
use Illuminate\Http\Request;

/** Student and parent dashboards (/api/student-portal/me, /api/parent-portal/me). */
class PortalController extends Controller
{
    private const STUDENT_FIELDS = ['id', 'name', 'email', 'rollNumber', 'className', 'phone', 'address'];

    private function dashboard(Student $student, string $audience): array
    {
        $parts = array_map('trim', explode('-', (string) $student->className));
        $cls = count($parts) > 1 ? implode('-', array_slice($parts, 0, -1)) : $student->className;
        $section = count($parts) > 1 ? end($parts) : '';
        $attendance = Attendance::where('studentId', $student->id)->orderByDesc('date')->limit(100)->get();
        $fees = Fee::where('studentId', $student->id)->orderByDesc('year')->orderByDesc('createdAt')->get();
        $results = Result::where('studentId', $student->id)->orderByDesc('createdAt')->get();
        $timetable = $section !== '' ? Timetable::where('className', $cls)->where('section', $section)->orderBy('day')->orderBy('startTime')
            ->get(['id', 'className', 'section', 'subject', 'teacher', 'day', 'startTime', 'endTime', 'roomNumber']) : [];
        $events = Event::where('status', 'Published')->whereIn('audience', ['All', $audience])
            ->where(fn ($q) => $q->where('className', 'All Classes')->orWhere('className', $cls))->orderBy('eventDate')->limit(12)->get();
        $exams = Exam::where('className', $cls)->where('section', $section)->orderBy('examDate')->get();
        $resources = LearningResource::where('className', $cls)->where('section', $section)->where('isPublished', true)->orderByDesc('createdAt')->get();
        $present = $attendance->where('status', 'Present')->count();
        $late = $attendance->where('status', 'Late')->count();
        $absent = $attendance->where('status', 'Absent')->count();
        $total = $fees->sum('totalFee'); $paid = $fees->sum('paidAmount');
        return [
            'student' => $student,
            'summary' => ['attendanceRate' => $attendance->count() ? (int) round(($present + $late) / $attendance->count() * 100) : 0,
                'present' => $present, 'absent' => $absent, 'late' => $late, 'attendanceCount' => $attendance->count(),
                'totalFees' => $total, 'paidFees' => $paid, 'remainingFees' => max(0, $total - $paid), 'resultCount' => $results->count()],
            'attendance' => $attendance, 'fees' => $fees, 'results' => $results, 'exams' => $exams,
            'resources' => $resources, 'timetable' => $timetable, 'events' => $events,
        ];
    }

    public function student(Request $request)
    {
        $u = $request->user();
        if ($u->role !== 'student') return response()->json(['message' => 'Student account required.'], 403);
        if (!$u->linkedStudentId) return response()->json(['message' => 'Your login account is not linked to a Student Management record. Please ask the administrator to link your account.'], 409);
        $student = Student::select(self::STUDENT_FIELDS)->find($u->linkedStudentId);
        if (!$student) return response()->json(['message' => 'Linked student record was not found. Please contact the administrator.'], 404);
        return response()->json($this->dashboard($student, 'Students'));
    }

    public function parent(Request $request)
    {
        $u = $request->user();
        if ($u->role !== 'parent') return response()->json(['message' => 'Parent account required.'], 403);
        $ids = $u->allStudentIds();
        if (!$ids) return response()->json(['message' => 'Your parent account is not linked to any student. Please ask the school administrator to link your children.'], 409);
        $children = Student::select(self::STUDENT_FIELDS)->whereIn('id', $ids)->orderBy('name')->get();
        if ($children->isEmpty()) return response()->json(['message' => 'No linked student records were found. Please contact the school administrator.'], 404);
        $requested = $request->query('studentId') ? (int) $request->query('studentId') : $children[0]->id;
        if (!in_array($requested, $ids, true)) return response()->json(['message' => 'You are not authorized to view this student.'], 403);
        $student = $children->firstWhere('id', $requested);
        if (!$student) return response()->json(['message' => 'The selected child record was not found.'], 404);
        return response()->json(['children' => $children] + $this->dashboard($student, 'Parents'));
    }
}
