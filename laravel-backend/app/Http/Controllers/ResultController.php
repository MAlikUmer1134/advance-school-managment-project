<?php

namespace App\Http\Controllers;

use App\Models\Exam;
use App\Models\Result;
use App\Models\Student;
use App\Support\ClassName;
use App\Support\Notify;
use Illuminate\Http\Request;

class ResultController extends Controller
{
    public function store(Request $request)
    {
        $studentId = $request->input('studentId'); $examId = $request->input('examId'); $marks = $request->input('obtainedMarks');
        if (!$studentId || !$examId || $marks === null) return response()->json(['message' => 'Student ID, Exam ID and obtained marks are required'], 400);
        if (!ClassName::isId($studentId) || !ClassName::isId($examId)) return response()->json(['message' => 'Invalid Student ID or Exam ID'], 400);
        $student = Student::find($studentId); $exam = Exam::find($examId);
        if (!$student || !$exam) return response()->json(['message' => 'Student or Exam not found'], 404);
        $parts = explode('-', (string) $student->className);
        if (trim($parts[0] ?? '') !== $exam->className || trim($parts[1] ?? '') !== $exam->section) {
            return response()->json(['message' => 'This student does not belong to the exam class and section'], 400);
        }
        if (!is_numeric($marks) || $marks < 0 || $marks > $exam->totalMarks) return response()->json(['message' => 'Obtained marks must be between 0 and total marks'], 400);
        if (Result::where('studentId', $student->id)->where('examId', $exam->id)->exists()) return response()->json(['message' => 'Result already exists for this student and exam'], 400);
        $pct = round($marks / $exam->totalMarks * 100, 2);
        $grade = ClassName::grade($pct);
        $result = Result::create([
            'studentId' => $student->id, 'examId' => $exam->id, 'studentName' => $student->name, 'rollNumber' => $student->rollNumber,
            'examName' => $exam->examName, 'subject' => $exam->subject, 'className' => $exam->className, 'section' => $exam->section,
            'totalMarks' => $exam->totalMarks, 'obtainedMarks' => (float) $marks, 'percentage' => $pct, 'grade' => $grade,
            'remarks' => $request->input('remarks') ?: '',
        ]);
        Notify::users(Notify::idsForStudents([$student->id]), ['title' => 'Exam result published',
            'message' => "{$exam->examName} result for {$student->name}: " . (0 + $marks) . '/' . (0 + $exam->totalMarks) . " ($grade).",
            'section' => 'results', 'relatedType' => 'result', 'relatedId' => $result->id, 'actionUrl' => '/results']);
        return response()->json(['message' => 'Result added successfully', 'result' => $result->fresh()], 201);
    }

    public function index() { return response()->json(Result::orderByDesc('createdAt')->get()); }

    public function byStudent($studentId) { return response()->json(Result::where('studentId', $studentId)->orderByDesc('createdAt')->get()); }

    public function update(Request $request, $id)
    {
        $r = Result::find($id);
        if (!$r) return response()->json(['message' => 'Result not found'], 404);
        $marks = $request->input('obtainedMarks');
        if ($marks === null || !is_numeric($marks) || $marks < 0 || $marks > $r->totalMarks) return response()->json(['message' => 'Please enter valid obtained marks'], 400);
        $pct = round($marks / $r->totalMarks * 100, 2);
        $r->fill(['obtainedMarks' => (float) $marks, 'percentage' => $pct, 'grade' => ClassName::grade($pct)]);
        if ($request->has('remarks')) $r->remarks = (string) $request->input('remarks');
        $r->save();
        Notify::users(Notify::idsForStudents([$r->studentId]), ['title' => 'Exam result updated',
            'message' => "{$r->examName} result has been updated: " . (0 + $marks) . '/' . (0 + $r->totalMarks) . " ({$r->grade}).",
            'section' => 'results', 'relatedType' => 'result', 'relatedId' => $r->id, 'actionUrl' => '/results']);
        return response()->json(['message' => 'Result updated successfully', 'result' => $r]);
    }

    public function destroy($id)
    {
        $r = Result::find($id);
        if (!$r) return response()->json(['message' => 'Result not found'], 404);
        $r->delete();
        return response()->json(['message' => 'Result deleted successfully']);
    }
}
