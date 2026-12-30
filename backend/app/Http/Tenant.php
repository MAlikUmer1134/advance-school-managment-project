<?php

namespace App\Http;

use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;

class Tenant
{
    public static function connect(string $db): void
    {
        $main = DB::getDefaultConnection();
        $config = config("database.connections.$main");
        abort_unless(in_array($db, config('platform.pool'), true) && strcasecmp($db, DB::connection()->getDatabaseName()) !== 0, 503);
        if ($config['driver'] !== 'sqlite') {
            abort_unless(preg_match('/^[a-zA-Z0-9_]+$/D', $db), 503);
        }
        $config['url'] = null;
        $config['database'] = $db;
        config(['database.connections.tenant' => $config]);
        DB::purge('tenant');
        DB::setDefaultConnection('tenant');
    }

    public static function status(object $school): object
    {
        $days = (int) today('Asia/Karachi')->diffInDays(Carbon::parse($school->expiry, 'Asia/Karachi'));
        $school->days = $days;
        $school->blocked = $school->manual || $days <= -$school->grace;
        $school->status = $school->manual ? 'Manual block' : ($school->blocked ? 'Suspended' : ($days <= 0 ? 'Grace period' : ($days <= 7 ? 'Expiring soon' : 'Active')));

        return $school;
    }

    public static function admin()
    {
        return User::where(['role' => 'admin', 'isActive' => true])->oldest('createdAt')->firstOrFail();
    }

    public function handle($r, $next)
    {
        $domain = config('platform.domain');
        $ownerRoute = $r->routeIs('owner.*');
        $site = $r->routeIs('site');
        if (! $domain) {
            abort_if($ownerRoute, 404);

            return $site ? response()->json(['mode' => 'single']) : $next($r);
        }
        $host = $r->getHost();
        $owner = $host === 'admin.'.$domain;
        $slug = explode('.', $host)[0];
        abort_unless($host === $slug.'.'.$domain && ($owner || ! $ownerRoute), 404);
        $main = DB::getDefaultConnection();
        $root = config('filesystems.disks.local.root');
        try {
            if ($owner) {
                if ($site) {
                    return response()->json(['mode' => 'owner', 'domain' => $domain]);
                }
                if (Schema::hasTable('owner_account')) {
                    $profile = DB::table('owner_account')->where('id', 1)->first();
                    if ($profile) {
                        config(['platform.email' => $profile->email, 'platform.hash' => $profile->password_hash]);
                    }
                }
                if (! $r->routeIs('owner.login')) {
                    $digest = hash('sha256', $r->bearerToken() ?? '');
                    abort_unless(config('platform.hash') && DB::table('owner_sessions')->where(['digest' => $digest, 'identity' => hash('sha256', config('platform.hash'))])->where('expires', '>', time())->exists(), 401);
                }
                if ($ownerRoute) {
                    return $next($r);
                }
                $slug = $r->header('X-School');
                abort_unless(is_string($slug) && ! $r->is('api/auth/*'), 403);
            }
            $s = DB::table('tenants')->where('slug', $slug)->first();
            abort_unless($s && $s->slug === $slug, 404);
            self::status($s);
            if ($site) {
                unset($s->db,$s->phone,$s->fee);

                return response()->json(['mode' => 'school', 'contact' => config('platform.whatsapp')] + (array) $s);
            }
            if (! $owner && $s->blocked) {
                return response()->json(['message' => 'School access suspended'], 423);
            }
            self::connect($s->db);
            config(['filesystems.disks.local.root' => $root.'/schools/'.$slug]);
            Storage::forgetDisk('local');
            if ($owner) {
                Auth::guard('sanctum')->setUser(self::admin());
            }

            return $next($r);
        } finally {
            Auth::forgetGuards();
            DB::setDefaultConnection($main);
            DB::purge('tenant');
            config(['filesystems.disks.local.root' => $root]);
            Storage::forgetDisk('local');
        }
    }
}
