<?php

namespace App\Models;

use DateTimeInterface;
use Illuminate\Database\Eloquent\Model;

/**
 * Shared behaviour for every converted collection:
 * camelCase timestamps, "_id" in JSON (the React UI reads item._id), ISO dates like MongoDB.
 */
abstract class BaseModel extends Model
{
    const CREATED_AT = 'createdAt';
    const UPDATED_AT = 'updatedAt';

    protected $guarded = ['id', 'createdAt', 'updatedAt'];

    protected function serializeDate(DateTimeInterface $date): string
    {
        return \Carbon\Carbon::instance($date)->utc()->format('Y-m-d\TH:i:s.v\Z');
    }

    public function toArray(): array
    {
        return ['_id' => $this->getKey()] + parent::toArray();
    }
}
