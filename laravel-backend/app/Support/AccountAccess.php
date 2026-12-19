<?php

namespace App\Support;

use App\Models\Student;
use App\Models\Teacher;
use App\Models\User;

class AccountAccess
{
    // Login and every authenticated request enforce the same live links.
    public static function has(?User $user): bool
    {
        if (!$user || !$user->isActive) return false;
        return match ($user->role) {
            'admin' => true,
            'teacher' => $user->linkedTeacherId
                && Teacher::whereKey($user->linkedTeacherId)->exists()
                && !User::where('role', 'teacher')->where('linkedTeacherId', $user->linkedTeacherId)->where('id', '!=', $user->id)->exists(),
            'student' => $user->linkedStudentId && Student::whereKey($user->linkedStudentId)->exists(),
            'parent' => ($ids = $user->allStudentIds()) && Student::whereIn('id', $ids)->exists(),
            default => false,
        };
    }

    /** Notifications visible to this user (older ones may name a child no longer linked). */
    public static function inbox(User $user)
    {
        $q = \App\Models\Notification::where('userId', $user->id);
        if ($user->notificationsAfter) $q->where('createdAt', '>', $user->notificationsAfter);
        return $q;
    }
}
