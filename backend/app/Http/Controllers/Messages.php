<?php

namespace App\Http\Controllers;

use App\Models\Application;
use App\Models\Notification;
use App\Models\Student;
use App\Models\Teacher;
use App\Models\Timetable;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class Messages extends Controller
{
    private function feed($r)
    {
        $u = $r->user();
        $q = Notification::where('userId', $u->_id);
        if ($u->notificationsAfter) {
            $q->where('createdAt', '>', $u->notificationsAfter->format('Y-m-d H:i:s.v'));
        }
        if ($r->segment(2) === 'applications') {
            $q->where('section', 'applications');
        }

        return $q;
    }

    public function list(Request $r)
    {
        return $this->feed($r)->latest('createdAt')->limit(min(100, max(1, $r->integer('limit', 60))))->get();
    }

    public function counts(Request $r)
    {
        $counts = $this->feed($r)->where('isRead', false)->selectRaw('section, count(*) as n')->groupBy('section')->pluck('n', 'section');

        return ['total' => $counts->sum(), 'bySection' => (object) $counts->all()];
    }

    public function read(Request $r, $id)
    {
        $n = $this->feed($r)->findOrFail($id);
        $n->update(['isRead' => true]);

        return $n;
    }

    public function allRead(Request $r)
    {
        return ['message' => 'All notifications marked as read.', 'modifiedCount' => $this->feed($r)->where('isRead', false)->update(['isRead' => true])];
    }

    public function notice(Request $r)
    {
        $r->validate(['audience' => 'required|in:All,Teachers,Students,Parents', 'title' => 'required|string|max:120', 'message' => 'required|string|max:1500']);
        $q = User::where('isActive', true)->where('role', '!=', 'admin');
        if ($r->audience !== 'All') {
            $q->whereRole(strtolower(rtrim($r->audience, 's')));
        }
        $ids = $q->pluck('_id');
        $this->notify($ids, 'overview', $r->title, $r->message);

        return response()->json(['message' => 'Notice sent to '.$ids->count().' accounts.', 'sent' => $ids->count()], 201);
    }

    public function options(Request $r)
    {
        $u = $r->user();
        if (! in_array($u->role, ['student', 'parent'])) {
            return ['teachers' => []];
        }
        $id = $r->studentId ?: ($u->childIds()[0] ?? null);
        abort_unless(in_array($id, $u->childIds(), true), 403);
        $student = Student::findOrFail($id);
        $teachers = Teacher::whereIn('_id', Timetable::where($this->group($student))->select('teacherId'))->orderBy('name')->get(['_id', 'name']);

        return ['teachers' => $teachers, 'student' => $student->only('_id', 'name', 'className')];
    }

    private function history($a, $u, $action, $note = '')
    {
        $a->history = [...($a->history ?? []), ['action' => $action, 'note' => $note, 'byUserId' => $u->_id, 'byName' => $u->name, 'byRole' => $u->role, 'at' => now()->toISOString()]];
        $a->save();
    }

    private function sendToReceiver($a)
    {
        $q = User::where('role', $a->receiverRole)->where('isActive', true);
        if ($a->receiverRole === 'teacher') {
            $q->where('linkedTeacherId', $a->receiverTeacherId);
        }
        $this->notify($q->pluck('_id'), 'applications', 'Application received', $a->applicationNumber.' — '.$a->subject, $a->_id);
    }

    private function content($r)
    {
        return $r->validate(['subject' => 'required|string|max:191', 'message' => 'required|string|max:12000', 'attachmentUrl' => 'nullable|url:http,https|max:2048']);
    }

    public function submit(Request $r)
    {
        $u = $r->user();
        abort_if($u->role === 'admin', 403);
        $d = $this->content($r) + $r->validate(['category' => 'nullable|in:Leave,Fee Concession,Complaint,Request,Other']);
        $d['category'] ??= 'Other';
        $d += ['applicationNumber' => 'APP-'.strtoupper(bin2hex(random_bytes(6))), 'applicantUserId' => $u->_id, 'applicantRole' => $u->role, 'applicantName' => $u->name, 'status' => 'Pending'];
        if ($u->role === 'teacher') {
            $d += ['receiverRole' => 'admin', 'receiverName' => 'School Admin'];
        } else {
            $o = $this->options($r);
            $t = $o['teachers']->firstWhere('_id', $r->receiverTeacherId);
            abort_unless($t, 403, 'Select an assigned teacher.');
            $d += ['receiverRole' => 'teacher', 'receiverTeacherId' => $t->_id, 'receiverName' => $t->name, 'studentId' => $o['student']['_id'], 'studentName' => $o['student']['name']];
        }

        return DB::transaction(function () use ($d, $u) {
            $a = new Application($d);
            $this->history($a, $u, 'Submitted');
            $this->sendToReceiver($a);

            return response()->json(['message' => 'Application submitted.', 'application' => $a], 201);
        });
    }

    public function mine(Request $r)
    {
        return Application::where('applicantUserId', $r->user()->_id)->latest('createdAt')->get();
    }

    private function received($u)
    {
        abort_unless(in_array($u->role, ['teacher', 'admin']), 403);

        return Application::where('receiverRole', $u->role)->when($u->role === 'teacher', fn ($q) => $q->where('receiverTeacherId', $u->linkedTeacherId));
    }

    public function inbox(Request $r)
    {
        return $this->received($r->user())->latest('createdAt')->limit(500)->get();
    }

    public function pending(Request $r)
    {
        return ['count' => in_array($r->user()->role, ['admin', 'teacher']) ? $this->received($r->user())->whereIn('status', ['Pending', 'Forwarded'])->count() : 0];
    }

    public function respond(Request $r, $id)
    {
        $r->validate(['action' => 'required|in:Approved,Rejected,Changes Requested,Under Review,Forwarded', 'note' => 'nullable|string|max:6000']);

        return DB::transaction(function () use ($r, $id) {
            $u = $r->user();
            $a = $this->received($u)->lockForUpdate()->findOrFail($id);
            abort_if(in_array($a->status, ['Approved', 'Rejected']), 409, 'Application already closed.');
            $action = $r->action;
            abort_if(in_array($action, ['Rejected', 'Changes Requested']) && ! $r->filled('note'), 422, 'Include a reason.');
            if ($action === 'Forwarded') {
                abort_unless($u->role === 'teacher', 403);
                $a->fill(['receiverRole' => 'admin', 'receiverName' => 'School Admin', 'receiverTeacherId' => null]);
                $this->sendToReceiver($a);
            }
            $a->status = $action;
            $a->response = $r->note ?? '';
            $this->history($a, $u, $action, $a->response);
            $this->notify([$a->applicantUserId], 'applications', 'Application '.$action, $a->subject, $id);

            return ['message' => 'Application updated.', 'application' => $a];
        });
    }

    public function edit(Request $r, $id)
    {
        return $this->resubmit($r, $id, false);
    }

    public function appeal(Request $r, $id)
    {
        return $this->resubmit($r, $id, true);
    }

    private function resubmit($r, $id, $appeal)
    {
        return DB::transaction(function () use ($r, $id, $appeal) {
            $u = $r->user();
            $a = Application::where('applicantUserId', $u->_id)->lockForUpdate()->findOrFail($id);
            if ($appeal) {
                abort_unless($a->status === 'Rejected' && ! $a->appealedAt && $a->receiverRole === 'teacher', 409, 'Appeal unavailable.');
                $r->validate(['note' => 'nullable|string|max:6000']);
                $a->fill(['receiverRole' => 'admin', 'receiverTeacherId' => null, 'receiverName' => 'School Admin', 'appealedAt' => now(), 'response' => 'Appealed to Admin']);
            } else {
                abort_unless($a->status === 'Changes Requested', 409, 'Changes were not requested.');
                $a->fill($this->content($r));
                $a->response = 'Applicant updated the application.';
            }
            $a->status = 'Pending';
            $this->history($a,$u,$appeal ? 'Appealed' : 'Updated',$appeal ? $r->note : '');
            $this->sendToReceiver($a);

            return ['message' => 'Application submitted.', 'application' => $a];
        });
    }
}
