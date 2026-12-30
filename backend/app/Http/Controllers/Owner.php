<?php

namespace App\Http\Controllers;

use App\Http\Tenant;
use App\Models\School;
use App\Models\Student;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;

class Owner extends Controller
{
    private function audit(string $slug, string $action): void
    {
        DB::table('owner_activity')->insert(['slug' => $slug, 'action' => $action, 'at' => now('Asia/Karachi')]);
    }

    public function backup(string $slug)
    {
        $school = DB::table('tenants')->where('slug', $slug)->first();
        abort_unless($school && $school->slug === $slug, 404);
        $this->audit($slug, 'Backup download');
        Tenant::connect($school->db);
        $path = tempnam(sys_get_temp_dir(), 'az-backup');
        try {
            $zip = new \ZipArchive;
            abort_unless($zip->open($path, \ZipArchive::OVERWRITE) === true, 503);
            $tables = array_keys(json_decode(file_get_contents(database_path('school.json')), true));
            DB::transaction(function () use ($tables, $zip) {
                foreach ([...$tables, 'parent_student', 'exam_teacher', 'school_expenses'] as $table) {
                    $file = tmpfile();
                    foreach (DB::table($table)->cursor() as $row) {
                        $line = json_encode($row, JSON_THROW_ON_ERROR)."\n";
                        abort_unless(fwrite($file, $line) === strlen($line), 503);
                    }
                    rewind($file);
                    abort_unless($zip->addFromString("data/$table.jsonl", stream_get_contents($file)), 503);
                    fclose($file);
                }
            });
            $disk = Storage::disk('local');
            $prefix = "schools/$slug/";
            foreach ($disk->allFiles($prefix) as $file) {
                abort_unless($zip->addFile($disk->path($file), substr($file, strlen($prefix))), 503);
            }
            abort_unless($zip->close(), 503);

            return response()->download($path, $slug.'-'.today()->toDateString().'.zip')->deleteFileAfterSend();
        } catch (\Throwable $e) {
            if (is_file($path)) {
                unlink($path);
            }
            throw $e;
        }
    }

    public function login(Request $r)
    {
        $r->validate(['email' => 'required|email', 'password' => 'required|string|max:128']);
        $key = 'owner:'.$r->ip();
        abort_if(RateLimiter::hit($key, 900) > 10, 429);
        $hash = config('platform.hash');
        abort_unless($hash && password_verify($r->password, $hash) && $r->email === config('platform.email'), 401, 'Invalid credentials.');
        RateLimiter::clear($key);
        $token = bin2hex(random_bytes(32));
        DB::table('owner_sessions')->where('expires', '<=', time())->delete();
        DB::table('owner_sessions')->insert(['digest' => hash('sha256', $token), 'identity' => hash('sha256', $hash), 'expires' => time() + 14400]);
        $this->audit('admin', 'Sign in');

        return compact('token');
    }

    public function account(Request $r)
    {
        $data = $r->validate([
            'email' => 'required|email|max:191',
            'currentPassword' => 'required|string|max:128',
            'password' => 'nullable|string|min:12|max:72|confirmed|different:currentPassword',
            'password_confirmation' => 'nullable|string|required_with:password|same:password',
        ]);
        $key = 'owner-change:'.$r->ip();
        abort_if(RateLimiter::hit($key, 900) > 8, 429, 'Please try again in 15 minutes.');
        abort_unless(password_verify($data['currentPassword'], config('platform.hash')), 422, 'The current password is incorrect.');
        RateLimiter::clear($key);
        $password = $data['password'] ?? null;
        abort_if(! $password && $data['email'] === config('platform.email'), 422, 'Change your email or enter a new password.');
        abort_if($password !== null && strlen($password) > 72, 422, 'Use a password of up to 72 bytes.');
        // Existing cPanel installations do not have a console migration runner.
        (require database_path('master/2026_12_26_000002_owner_account.php'))->up();

        return DB::transaction(function () use ($data, $password, $r) {
            $profile = DB::table('owner_account')->where('id', 1)->lockForUpdate()->first();
            abort_if($profile && $profile->password_hash !== config('platform.hash'), 401);
            abort_unless(DB::table('owner_sessions')->where('digest', hash('sha256', $r->bearerToken()))->lockForUpdate()->first(), 401);
            DB::table('owner_account')->updateOrInsert(['id' => 1], [
                'email' => $data['email'],
                'password_hash' => Hash::make($password ?? $data['currentPassword']),
            ]);
            $this->audit('admin', 'Owner account updated');

            return $this->logoutAll();
        });
    }

    public function logoutAll()
    {
        DB::table('owner_sessions')->delete();
        $this->audit('admin', 'Signed out all owner devices');

        return ['ok' => true];
    }

    public function logout(Request $r)
    {
        DB::table('owner_sessions')->where('digest', hash('sha256', $r->bearerToken()))->delete();

        return ['ok' => true];
    }

