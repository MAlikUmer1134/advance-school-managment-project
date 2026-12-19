<?php

namespace App\Models;

class SchoolClass extends BaseModel
{
    protected $table = 'classes';
    protected $casts = ['capacity' => 'integer'];
}
