<?php

use App\Http\Tenant;
use App\Models\School;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

Artisan::command('school:import {--apply} {--periods= : JSON map of old timetable IDs to verified teacher IDs}', function () {
    $source = config('school.legacy');
    if (! preg_match('/^[a-zA-Z0-9_]+$/D', $source) || strcasecmp(DB::connection()->getDatabaseName(), $source) === 0) {
        throw new RuntimeException('Use separate source and destination databases on the same server.');
    }
    $map = $this->option('periods') ? json_decode(file_get_contents($this->option('periods')), true, 512, JSON_THROW_ON_ERROR) : [];
    $schema = json_decode(file_get_contents(database_path('school.json')), true);
    $links = [];
    $missing = [];
    $totals = [];
    DB::beginTransaction();
    try {
        foreach ($schema as $table => $spec) {
            if (DB::table($table)->exists()) {
                throw new RuntimeException("Destination $table is not empty.");
            }
            $model = 'App\\Models\\'.$spec['name'];
            $count = 0;
            $rows = DB::table($source.'.learnova_'.$table)->orderBy('id')->lazy(250);
            foreach ($rows as $row) {
                $d = json_decode($row->body, true, 512, JSON_THROW_ON_ERROR);
                if (($d['_id'] ?? null) !== $row->id || ! preg_match('/^[a-f0-9]{24}$/iD', $row->id)) {
                    throw new RuntimeException("Invalid ID in $table.");
                }
                $attrs = ['_id' => $row->id];
                if ($table === 'timetables' && empty($d['teacherId'])) {
                    if (empty($map[$row->id])) {
                        throw new RuntimeException("Timetable $row->id needs a verified teacher ID. Supply --periods=map.json.");
                    }
                    $d['teacherId'] = $map[$row->id];
                    $d['teacher'] = Teacher::findOrFail($d['teacherId'])->name;
                }
                if ($table === 'events') {
                    if (! isset($d['className'],$d['audience'],$d['status'])) {
                        $d['status'] = 'Draft';
                    }
                    foreach ([...($d['photos'] ?? []), ...($d['pendingDeletes'] ?? [])] as $p) {
                        $file = $p['filename'] ?? '';
                        if (! preg_match('/^[a-zA-Z0-9_-]+\.(png|jpe?g|webp|gif)$/iD', $file) || ($p['storage'] ?? 'local') !== 'local' || ! Storage::disk('local')->exists('events/'.$file)) {
                            throw new RuntimeException("Check private photo files for event $row->id before importing.");
                        }
                    }
                }
                foreach ($spec['fields'] as $k => $f) {
                    if (! array_key_exists($k, $d)) {
                        continue;
                    }
                    $v = $d[$k];
                    if ($f['type'] === 'Date' && $v) {
                        $v = Carbon::parse($v)->utc();
                    }
                    $attrs[$k] = $v;
                }
                foreach (['createdAt', 'updatedAt'] as $time) {
                    $attrs[$time] = Carbon::parse($d[$time] ?? 'now')->utc();
                }
                $record = new $model;
                $record->forceFill($attrs);
                $record->save();
                if ($record->getKey() !== $row->id) {
                    throw new RuntimeException('ID mismatch');
                }
                if ($table === 'users' && $record->role === 'parent') {
                    $links[] = ['parent_student', $row->id, array_unique(array_filter([...($d['linkedStudentIds'] ?? []), $d['linkedStudentId'] ?? null]))];
                }
                if ($table === 'exams') {
                    $links[] = ['exam_teacher', $row->id, array_unique($d['teacherIds'] ?? [])];
                }
                foreach (['totalFee', 'paidAmount', 'remainingAmount', 'netSalary', 'amount'] as $key) {
                    if (isset($attrs[$key])) {
                        $totals[$table][$key] = ($totals[$table][$key] ?? 0) + round(100 * $attrs[$key]);
                    }
                }
                $count++;
            }
            if (DB::table($table)->count() !== $count) {
                throw new RuntimeException("Count mismatch: $table");
            }
            $this->line("$table $count");
        }
        foreach ($links as [$name,$id,$ids]) {
            foreach ($ids as $target) {
                DB::table($name)->insert($name === 'parent_student' ? ['users' => $id, 'students' => $target] : ['exams' => $id, 'teachers' => $target]);
            }
        }
        foreach ($totals as $table => $cols) {
            foreach ($cols as $key => $value) {
                if (round(DB::table($table)->sum($key) * 100) != $value) {
                    throw new RuntimeException("Balance mismatch: $table $key");
                }
            }
        }
        foreach (['attendances' => 'studentId', 'fees' => 'studentId', 'results' => 'studentId', 'teachersalaries' => 'teacherId', 'teacherpayables' => 'teacherId', 'teacherattendances' => 'teacherId', 'timetables' => 'teacherId', 'learningresources' => 'teacherId'] as $table => $col) {
            $target = $col === 'studentId' ? 'students' : 'teachers';
            if (DB::table($table)->whereNotIn($col, DB::table($target)->select('_id'))->exists()) {
                $missing[] = $table;
            }
        }
        if (DB::table('results')->whereNotIn('examId', DB::table('exams')->select('_id'))->exists()) {
            $missing[] = 'results.examId';
        }
        if ($missing) {
            throw new RuntimeException('Resolve missing historical links in a staging copy: '.implode(', ', $missing));
        }
        if (! User::where(['isActive' => true, 'role' => 'admin'])->exists()) {
            throw new RuntimeException('No active administrator in source.');
        }
        if ($this->option('apply')) {
            DB::commit();
            $this->info('Import committed.');
        } else {
            DB::rollBack();
            $this->info('Dry run passed. No destination records retained.');
        }
    } catch (Throwable $e) {
        DB::rollBack();
        throw $e;
    }
})->purpose('Validate or import a Learnova JSON database into empty Laravel tables');

