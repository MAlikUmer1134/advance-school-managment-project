<?php

namespace App\Http\Controllers;

use App\Models\Notification;
use App\Models\User;
use Illuminate\Support\Facades\DB;

abstract class Controller
{
    protected function data($model, array $input, $partial = false)
    {
        $rules = [];
        $defaults = [];
        foreach ($model::spec() as $key => $field) {
            $rule = match ($field['type']) {
                'Array' => 'array','Boolean' => 'boolean','Number' => 'numeric|min:0','Date' => 'date','ObjectId' => 'string|size:24',
                default => 'string|max:'.(in_array($key, ['description', 'message', 'notes', 'remarks', 'address', 'attachmentUrl', 'resourceUrl', 'salaryNotes', 'response']) ? 12000 : 191)
            };
            if (! empty($field['values'])) {
                $rule .= '|in:'.implode(',', $field['values']);
            }
            if ($key === 'email' && ! empty($input[$key])) {
                $rule .= '|email';
                $input[$key] = strtolower((string) $input[$key]);
            }
            if (! $partial && isset($field['default'])) {
                $defaults[$key] = $field['default'];
            }
            if (! $partial && $field['type'] === 'Array') {
                $defaults[$key] = [];
            }
            $rules[$key] = ($partial ? 'sometimes|' : '').($field['required'] ? 'required|' : 'nullable|').$rule;
        }

        return validator($input + $defaults, $rules)->validate();
    }

    protected function notify($users, $section, $title, $message, $id = null)
    {
        foreach (collect($users)->unique() as $userId) {
            Notification::create(compact('userId', 'section', 'title', 'message') + ['relatedId' => $id, 'applicationId' => $section === 'applications' ? $id : null, 'isRead' => false, 'relatedType' => $section, 'actionUrl' => '/'.$section]);
        }
    }

    protected function recipients($ids)
    {
        return User::where('isActive', true)->whereIn('role', ['student', 'parent'])->where(fn ($q) => $q->whereIn('linkedStudentId', $ids)->orWhereIn('_id', DB::table('parent_student')->select('users')->whereIn('students', $ids)))->pluck('_id');
    }

    protected function group($student)
    {
        $parts = explode('-', $student->className);
        $section = count($parts) > 1 ? array_pop($parts) : '';

        return ['className' => trim(implode('-', $parts)), 'section' => trim($section)];
    }

    protected function status($paid, $total)
    {
        return $paid <= 0 ? 'Pending' : ($paid >= $total ? 'Paid' : 'Partial');
    }

    protected function result($student, $exam, $marks, $remarks)
    {
        abort_unless($this->group($student) == $exam->only('className', 'section'), 422, 'The student is not in this exam class.');
        abort_unless(is_numeric($marks) && $marks >= 0 && $marks <= $exam->totalMarks, 422, 'Enter marks within the exam total.');
        $p = round(100 * $marks / $exam->totalMarks, 2);

        return $exam->only('examName', 'subject', 'className', 'section', 'totalMarks') + ['studentName' => $student->name, 'rollNumber' => $student->rollNumber, 'studentId' => $student->_id, 'examId' => $exam->_id, 'obtainedMarks' => $marks, 'percentage' => $p, 'grade' => match (true) {
            $p >= 90 => 'A+',$p >= 80 => 'A',$p >= 70 => 'B',$p >= 60 => 'C',$p >= 50 => 'D',default => 'F'
        }, 'remarks' => $remarks ?? ''];
    }
}
