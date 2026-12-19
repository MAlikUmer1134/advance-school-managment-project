<?php

namespace App\Models;

class Notification extends BaseModel
{
    protected $table = 'notifications';
    protected $casts = ['userId' => 'integer', 'relatedId' => 'integer', 'applicationId' => 'integer', 'isRead' => 'boolean'];
}
