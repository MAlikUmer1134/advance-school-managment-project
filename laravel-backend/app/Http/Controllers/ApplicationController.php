<?php

namespace App\Http\Controllers;

use App\Models\Application;
use App\Models\Student;
use App\Models\Teacher;
use App\Models\Timetable;
use App\Models\User;
use App\Support\AccountAccess;
use App\Support\ClassName;
use App\Support\Notify;
use Illuminate\Http\Request;

class ApplicationController extends Controller
{
    private const CATEGORIES = ['Leave', 'Fee Concession', 'Complaint', 'Request', 'Other'];

    private function notify($ids, string $title, string $message, int $appId): void
    {
        Notify::users($ids, ['title' => $title, 'message' => $message, 'applicationId' => $appId, 'section' => 'applications',
            'relatedType' => 'application', 'relatedId' => $appId, 'actionUrl' => '/applications']);
    }

    private function admins()
    {
        return User::where('role', 'admin')->where('isActive', true)->pluck('id');
    }

    private function teacherUsers($teacherId)
    {
        return User::where('role', 'teacher')->where('isActive', true)->where('linkedTeacherId', $teacherId)->pluck('id');
    }

    private function attachmentError($url, string $protocolMsg): ?string
    {
        if (!$url) return null;
        if (!filter_var($url, FILTER_VALIDATE_URL)) return 'Attachment must be a valid web link.';
        return ClassName::validWebUrl($url) ? null : $protocolMsg;
    }

    public function options(Request $request)
    {
        $u = $request->user();
        if (!in_array($u->role, ['student', 'parent'], true)) return response()->json(['teachers' => []]);
        if ($u->role === 'student') {
            $student = $u->linkedStudentId ? Student::find($u->linkedStudentId) : null;
        } else {
            $ids = $u->allStudentIds();
            $requested = (int) ($request->query('studentId') ?: ($ids[0] ?? 0));
            if (!in_array($requested, $ids, true)) return response()->json(['message' => 'You cannot select this student.'], 403);
            $student = Student::find($requested);
        }
        if (!$student) return response()->json(['message' => 'Student profile is not linked to this account.'], 409);
        $p = ClassName::split($student->className);
        $teacherIds = Timetable::where('className', $p['className'])->where('section', $p['section'])->pluck('teacherId');
        $teachers = Teacher::select(['id', 'name'])->whereIn('id', $teacherIds)->orderBy('name')->get();
        return response()->json(['teachers' => $teachers, 'student' => ['_id' => (string) $student->id, 'name' => $student->name, 'className' => $student->className]]);
    }

    public function store(Request $request)
    {
        $u = $request->user();
        $category = $request->input('category', 'Other');
        $subject = trim((string) $request->input('subject', ''));
        $message = trim((string) $request->input('message', ''));
        $attachment = (string) $request->input('attachmentUrl', '');
        $studentId = $request->input('studentId');
        if (!$subject || !$message) return response()->json(['message' => 'Subject and application details are required.'], 400);
        if ($err = $this->attachmentError($attachment, 'Only HTTP/HTTPS attachment links are allowed.')) return response()->json(['message' => $err], 400);
        if (!in_array($category, self::CATEGORIES, true)) return response()->json(['message' => 'Invalid application category.'], 400);

        $student = null; $receiverTeacher = null; $receiverRole = 'admin'; $receiverName = 'School Admin';
        if ($u->role === 'teacher') {
            if (!Teacher::find($u->linkedTeacherId)) return response()->json(['message' => 'Teacher profile not found.'], 404);
            $receiverName = User::where('role', 'admin')->where('isActive', true)->orderBy('createdAt')->value('name') ?: 'School Admin';
        } elseif (in_array($u->role, ['student', 'parent'], true)) {
            if ($u->role === 'student') {
                if (!$u->linkedStudentId || (int) ($studentId ?: $u->linkedStudentId) !== $u->linkedStudentId) {
                    return response()->json(['message' => 'Invalid student selection.'], 403);
                }
                $student = Student::find($u->linkedStudentId);
            } else {
                if (!$studentId || !in_array((int) $studentId, $u->allStudentIds(), true)) {
                    return response()->json(['message' => 'You can submit applications only for your linked children.'], 403);
                }
                $student = Student::find($studentId);
            }
            if (!$student) return response()->json(['message' => 'Student record not found.'], 404);
            $tid = $request->input('receiverTeacherId');
            if (!ClassName::isId($tid)) return response()->json(['message' => 'Please select a teacher.'], 400);
            $teacher = Teacher::find($tid);
            if (!$teacher) return response()->json(['message' => 'Selected teacher was not found.'], 404);
            $p = ClassName::split($student->className);
            if (!Timetable::where(['className' => $p['className'], 'section' => $p['section'], 'teacherId' => $teacher->id])->exists()) {
                return response()->json(['message' => 'You can send applications only to a teacher assigned to your class.'], 403);
            }
            $receiverTeacher = $teacher; $receiverRole = 'teacher'; $receiverName = $teacher->name;
        } else {
            return response()->json(['message' => 'This account cannot submit applications.'], 403);
        }

        $app = new Application([
            'applicantUserId' => $u->id, 'applicantName' => $u->name, 'applicantRole' => $u->role,
            'studentId' => $student?->id, 'studentName' => $student?->name ?? '', 'category' => $category,
            'subject' => $subject, 'message' => $message, 'attachmentUrl' => $attachment, 'receiverRole' => $receiverRole,
            'receiverTeacherId' => $receiverTeacher?->id, 'receiverName' => $receiverName, 'status' => 'Pending', 'response' => '', 'history' => [],
        ]);
        $app->addHistory('Submitted', 'Application submitted successfully.', $u);
        $app->save();
        $recipients = $receiverRole === 'teacher' ? $this->teacherUsers($receiverTeacher->id) : $this->admins();
        $this->notify($recipients, 'New application received', "{$u->name} submitted: {$app->subject}", $app->id);
        return response()->json(['message' => 'Application submitted successfully.', 'application' => $app->fresh()], 201);
    }

