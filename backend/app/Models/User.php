<?php

namespace App\Models;

use Illuminate\Auth\Authenticatable;
use Laravel\Sanctum\HasApiTokens;

class User extends Record implements \Illuminate\Contracts\Auth\Authenticatable
{
    use Authenticatable,HasApiTokens;

    protected $hidden = ['password', 'sessionVersion', 'children', 'notificationsAfter'];

    public function children()
    {
        return $this->belongsToMany(Student::class, 'parent_student', 'users', 'students');
    }

    public function childIds()
    {
        return array_values(array_unique(array_filter([$this->linkedStudentId, ...$this->children->modelKeys()])));
    }

    public function toArray(): array
    {
        return parent::toArray() + ['linkedStudentIds' => $this->childIds()];
    }

    public function allowed(): bool
    {
        return $this->isActive && match ($this->role) {
            'teacher' => Teacher::whereKey($this->linkedTeacherId)->exists(),
            'student' => Student::whereKey($this->linkedStudentId)->exists(),
            'parent' => Student::whereKey($this->childIds())->exists(),
            'admin' => true,default => false
        };
    }

    public function revoke()
    {
        $this->tokens()->delete();
    }
}
