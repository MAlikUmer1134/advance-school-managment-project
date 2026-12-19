<?php

namespace App\Http\Controllers;

use App\Models\Student;
use App\Models\Teacher;
use App\Models\Timetable;
use App\Models\User;
use App\Support\ClassName;
use App\Support\Notify;
use Illuminate\Http\Request;

class TimetableController extends Controller
{
    private const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    private function input(Request $r): ?array
    {
        if (!ClassName::isId($r->input('teacherId')) || !($t = Teacher::find($r->input('teacherId')))) return null;
        $d = [];
        foreach (['className', 'section', 'day', 'subject', 'startTime', 'endTime'] as $k) {
            $v = $r->input($k);
            if (!is_string($v) || !trim($v)) return null;
            $d[$k] = trim($v);
        }
        if (!in_array($d['day'], self::DAYS, true)) return null;
        foreach (['startTime', 'endTime'] as $k) if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $d[$k])) return null;
        return $d + ['teacherId' => $t->id, 'teacher' => $t->name, 'roomNumber' => trim((string) $r->input('roomNumber', ''))];
    }

    private function notify(Timetable $e, string $title): void
    {
        $students = Student::where('className', "{$e->className}-{$e->section}")->pluck('id');
        $teacherUsers = User::where('role', 'teacher')->where('isActive', true)->where('linkedTeacherId', $e->teacherId)->pluck('id');
        Notify::users([...Notify::idsForStudents($students), ...$teacherUsers], [
            'title' => $title, 'message' => "{$e->subject} timetable: {$e->day}, {$e->startTime}-{$e->endTime}, Class {$e->className}-{$e->section}.",
            'section' => 'timetable', 'relatedType' => 'timetable', 'relatedId' => $e->id, 'actionUrl' => '',
        ]);
    }

    public function index(Request $request)
    {
        $q = Timetable::query();
        foreach (['className', 'section', 'day'] as $k) if ($request->query($k)) $q->where($k, $request->query($k));
        return response()->json($q->orderBy('day')->orderBy('startTime')->get());
    }

    public function save(Request $request, $id = null)
    {
        $d = $this->input($request);
        if (!$d) return response()->json(['message' => 'Complete all fields and select a valid teacher.'], 400);
        if ($d['startTime'] >= $d['endTime']) return response()->json(['message' => 'End time must be later than start time.'], 400);
        $overlap = Timetable::where('day', $d['day'])->where('startTime', '<', $d['endTime'])->where('endTime', '>', $d['startTime'])
            ->where(function ($q) use ($d) {
                $q->where(fn ($c) => $c->where('className', $d['className'])->where('section', $d['section']))
                  ->orWhere('teacherId', $d['teacherId']);
                if ($d['roomNumber'] !== '') $q->orWhere('roomNumber', $d['roomNumber']);
            })
            ->when($id, fn ($q) => $q->where('id', '!=', $id))->exists();
        if ($overlap) return response()->json(['message' => 'A period overlaps for this class, teacher or room.'], 409);
        if ($id) {
            $entry = Timetable::find($id);
            if (!$entry) return response()->json(['message' => 'Timetable entry not found.'], 404);
            $entry->update($d);
        } else {
            $entry = Timetable::create($d)->fresh();
        }
        $this->notify($entry, $id ? 'Timetable updated' : 'New timetable period');
        return response()->json(['message' => 'Timetable period saved.', 'entry' => $entry], $id ? 200 : 201);
    }

    public function destroy($id)
    {
        $e = Timetable::find($id);
        if (!$e) return response()->json(['message' => 'Timetable entry not found'], 404);
        $e->delete();
        return response()->json(['message' => 'Timetable entry deleted successfully']);
    }
}
