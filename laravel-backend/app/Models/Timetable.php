<?php

namespace App\Models;

class Timetable extends BaseModel
{
    protected $table = 'timetables';
    protected $casts = ['teacherId' => 'integer'];
}
