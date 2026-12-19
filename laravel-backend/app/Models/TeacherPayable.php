<?php

namespace App\Models;

class TeacherPayable extends BaseModel
{
    protected $table = 'teacher_payables';
    protected $casts = ['teacherId' => 'integer', 'amount' => 'float', 'paidAmount' => 'float'];
}
