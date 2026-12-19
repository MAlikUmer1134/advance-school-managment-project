<?php

namespace App\Http\Controllers;

use App\Models\Teacher;
use App\Models\TeacherAttendance;
use App\Models\TeacherPayable;
use App\Models\TeacherSalary;
use Illuminate\Http\Request;

class TeacherPayrollController extends Controller
{
    private static function bounds(?string $month): array
    {
        if (!preg_match('/^(\d{4})-(\d{2})$/', (string) $month, $m) || (int) $m[2] < 1 || (int) $m[2] > 12) {
            throw new \InvalidArgumentException('Month must use YYYY-MM format');
        }
        $days = (int) date('t', mktime(0, 0, 0, (int) $m[2], 1, (int) $m[1]));
        return ['start' => "$month-01", 'end' => sprintf('%s-%02d', $month, $days), 'days' => $days];
    }

    private static function statusFor(float $paid, float $total): string
    {
        return $paid <= 0 ? 'Pending' : ($paid >= $total ? 'Paid' : 'Partial');
    }

    public function attendance(Request $r)
    {
        try {
            $q = TeacherAttendance::query();
            if ($r->query('teacherId')) $q->where('teacherId', $r->query('teacherId'));
            if ($r->query('month')) {
                $b = self::bounds($r->query('month'));
                $q->whereBetween('date', [$b['start'], $b['end']]);
            }
            return response()->json(['records' => $q->orderByDesc('date')->get()]);
        } catch (\InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 400);
        }
    }

    public function saveAttendance(Request $r)
    {
        $t = Teacher::find($r->input('teacherId'));
        if (!$t) return response()->json(['message' => 'Teacher not found'], 404);
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $r->input('date'))) return response()->json(['message' => 'Date is required.'], 400);
        if (!in_array($r->input('status'), ['Present', 'Absent', 'Leave', 'Unpaid Leave'], true)) {
            return response()->json(['message' => 'Invalid attendance status.'], 400);
        }
        $record = TeacherAttendance::updateOrCreate(
            ['teacherId' => $t->id, 'date' => $r->input('date')],
            ['status' => $r->input('status'), 'note' => $r->input('note'), 'teacherName' => $t->name]
        );
        return response()->json(['record' => $record->fresh()], 201);
    }

    public function destroyAttendance($id)
    {
        TeacherAttendance::whereKey($id)->delete();
        return response()->json(['message' => 'Attendance record deleted']);
    }

    public function salaries(Request $r)
    {
        $q = TeacherSalary::query();
        if ($r->query('month')) $q->where('month', $r->query('month'));
        if ($r->query('teacherId')) $q->where('teacherId', $r->query('teacherId'));
        return response()->json(['salaries' => $q->orderByDesc('month')->orderBy('teacherName')->get()]);
    }

    public function generate(Request $r)
    {
        try {
            $month = $r->input('month');
            $b = self::bounds($month);
        } catch (\InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 400);
        }
        $teachers = Teacher::when($r->input('teacherId'), fn ($q, $id) => $q->whereKey($id))->get();
        $generated = [];
        foreach ($teachers as $t) {
            if ($existing = TeacherSalary::where('teacherId', $t->id)->where('month', $month)->first()) {
                $generated[] = $existing;
                continue;
            }
            $unpaidDays = TeacherAttendance::where('teacherId', $t->id)->whereBetween('date', [$b['start'], $b['end']])
                ->where('status', 'Unpaid Leave')->count();
            $basic = (float) $t->monthlySalary;
            $deduction = round($basic / $b['days'] * $unpaidDays, 2);
            $generated[] = TeacherSalary::create([
                'teacherId' => $t->id, 'teacherName' => $t->name, 'email' => $t->email, 'month' => $month,
                'basicSalary' => $basic, 'unpaidDays' => $unpaidDays, 'unpaidDeduction' => $deduction, 'grossSalary' => $basic,
                'netSalary' => max(0, $basic - $deduction), 'status' => 'Pending', 'payments' => [],
            ])->fresh();
        }
        return response()->json([
            'message' => 'Salary records generated. Existing records were left unchanged.',
            'salaries' => $generated,
            'calculation' => 'Unpaid leave deduction = monthly basic salary / calendar days in month × unpaid leave days.',
        ], 201);
    }

    public function updateSalary(Request $r, $id)
    {
        $s = TeacherSalary::find($id);
        if (!$s) return response()->json(['message' => 'Salary record not found'], 404);
        foreach (['basicSalary', 'bonus', 'deductions', 'advanceRecovery', 'notes'] as $k) {
            if ($r->has($k)) $s->$k = $k === 'notes' ? $r->input($k) : max(0, (float) $r->input($k));
        }
        $s->grossSalary = $s->basicSalary + $s->bonus;
        $s->netSalary = max(0, $s->grossSalary - $s->deductions - $s->unpaidDeduction - $s->advanceRecovery);
        $s->paidAmount = min($s->netSalary, max(0, $s->paidAmount));
        $s->status = self::statusFor($s->paidAmount, $s->netSalary);
        $s->save();
        return response()->json(['salary' => $s]);
    }

    private function pay(Request $r, $id, bool $advance)
    {
        $s = TeacherSalary::find($id);
        if (!$s) return response()->json(['message' => 'Salary record not found'], 404);
        $amount = $r->input('amount');
        if (!is_numeric($amount) || $amount <= 0 || $s->paidAmount + $amount > $s->netSalary) {
            return response()->json(['message' => $advance
                ? 'Advance must be positive and cannot exceed the remaining salary balance.'
                : 'Enter a valid payment amount within the remaining balance.'], 400);
        }
        $amount = (float) $amount;
        if ($advance) $s->advanceGiven += $amount;
        $s->paidAmount += $amount;
        $s->payments = [...($s->payments ?? []), [
            'amount' => $amount,
            'date' => $r->input('date') ?: now()->format('Y-m-d'),
            'note' => $r->input('note') ?: ($advance ? 'Advance salary' : 'Salary payment'),
        ]];
        $s->status = self::statusFor($s->paidAmount, $s->netSalary);
        $s->save();
        return response()->json(['salary' => $s] + ($advance ? ['message' => "Advance salary recorded as a payment against this month's salary."] : []));
    }

    public function payment(Request $r, $id) { return $this->pay($r, $id, false); }

    public function advance(Request $r, $id) { return $this->pay($r, $id, true); }

    public function monthly(Request $r)
    {
        $month = $r->query('month') ?: now()->format('Y-m');
        $salaries = TeacherSalary::where('month', $month)->get();
        $totals = ['basic' => 0, 'bonus' => 0, 'deductions' => 0, 'net' => 0, 'paid' => 0, 'pending' => 0];
        foreach ($salaries as $s) {
            $totals['basic'] += $s->basicSalary;
            $totals['bonus'] += $s->bonus;
            $totals['deductions'] += $s->deductions + $s->unpaidDeduction + $s->advanceRecovery;
            $totals['net'] += $s->netSalary;
            $totals['paid'] += $s->paidAmount;
            $totals['pending'] += $s->netSalary - $s->paidAmount;
        }
        return response()->json(['month' => $month, 'totals' => $totals, 'salaries' => $salaries]);
    }

    public function payables()
    {
        return response()->json(['payables' => TeacherPayable::orderByDesc('createdAt')->get()]);
    }

    public function storePayable(Request $r)
    {
        $t = Teacher::find($r->input('teacherId'));
        if (!$t) return response()->json(['message' => 'Teacher not found'], 404);
        if (!trim((string) $r->input('title')) || !is_numeric($r->input('amount')) || $r->input('amount') < 0) {
            return response()->json(['message' => 'Title and a valid amount are required.'], 400);
        }
        $p = TeacherPayable::create([
            'teacherId' => $t->id, 'teacherName' => $t->name, 'title' => trim($r->input('title')),
            'amount' => (float) $r->input('amount'), 'dueDate' => $r->input('dueDate'), 'notes' => $r->input('notes'),
        ]);
        return response()->json(['payable' => $p->fresh()], 201);
    }

    public function payablePayment(Request $r, $id)
    {
        $p = TeacherPayable::find($id);
        if (!$p) return response()->json(['message' => 'Payable not found'], 404);
        $amount = $r->input('amount');
        if (!is_numeric($amount) || $amount <= 0 || $p->paidAmount + $amount > $p->amount) {
            return response()->json(['message' => 'Invalid payment amount'], 400);
        }
        $p->paidAmount += (float) $amount;
        $p->status = self::statusFor($p->paidAmount, $p->amount);
        $p->save();
        return response()->json(['payable' => $p]);
    }

    public function destroyPayable($id)
    {
        TeacherPayable::whereKey($id)->delete();
        return response()->json(['message' => 'Payable deleted']);
    }
}
