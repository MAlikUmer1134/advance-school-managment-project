<?php

namespace App\Http\Controllers;

use App\Models\Attendance;
use App\Models\Event;
use App\Models\Exam;
use App\Models\Fee;
use App\Models\LearningResource;
use App\Models\Result;
use App\Models\Student;
use App\Models\Teacher;
use App\Models\Timetable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class Portal extends Controller
{
    public function student(Request $r)
    {
        return $this->child($r, false);
    }

    public function parent(Request $r)
    {
        return $this->child($r, true);
    }

    private function child($r, $parent)
    {
        $u = $r->user();
        $children = Student::whereKey($parent ? $u->childIds() : [$u->linkedStudentId])->orderBy('name')->get();
        $student = $parent && $r->filled('studentId') ? $children->firstWhere('_id', $r->studentId) : $children->first();
        abort_unless($student, 403, 'Select a linked student.');
        $group = $this->group($student);
        $attendance = Attendance::where('studentId', $student->_id)->orderByDesc('date')->limit(100)->get();
        $fees = Fee::where('studentId', $student->_id)->orderByDesc('year')->latest('createdAt')->get();
        $results = Result::where('studentId', $student->_id)->latest('createdAt')->get();
        $exams = Exam::where($group)->with('assignedTeachers')->orderBy('examDate')->get();
        $timetable = Timetable::where($group)->orderBy('day')->orderBy('startTime')->get();
        $resources = LearningResource::where($group)->where('isPublished', true)->latest('createdAt')->get();
        $events = $this->events($parent ? 'Parents' : 'Students', [$group['className']]);
        $present = $attendance->where('status', 'Present')->count();
        $absent = $attendance->where('status', 'Absent')->count();
        $late = $attendance->where('status', 'Late')->count();
        $attendanceCount = $attendance->count();
        $attendanceRate = $attendanceCount ? round(100 * ($present + $late) / $attendanceCount) : 0;
        $totalFees = $fees->sum('totalFee');
        $paidFees = $fees->sum('paidAmount');
        $summary = compact('present', 'absent', 'late', 'attendanceCount', 'attendanceRate', 'totalFees', 'paidFees') + ['remainingFees' => max(0, $totalFees - $paidFees), 'resultCount' => $results->count()];

        return compact('student', 'attendance', 'fees', 'results', 'exams', 'timetable', 'resources', 'events', 'summary') + ($parent ? compact('children') : []);
    }

    private function events($role, $classes)
    {
        return Event::where('status', 'Published')->where('deletionPending', false)->whereIn('audience', ['All', $role])->whereIn('className', ['All Classes', ...$classes])->orderBy('eventDate')->limit(12)->get();
    }

    private function scope($teacherId)
    {
        $timetable = Timetable::where('teacherId', $teacherId)->orderBy('day')->orderBy('startTime')->get();
        $classes = $timetable->map(fn ($p) => $p->only('className', 'section'))->unique()->values();
        $students = Student::whereIn('className', $classes->map(fn ($g) => implode('-', $g)))->orderBy('name')->get(['_id', 'name', 'rollNumber', 'className']);

        return compact('timetable', 'classes', 'students');
    }

    private function assigned($q, $periods, $subject = true)
    {
        if (! $periods->count()) {
            return $q->whereRaw('1=0');
        }

        return $q->where(function ($sub) use ($periods, $subject) {
            foreach ($periods as $p) {
                $sub->orWhere($p->only($subject ? ['className', 'section', 'subject'] : ['className', 'section']));
            }
        });
    }

    public function teacher(Request $r)
    {
        $id = $r->user()->linkedTeacherId;
        $teacher = Teacher::select('_id', 'name', 'subject', 'phone', 'qualification', 'address')->findOrFail($id);
        $context = $this->scope($id);
        $t = $context['timetable'];
        $ids = $context['students']->modelKeys();
        $exams = $this->assigned(Exam::query(), $t)->with('assignedTeachers')->orderByDesc('examDate')->get();
        $resources = $this->assigned(LearningResource::where('teacherId', $id), $t)->latest('createdAt')->get();
        $results = $this->assigned(Result::whereIn('studentId', $ids), $t)->latest('createdAt')->get();
        $q = $this->assigned(Attendance::whereIn('studentId', $ids), $t, false);
        $attendance = (clone $q)->orderByDesc('date')->limit(12)->get();
        $events = $this->events('Teachers', $context['classes']->pluck('className')->all());
        $stats = ['assignedClasses' => $context['classes']->count(), 'totalStudents' => count($ids), 'todayClasses' => $t->where('day', now()->format('l'))->count(), 'todayAttendance' => $q->where('date', today()->toDateString())->count()];

        return $context + compact('teacher', 'exams', 'resources', 'results', 'attendance', 'events', 'stats');
    }

    private function check($r, $fields, $subject = true)
    {
        $group = validator($fields, ['className' => 'required|string', 'section' => 'required|string'] + ($subject ? ['subject' => 'required|string'] : []))->validate();
        abort_unless(Timetable::where($group)->where('teacherId', $r->user()->linkedTeacherId)->exists(), 403, 'This class is not assigned to your account.');

        return $group;
    }

    public function records(Request $r)
    {
        $ctx = $this->scope($r->user()->linkedTeacherId);
        $q = $this->assigned(Attendance::whereIn('studentId', $ctx['students']->modelKeys()), $ctx['timetable'], false);
        if (! $r->is('*/records')) {
            $q->where($this->check($r, $r->all(), false))->where('date', $r->date);
        }

        return $q->orderByDesc('date')->limit(500)->get();
    }

    public function mark(Request $r)
    {
        $g = $this->check($r, $r->all(), false);
        $r->validate(['date' => 'required|date_format:Y-m-d', 'records' => 'required|array', 'records.*.studentId' => 'required|string|distinct', 'records.*.status' => 'required|in:Absent,Late,Present']);
        DB::transaction(function () use ($r, $g) {
            foreach ($r->records as $record) {
                $s = Student::where('className', implode('-', $g))->findOrFail($record['studentId']);
                $a = Attendance::updateOrCreate(['studentId' => $s->_id, 'date' => $r->date], $g + ['studentName' => $s->name, 'rollNumber' => $s->rollNumber, 'status' => $record['status']]);
                if ($a->status !== 'Present' && ($a->wasRecentlyCreated || $a->wasChanged('status'))) {
                    $this->notify($this->recipients([$s->_id]), 'attendance', 'Student marked '.$a->status, "$s->name — $a->date", $a->_id);
                }
            }
        });

        return ['message' => 'Attendance saved successfully.'];
    }

    public function quiz(Request $r)
    {
        $g = $this->check($r, $r->all());
        $id = $r->user()->linkedTeacherId;
        $r->validate(['examDate' => 'required|date|after_or_equal:today', 'totalMarks' => 'required|numeric|gt:0']);

        return DB::transaction(function () use ($r, $g, $id) {
            $quiz = Exam::create($this->data(Exam::class, $g + $r->only('examName', 'examDate', 'quizTime', 'totalMarks', 'description') + ['createdByTeacherId' => $id, 'examType' => 'Quiz']));
            $quiz->assignedTeachers()->sync([$id]);
            $this->broadcastClass($g, 'results', 'Quiz scheduled', $quiz->examName, $quiz->_id);

            return response()->json(['quiz' => $quiz, 'message' => 'Quiz scheduled successfully.'], 201);
        });
    }

    private function broadcastClass($g, $section, $title, $text, $id)
    {
        $this->notify($this->recipients(Student::where('className', $g['className'].'-'.$g['section'])->pluck('_id')), $section, $title, $text, $id);
    }

    public function marks(Request $r)
    {
        $r->validate(['studentId' => 'required|string', 'examId' => 'required|string', 'remarks' => 'nullable|string']);
        $exam = Exam::findOrFail($r->examId);
        $this->check($r, $exam->toArray());
        $student = Student::findOrFail($r->studentId);
        $result = Result::updateOrCreate($r->only('studentId', 'examId'), $this->result($student, $exam, $r->obtainedMarks, $r->remarks));
        $this->notify($this->recipients([$student->_id]), 'results', 'Result updated', $exam->examName, $result->_id);

        return ['result' => $result, 'message' => 'Student result saved successfully.'];
    }

    public function resource(Request $r)
    {
        $g = $this->check($r, $r->all());
        $t = Teacher::findOrFail($r->user()->linkedTeacherId);
        $r->validate(['resourceUrl' => 'required|url:http,https']);
        $resource = LearningResource::create($this->data(LearningResource::class, $g + $r->only('resourceUrl', 'title', 'type', 'description') + ['teacherId' => $t->_id, 'teacherName' => $t->name, 'isPublished' => true]));
        $this->broadcastClass($g,'resources','Learning material published',$resource->title,$resource->_id);

        return response()->json(['resource' => $resource, 'message' => 'Learning material published.'],201);
    }

    public function remove(Request $r,$id)
    {
        $item = LearningResource::where('teacherId',$r->user()->linkedTeacherId)->findOrFail($id);
        $this->check($r,$item->toArray());
        $item->delete();

        return ['message' => 'Learning material removed.'];
    }
}
