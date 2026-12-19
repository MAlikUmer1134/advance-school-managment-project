<?php

namespace App\Support;

use App\Models\Event;
use App\Models\Student;
use App\Models\Teacher;
use App\Models\Timetable;
use App\Models\User;

class EventAccess
{
    public const PUBLIC = ['status' => 'Published', 'audience' => 'All', 'className' => 'All Classes'];

    public static function isPublic(Event $e): bool
    {
        foreach (self::PUBLIC as $k => $v) if ($e->$k !== $v) return false;
        return true;
    }

    public static function canView(Event $event, ?User $user): bool
    {
        if (self::isPublic($event) || $user?->role === 'admin') return true;
        if (!$user || $event->status !== 'Published') return false;
        $audience = ['teacher' => 'Teachers', 'student' => 'Students', 'parent' => 'Parents'][$user->role] ?? null;
        if (!$audience || !in_array($event->audience, ['All', $audience], true)) return false;
        if ($user->role === 'teacher') {
            if (!$user->linkedTeacherId || !($t = Teacher::find($user->linkedTeacherId))) return false;
            return $event->className === 'All Classes'
                || Timetable::where('teacherId', $t->id)->where('className', $event->className)->exists();
        }
        $ids = $user->role === 'parent' ? $user->allStudentIds() : array_filter([$user->linkedStudentId]);
        if (!$ids) return false;
        foreach (Student::whereIn('id', $ids)->pluck('className') as $cls) {
            $parts = explode('-', $cls);
            $grade = count($parts) > 1 ? implode('-', array_slice($parts, 0, -1)) : $cls;
            if ($event->className === 'All Classes' || $event->className === $grade) return true;
        }
        return false;
    }
}
