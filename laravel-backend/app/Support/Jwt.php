<?php

namespace App\Support;

use App\Models\User;
use Firebase\JWT\JWT as FirebaseJwt;
use Firebase\JWT\Key;

class Jwt
{
    public static function secret(): string
    {
        $s = (string) config('app.jwt_secret');
        if (strlen(trim($s)) < 32) throw new \RuntimeException('JWT_SECRET must be at least 32 characters.');
        return $s;
    }

    public static function issue(User $user): string
    {
        return FirebaseJwt::encode([
            'id' => $user->id, 'role' => $user->role, 'sv' => (int) $user->sessionVersion,
            'iat' => time(), 'exp' => time() + 86400,
        ], self::secret(), 'HS256');
    }

    public static function decode(string $token): object
    {
        return FirebaseJwt::decode($token, new Key(self::secret(), 'HS256'));
    }
}
