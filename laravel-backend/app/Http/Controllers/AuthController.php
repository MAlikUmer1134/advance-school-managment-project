<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\AccountAccess;
use App\Support\Jwt;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

class AuthController extends Controller
{
    public function register()
    {
        return response()->json(['message' => 'Self-registration is disabled. Please contact your school administrator.'], 403);
    }

    public function login(Request $request)
    {
        $email = is_string($request->input('email')) ? strtolower(trim($request->input('email'))) : '';
        $password = $request->input('password');
        if (!$email || strlen($email) > 254 || !is_string($password) || $password === '') {
            return response()->json(['message' => 'Email and password are required.'], 400);
        }
        // 15 minute windows: 100 attempts per IP and 10 per account.
        $accountKey = 'login:account:' . hash('sha256', $email);
        foreach ([['login:ip:' . hash('sha256', (string) $request->ip()), 100], [$accountKey, 10]] as [$key, $limit]) {
            if (RateLimiter::tooManyAttempts($key, $limit)) {
                return response()->json(['message' => 'Too many login attempts. Try again later.'], 429)
                    ->header('Retry-After', (string) RateLimiter::availableIn($key));
            }
            RateLimiter::hit($key, 900);
        }
        $user = User::where('email', $email)->first();
        if (!$user || !Hash::check($password, $user->password)) {
            return response()->json(['message' => 'Invalid email or password'], 401);
        }
        if (!AccountAccess::has($user)) {
            return response()->json(['message' => 'Please ask the administrator to check your account and links.'], 403);
        }
        RateLimiter::clear($accountKey);
        return response()->json([
            'message' => 'Login successful',
            'token' => Jwt::issue($user),
            'user' => \App\Models\BaseModel::stringIds([
                'id' => $user->id, 'name' => $user->name, 'email' => $user->email, 'role' => $user->role,
                'linkedStudentId' => $user->linkedStudentId,
                'linkedStudentIds' => $user->linkedStudentIds ?: ($user->linkedStudentId ? [$user->linkedStudentId] : []),
                'linkedTeacherId' => $user->linkedTeacherId,
            ]),
        ]);
    }
}
