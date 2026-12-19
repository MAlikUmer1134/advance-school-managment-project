<?php

namespace App\Http\Controllers;

use App\Models\Fee;
use App\Models\Notification;
use App\Models\Student;
use App\Models\User;
use App\Support\ClassName;
use App\Support\Notify;
use Carbon\Carbon;
use Illuminate\Http\Request;

class FeeController extends Controller
{
    private const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

    private static function due(int $year, int $monthIndex, int $day): Carbon
    {
        return Carbon::create($year, $monthIndex + 1, $day, 23, 59, 59);
    }

    private static function status(float $paid, float $total): string
    {
        return $paid == $total ? 'Paid' : ($paid > 0 ? 'Partial' : 'Pending');
    }

    public function generateMonth(Request $request)
    {
        $month = (string) ($request->input('month') ?: self::MONTHS[now()->month - 1]);
        $year = (int) ($request->input('year') ?: now()->year);
        $mi = array_search($month, self::MONTHS, true);
        $dueDay = min(28, max(1, (int) $request->input('dueDay') ?: 10));
        if ($mi === false || $year < 2000 || $year > 2100) return response()->json(['message' => 'Invalid month or year.'], 400);
        $created = 0; $existing = 0;
        foreach (Student::where('monthlyFee', '>', 0)->get() as $s) {
            $found = Fee::where('studentId', $s->id)->where('month', $month)->where('year', $year)->first();
            if ($found) {
                if ($found->remainingAmount > 0) $found->update(['dueDate' => self::due($year, $mi, $dueDay)]);
                $existing++;
                continue;
            }
            $parts = ClassName::split($s->className);
            if ($parts['section'] === '') continue;
            $fee = Fee::create([
                'studentId' => $s->id, 'studentName' => $s->name, 'rollNumber' => $s->rollNumber,
                'className' => $parts['className'], 'section' => $parts['section'], 'month' => $month, 'year' => $year,
                'totalFee' => $s->monthlyFee, 'paidAmount' => 0, 'remainingAmount' => $s->monthlyFee, 'status' => 'Pending',
                'dueDate' => self::due($year, $mi, $dueDay), 'paymentMethod' => 'Cash',
            ]);
            Notify::users(Notify::idsForStudents([$s->id]), [
                'title' => 'Monthly fee generated',
                'message' => "$month $year fee for {$s->name} is Rs. " . ClassName::money($s->monthlyFee) . '. Due date: ' . self::due($year, $mi, $dueDay)->format('d/m/Y') . ' .',
                'section' => 'fees', 'relatedType' => 'fee', 'relatedId' => $fee->id, 'actionUrl' => '/fees',
            ]);
            $created++;
        }
        return response()->json(['message' => "Created $created monthly fee records.", 'created' => $created, 'existing' => $existing,
            'studentsWithoutMonthlyFee' => Student::where('monthlyFee', '<=', 0)->orWhereNull('monthlyFee')->count()]);
    }

    public function sendReminders(Request $request)
    {
        $now = now();
        $dueDay = min(28, max(1, (int) $request->input('dueDay') ?: 10));
        $title = 'Monthly fee payment reminder';
        $sent = 0;
        foreach (Fee::where('remainingAmount', '>', 0)->whereIn('status', ['Pending', 'Partial'])->get() as $fee) {
            $mi = max(0, (int) array_search($fee->month, self::MONTHS, true));
            $dueDate = $fee->dueDate ?? self::due($fee->year, $mi, $dueDay);
            if ($dueDate->gte($now)) continue;
            $message = "Fee for {$fee->studentName} ({$fee->month} {$fee->year}) is not fully paid. Outstanding amount: Rs. " . ClassName::money($fee->remainingAmount) . '. Kindly submit the fee as soon as possible.';
            foreach (Notify::usersForStudents([$fee->studentId]) as $user) {
                $already = Notification::where('userId', $user->id)->where('title', $title)->where('relatedType', 'fee')->where('relatedId', $fee->id)->exists();
                if (!$already) {
                    Notify::users([$user->id], ['title' => $title, 'message' => $message, 'section' => 'fees', 'relatedType' => 'fee', 'relatedId' => $fee->id, 'actionUrl' => '/fees']);
                    $sent++;
                }
            }
        }
        return response()->json(['message' => "Sent $sent fee reminders.", 'sent' => $sent]);
    }

