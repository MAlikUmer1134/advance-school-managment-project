<?php

namespace App\Http\Controllers;

use App\Models\Attendance;
use App\Support\Notify;
use Illuminate\Http\Request;

class AttendanceController extends Controller
{
    private const FIELDS = ['studentId', 'studentName', 'rollNumber', 'className', 'section', 'date', 'status'];

    public function store(Request $request)
    {
        $d = $request->only(self::FIELDS);
        foreach (self::FIELDS as $k) if (empty($d[$k])) return response()->json(['message' => 'All required fields must be provided'], 400);
        if (!in_array($d['status'], ['Present', 'Absent', 'Late'], true)) return response()->json(['message' => 'Invalid attendance status'], 400);
        if (Attendance::where('studentId', $d['studentId'])->where('date', $d['date'])->exists()) {
            return response()->json(['message' => 'Attendance already marked for this student on this date.'], 400);
        }
        $a = Attendance::create($d);
        if (in_array($d['status'], ['Absent', 'Late'], true)) {
            Notify::users(Notify::idsForStudents([$d['studentId']]), [
                'title' => $d['status'] === 'Absent' ? 'Student marked absent' : 'Student marked late',
                'message' => "{$d['studentName']} was marked " . strtolower($d['status']) . " on {$d['date']}.",
                'section' => 'attendance', 'relatedType' => 'attendance', 'relatedId' => $a->id, 'actionUrl' => '/attendance',
            ]);
        }
        return response()->json(['message' => 'Attendance marked successfully', 'attendance' => $a->fresh()], 201);
    }

    public function index() { return response()->json(Attendance::orderByDesc('date')->get()); }

    public function filter(Request $request)
    {
        $q = Attendance::query();
        foreach (['date', 'className', 'section'] as $k) if ($request->query($k)) $q->where($k, $request->query($k));
        return response()->json($q->orderByDesc('date')->get());
    }

    public function update(Request $request, $id)
    {
        $a = Attendance::find($id);
        if (!$a) return response()->json(['message' => 'Attendance record not found'], 404);
        $d = $request->only(self::FIELDS);
        if (isset($d['status']) && !in_array($d['status'], ['Present', 'Absent', 'Late'], true)) return response()->json(['message' => 'Invalid attendance status'], 400);
        $a->update($d);
        return response()->json(['message' => 'Attendance updated successfully', 'attendance' => $a]);
    }

    public function destroy($id)
    {
        $a = Attendance::find($id);
        if (!$a) return response()->json(['message' => 'Attendance record not found'], 404);
        $a->delete();
        return response()->json(['message' => 'Attendance deleted successfully']);
    }
}
