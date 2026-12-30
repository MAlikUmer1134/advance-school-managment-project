<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

abstract class Record extends Model
{
    const CREATED_AT = 'createdAt';

    const UPDATED_AT = 'updatedAt';

    protected $primaryKey = '_id';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $guarded = [];

    protected $dateFormat = 'Y-m-d H:i:s.v';

    protected static function booted(): void
    {
        static::creating(function ($m) {
            $m->_id ??= bin2hex(random_bytes(12));
        });
    }

    public static function spec()
    {
        static $schema;
        $schema ??= json_decode(file_get_contents(database_path('school.json')), true);

        return $schema[(new static)->getTable()]['fields'];
    }

    protected function casts(): array
    {
        static $all;
        $all ??= json_decode(file_get_contents(database_path('school.json')), true);

        return array_map(fn ($v) => match ($v['type']) {
            'Number' => 'float','Boolean' => 'boolean','Date' => 'datetime','Array' => 'array',default => 'string'
        }, $all[$this->getTable()]['fields']);
    }

    public function toArray(): array
    {
        $a = parent::toArray();
        if ($this instanceof Exam) {
            $a['teacherIds'] = $this->assignedTeachers->modelKeys();
        }
        if ($this instanceof Event) {
            $a['cleanupPending'] = ! empty($a['pendingDeletes']) || ! empty($a['deletionPending']);
            unset($a['pendingDeletes']);
            $a['photos'] = array_map(fn ($p) => ['filename' => $p['filename'], 'url' => "/api/events/$this->_id/photos/".rawurlencode($p['filename'])], $a['photos'] ?? []);
        }

        return $a;
    }
}
