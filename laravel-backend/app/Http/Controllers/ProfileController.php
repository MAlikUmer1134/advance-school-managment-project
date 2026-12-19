<?php

namespace App\Http\Controllers;

use App\Models\Student;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class ProfileController extends Controller
{
    public function show(Request $request)
    {
        $u = $request->user();
        return response()->json(['name' => $u->name, 'email' => $u->email, 'role' => $u->role]);
    }

    public function update(Request $request)
    {
        $u = $request->user();
        $name = trim((string) $request->input('name', ''));
        $email = strtolower(trim((string) $request->input('email', '')));
        if (!$name || !$email) return response()->json(['message' => 'Name and email are required.'], 400);
        if (mb_strlen($name) > 100) return response()->json(['message' => 'Name cannot exceed 100 characters.'], 400);
        if (!preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]+$/', $email)) return response()->json(['message' => 'Please enter a valid email address.'], 400);
        if (User::where('email', $email)->where('id', '!=', $u->id)->exists()) {
            return response()->json(['message' => 'This email address is already in use.'], 409);
        }
        $u->update(['name' => $name, 'email' => $email]);
        if ($u->role === 'student' && $u->linkedStudentId) Student::whereKey($u->linkedStudentId)->update(['name' => $name, 'email' => $email]);
        if ($u->role === 'teacher' && $u->linkedTeacherId) Teacher::whereKey($u->linkedTeacherId)->update(['name' => $name, 'email' => $email]);
        return response()->json(['message' => 'Profile updated successfully.', 'user' => ['name' => $u->name, 'email' => $u->email, 'role' => $u->role]]);
    }

    public function changePassword(Request $request)
    {
        $current = (string) $request->input('currentPassword', '');
        $new = (string) $request->input('newPassword', '');
        $confirm = (string) $request->input('confirmPassword', '');
        if (!$current || !$new || !$confirm) return response()->json(['message' => 'Please complete all password fields.'], 400);
        if (strlen($new) < 8 || strlen($new) > 72) return response()->json(['message' => 'New password must be at least 8 characters and at most 72 bytes.'], 400);
        if ($new !== $confirm) return response()->json(['message' => 'New password and confirmation do not match.'], 400);
        $account = User::find($request->user()->id);
        if (!$account || !Hash::check($current, $account->password)) return response()->json(['message' => 'Your current password is incorrect.'], 400);
        if (Hash::check($new, $account->password)) return response()->json(['message' => 'Please choose a password different from your current password.'], 400);
        $account->password = Hash::make($new);
        $account->sessionVersion = $account->sessionVersion + 1;
        $account->save();
        return response()->json(['message' => 'Password changed successfully. Please sign in again.']);
    }
}
