<?php

namespace App\Http\Controllers;

use App\Models\Student;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class UserController extends Controller
{
    public function index()
    {
        return response()->json(User::orderByDesc('createdAt')->get()->map->toPopulated()->values());
    }

    public function store(Request $request)
    {
        $name = trim((string) $request->input('name', ''));
        $email = strtolower(trim((string) $request->input('email', '')));
        $password = $request->input('password');
        $role = $request->input('role');
        $linkedStudentId = $request->input('linkedStudentId');
        $requested = is_array($request->input('linkedStudentIds')) ? $request->input('linkedStudentIds') : ($linkedStudentId ? [$linkedStudentId] : []);
        if (!$name || !$email || !$password || !$role) return response()->json(['message' => 'Name, email, password and role are required.'], 400);
        if (!in_array($role, ['teacher', 'student', 'parent'], true)) return response()->json(['message' => 'Select a valid account role.'], 400);
        if (!is_string($password) || strlen($password) < 8 || strlen($password) > 72) return response()->json(['message' => 'Password must be at least 8 characters and at most 72 bytes.'], 400);
        if (User::where('email', $email)->exists()) return response()->json(['message' => 'This email already has an account.'], 409);

        $teacherId = null;
        if ($role === 'teacher') {
            if (!$request->input('linkedTeacherId')) return response()->json(['message' => 'Select the Teacher Management profile to link with this login account.'], 400);
            $t = Teacher::find($request->input('linkedTeacherId'));
            if (!$t) return response()->json(['message' => 'Selected Teacher Management profile was not found.'], 404);
            if (strtolower(trim($t->email)) !== $email) return response()->json(['message' => 'Teacher login email must match the email saved in Teacher Management.'], 400);
            if (strtolower(trim($t->name)) !== strtolower($name)) return response()->json(['message' => 'Teacher account name must match the selected Teacher Management profile.'], 400);
            if (User::where('linkedTeacherId', $t->id)->exists()) return response()->json(['message' => 'That teacher already has a linked account.'], 409);
            $teacherId = $t->id;
        }
        $studentId = null;
        if ($role === 'student') {
            if (!$linkedStudentId) return response()->json(['message' => 'Select an existing Student Management record for this student account.'], 400);
            $s = Student::find($linkedStudentId);
            if (!$s) return response()->json(['message' => 'Selected Student Management record was not found.'], 404);
            if (strtolower(trim($s->email)) !== $email) return response()->json(['message' => 'Student login email must match the email saved in Student Management.'], 400);
            if (strtolower(trim($s->name)) !== strtolower($name)) return response()->json(['message' => 'Student account name must match the selected Student Management record.'], 400);
            if (User::where('role', 'student')->where('linkedStudentId', $s->id)->exists()) return response()->json(['message' => 'This student already has a login account.'], 409);
            $studentId = $s->id;
        }
        $parentIds = array_values(array_unique(array_map('intval', $requested)));
        if ($role === 'parent') {
            if (!$parentIds) return response()->json(['message' => 'Select at least one child/student for this parent account.'], 400);
            if (Student::whereIn('id', $parentIds)->count() !== count($parentIds)) return response()->json(['message' => 'One or more selected student records were not found.'], 404);
        }
        $user = User::create([
            'name' => $name, 'email' => $email, 'password' => Hash::make($password), 'role' => $role,
            'linkedStudentId' => $role === 'student' ? $studentId : null,
            'linkedStudentIds' => $role === 'parent' ? $parentIds : [],
            'linkedTeacherId' => $role === 'teacher' ? $teacherId : null,
        ]);
        return response()->json(['message' => 'Account created successfully.', 'user' => $user->fresh()->toPopulated()], 201);
    }

    public function unlinkStudent($id, $studentId)
    {
        $user = User::find($id);
        if (!$user) return response()->json(['message' => 'Account not found.'], 404);
        if ($user->role !== 'parent') return response()->json(['message' => 'Only parent accounts can have child links removed here.'], 400);
        $current = $user->allStudentIds();
        if (!in_array((int) $studentId, $current, true)) return response()->json(['message' => 'This student is not linked to the selected parent account.'], 404);
        $remaining = array_values(array_filter($current, fn ($v) => $v !== (int) $studentId));
        $user->notificationsAfter = now();
        $user->sessionVersion++;
        $user->linkedStudentIds = $remaining;
        $user->linkedStudentId = $remaining[0] ?? null;
        $user->save();
        return response()->json(['message' => 'Child access removed from this parent account. The student record was not deleted.', 'user' => $user->fresh()->toPopulated()]);
    }

    public function linkStudent(Request $request, $id)
    {
        $sid = $request->input('linkedStudentId');
        if (!$sid) return response()->json(['message' => 'Select a student record.'], 400);
        $user = User::find($id);
        $student = Student::find($sid);
        if (!$user) return response()->json(['message' => 'Account not found.'], 404);
        if (!$student) return response()->json(['message' => 'Student record not found.'], 404);
        if (!in_array($user->role, ['student', 'parent'], true)) return response()->json(['message' => 'Only student and parent accounts can be linked.'], 400);
        if ($user->role === 'student' && strtolower($student->email) !== strtolower($user->email)) {
            return response()->json(['message' => 'Student login email must match the Student Management email.'], 400);
        }
        if ($user->role === 'parent') {
            $user->linkedStudentIds = array_values(array_unique([...$user->allStudentIds(), $student->id]));
            if (!$user->linkedStudentId) $user->linkedStudentId = $student->id;
        } else {
            if ($user->linkedStudentId && $user->linkedStudentId !== $student->id) return response()->json(['message' => 'Existing student links cannot be reassigned.'], 409);
            $user->linkedStudentId = $student->id;
        }
        $user->sessionVersion++;
        $user->save();
        return response()->json(['message' => 'Student record linked successfully.', 'user' => $user->fresh()->toPopulated()]);
    }

    public function linkTeacher(Request $request, $id)
    {
        $user = User::find($id);
        $teacher = Teacher::find($request->input('linkedTeacherId'));
        if (!$user) return response()->json(['message' => 'Account not found.'], 404);
        if ($user->role !== 'teacher') return response()->json(['message' => 'Only teacher accounts can be linked to a teacher profile.'], 400);
        if (!$teacher) return response()->json(['message' => 'Teacher Management profile not found.'], 404);
        if (strtolower(trim($teacher->email)) !== strtolower(trim($user->email))) return response()->json(['message' => 'Teacher login email must match the Teacher Management email.'], 400);
        if (strtolower(trim($teacher->name)) !== strtolower(trim($user->name))) return response()->json(['message' => 'Teacher login name must match the Teacher Management name.'], 400);
        if ($user->linkedTeacherId && $user->linkedTeacherId !== $teacher->id) return response()->json(['message' => 'Existing teacher links cannot be reassigned.'], 409);
        if (User::where('linkedTeacherId', $teacher->id)->where('id', '!=', $user->id)->exists()) return response()->json(['message' => 'That teacher already has a linked account.'], 409);
        if (!$user->linkedTeacherId) {
            $n = User::whereKey($user->id)->where('role', 'teacher')->whereNull('linkedTeacherId')
                ->update(['linkedTeacherId' => $teacher->id, 'sessionVersion' => $user->sessionVersion + 1]);
            if (!$n) return response()->json(['message' => 'Account changed. Refresh and retry.'], 409);
        }
        return response()->json(['message' => 'Teacher profile linked successfully.', 'user' => $user->fresh()->toPopulated()]);
    }

    public function status(Request $request, $id)
    {
        $user = User::find($id);
        if (!$user) return response()->json(['message' => 'Account not found.'], 404);
        if ($user->role === 'admin') return response()->json(['message' => 'Admin account status cannot be changed here.'], 400);
        if (!is_bool($request->json('isActive'))) return response()->json(['message' => 'Invalid status.'], 400);
        $user->sessionVersion++;
        $user->isActive = $request->json('isActive');
        $user->save();
        return response()->json(['message' => 'Account status updated.', 'isActive' => $user->isActive]);
    }
}
