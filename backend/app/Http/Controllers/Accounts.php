<?php

namespace App\Http\Controllers;

use App\Models\Student;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

class Accounts extends Controller
{
    public function login(Request $r)
    {
        $r->validate(['email' => 'required|email|max:191', 'password' => 'required|string']);
        $email = strtolower($r->email);
        $key = 'login:'.hash('sha256', config("platform.domain") ? $r->getHost().":".$email : $email);
        foreach (['ip:'.$r->ip() => 100, $key => 10] as $bucket => $limit) {
            if (RateLimiter::hit($bucket, 900) > $limit) {
                return response()->json(['message' => 'Too many login attempts. Try again later.'], 429, ['Retry-After' => RateLimiter::availableIn($bucket)]);
            }
        }
        $u = User::where('email', $email)->first();
        abort_unless($u && password_verify($r->password, $u->password), 401, 'Invalid email or password');
        abort_unless($u->allowed(), 403, 'Check your account and links.');
        RateLimiter::clear($key);

        return ['message' => 'Login successful', 'token' => $u->createToken('learnova', ['*'], now()->addDay())->plainTextToken, 'user' => ['id' => $u->_id] + $u->only('name', 'email', 'role', 'linkedStudentId', 'linkedTeacherId') + ['linkedStudentIds' => $u->childIds()]];
    }

    public function password(Request $r)
    {
        $u = $r->user();
        $r->validate(['currentPassword' => 'required|string', 'newPassword' => 'required|string|min:8|different:currentPassword', 'confirmPassword' => 'required|same:newPassword']);
        abort_unless(password_verify($r->currentPassword, $u->password) && strlen($r->newPassword) <= 72, 422, 'Check the current password and new password length.');
        DB::transaction(function () use ($u, $r) {
            $u->update(['password' => Hash::make($r->newPassword)]);
            $u->revoke();
        });

        return ['message' => 'Password changed successfully. Please sign in again.'];
    }

    public function profile(Request $r)
    {
        $u = $r->user();
        if ($r->isMethod('get')) {
            return $u->only('name', 'email', 'role');
        }
        $d = $r->validate(['name' => 'required|string|max:100', 'email' => 'required|email|max:191']);
        $d['email'] = strtolower($d['email']);
        DB::transaction(function () use ($u, $d) {
            $u->update($d);
            if ($u->role === 'teacher') {
                Teacher::findOrFail($u->linkedTeacherId)->update($d);
            }
            if ($u->role === 'student') {
                Student::findOrFail($u->linkedStudentId)->update($d);
            }
        });

        return ['message' => 'Profile updated successfully.', 'user' => $u->only('name', 'email', 'role')];
    }

    public function populated(User $u)
    {
        $a = $u->toArray();
        $a['linkedTeacherId'] = Teacher::select('_id', 'name', 'email', 'subject')->find($u->linkedTeacherId);
        $a['linkedStudentId'] = Student::select('_id', 'name', 'rollNumber', 'className')->find($u->linkedStudentId);
        $a['linkedStudentIds'] = Student::select('_id', 'name', 'rollNumber', 'className')->whereKey($u->childIds())->get();

        return $a;
    }

    public function index()
    {
        return User::with('children')->latest('createdAt')->get()->map(fn ($u) => $this->populated($u));
    }

    public function create(Request $r)
    {
        $d = $r->validate(['name' => 'required|string|max:191', 'email' => 'required|email|max:191', 'role' => 'required|in:teacher,parent,student', 'password' => 'required|string|min:8', 'linkedStudentIds' => 'nullable|array', 'linkedStudentIds.*' => 'string|exists:students,_id', 'linkedStudentId' => 'nullable|string|exists:students,_id', 'linkedTeacherId' => 'nullable|string|exists:teachers,_id']);
        abort_if(strlen($d['password']) > 72, 422, 'Password exceeds 72 bytes.');
        $ids = array_values(array_unique(array_filter([...($d['linkedStudentIds'] ?? []), $d['linkedStudentId'] ?? null])));
        $role = $d['role'];
        abort_if((in_array($role, ['student', 'parent']) && ! $ids) || ($role === 'teacher' && empty($d['linkedTeacherId'])), 422, 'Select the linked profile.');
        if ($role === 'teacher' || $role === 'student') {
            $profile = $role === 'teacher' ? Teacher::findOrFail($d['linkedTeacherId']) : Student::findOrFail($ids[0]);
            abort_unless(strcasecmp($profile->email, $d['email']) === 0 && mb_strtolower($profile->name) === mb_strtolower($d['name']), 422, 'Name and email must match the selected profile.');
            if ($role === 'student') {
                abort_if(User::where(['role' => 'student', 'linkedStudentId' => $profile->_id])->exists(), 409, 'Student already linked.');
            }
        }
        $u = DB::transaction(function () use ($d, $ids, $role) {
            $user = User::create(['name' => $d['name'], 'email' => strtolower($d['email']), 'role' => $role, 'password' => Hash::make($d['password']), 'isActive' => true, 'linkedTeacherId' => $role === 'teacher' ? $d['linkedTeacherId'] : null, 'linkedStudentId' => in_array($role, ['student', 'parent']) ? $ids[0] : null]);
            if ($role === 'parent') {
                $user->children()->sync($ids);
            }

            return $user->fresh();
        });

        return response()->json(['message' => 'Account created successfully.', 'user' => $this->populated($u)], 201);
    }

    public function link(Request $r, $id, $studentId = null)
    {
        return DB::transaction(function () use ($r, $id, $studentId) {
            $u = User::lockForUpdate()->findOrFail($id);
            if ($r->is('*/status')) {
                abort_if($u->role === 'admin', 422, 'You cannot disable your own account.');
                $u->update($r->validate(['isActive' => 'required|boolean']));
            } elseif ($r->is('*/link-teacher')) {
                abort_unless($u->role === 'teacher', 422);
                $r->validate(['linkedTeacherId' => 'required|string|exists:teachers,_id']);
                $t = Teacher::findOrFail($r->linkedTeacherId);
                abort_if($u->linkedTeacherId && $u->linkedTeacherId !== $t->_id, 409, 'Cannot reassign an existing teacher link.');
                abort_unless(strcasecmp($t->email, $u->email) === 0 && mb_strtolower($t->name) === mb_strtolower($u->name), 422, 'Name and email must match the teacher.');
                $u->update(['linkedTeacherId' => $t->_id]);
            } else {
                abort_unless(in_array($u->role, ['student', 'parent']), 422);
                $ids = $u->childIds();
                if ($studentId) {
                    abort_unless($u->role === 'parent' && in_array($studentId, $ids), 404);
                    $ids = array_values(array_diff($ids, [$studentId]));
                } else {
                    $r->validate(['linkedStudentId' => 'required|string|exists:students,_id']);
                    if ($u->role === 'student') {
                        abort_unless(Student::whereKey($r->linkedStudentId)->where('email', $u->email)->exists(), 422, 'Email does not match student.');
                    }$ids = $u->role === 'parent' ? array_unique([...$ids, $r->linkedStudentId]) : [$r->linkedStudentId];
                }
                if ($u->role === 'parent') {
                    $u->children()->sync($ids);
                }
                $u->update(['linkedStudentId' => $ids[0] ?? null, 'notificationsAfter' => now()]);
            }
            $u->revoke();

            return ['message' => 'Account updated.', 'isActive' => $u->isActive, 'user' => $this->populated($u->fresh())];
        });
    }
}