    public function store(Request $request)
    {
        $d = $request->all();
        foreach (['studentId', 'studentName', 'rollNumber', 'className', 'section', 'month', 'year'] as $k) {
            if (empty($d[$k])) return response()->json(['message' => 'Please provide all required fields'], 400);
        }
        if (!isset($d['totalFee'])) return response()->json(['message' => 'Please provide all required fields'], 400);
        $total = $d['totalFee']; $paid = $d['paidAmount'] ?? 0;
        if (!is_numeric($total) || !is_numeric($paid) || $total <= 0 || $paid < 0 || $paid > $total) {
            return response()->json(['message' => 'Invalid fee or payment amount'], 400);
        }
        $total = (float) $total; $paid = (float) $paid;
        if (Fee::where('studentId', $d['studentId'])->where('month', $d['month'])->where('year', (int) $d['year'])->exists()) {
            return response()->json(['message' => 'A fee record already exists for this student and month.'], 400);
        }
        $mi = array_search($d['month'], self::MONTHS, true);
        $fee = Fee::create([
            'studentId' => $d['studentId'], 'studentName' => $d['studentName'], 'rollNumber' => $d['rollNumber'],
            'className' => $d['className'], 'section' => $d['section'], 'month' => $d['month'], 'year' => (int) $d['year'],
            'totalFee' => $total, 'paidAmount' => $paid, 'remainingAmount' => $total - $paid, 'status' => self::status($paid, $total),
            'paymentDate' => $paid > 0 ? now() : null,
            'dueDate' => !empty($d['dueDate']) ? Carbon::parse($d['dueDate']) : self::due((int) $d['year'], $mi === false ? 0 : $mi, 10),
            'paymentMethod' => $d['paymentMethod'] ?? 'Cash',
        ]);
        Notify::users(Notify::idsForStudents([$fee->studentId]), [
            'title' => $paid > 0 ? 'Fee payment recorded' : 'New fee record',
            'message' => $paid > 0
                ? 'A payment of Rs. ' . ClassName::money($paid) . " has been recorded for {$fee->studentName} ({$fee->month} {$fee->year}). Remaining: Rs. " . ClassName::money($total - $paid) . '.'
                : "{$fee->month} {$fee->year} fee for {$fee->studentName} is Rs. " . ClassName::money($total) . '.',
            'section' => 'fees', 'relatedType' => 'fee', 'relatedId' => $fee->id, 'actionUrl' => '/fees',
        ]);
        return response()->json(['message' => 'Fee record added successfully', 'fee' => $fee->fresh()], 201);
    }

    public function index() { return response()->json(Fee::orderByDesc('createdAt')->get()); }

    public function byStudent($studentId)
    {
        return response()->json(Fee::where('studentId', $studentId)->orderByDesc('year')->orderByDesc('createdAt')->get());
    }

    public function update(Request $request, $id)
    {
        $fee = Fee::find($id);
        if (!$fee) return response()->json(['message' => 'Fee record not found'], 404);
        $total = $request->has('totalFee') ? $request->input('totalFee') : $fee->totalFee;
        $paid = $request->has('paidAmount') ? $request->input('paidAmount') : $fee->paidAmount;
        if (!is_numeric($total) || !is_numeric($paid) || $total <= 0 || $paid < 0 || $paid > $total) {
            return response()->json(['message' => 'Invalid fee or payment amount'], 400);
        }
        $total = (float) $total; $paid = (float) $paid;
        $fee->fill(['totalFee' => $total, 'paidAmount' => $paid, 'remainingAmount' => $total - $paid,
            'status' => self::status($paid, $total), 'paymentDate' => $paid > 0 ? now() : null]);
        if ($request->input('paymentMethod')) $fee->paymentMethod = $request->input('paymentMethod');
        $fee->save();
        Notify::users(Notify::idsForStudents([$fee->studentId]), [
            'title' => $fee->status === 'Paid' ? 'Fee fully paid' : 'Fee payment received',
            'message' => "{$fee->studentName}'s {$fee->month} {$fee->year} fee payment is updated. Paid: Rs. " . ClassName::money($fee->paidAmount) . '; remaining: Rs. ' . ClassName::money($fee->remainingAmount) . '.',
            'section' => 'fees', 'relatedType' => 'fee', 'relatedId' => $fee->id, 'actionUrl' => '/fees',
        ]);
        return response()->json(['message' => 'Fee payment updated successfully', 'fee' => $fee]);
    }

    public function destroy($id)
    {
        $fee = Fee::find($id);
        if (!$fee) return response()->json(['message' => 'Fee record not found'], 404);
        $fee->delete();
        return response()->json(['message' => 'Fee record deleted successfully']);
    }
}
