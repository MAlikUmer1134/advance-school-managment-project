<?php

namespace App\Models;

class Attendance extends BaseModel
{
    protected $table = 'attendances';
    protected $casts = ['studentId' => 'integer'];
}
