<?php

namespace App\Http\Controllers;

use App\Models\Attendance;
use App\Models\Event;
use App\Models\Exam;
use App\Models\LearningResource;
use App\Models\Result;
use App\Models\Student;
use App\Models\Teacher;
use App\Models\Timetable;
use App\Models\User;
use App\Support\ClassName;
use App\Support\Notify;
use Illuminate\Http\Request;

class TeacherPortalController extends Controller
{
    private function context(User $user): array
    {
        $teacher = $user->linkedTeacherId ? Teacher::select(['id', 'name', 'subject', 'phone', 'qualification', 'address'])->find($user->linkedTeacherId) : null;
        if (!$teacher) return ['teacher' => null, 'timetable' => collect(), 'classes' => collect(), 'students' => collect()];
        $timetable = Timetable::where('teacherId', $teacher->id)->orderBy('day')->orderBy('startTime')->get();
        $classes = $timetable->map(fn ($e) => ['className' => $e->className, 'section' => $e->section])
            ->unique(fn ($c) => $c['className'] . '|||' . $c['section'])->values();
        $keys = $classes->map(fn ($c) => $c['className'] . '-' . $c['section'])->all();
        $students = $keys ? Student::select(['id', 'name', 'rollNumber', 'className'])->whereIn('className', $keys)->orderBy('name')->get() : collect();
        return compact('teacher', 'timetable', 'classes', 'students');
    }

    /** WHERE (a AND b) OR (c AND d) ... over a list of column => value maps. */
    private static function anyOf($query, array $conditions)
    {
        return $query->where(function ($q) use ($conditions) {
            foreach ($conditions as $c) $q->orWhere(fn ($w) => $w->where($c));
        });
    }

    private function classStudents($students, $className, $section)
    {
        return $students->filter(function ($s) use ($className, $section) {
            $p = ClassName::split($s->className);
            return $p['className'] === $className && $p['section'] === $section;
        })->values();
    }

    private function teaches($timetable, $className, $section, $subject = null): bool
    {
        return $timetable->contains(fn ($i) => $i->className === $className && $i->section === $section
            && ($subject === null || strtolower($i->subject) === strtolower((string) $subject)));
    }

    private function assignments($timetable): array
    {
        return $timetable->map(fn ($p) => $p->only(['className', 'section', 'subject']))->unique()->values()->all();
    }

    public function me(Request $request)
    {
        $ctx = $this->context($request->user());
        if (!$ctx['teacher']) return response()->json(['message' => 'No linked teacher profile. Please contact the administrator.'], 404);
        $assignments = $this->assignments($ctx['timetable']);
        $classes = $ctx['classes']->all();
        $studentIds = $ctx['students']->pluck('id')->all();
        $today = now()->format('Y-m-d');
        $exams = $assignments ? self::anyOf(Exam::query(), $assignments)->orderByDesc('examDate')->get() : [];
        $resources = $assignments ? self::anyOf(LearningResource::where('teacherId', $ctx['teacher']->id), $assignments)->orderByDesc('createdAt')->get() : [];
        $attendance = $studentIds ? self::anyOf(Attendance::whereIn('studentId', $studentIds), $classes)->orderByDesc('date')->limit(12)->get() : [];
        $results = $studentIds ? self::anyOf(Result::whereIn('studentId', $studentIds), $assignments)->orderByDesc('createdAt')->get() : [];
        $events = Event::where('status', 'Published')->whereIn('audience', ['All', 'Teachers'])
            ->whereIn('className', ['All Classes', ...$ctx['classes']->pluck('className')])->orderBy('eventDate')->limit(12)->get();
        $todayAttendance = $studentIds ? self::anyOf(Attendance::whereIn('studentId', $studentIds)->where('date', $today), $classes)->count() : 0;
        return response()->json([
            'teacher' => $ctx['teacher'], 'timetable' => $ctx['timetable'], 'classes' => $ctx['classes'], 'students' => $ctx['students'],
            'exams' => $exams, 'resources' => $resources, 'attendance' => $attendance, 'results' => $results, 'events' => $events,
            'stats' => [
                'assignedClasses' => $ctx['classes']->count(),
                'totalStudents' => $ctx['students']->count(),
                'todayClasses' => $ctx['timetable']->where('day', now()->format('l'))->count(),
                'todayAttendance' => $todayAttendance,
            ],
        ]);
    }

    public function attendanceRecords(Request $request)
    {
        $ctx = $this->context($request->user());
        if (!$ctx['teacher']) return response()->json(['message' => 'Teacher profile not found.'], 404);
        $ids = $ctx['students']->pluck('id')->all();
        return response()->json($ids
            ? self::anyOf(Attendance::whereIn('studentId', $ids), $ctx['classes']->all())->orderByDesc('date')->orderByDesc('createdAt')->limit(500)->get()
            : []);
    }

