<?php

namespace App\Http\Controllers;

use App\Models\Attendance;
use App\Models\Fee;
use App\Models\Notification;
use App\Models\Result;
use App\Models\Student;
use App\Models\Teacher;
use App\Models\TeacherAttendance;
use App\Models\TeacherPayable;
use App\Models\TeacherSalary;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class Finance extends Controller
{
    public function report(Request $r)
    {
        $month = $this->month($r);
        $date = Carbon::parse($month.'-01');
        $s = Student::all();
        $t = Teacher::all();
        $a = Attendance::where('date', 'like', $month.'%')->get();
        $f = Fee::where('year', $date->year)->where('month', $date->format('F'))->get();
        $g = Result::all();
        $stats = function ($kids, $a, $f, $g) {
            return ['students' => $kids->count(), 'attendance' => $a->count() ? round($a->whereIn('status', ['Present', 'Late'])->count() * 100 / $a->count()) : null, 'paid' => $f->sum('paidAmount'), 'outstanding' => $f->sum('remainingAmount'), 'averageGrade' => $g->count() ? round($g->avg('percentage')) : null];
        };
        $classes = $s->groupBy('className')->sortKeys()->map(function ($kids, $name) use ($stats, $a, $f, $g) {
            $ids = $kids->modelKeys();

            return ['name' => (string) $name] + $stats($kids, $a->whereIn('studentId', $ids), $f->whereIn('studentId', $ids), $g->whereIn('studentId', $ids));
        })->values();
        $v = $stats($s, $a, $f, $g);
        $v['attendanceRate'] = $v['attendance'];
        unset($v['attendance']);

        return $v + compact('month', 'classes') + ['teachers' => $t->count(), 'salaryBudget' => $t->sum('monthlySalary'), 'billed' => $f->sum('totalFee')];
    }

    public function generate(Request $r)
    {
        $r->validate(['month' => 'sometimes|date_format:F', 'year' => 'sometimes|integer|between:2000,2100', 'dueDay' => 'sometimes|integer']);
        $month = $r->input('month', now()->format('F'));
        $year = $r->input('year', now()->year);
        $dueDate = Carbon::parse('1 '.$month.' '.$year)->day(max(1, min(28, $r->integer('dueDay', 10))))->endOfDay();

        return DB::transaction(function () use ($month, $year, $dueDate) {
            $created = $existing = $studentsWithoutMonthlyFee = 0;
            foreach (Student::all() as $s) {
                if (! $s->monthlyFee) {
                    $studentsWithoutMonthlyFee++;

                    continue;
                }
                $group = $this->group($s);
                if (! $group['section']) {
                    continue;
                }
                $fee = Fee::firstOrCreate(['studentId' => $s->_id, 'month' => $month, 'year' => $year], $group + ['studentName' => $s->name, 'rollNumber' => $s->rollNumber, 'totalFee' => $s->monthlyFee, 'remainingAmount' => $s->monthlyFee, 'dueDate' => $dueDate]);
                if (! $fee->wasRecentlyCreated) {
                    $existing++;
                    if ($fee->remainingAmount > 0) {
                        $fee->update(compact('dueDate'));
                    }

continue;
                }
                $created++;
                $this->notify($this->recipients([$s->_id]), 'fees', 'Monthly fee generated', "$s->name — $month $year", $fee->_id);
            }

            return compact('created', 'existing', 'studentsWithoutMonthlyFee') + ['message' => "Created $created monthly fee records."];
        });
    }

    public function reminders()
    {
        $sent = 0;
        $title = 'Monthly fee payment reminder';
        foreach (Fee::where('remainingAmount', '>', 0)->where('dueDate', '<', now())->get() as $fee) {
            foreach ($this->recipients([$fee->studentId]) as $userId) {
                if (Notification::where(compact('userId', 'title') + ['relatedId' => $fee->_id])->exists()) {
                    continue;
                }
                $this->notify([$userId], 'fees', $title, "$fee->studentName — $fee->month $fee->year. Outstanding amount: Rs. $fee->remainingAmount", $fee->_id);
                $sent++;
            }
        }

        return ['sent' => $sent, 'message' => "Sent $sent fee reminders."];
    }

    private function month($r)
    {
        $r->validate(['month' => 'sometimes|date_format:Y-m']);

        return $r->input('month', now()->format('Y-m'));
    }

    public function attendance(Request $r)
    {
        if ($r->isMethod('get')) {
            $q = TeacherAttendance::query();
            if ($r->filled('teacherId')) {
                $q->where('teacherId', $r->teacherId);
            }
            if ($r->filled('month')) {
                $q->where('date', 'like', $this->month($r).'-%');
            }

            return ['records' => $q->orderByDesc('date')->get()];
        }
        if ($r->has('records')) {
            $input = $r->validate([
                'date'=>'required|date_format:Y-m-d', 'records'=>'required|array|min:1',
                'records.*.teacherId'=>'required|string|distinct|exists:teachers,_id',
                'records.*.status'=>'required|in:Present,Absent,Leave,Unpaid Leave',
                'records.*.note'=>'nullable|string|max:191',
            ]);
            return DB::transaction(function () use ($input) {
                foreach ($input['records'] as $row) {
                    $teacher = Teacher::findOrFail($row['teacherId']);
                    TeacherAttendance::updateOrCreate(
                        ['teacherId'=>$teacher->_id, 'date'=>$input['date']],
                        ['teacherName'=>$teacher->name, 'status'=>$row['status'], 'note'=>$row['note'] ?? '']
                    );
                }
                return response()->json(['saved'=>count($input['records'])], 201);
            });
        }
        $r->validate(['teacherId' => 'required|string', 'date' => 'required|date_format:Y-m-d']);
        $teacher = Teacher::findOrFail($r->teacherId);
        $data = $this->data(TeacherAttendance::class, ['teacherName' => $teacher->name] + $r->all());

        return response()->json(['record' => TeacherAttendance::updateOrCreate($r->only('teacherId', 'date'), $data)], 201);
    }

    public function expense(Request $r, $id = null)
    {
        $query = DB::table('school_expenses');
        if ($id !== null) {
            $query->where('id', $id);
            abort_unless($query->exists(), 404);
            if ($r->isMethod('delete')) {
                $query->delete();
                return ['message'=>'Expense removed.'];
            }
        }
        $data = $r->validate([
            'date'=>'required|date_format:Y-m-d', 'category'=>'required|string|max:60',
            'amount'=>'required|numeric|decimal:0,2|min:0.01|max:999999999999.99',
            'note'=>'nullable|string|max:255',
        ]);
        if ($id === null) {
            $id = $query->insertGetId($data);
        } else {
            $query->update($data);
        }
        return response()->json(['id'=>$id], $r->isMethod('post') ? 201 : 200);
    }

    public function salaries(Request $r)
    {
        $q = TeacherSalary::query();
        if ($r->filled('teacherId')) {
            $q->where('teacherId', $r->teacherId);
        }
        $month = $this->month($r);
        if ($r->filled('month') || $r->is('*/monthly')) {
            $q->where('month', $month);
        }
        $salaries = $q->orderByDesc('month')->orderBy('teacherName')->get();
        $net = $salaries->sum('netSalary');
        $paid = $salaries->sum('paidAmount');
        $totals = ['basic' => $salaries->sum('basicSalary'), 'bonus' => $salaries->sum('bonus'), 'deductions' => $salaries->sum('deductions') + $salaries->sum('unpaidDeduction') + $salaries->sum('advanceRecovery'), 'net' => $net, 'paid' => $paid, 'pending' => $net - $paid];

        $expenses = DB::table('school_expenses')->whereBetween('date', [
            $month.'-01', Carbon::parse($month.'-01')->endOfMonth()->toDateString()
        ])->orderByDesc('date')->orderByDesc('id')->get();
        $totals['expenses'] = round($expenses->sum('amount'), 2);
        $totals['combined'] = round($net + $totals['expenses'], 2);
        return compact('salaries', 'month', 'totals', 'expenses');
    }

    public function calculate(Request $r)
    {
        $month = $this->month($r);
        $days = Carbon::parse($month.'-01')->daysInMonth;
        $teachers = Teacher::when($r->filled('teacherId'), fn ($q) => $q->whereKey($r->teacherId))->get();
        $salaries = DB::transaction(function () use ($teachers, $month, $days) {
            return $teachers->map(function ($t) use ($month, $days) {
                $teacherId = $t->_id;
                $basicSalary = $t->monthlySalary;
                $unpaidDays = TeacherAttendance::where(compact('teacherId'))->where('status', 'Unpaid Leave')->where('date', 'like', $month.'-%')->count();
                $unpaidDeduction = round($basicSalary * $unpaidDays / $days, 2);

                return TeacherSalary::firstOrCreate(compact('teacherId', 'month'), compact('basicSalary', 'unpaidDays', 'unpaidDeduction') + ['teacherName' => $t->name, 'email' => $t->email, 'grossSalary' => $basicSalary, 'netSalary' => max(0, $basicSalary - $unpaidDeduction), 'payments' => []])->fresh();
            });
        });

        return response()->json(['salaries' => $salaries, 'message' => 'Salary records generated. Existing records were left unchanged.'], 201);
    }

    public function adjust(Request $r, $id)
    {
        return DB::transaction(function () use ($r, $id) {
            $s = TeacherSalary::lockForUpdate()->findOrFail($id);
            $s->fill($this->data(TeacherSalary::class, $r->only('basicSalary', 'bonus', 'deductions', 'advanceRecovery', 'notes'), true));
            $s->grossSalary = $s->basicSalary + $s->bonus;
            $s->netSalary = max(0, round($s->grossSalary - $s->deductions - $s->unpaidDeduction - $s->advanceRecovery, 2));
            abort_if($s->netSalary < $s->paidAmount, 422, 'Net salary cannot be lower than recorded payments.');
            $s->status = $this->status($s->paidAmount, $s->netSalary);
            $s->save();

            return ['salary' => $s];
        });
    }

    public function payment(Request $r, $id)
    {
        $r->validate(['amount' => 'required|numeric|min:0.01|decimal:0,2', 'date' => 'nullable|date', 'note' => 'nullable|string']);

        return DB::transaction(function () use ($r, $id) {
            $salary = $r->is('*/salaries/*');
            $advance = $r->is('*/advance');
            $m = ($salary ? TeacherSalary::class : TeacherPayable::class)::lockForUpdate()->findOrFail($id);
            $total = $salary ? $m->netSalary : $m->amount;
            $amount = (float) $r->amount;
            $m->paidAmount = round($m->paidAmount + $amount, 2);
            abort_if($m->paidAmount > $total, 422, 'Payment exceeds the remaining balance.');
            if ($salary) {
                if ($advance) {
                    $m->advanceGiven += $amount;
                }
                $m->payments = [...($m->payments ?? []), ['amount' => $amount, 'date' => $r->input('date') ?: today()->toDateString(), 'note' => $r->note ?: ($advance ? 'Advance salary' : 'Salary payment')]];
            }
            $m->status = $this->status($m->paidAmount, $total);
            $m->save();

            return [($salary ? 'salary' : 'payable') => $m, 'message' => 'Payment recorded.'];
        });
    }

    public function payables(Request $r)
    {
        if ($r->isMethod('get')) {
            return ['payables' => TeacherPayable::latest('createdAt')->get()];
        }
        $r->validate(['teacherId' => 'required|string', 'amount' => 'required|numeric|gt:0']);
        $t = Teacher::findOrFail($r->teacherId);

        return response()->json(['payable' => TeacherPayable::create($this->data(TeacherPayable::class, ['teacherName' => $t->name] + $r->only('teacherId','title','amount','dueDate','notes')))], 201);
    }

    public function remove(Request $r,$id)
    {
        ($r->is('*/attendance/*') ? TeacherAttendance::class : TeacherPayable::class)::findOrFail($id)->delete();

        return ['message' => 'Record deleted.'];
    }
}