    public function index()
    {
        $main = DB::getDefaultConnection();
        $schools = DB::table('tenants')->orderBy('name')->get();
        $due = 0;
        foreach ($schools as $s) {
            Tenant::status($s);
            if ($s->days <= 0) {
                $due += $s->fee;
            }
            try {
                Tenant::connect($s->db);
                $s->students = Student::count();
            } finally {
                DB::setDefaultConnection($main);
            }
            unset($s->db,$s->logo);
        }
        $today = today('Asia/Karachi');

        return ['email' => config('platform.email'), 'schools' => $schools, 'due' => $due, 'received' => DB::table('subscriptions')->where('paid', '>=', $today->copy()->startOfMonth()->toDateString())->sum('amount'), 'payments' => DB::table('subscriptions')->orderByDesc('id')->get(), 'audit' => DB::table('owner_activity')->orderByDesc('id')->limit(100)->get(), 'expiry' => $today->addMonthNoOverflow()->toDateString()];
    }

    private function details(Request $r): array
    {
        $data = $r->validate(['name' => 'required|string|max:120', 'fee' => 'required|integer|min:1|max:99999999', 'grace' => 'required|integer|between:0,30', 'expiry' => 'required|date_format:Y-m-d', 'phone' => 'nullable|string|max:32', 'logo' => 'sometimes|string|max:200100']);
        if (isset($data['logo'])) {
            $bytes = base64_decode(explode(',', $data['logo'], 2)[1] ?? '', true);
            $image = $bytes ? @getimagesizefromstring($bytes) : false;
            abort_unless($image && in_array($image['mime'], ['image/jpeg', 'image/png']) && $image[0] <= 2048 && $image[1] <= 2048, 422, 'Invalid logo.');
            $data['logo'] = 'data:'.$image['mime'].';base64,'.base64_encode($bytes);
        }

        return $data;
    }

    public function create(Request $r)
    {
        $r->validate(['slug' => 'required|regex:/^[a-z][a-z0-9]{1,29}$/D|not_in:admin,www,mail,ftp,webmail,cpanel,api,webdisk,whm,autodiscover', 'admin' => 'required|string|max:100', 'email' => 'required|email|max:191', 'password' => 'required|string|min:12|max:72']);
        $data = $this->details($r);
        $slug = $r->slug;
        $main = DB::getDefaultConnection();

        return DB::transaction(function () use ($data, $slug, $r, $main) {
            $used = DB::table('tenants')->lockForUpdate()->pluck('db')->all();
            $db = collect(config('platform.pool'))->diff($used)->first();
            abort_unless($db, 409, 'Prepare another school database in cPanel.');
            DB::table('tenants')->insert($data + compact('db', 'slug'));
            $this->audit($slug, 'Created school');
            try {
                Tenant::connect($db);
                DB::transaction(function () use ($data, $r) {
                    abort_if(User::exists() || School::exists() || Student::exists(), 409, 'Database is not empty.');
                    School::create(['schoolName' => $data['name'], 'phone' => $data['phone'] ?? '']);
                    User::create(['name' => $r->admin, 'email' => strtolower($r->email), 'role' => 'admin', 'password' => Hash::make($r->password), 'isActive' => true]);
                });
            } finally {
                DB::setDefaultConnection($main);
            }

            return compact('slug');
        });
    }

    public function change(Request $r, string $slug, string $action)
    {
        $main = DB::getDefaultConnection();

        return DB::transaction(function () use ($main, $slug, $action, $r) {
            $query = DB::table('tenants')->where('slug', $slug);
            $s = $query->lockForUpdate()->first();
            abort_unless($s, 404);
            $this->audit($slug, $action === 'block' ? ($r->boolean('manual') ? 'Suspended' : 'Manual block removed') : $action);
            if ($action === 'block') {
                $query->update($r->validate(['manual' => 'required|boolean']));
            } elseif ($action === 'pay') {
                $r->validate(['method' => 'required|in:Cash,Bank,JazzCash,EasyPaisa', 'reference' => 'required|string|max:100']);
                abort_unless($r->expiry === $s->expiry && (string) $s->fee === (string) $r->fee, 409, 'Refresh before recording payment.');
                $today = today('Asia/Karachi');
                $until = Carbon::parse($s->expiry, 'Asia/Karachi')->max($today)->copy()->addMonthNoOverflow()->toDateString();
                DB::table('subscriptions')->insert(['slug' => $slug, 'method' => $r->method, 'reference' => $r->reference, 'amount' => $s->fee, 'paid' => $today->toDateString(), 'until' => $until]);
                $query->update(['expiry' => $until]);
            } else {
                if ($action === 'edit') {
                    $data = $this->details($r);
                    $query->update($data);
                }
                try {
                    Tenant::connect($s->db);
                    if ($action === 'open') {
                        $u = Tenant::admin();

                        return ['id' => $u->_id] + $u->only('role', 'name', 'email');
                    }
                    if ($action === 'reset') {
                        $r->validate(['email' => 'required|email', 'password' => 'required|string|min:12|max:72']);
                        DB::transaction(function () use ($r) {
                            $u = User::where(['role' => 'admin', 'email' => strtolower($r->email)])->firstOrFail();
                            $u->update(['password' => Hash::make($r->password)]);
                            $u->revoke();
                        });
                    } else {
                        $school = School::first() ?? new School;
                        $school->fill(['schoolName' => $data['name'], 'phone' => $data['phone'] ?? ''])->save();
                    }
                } finally {
                    DB::setDefaultConnection($main);
                }
            }

            return compact('slug');
        });
    }
}
