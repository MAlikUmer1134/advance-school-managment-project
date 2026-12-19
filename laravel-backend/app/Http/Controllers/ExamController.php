<?php

namespace App\Http\Controllers;

use App\Models\Exam;
use App\Models\Student;
use App\Models\Timetable;
use App\Support\Notify;
use Illuminate\Http\Request;

class ExamController extends Controller
{
    private const FIELDS = ['examName', 'subject', 'className', 'section', 'examDate', 'totalMarks', 'examType', 'quizTime', 'description'];

    private function notify(Exam $exam, string $title = 'New exam scheduled'): void
    {
        $ids = Student::where('className', "{$exam->className}-{$exam->section}")->pluck('id');
        Notify::users(Notify::idsForStudents($ids), [
            'title' => $title, 'message' => "{$exam->examName} ({$exam->subject}) is scheduled for " . $exam->examDate->format('n/j/Y') . '.',
            'section' => 'results', 'relatedType' => 'exam', 'relatedId' => $exam->id, 'actionUrl' => '/results',
        ]);
    }

    private function assignedTeachers($className, $section, $subject): array
    {
        return Timetable::where('className', $className)->where('section', $section)->get()
            ->filter(fn ($p) => strtolower($p->subject) === strtolower((string) $subject))
            ->pluck('teacherId')->unique()->values()->all();
    }

    public function store(Request $request)
    {
        $d = $request->only(self::FIELDS);
        foreach (['examName', 'subject', 'className', 'section', 'examDate'] as $k) if (empty($d[$k])) return response()->json(['message' => 'Please provide all required fields'], 400);
        if (!isset($d['totalMarks'])) return response()->json(['message' => 'Please provide all required fields'], 400);
        if (!is_numeric($d['totalMarks']) || $d['totalMarks'] <= 0) return response()->json(['message' => 'Total marks must be greater than zero'], 400);
        $exam = Exam::create($d + ['teacherIds' => $this->assignedTeachers($d['className'], $d['section'], $d['subject'])]);
        $this->notify($exam->fresh());
        return response()->json(['message' => 'Exam added successfully', 'exam' => $exam->fresh()], 201);
    }

    public function index() { return response()->json(Exam::orderByDesc('examDate')->get()); }

    public function show($id)
    {
        $e = Exam::find($id);
        return $e ? response()->json($e) : response()->json(['message' => 'Exam not found'], 404);
    }

    public function update(Request $request, $id)
    {
        $exam = Exam::find($id);
        if (!$exam) return response()->json(['message' => 'Exam not found'], 404);
        $d = array_filter($request->only(self::FIELDS), fn ($v) => $v !== null);
        if (isset($d['totalMarks']) && (!is_numeric($d['totalMarks']) || $d['totalMarks'] <= 0)) return response()->json(['message' => 'Total marks must be greater than zero'], 400);
        $exam->fill($d);
        $exam->teacherIds = $this->assignedTeachers($exam->className, $exam->section, $exam->subject);
        $exam->save();
        $this->notify($exam, 'Exam schedule updated');
        return response()->json(['message' => 'Exam updated successfully', 'exam' => $exam]);
    }

    public function destroy($id)
    {
        $e = Exam::find($id);
        if (!$e) return response()->json(['message' => 'Exam not found'], 404);
        $e->delete();
        return response()->json(['message' => 'Exam deleted successfully']);
    }
}
