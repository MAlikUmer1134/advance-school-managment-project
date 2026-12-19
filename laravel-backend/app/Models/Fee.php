<?php

namespace App\Models;

class Fee extends BaseModel
{
    protected $table = 'fees';
    protected $casts = ['studentId' => 'integer', 'year' => 'integer', 'totalFee' => 'float', 'paidAmount' => 'float', 'remainingAmount' => 'float', 'paymentDate' => 'datetime', 'dueDate' => 'datetime'];
}
