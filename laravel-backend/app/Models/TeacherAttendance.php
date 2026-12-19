<?php

namespace App\Models;

class TeacherAttendance extends BaseModel
{
    protected $table = 'teacher_attendances';
    protected $casts = ['teacherId' => 'integer'];
}
