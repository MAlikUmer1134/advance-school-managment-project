<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tenants', function ($t) {
            $t->string('slug', 30)->primary();
            $t->string('db')->unique();
            $t->string('name');
            $t->string('phone')->nullable();
            $t->mediumText('logo')->nullable();
            $t->unsignedInteger('fee');
            $t->date('expiry');
            $t->unsignedSmallInteger('grace');
            $t->boolean('manual')->default(false);
        });
        Schema::create('subscriptions', function ($t) {
            $t->id();
            $t->string('slug', 30);
            $t->string('method');
            $t->string('reference', 100)->unique();
            $t->unsignedInteger('amount');
            $t->date('paid');
            $t->date('until');
        });
        Schema::create('owner_sessions', function ($t) {
            $t->string('digest', 64)->primary();
            $t->string('identity', 64);
            $t->bigInteger('expires');
        });
        Schema::create('owner_activity', function ($t) {
            $t->id();
            $t->dateTime('at');
            $t->string('slug');
            $t->string('action');
        });
    }
};
