<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        if (User::exists()) {
            throw new \RuntimeException('Accounts already exist. No changes made.');
        }
        $email = config('school.admin_email');
        $pass = config('school.admin_password');
        if (! filter_var($email, FILTER_VALIDATE_EMAIL) || strlen((string) $pass) < 12 || strlen((string) $pass) > 72) {
            throw new \RuntimeException('Set ADMIN_EMAIL and ADMIN_PASSWORD (12-72 bytes) for first setup.');
        }
        User::create(['name' => 'Administrator', 'email' => strtolower($email), 'password' => Hash::make($pass), 'role' => 'admin', 'isActive' => true]);
    }
}
