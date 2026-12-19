<?php

namespace App\Models;

class Application extends BaseModel
{
    protected $table = 'applications';
    protected $casts = [
        'history' => 'array',
        'appealedAt' => 'datetime',
        'applicantUserId' => 'integer',
        'studentId' => 'integer',
        'receiverTeacherId' => 'integer',
    ];

    protected static function booted(): void
    {
        static::creating(function (Application $app) {
            if (!$app->applicationNumber) {
                $app->applicationNumber = 'APP-' . substr((string) round(microtime(true) * 1000), -8) . '-' . random_int(10, 99);
            }
        });
    }

    public function addHistory(string $action, string $note, User $user): void
    {
        $history = $this->history ?? [];
        $history[] = ['action' => $action, 'note' => $note, 'byUserId' => $user->id, 'byName' => $user->name,
            'byRole' => $user->role, 'at' => now()->utc()->format('Y-m-d\TH:i:s.v\Z')];
        $this->history = $history;
    }
}