Artisan::command('platform:password', function () {
    $password = $this->secret('New owner password (12 to 72 bytes)');
    if (strlen($password) < 12 || strlen($password) > 72 || $password !== $this->secret('Repeat password')) {
        throw new RuntimeException('Invalid password or confirmation.');
    }
    $this->line("OWNER_PASSWORD_HASH='".password_hash($password, PASSWORD_BCRYPT)."'");
})->purpose('Generate a quoted owner password hash for the private .env file');

Artisan::command('platform:prepare {database} {--create} {--existing=} {--fee=} {--expiry=}', function () {
    $db = $this->argument('database');
    $pool = config('platform.pool');
    $main = DB::getDefaultConnection();
    if (! config('platform.domain') || ! in_array($db, $pool, true) || ! preg_match('/^[a-zA-Z0-9_]+$/D', $db)
    || count(array_unique(array_map('strtolower', [...$pool, DB::connection()->getDatabaseName()]))) !== count($pool) + 1
    || DB::connection()->getDriverName() !== 'mysql' || DB::connection()->getSchemaBuilder()->hasTable('users')) {
        throw new RuntimeException('Use MySQL, an independent master database and unique SCHOOL_DATABASES.');
    }
    if ($this->call('migrate', ['--path' => 'database/master', '--force' => true]) !== 0) {
        return 1;
    }
    if ($this->option('create')) {
        DB::statement("CREATE DATABASE `{$db}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    }
    $slug = $this->option('existing');
    $registered = DB::table('tenants')->where('db', $db)->exists();
    Tenant::connect($db);
    if (! $registered && ! $slug && DB::connection()->getSchemaBuilder()->getTableListing()) {
        throw new RuntimeException('Use an empty database or explicitly attach a verified existing Laravel school.');
    }
    if ($this->call('migrate', ['--database' => 'tenant', '--force' => true]) !== 0) {
        return 1;
    }
    if ($slug) {
        $data = validator(['slug' => $slug, 'fee' => $this->option('fee'), 'expiry' => $this->option('expiry')], [
            'slug' => 'required|regex:/^[a-z][a-z0-9]{1,29}$/D|not_in:admin,www,mail,ftp,webmail,cpanel,api,webdisk,whm,autodiscover', 'fee' => 'required|integer|min:1|max:99999999', 'expiry' => 'required|date_format:Y-m-d'])->validate();
        Tenant::admin();
        $school = School::first();
        DB::connection($main)->table('tenants')->insert($data + ['grace' => 3, 'name' => $school?->schoolName ?? $slug, 'phone' => $school?->phone, 'db' => $db]);
        $this->info("Copy existing private/events to private/schools/{$slug}/events and verify before switching DNS.");
    }
    $this->info('Prepared '.$db);
})->purpose('Prepare a blank cPanel database or attach an existing Laravel school after backup');
