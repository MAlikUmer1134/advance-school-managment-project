<?php

namespace App\Http\Middleware;

use App\Models\User;
use App\Support\AccountAccess;
use App\Support\Jwt;
use Closure;
use Illuminate\Http\Request;

/** Bearer-token auth. Usage: ->middleware('jwt') or ->middleware('jwt:admin') / 'jwt:teacher'. */
class RequireAuth
{
    public function handle(Request $request, Closure $next, ?string $role = null)
    {
        $header = (string) $request->header('Authorization', '');
        $token = str_starts_with($header, 'Bearer ') ? substr($header, 7) : null;
        if (!$token) return response()->json(['message' => 'Please log in to continue.'], 401);
        try {
            $decoded = Jwt::decode($token);
        } catch (\Throwable) {
            return response()->json(['message' => 'Your session has expired. Please log in again.'], 401);
        }
        $user = User::find($decoded->id ?? 0);
        if (!$user || !$user->isActive || !is_int($decoded->sv ?? null) || $decoded->sv !== (int) $user->sessionVersion) {
            return response()->json(['message' => 'Your account is unavailable. Please contact the school administrator.'], 401);
        }
        if (!AccountAccess::has($user)) {
            return response()->json(['message' => 'Please ask the administrator to check your account links.'], 403);
        }
        if ($role === 'admin' && $user->role !== 'admin') {
            return response()->json(['message' => 'Administrator access required.'], 403);
        }
        if ($role === 'teacher' && $user->role !== 'teacher') {
            return response()->json(['message' => 'Teacher access only.'], 403);
        }
        $request->setUserResolver(fn () => $user);
        return $next($request);
    }
}
