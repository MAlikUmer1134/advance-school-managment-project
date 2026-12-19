<?php

namespace App\Models;

class User extends BaseModel
{
    protected $table = 'users';
    protected $hidden = ['password'];
    protected $casts = [
        'isActive' => 'boolean',
        'sessionVersion' => 'integer',
        'notificationsAfter' => 'datetime',
        'linkedStudentId' => 'integer',
        'linkedTeacherId' => 'integer',
        'linkedStudentIds' => 'array',
    ];

    /** Parent/student links as unique integer ids (legacy single link included). */
    public function allStudentIds(): array
    {
        $ids = array_map('intval', $this->linkedStudentIds ?? []);
        if ($this->linkedStudentId) $ids[] = (int) $this->linkedStudentId;
        return array_values(array_unique(array_filter($ids)));
    }

    /** JSON shape of the old populate("linkedStudentId linkedStudentIds linkedTeacherId"). */
    public function toPopulated(): array
    {
        $data = $this->toArray();
        $pick = fn ($m, $keys) => $m ? ['_id' => $m->id] + $m->only($keys) : null;
        $data['linkedStudentId'] = $pick($this->linkedStudentId ? Student::find($this->linkedStudentId) : null, ['name', 'rollNumber', 'className']);
        $ids = array_map('intval', $this->linkedStudentIds ?? []);
        $data['linkedStudentIds'] = $ids ? Student::whereIn('id', $ids)->get()->map(fn ($s) => $pick($s, ['name', 'rollNumber', 'className']))->values()->all() : [];
        $data['linkedTeacherId'] = $pick($this->linkedTeacherId ? Teacher::find($this->linkedTeacherId) : null, ['name', 'email', 'subject']);
        return self::stringIds($data);
    }
}
