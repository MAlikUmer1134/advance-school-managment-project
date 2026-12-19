<?php

namespace App\Models;

class TeacherSalary extends BaseModel
{
    protected $table = 'teacher_salaries';
    protected $casts = ['teacherId' => 'integer', 'unpaidDays' => 'integer', 'payments' => 'array', 'basicSalary' => 'float', 'bonus' => 'float', 'deductions' => 'float', 'unpaidDeduction' => 'float', 'advanceRecovery' => 'float', 'advanceGiven' => 'float', 'grossSalary' => 'float', 'netSalary' => 'float', 'paidAmount' => 'float'];
}
