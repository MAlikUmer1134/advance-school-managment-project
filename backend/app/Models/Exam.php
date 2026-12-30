<?php

namespace App\Models;

class Exam extends Record
{
    protected $hidden = ['assigned_teachers', 'assignedTeachers'];

    public function assignedTeachers()
    {
        return $this->belongsToMany(Teacher::class, 'exam_teacher', 'exams', 'teachers');
    }
}
