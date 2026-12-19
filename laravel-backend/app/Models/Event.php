<?php

namespace App\Models;

class Event extends BaseModel
{
    protected $table = 'events';
    protected $hidden = ['pendingDeletes'];
    protected $casts = [
        'eventDate' => 'datetime',
        'highlights' => 'array',
        'photos' => 'array',
        'pendingDeletes' => 'array',
        'deletionPending' => 'boolean',
        'createdBy' => 'integer',
    ];

    // Never serialize a storage location; photos are always served through the authorised route.
    public function toArray(): array
    {
        $data = parent::toArray();
        $data['cleanupPending'] = (bool) (count($this->pendingDeletes ?? []) || $this->deletionPending);
        $data['highlights'] = $this->highlights ?? [];
        $data['photos'] = array_map(fn ($p) => [
            'filename' => $p['filename'],
            'url' => '/api/events/' . $this->id . '/photos/' . rawurlencode($p['filename']),
        ], $this->photos ?? []);
        return $data;
    }
}
