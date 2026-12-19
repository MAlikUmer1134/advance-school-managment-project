<?php

namespace App\Models;

class Result extends BaseModel
{
    protected $table = 'results';
    protected $casts = ['studentId' => 'integer', 'examId' => 'integer', 'totalMarks' => 'float', 'obtainedMarks' => 'float', 'percentage' => 'float'];
}
