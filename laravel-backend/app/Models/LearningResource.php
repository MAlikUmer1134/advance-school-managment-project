<?php

namespace App\Models;

class LearningResource extends BaseModel
{
    protected $table = 'learning_resources';
    protected $casts = ['teacherId' => 'integer', 'isPublished' => 'boolean'];
}