    public function mine(Request $request)
    {
        return response()->json(Application::where('applicantUserId', $request->user()->id)->orderByDesc('createdAt')->limit(200)->get());
    }

    /** null = teacher profile missing, false = role has no inbox. */
    private function inboxQuery(User $u, bool $pendingOnly)
    {
        if ($u->role === 'admin') {
            $q = Application::where('receiverRole', 'admin');
            return $pendingOnly ? $q->whereIn('status', ['Pending', 'Forwarded']) : $q;
        }
        if ($u->role === 'teacher') {
            $t = Teacher::find($u->linkedTeacherId);
            if (!$t) return null;
            $q = Application::where('receiverRole', 'teacher')->where('receiverTeacherId', $t->id);
            return $pendingOnly ? $q->where('status', 'Pending') : $q;
        }
        return false;
    }

    public function inbox(Request $request)
    {
        $q = $this->inboxQuery($request->user(), false);
        if ($q === null) return response()->json(['message' => 'Teacher profile not found.'], 404);
        if ($q === false) return response()->json(['message' => 'Only teachers and admins can access the application inbox.'], 403);
        return response()->json($q->orderByDesc('createdAt')->limit(500)->get());
    }

    public function pendingCount(Request $request)
    {
        $q = $this->inboxQuery($request->user(), true);
        if ($q === null) return response()->json(['message' => 'Teacher profile not found.'], 404);
        return response()->json(['count' => $q === false ? 0 : $q->count()]);
    }

    public function respond(Request $request, $id)
    {
        $u = $request->user();
        if (!ctype_digit((string) $id)) return response()->json(['message' => 'Invalid application.'], 400);
        $action = $request->input('action');
        $note = trim((string) $request->input('note', ''));
        if (!in_array($action, ['Under Review', 'Approved', 'Rejected', 'Changes Requested', 'Forwarded'], true)) {
            return response()->json(['message' => 'Invalid response action.'], 400);
        }
        $app = Application::find($id);
        if (!$app) return response()->json(['message' => 'Application not found.'], 404);
        if ($u->role === 'teacher') {
            $t = Teacher::find($u->linkedTeacherId);
            if (!$t || $app->receiverRole !== 'teacher' || $app->receiverTeacherId !== $t->id) {
                return response()->json(['message' => 'This application is not assigned to you.'], 403);
            }
        } elseif ($u->role === 'admin') {
            if ($app->receiverRole !== 'admin') return response()->json(['message' => 'This application is not in the admin inbox.'], 403);
        } else {
            return response()->json(['message' => 'You cannot respond to applications.'], 403);
        }
        if (in_array($app->status, ['Approved', 'Rejected'], true)) return response()->json(['message' => 'This application is already closed.'], 400);
        if (in_array($action, ['Rejected', 'Changes Requested'], true) && !$note) return response()->json(['message' => 'Please add a reason or response note.'], 400);
        if ($action === 'Forwarded' && $u->role !== 'teacher') return response()->json(['message' => 'Only teachers can forward applications to admin.'], 400);

        $app->status = $action;
        $app->response = $note;
        if ($action === 'Forwarded') {
            $app->receiverRole = 'admin'; $app->receiverTeacherId = null; $app->receiverName = 'School Admin';
        }
        $app->addHistory($action, $note, $u);
        $app->save();
        $recipients = [$app->applicantUserId, ...($app->studentId ? Notify::idsForStudents([$app->studentId]) : [])];
        $this->notify($recipients, 'Application status updated', "{$app->applicationNumber}: $action" . ($note ? " — $note" : ''), $app->id);
        if ($action === 'Forwarded') {
            $this->notify($this->admins(), 'Application forwarded to Admin', "{$app->applicationNumber} needs admin review.", $app->id);
        }
        return response()->json(['message' => 'Application ' . strtolower($action) . ' successfully.', 'application' => $app]);
    }

