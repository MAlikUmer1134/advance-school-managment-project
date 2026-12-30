<?php

namespace Tests\Feature;

use App\Http\Tenant;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class TenancyTest extends TestCase
{
    public function test_owner_settings_and_revocation(): void
    {
        config(['platform.domain' => 'example.test', 'platform.email' => 'owner@example.test', 'platform.hash' => Hash::make('strongpass123')]);
        Artisan::call('migrate', ['--path' => 'database/master', '--force' => true]);
        $base = 'https://admin.example.test/api/owner';
        $old = ['email' => 'owner@example.test', 'password' => 'strongpass123'];
        $login = fn ($d) => ['Authorization' => 'Bearer '.$this->postJson($base.'/login', $d)->assertOk()->json('token')];
        $one = $login($old);
        $two = $login($old);
        $new = ['email' => 'new@example.test', 'password' => 'newpassword123'];
        $change = $new + ['currentPassword' => $old['password'], 'password_confirmation' => $new['password']];
        $this->postJson($base.'/account', $change)->assertUnauthorized();
        $this->postJson($base.'/account', ['currentPassword' => 'wrong'] + $change, $one)->assertStatus(422);
        $this->postJson($base.'/account', ['password_confirmation' => 'bad'] + $change, $one)->assertStatus(422);
        $this->postJson($base.'/account', $change, $one)->assertOk();
        foreach ([$one, $two] as $h) {
            $this->getJson($base, $h)->assertUnauthorized();
        }
        $this->postJson($base.'/login', $old)->assertUnauthorized();
        $one = $login($new);
        $this->getJson($base, $one)->assertJsonPath('email', $new['email']);
        $this->postJson($base.'/account', ['email' => $old['email'], 'currentPassword' => $new['password']], $one)->assertOk();
        $one = $login(['email' => $old['email']] + $new);
        $this->postJson($base.'/logout-all', [], $one)->assertOk();
        $this->getJson($base, $one)->assertUnauthorized();
    }

    public function test_school_boundaries_and_billing(): void
    {
        $files = [tempnam(sys_get_temp_dir(), 'az1'), tempnam(sys_get_temp_dir(), 'az2')];
        try {
            config(['platform.domain' => 'example.test', 'platform.pool' => $files, 'platform.email' => 'owner@example.test', 'platform.hash' => Hash::make('strongpass123')]);
            Artisan::call('migrate', ['--path' => 'database/master', '--force' => true]);
            foreach ($files as $file) {
                Tenant::connect($file);
                Artisan::call('migrate', ['--database' => 'tenant', '--force' => true]);
                DB::setDefaultConnection('sqlite');
            }
            $base = 'https://admin.example.test/api/owner';
            $cred = ['email' => 'owner@example.test', 'password' => 'strongpass123'];
            $header = ['Authorization' => 'Bearer '.$this->postJson($base.'/login', $cred)->assertOk()->json('token')];
            $this->getJson($base)->assertUnauthorized();
            $this->getJson('https://other.example.test/api/site')->assertNotFound();
            foreach (['city', 'allied'] as $slug) {
                $this->postJson($base.'/create', $cred + ['slug' => $slug, 'admin' => 'Admin', 'name' => $slug, 'fee' => 5000, 'expiry' => now('Asia/Karachi')->toDateString(), 'grace' => 3], $header)->assertOk();
                $this->getJson("https://$slug.example.test/api/site")->assertJsonPath('name', $slug);
            }
            $api = 'https://city.example.test/api/';
            $token = ['Authorization' => 'Bearer '.$this->postJson($api.'auth/login', $cred)->assertOk()->json('token')];
            $this->getJson($api.'school', $token)->assertJsonPath('schoolName', 'city');
            $this->getJson('https://allied.example.test/api/school', $token)->assertUnauthorized();
            $this->getJson('https://city.example.test/api/owner', $header)->assertNotFound();
            $this->postJson($base.'/city/block', ['manual' => true], $header)->assertOk();
            $this->getJson($api.'school', $token)->assertStatus(423);
            $this->getJson('https://admin.example.test/api/school', $header + ['X-School' => 'city'])->assertJsonPath('schoolName', 'city');
            $this->postJson($base.'/city/block', ['manual' => false], $header)->assertOk();
            $this->getJson($api.'school', $token)->assertOk();
            $expiry = now('Asia/Karachi')->toDateString();
            $this->travel(3)->days();
            $this->getJson($api.'events/public')->assertStatus(423);
            $header = ['Authorization' => 'Bearer '.$this->postJson($base.'/login', $cred)->assertOk()->json('token')];
            $payment = ['fee' => 5000, 'expiry' => $expiry, 'method' => 'Cash', 'reference' => '123'];
            $this->postJson($base.'/city/pay', $payment, $header)->assertOk();
            $this->postJson($base.'/city/pay', $payment, $header)->assertStatus(409);
            $this->getJson($base, $header)->assertOk()->assertJsonCount(1, 'payments');
            $this->postJson($api.'auth/login', $cred)->assertOk();
            $archive = $this->getJson($base.'/city/backup', $header)->assertOk()->baseResponse->getFile()->getPathname();
            $zip = new \ZipArchive;
            $this->assertTrue($zip->open($archive));
            $this->assertStringContainsString('city', $zip->getFromName('data/schools.jsonl'));
            $this->assertStringNotContainsString('allied', $zip->getFromName('data/schools.jsonl'));
            $zip->close();
            unlink($archive);
            $this->postJson($base.'/city/open', [], $header)->assertJsonPath('role', 'admin');
            $this->postJson($base.'/city/reset', ['email' => $cred['email'], 'password' => 'changedpassword123'], $header)->assertOk();
            $this->getJson($api.'school', $token)->assertUnauthorized();
            $this->postJson($base.'/logout', [], $header)->assertOk();
            $this->getJson($base, $header)->assertUnauthorized();
        } finally {
            DB::purge('tenant');
            foreach ($files as $file) {
                unlink($file);
            }
        }
    }
}
