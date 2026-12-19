<?php

namespace App\Http\Controllers;

use App\Models\Attendance;
use App\Models\Fee;
use App\Models\Result;
use App\Models\Student;
use App\Models\Teacher;
use Illuminate\Http\Request;

class ReportController extends Controller
{
    public function index(Request $request)
    {
        $month = (string) ($request->query('month') ?: now()->utc()->format('Y-m'));
        if (!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $month)) return response()->json(['message' => 'Invalid month'], 400);
        [$year, $m] = array_map('intval', explode('-', $month));
        $monthName = date('F', mktime(0, 0, 0, $m, 1, $year));
        $students = Student::all(); $teachers = Teacher::all(); $results = Result::all();
        $fees = Fee::where('year', $year)->where('month', $monthName)->get();
        $attendance = Attendance::where('date', 'like', $month . '%')->get();
        $pct = fn ($n, $d) => $d ? (int) round(100 * $n / $d) : null;
        $classes = $students->pluck('className')->unique()->sort()->values()->map(function ($name) use ($students, $attendance, $fees, $results, $pct) {
            $ids = $students->where('className', $name)->pluck('id')->all();
            $a = $attendance->whereIn('studentId', $ids); $f = $fees->whereIn('studentId', $ids); $g = $results->whereIn('studentId', $ids);
            return ['name' => $name, 'students' => count($ids),
                'attendance' => $pct($a->where('status', '!=', 'Absent')->count(), $a->count()),
                'paid' => $f->sum('paidAmount'), 'outstanding' => $f->sum('remainingAmount'),
                'averageGrade' => $g->count() ? (int) round($g->sum('percentage') / $g->count()) : null];
        });
        return response()->json([
            'month' => $month,
            'attendanceRate' => $pct($attendance->whereIn('status', ['Present', 'Late'])->count(), $attendance->count()),
            'averageGrade' => $results->count() ? (int) round($results->sum('percentage') / $results->count()) : null,
            'students' => $students->count(), 'teachers' => $teachers->count(), 'salaryBudget' => $teachers->sum('monthlySalary'),
            'billed' => $fees->sum('totalFee'), 'paid' => $fees->sum('paidAmount'), 'outstanding' => $fees->sum('remainingAmount'),
            'classes' => $classes,
        ]);
    }
}
