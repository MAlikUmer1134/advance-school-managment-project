<?php

namespace App\Http;

class Access
{
    public function handle($r, $next, ...$roles)
    {
        $u = $r->user();
        abort_unless($u && $u->allowed() && (! $roles || in_array($u->role, $roles, true)), 403, 'Check your account role and links.');

        return $next($r);
    }
}
