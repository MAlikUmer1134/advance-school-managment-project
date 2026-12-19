<?php

namespace App\Models;

class Student extends BaseModel
{
    protected $table = 'students';
    protected $casts = ['monthlyFee' => 'float'];
}