    public function appeal(Request $request, $id)
    {
        $u = $request->user();
        $app = Application::find($id);
        if (!$app) return response()->json(['message' => 'Application not found.'], 404);
        if ($app->applicantUserId !== $u->id) return response()->json(['message' => 'You can appeal only your own application.'], 403);
        if ($app->status !== 'Rejected') return response()->json(['message' => 'Only rejected applications can be appealed.'], 400);
        if ($app->receiverRole === 'admin' || $app->appealedAt) {
            return response()->json(['message' => 'This application has already reached admin or has been appealed.'], 400);
        }
        $note = trim((string) $request->input('note', ''));
        if (!$note) return response()->json(['message' => 'Please explain why you are appealing.'], 400);
        $app->fill(['receiverRole' => 'admin', 'receiverTeacherId' => null, 'receiverName' => 'School Admin', 'status' => 'Pending',
            'appealedAt' => now(), 'response' => 'Appealed to Admin']);
        $app->addHistory('Appealed to Admin', $note, $u);
        $app->save();
        $this->notify($this->admins(), 'Application appeal received', "{$app->applicationNumber} has been appealed for admin review.", $app->id);
        return response()->json(['message' => 'Your appeal has been sent to the Admin.', 'application' => $app]);
    }

    public function notifications(Request $request)
    {
        $items = AccountAccess::inbox($request->user())
            ->where(fn ($q) => $q->where('section', 'applications')->orWhereNotNull('applicationId'))
            ->orderByDesc('createdAt')->limit(30)->get();
        return response()->json($items);
    }

    public function readNotification(Request $request, $id)
    {
        if (!ctype_digit((string) $id)) return response()->json(['message' => 'Invalid notification.'], 400);
        $item = AccountAccess::inbox($request->user())->whereKey($id)->first();
        if (!$item) return response()->json(['message' => 'Notification not found.'], 404);
        $item->update(['isRead' => true]);
        return response()->json($item);
    }

    public function resubmit(Request $request, $id)
    {
        $u = $request->user();
        $app = Application::find($id);
        if (!$app) return response()->json(['message' => 'Application not found.'], 404);
        if ($app->applicantUserId !== $u->id) return response()->json(['message' => 'You can update only your own application.'], 403);
        if ($app->status !== 'Changes Requested') return response()->json(['message' => 'This application is not awaiting changes.'], 400);
        $subject = trim((string) $request->input('subject', ''));
        $message = trim((string) $request->input('message', ''));
        $attachment = (string) $request->input('attachmentUrl', '');
        if (!$subject || !$message) return response()->json(['message' => 'Subject and details are required.'], 400);
        if ($err = $this->attachmentError($attachment, 'Only HTTP/HTTPS links are allowed.')) return response()->json(['message' => $err], 400);
        $app->fill(['subject' => $subject, 'message' => $message, 'attachmentUrl' => $attachment, 'status' => 'Pending',
            'response' => 'Applicant updated the application.']);
        $app->addHistory('Updated & Resubmitted', 'Applicant updated the requested information.', $u);
        $app->save();
        $recipients = $app->receiverRole === 'teacher' ? $this->teacherUsers($app->receiverTeacherId) : $this->admins();
        $this->notify($recipients, 'Application updated', "{$app->applicationNumber} has been updated and resubmitted.", $app->id);
        return response()->json(['message' => 'Application updated and resubmitted successfully.', 'application' => $app]);
    }
}
