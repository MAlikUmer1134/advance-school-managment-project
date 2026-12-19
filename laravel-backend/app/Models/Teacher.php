<?php

namespace App\Models;

class Teacher extends BaseModel
{
    protected $table = 'teachers';
    protected $casts = ['monthlySalary' => 'float', 'joiningDate' => 'datetime'];
}
