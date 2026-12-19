<?php

namespace App\Models;

class Exam extends BaseModel
{
    protected $table = 'exams';
    protected $casts = ['examDate' => 'datetime', 'teacherIds' => 'array', 'totalMarks' => 'float', 'createdByTeacherId' => 'integer'];
}
