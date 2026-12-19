<?php

namespace App\Support;

use App\Models\Notification;
use App\Models\User;
use Illuminate\Support\Collection;

class Notify
{
    public static function users(iterable $userIds, array $payload = []): int
    {
        $ids = collect($userIds)->filter()->map(fn ($id) => (int) $id)->filter()->unique();
        foreach ($ids as $userId) {
            Notification::create([
                'userId' => $userId,
                'title' => $payload['title'] ?? 'School update',
                'message' => $payload['message'] ?? 'You have a new update.',
                'section' => $payload['section'] ?? 'general',
                'relatedType' => $payload['relatedType'] ?? '',
                'relatedId' => $payload['relatedId'] ?? null,
                'actionUrl' => $payload['actionUrl'] ?? '',
                'applicationId' => $payload['applicationId']
                    ?? (($payload['relatedType'] ?? '') === 'application' ? ($payload['relatedId'] ?? null) : null),
            ]);
        }
        return $ids->count();
    }

    /** Active student/parent accounts linked to any of the given students. */
    public static function usersForStudents(iterable $studentIds, array $roles = ['student', 'parent']): Collection
    {
        $ids = collect($studentIds)->filter()->map(fn ($id) => (int) $id)->unique()->values();
        if ($ids->isEmpty()) return collect();
        return User::where('isActive', true)->whereIn('role', $roles)->where(function ($q) use ($ids) {
            $q->whereIn('linkedStudentId', $ids);
            foreach ($ids as $id) $q->orWhereJsonContains('linkedStudentIds', $id);
        })->get();
    }

    public static function idsForStudents(iterable $studentIds, array $roles = ['student', 'parent']): array
    {
        return self::usersForStudents($studentIds, $roles)->pluck('id')->all();
    }
}
