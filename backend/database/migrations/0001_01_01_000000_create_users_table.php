<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (json_decode(file_get_contents(database_path('school.json')), true) as $name => $spec) {
            Schema::create($name, function (Blueprint $t) use ($spec, $name) {
                $t->char('_id', 24)->primary();
                foreach ($spec['fields'] as $key => $field) {
                    $column = match ($field['type']) {
                        'Array' => $t->json($key),
                        'Number' => in_array($key, ['capacity', 'year', 'sessionVersion', 'unpaidDays']) ? $t->integer($key) : $t->decimal($key, 16, 2),
                        'Boolean' => $t->boolean($key),
                        'ObjectId' => $t->char($key, 24)->index(),
                        'Date' => $t->dateTime($key, 3),
                        default => in_array($key, ['description', 'message', 'response', 'attachmentUrl', 'resourceUrl', 'notes', 'remarks', 'address', 'salaryNotes']) ? $t->text($key) : $t->string($key, 191)
                    };
                    if (! $field['required']) {
                        $column->nullable();
                    }
                    if (isset($field['default']) && $field['default'] !== '') {
                        $column->default($field['default']);
                    }
                }
                foreach ($spec['unique'] as $keys) {
                    $t->unique($keys);
                }
                if ($name === 'users') {
                    $t->unique('linkedTeacherId');
                }
                $t->dateTime('createdAt', 3)->index();
                $t->dateTime('updatedAt', 3);
            });
        }
        foreach (['parent_student' => ['users', 'students'], 'exam_teacher' => ['exams', 'teachers']] as $name => $pair) {
            Schema::create($name, function (Blueprint $t) use ($pair) {
                foreach ($pair as $target) {
                    $t->char($target, 24);
                    $t->foreign($target)->references('_id')->on($target)->cascadeOnDelete();
                }
                $t->primary($pair);
            });
        }
        Schema::create('personal_access_tokens', function (Blueprint $t) {
            $t->id();
            $t->string('tokenable_type');
            $t->char('tokenable_id', 24);
            $t->index(['tokenable_type', 'tokenable_id']);
            $t->text('name');
            $t->string('token', 64)->unique();
            $t->text('abilities')->nullable();
            $t->timestamp('last_used_at')->nullable();
            $t->timestamp('expires_at')->nullable()->index();
            $t->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['personal_access_tokens', 'exam_teacher', 'parent_student', ...array_keys(json_decode(file_get_contents(database_path('school.json')), true))] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