    public function attendance(Request $request)
    {
        [$cls, $sec, $date] = [$request->query('className'), $request->query('section'), $request->query('date')];
        $ctx = $this->context($request->user());
        if (!$ctx['teacher']) return response()->json(['message' => 'Teacher profile not found.'], 404);
        if (!$this->teaches($ctx['timetable'], $cls, $sec)) return response()->json(['message' => 'You are not assigned to this class.'], 403);
        $ids = $this->classStudents($ctx['students'], $cls, $sec)->pluck('id');
        return response()->json(Attendance::whereIn('studentId', $ids)->where(['className' => $cls, 'section' => $sec, 'date' => $date])->get());
    }

    public function saveAttendance(Request $request)
    {
        [$cls, $sec, $date, $records] = [$request->input('className'), $request->input('section'), $request->input('date'), $request->input('records')];
        if (!$cls || !$sec || !preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $date) || !is_array($records) || !$records) {
            return response()->json(['message' => 'Select a class, date and attendance records.'], 400);
        }
        $ctx = $this->context($request->user());
        if (!$ctx['teacher']) return response()->json(['message' => 'Teacher profile not found.'], 404);
        if (!$this->teaches($ctx['timetable'], $cls, $sec)) return response()->json(['message' => 'You are not assigned to this class.'], 403);
        $allowed = $this->classStudents($ctx['students'], $cls, $sec)->keyBy('id');
        foreach ($records as $r) {
            if (!is_array($r) || !isset($allowed[(int) ($r['studentId'] ?? 0)])) return response()->json(['message' => 'All students must belong to the assigned section.'], 403);
        }
        foreach ($records as $r) {
            if (!in_array($r['status'] ?? null, ['Present', 'Absent', 'Late'], true)) return response()->json(['message' => 'Invalid attendance status.'], 400);
        }
        foreach ($records as $r) {
            $s = $allowed[(int) $r['studentId']];
            $prevStatus = Attendance::where(['studentId' => $s->id, 'date' => $date])->value('status');
            $saved = Attendance::updateOrCreate(['studentId' => $s->id, 'date' => $date],
                ['studentName' => $s->name, 'rollNumber' => $s->rollNumber, 'className' => $cls, 'section' => $sec, 'status' => $r['status']]);
            if (in_array($r['status'], ['Absent', 'Late'], true) && $prevStatus !== $r['status']) {
                Notify::users(Notify::idsForStudents([$s->id]), [
                    'title' => $r['status'] === 'Absent' ? 'Student marked absent' : 'Student marked late',
                    'message' => "{$s->name} was marked " . strtolower($r['status']) . " on $date.",
                    'section' => 'attendance', 'relatedType' => 'attendance', 'relatedId' => $saved->id, 'actionUrl' => '/attendance',
                ]);
            }
        }
        return response()->json(['message' => 'Attendance saved successfully.']);
    }

    public function quiz(Request $request)
    {
        $d = $request->only(['examName', 'className', 'section', 'subject', 'examDate', 'quizTime', 'totalMarks', 'description']);
        $marks = $d['totalMarks'] ?? null;
        if (!trim((string) ($d['examName'] ?? '')) || empty($d['className']) || empty($d['section']) || empty($d['subject'])
            || empty($d['examDate']) || !is_numeric($marks) || $marks <= 0) {
            return response()->json(['message' => 'Quiz title, assigned class, subject, date and valid total marks are required.'], 400);
        }
        try {
            $date = \Carbon\Carbon::createFromFormat('!Y-m-d', $d['examDate']);
        } catch (\Throwable) {
            return response()->json(['message' => 'Please select a valid quiz date.'], 400);
        }
        $ctx = $this->context($request->user());
        if (!$ctx['teacher']) return response()->json(['message' => 'Teacher profile not found.'], 404);
        if (!$this->teaches($ctx['timetable'], $d['className'], $d['section'], $d['subject'])) {
            return response()->json(['message' => 'You can schedule quizzes only for your assigned class and subject.'], 403);
        }
        $quiz = Exam::create([
            'examName' => trim($d['examName']), 'subject' => $d['subject'], 'className' => $d['className'], 'section' => $d['section'],
            'examDate' => $date, 'totalMarks' => (float) $marks, 'examType' => 'Quiz', 'quizTime' => $d['quizTime'] ?? '',
            'description' => $d['description'] ?? '', 'teacherIds' => [$ctx['teacher']->id], 'createdByTeacherId' => $ctx['teacher']->id,
        ]);
        $ids = $this->classStudents($ctx['students'], $d['className'], $d['section'])->pluck('id');
        Notify::users(Notify::idsForStudents($ids), [
            'title' => 'New quiz scheduled',
            'message' => "{$quiz->examName} ({$d['subject']}) has been scheduled for {$d['className']}-{$d['section']} on " . $date->format('n/j/Y') . '.',
            'section' => 'results', 'relatedType' => 'exam', 'relatedId' => $quiz->id, 'actionUrl' => '/results',
        ]);
        return response()->json(['message' => "Quiz scheduled successfully. It is now visible in the selected students' and parents' portals.", 'quiz' => $quiz->fresh()], 201);
    }

    public function result(Request $request)
    {
        [$sid, $eid, $marks] = [$request->input('studentId'), $request->input('examId'), $request->input('obtainedMarks')];
        if (!ClassName::isId($sid) || !ClassName::isId($eid) || $marks === null) {
            return response()->json(['message' => 'Select a student and exam, then enter marks.'], 400);
        }
        $ctx = $this->context($request->user());
        if (!$ctx['teacher']) return response()->json(['message' => 'Teacher profile not found.'], 404);
        $student = $ctx['students']->firstWhere('id', (int) $sid);
        $exam = Exam::find($eid);
        if (!$student || !$exam) return response()->json(['message' => 'Student or exam not found in your assigned classes.'], 404);
        $p = ClassName::split($student->className);
        if ($p['className'] !== $exam->className || $p['section'] !== $exam->section
            || !$this->teaches($ctx['timetable'], $exam->className, $exam->section, $exam->subject)) {
            return response()->json(['message' => 'You can enter marks only for your assigned subject and class.'], 403);
        }
        if (!is_numeric($marks) || $marks < 0 || $marks > $exam->totalMarks) {
            return response()->json(['message' => 'Marks must be between 0 and ' . (0 + $exam->totalMarks) . '.'], 400);
        }
        $pct = round($marks / $exam->totalMarks * 100, 2);
        $grade = ClassName::grade($pct);
        $result = Result::updateOrCreate(['studentId' => $student->id, 'examId' => $exam->id], [
            'studentName' => $student->name, 'rollNumber' => $student->rollNumber, 'examName' => $exam->examName, 'subject' => $exam->subject,
            'className' => $exam->className, 'section' => $exam->section, 'totalMarks' => $exam->totalMarks, 'obtainedMarks' => (float) $marks,
            'percentage' => $pct, 'grade' => $grade, 'remarks' => $request->input('remarks') ?: '',
        ]);
        Notify::users(Notify::idsForStudents([$student->id]), [
            'title' => 'Exam result updated',
            'message' => "{$exam->examName} result for {$student->name} is available: " . (0 + $marks) . '/' . (0 + $exam->totalMarks) . " ($grade).",
            'section' => 'results', 'relatedType' => 'result', 'relatedId' => $result->id, 'actionUrl' => '/results',
        ]);
        return response()->json(['message' => 'Student result saved successfully.', 'result' => $result->fresh()]);
    }

    public function storeResource(Request $request)
    {
        $d = $request->only(['title', 'type', 'description', 'className', 'section', 'subject', 'resourceUrl']);
        foreach (['title', 'type', 'className', 'section', 'subject', 'resourceUrl'] as $k) {
            if (empty($d[$k])) return response()->json(['message' => 'Title, type, assigned class, subject and resource link are required.'], 400);
        }
        if (!filter_var($d['resourceUrl'], FILTER_VALIDATE_URL)) return response()->json(['message' => 'Enter a valid resource URL (https://...).'], 400);
        if (!ClassName::validWebUrl($d['resourceUrl'])) return response()->json(['message' => 'Only web links are allowed.'], 400);
        if (!in_array($d['type'], ['Quiz', 'Presentation', 'Assignment', 'Study Material', 'Video'], true) || mb_strlen($d['title']) > 140) {
            return response()->json(['message' => 'Invalid learning material type or title.'], 400);
        }
        $ctx = $this->context($request->user());
        if (!$ctx['teacher']) return response()->json(['message' => 'Teacher profile not found.'], 404);
        if (!$this->teaches($ctx['timetable'], $d['className'], $d['section'], $d['subject'])) {
            return response()->json(['message' => 'You can publish material only for your assigned class and subject.'], 403);
        }
        $res = LearningResource::create([
            'title' => $d['title'], 'type' => $d['type'], 'description' => $d['description'] ?? '', 'className' => $d['className'],
            'section' => $d['section'], 'subject' => $d['subject'], 'resourceUrl' => $d['resourceUrl'],
            'teacherId' => $ctx['teacher']->id, 'teacherName' => $ctx['teacher']->name, 'isPublished' => true,
        ]);
        $ids = $this->classStudents($ctx['students'], $d['className'], $d['section'])->pluck('id');
        Notify::users(Notify::idsForStudents($ids), [
            'title' => 'New learning material',
            'message' => "{$ctx['teacher']->name} shared \"{$d['title']}\" for {$d['className']}-{$d['section']} ({$d['subject']}).",
            'section' => 'resources', 'relatedType' => 'learningResource', 'relatedId' => $res->id, 'actionUrl' => '/resources',
        ]);
        return response()->json(['message' => 'Learning material published successfully for students and parents.', 'resource' => $res->fresh()], 201);
    }

    public function destroyResource(Request $request, $id)
    {
        $ctx = $this->context($request->user());
        if (!$ctx['teacher']) return response()->json(['message' => 'Teacher profile not found.'], 404);
        if ($ctx['timetable']->isEmpty()) return response()->json(['message' => 'No assigned classes.'], 403);
        $res = self::anyOf(LearningResource::whereKey($id)->where('teacherId', $ctx['teacher']->id), $this->assignments($ctx['timetable']))->first();
        if (!$res) return response()->json(['message' => 'Learning material not found or not owned by you.'], 404);
        $res->delete();
        return response()->json(['message' => 'Learning material removed successfully.']);
    }
}
