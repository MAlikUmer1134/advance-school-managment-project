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
        return self::stringIds(['_id' => $this->getKey()] + parent::toArray());
    }

    /**
     * MongoDB ObjectIds reached the React UI as strings and the UI compares them with ===
     * (e.g. select values vs item._id). Emit every id / foreign key as a string to keep that contract.
     */
    public static function stringIds(array $data): array
    {
        foreach ($data as $key => $value) {
            $isIdKey = is_string($key) && preg_match('/^(id|_id|createdBy|byUserId|[a-zA-Z]+Id)$/', $key);
            $isIdList = is_string($key) && preg_match('/^[a-zA-Z]+Ids$/', $key);
            if ($isIdKey && is_int($value)) {
                $data[$key] = (string) $value;
            } elseif ($isIdList && is_array($value)) {
                $data[$key] = array_map(fn ($v) => is_int($v) ? (string) $v : $v, $value);
            } elseif (is_array($value)) {
                $data[$key] = self::stringIds($value);
            }
        }
        return $data;
    }
}
