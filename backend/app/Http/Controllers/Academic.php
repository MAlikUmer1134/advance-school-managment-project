<?php

namespace App\Http\Controllers;

use App\Models\Attendance;
use App\Models\Exam;
use App\Models\Fee;
use App\Models\Result;
use App\Models\School;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\Teacher;
use App\Models\Timetable;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class Academic extends Controller
{
    const TYPES = ['students' => Student::class, 'teachers' => Teacher::class, 'classes' => SchoolClass::class, 'attendance' => Attendance::class, 'exams' => Exam::class, 'results' => Result::class, 'fees' => Fee::class, 'timetable' => Timetable::class];

    public function school(Request $r)
    {
        $s = School::first();
        if ($r->isMethod('get')) {
            return $s ?? response()->json((object) []);
        }
        abort_if($s && $r->isMethod('post'), 409, 'School information already exists.');
        $s ??= new School;
        $s->fill($this->data(School::class, $r->all(), $s->exists))->save();

        return response()->json(['message' => 'School information saved.', 'school' => $s], $s->wasRecentlyCreated ? 201 : 200);
    }

    public function exam($id)
    {
        return Exam::findOrFail($id);
    }

    public function index(Request $r, $id = null)
    {
        $type = $r->segment(2);
        $q = self::TYPES[$type]::query();
        if ($type === 'classes' && $r->boolean('timetableOptions')) {
            $groups = Student::distinct()->pluck('className')->map(function ($name) {
                $parts = explode('-', (string) $name);
                $section = count($parts) > 1 ? trim(array_pop($parts)) : 'A';
                return ['className' => trim(implode('-', $parts)), 'section' => $section];
            });
            return $q->get(['className', 'section'])->toBase()->concat($groups)->values();
        }
        if ($id) {
            $q->where('studentId', $id);
        }
        if ($type === 'attendance' && $r->segment(3) === 'filter') {
            $q->where(array_filter($r->only('className', 'section', 'date', 'studentId'), fn ($v) => $v !== null));
        }
        if ($type === 'teachers') {
            $accounts = User::whereRole('teacher')->get()->keyBy('linkedTeacherId');

            return ['teachers' => $q->orderBy('name')->get()->map(function ($t) use ($accounts) {
                $a = $accounts->get($t->_id);

                return $t->toArray() + ['loginStatus' => $a ? ($a->isActive ? 'Active' : 'Inactive') : 'No account'];
            })];
        }
        if ($type === 'students') {
            return ['students' => $q->latest('createdAt')->get()];
        }
        if ($type === 'exams') {
            return $q->with('assignedTeachers')->orderByDesc('examDate')->get();
        }
        if ($type === 'timetable') {
            return $q->orderBy('day')->orderBy('startTime')->get();
        }

        return $q->latest('createdAt')->get();
    }

    public function bulk(Request $r)
    {
        abort_unless(array_is_list($r->all()) && count($r->all()), 422, 'Provide a list of students.');
        $students = DB::transaction(fn () => collect($r->all())->map(fn ($d) => Student::create($this->data(Student::class, $d))));

        return response()->json(['students' => $students, 'totalStudents' => $students->count(), 'message' => 'Students saved.'], 201);
    }

    public function remove(Request $r, $id)
    {
        $type = $r->segment(2);

        return DB::transaction(function () use ($type, $id) {
            $item = self::TYPES[$type]::findOrFail($id);
            if ($type === 'students' || $type === 'teachers') {
                $teacher = $type === 'teachers';
                $users = User::where($teacher ? 'linkedTeacherId' : 'linkedStudentId', $id);
                if (! $teacher) {
                    $users->orWhereIn('_id', DB::table('parent_student')->where('students', $id)->select('users'));
                }
                foreach ($users->get() as $u) {
                    $u->revoke();
                    if ($u->role === 'parent') {
                        $u->children()->detach($id);
                        $u->update(['linkedStudentId' => $u->children()->first()?->_id, 'notificationsAfter' => now()]);
                    } else {
                        $u->update(['isActive' => false, ($teacher ? 'linkedTeacherId' : 'linkedStudentId') => null]);
                    }
                }
            }
            $item->delete();

            return ['message' => 'Record deleted successfully.'];
        });
    }

    public function save(Request $r, $id = null)
    {
        return DB::transaction(function () use ($r, $id) {
            $type = $r->segment(2);
            $model = self::TYPES[$type];
            $item = $id ? $model::lockForUpdate()->findOrFail($id) : new $model;
            $d = $r->all();
            $key = ['classes' => 'class', 'timetable' => 'entry', 'attendance' => 'attendance'][$type] ?? rtrim($type, 's');
            if ($type === 'timetable') {
                $teacher = Teacher::findOrFail($r->validate(['teacherId' => 'required|string|size:24'])['teacherId']);
                $d['teacher'] = $teacher->name;
                $r->validate(['startTime' => 'required|date_format:H:i', 'endTime' => 'required|date_format:H:i|after:startTime', 'className' => 'required|string', 'section' => 'required|string', 'day' => 'required|string']);
                $conflict = Timetable::where('day', $r->day)->where('startTime', '<', $r->endTime)->where('endTime', '>', $r->startTime)->when($id, fn ($q) => $q->where('_id', '!=', $id))->where(function ($q) use ($r) {
                    $q->where($r->only('className', 'section'))->orWhere('teacherId', $r->teacherId);
                    if ($r->filled('roomNumber')) {
                        $q->orWhere('roomNumber', $r->roomNumber);
                    }
                })->exists();
                abort_if($conflict, 409, 'This period overlaps a class, teacher or room.');
            }
            if ($type === 'results') {
                $s = Student::findOrFail($item->studentId ?? $r->string('studentId')->toString());
                $e = Exam::findOrFail($item->examId ?? $r->string('examId')->toString());
                $d = $this->result($s, $e, $r->obtainedMarks, $r->remarks);
            }
            if ($type === 'fees' || $type === 'attendance') {
                $s = Student::findOrFail($item->studentId ?? $r->string('studentId')->toString());
                $d = ['studentId' => $s->_id, 'studentName' => $s->name, 'rollNumber' => $s->rollNumber] + ($id ? $item->only('className', 'section') : $this->group($s)) + $d;
                if ($type === 'fees') {
                    $r->validate(['paidAmount' => 'sometimes|numeric|min:0', 'totalFee' => 'sometimes|numeric|gt:0']);
                    $total = round((float) ($d['totalFee'] ?? $item->totalFee), 2);
                    $paid = round((float) ($d['paidAmount'] ?? $item->paidAmount), 2);
                    if ($r->has('installment')) {
                        abort_unless($id && !$r->hasAny(['paidAmount', 'totalFee']), 422, 'Select an existing invoice.');
                        $r->validate(['installment' => 'required|numeric|decimal:0,2|min:0.01', 'previousPaid' => 'required|numeric|min:0']);
                        abort_if(round((float) $item->paidAmount, 2) !== round((float) $r->previousPaid, 2), 409, 'This invoice changed. Refresh before adding a payment.');
                        $paid = round($item->paidAmount + $r->installment, 2);
                    }
                    abort_if($total <= 0 || $paid < 0 || $paid > $total, 422, 'Invalid fee amount.');
                    if ($id) {
                        $d = $r->only('paymentMethod');
                    } else {
                        $r->validate(['month' => 'required|date_format:F', 'year' => 'required|integer|between:2000,2100']);
                        $d['dueDate'] ??= Carbon::parse("10 $r->month $r->year")->endOfDay();
                    }
                    $d = array_merge($d, ['totalFee' => $total, 'paidAmount' => $paid, 'remainingAmount' => round($total - $paid, 2), 'status' => $this->status($paid, $total), 'paymentDate' => $paid ? now() : null]);
                }
            }
            if ($type === 'exams') {
                unset($d['createdByTeacherId']);
                $r->validate(['totalMarks' => 'sometimes|numeric|gt:0']);
            }
            $item->fill($this->data($model, $d, (bool) $id))->save();
            if ($type === 'exams') {
                $item->assignedTeachers()->sync(Timetable::where($item->only('className', 'section', 'subject'))->pluck('teacherId')->unique()->all());
            }
            if (in_array($type, ['students', 'teachers'])) {
                $role = $key;
                $field = $type === 'students' ? 'linkedStudentId' : 'linkedTeacherId';
                if ($r->boolean('createLoginAccount') && (! $id || $type === 'teachers')) {
                    $pass = $type === 'students' ? 'accountPassword' : 'password';
                    $r->validate([$pass => 'required|string|min:8']);
                    abort_if(strlen($r->input($pass)) > 72, 422, 'Password too long.');
                    User::create($item->only('name', 'email') + ['role' => $role, $field => $item->_id, 'password' => Hash::make($r->input($pass)), 'isActive' => true]);
                } elseif ($id) {
                    User::where('role', $role)->where($field, $id)->update($item->only('name', 'email'));
                }
            }
            if (in_array($type, ['attendance', 'results', 'fees', 'exams', 'timetable'])) {
                $ids = $item->studentId ? [$item->studentId] : Student::where('className', $item->className.'-'.$item->section)->pluck('_id');
                $recipients = $this->recipients($ids);
                if ($type === 'timetable') {
                    $recipients = $recipients->merge(User::where('linkedTeacherId', $item->teacherId)->pluck('_id'));
                }
                $this->notify($recipients, $type === 'exams' ? 'results' : $type, ucfirst($key).' updated', ($item->studentName ?? $item->subject).' — '.($item->status ?? $item->examName ?? $item->day), $item->_id);
            }

            return response()->json(['message' => ucfirst($key).' saved successfully.', $key => $item->fresh(), 'loginAccountCreated' => $r->boolean('createLoginAccount')],$id ? 200 : 201);
        });
    }
}
