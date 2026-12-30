<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('owner_account')) {
            Schema::create('owner_account', function ($table) {
                $table->unsignedTinyInteger('id')->primary();
                $table->string('email');
                $table->string('password_hash');
            });
        }
    }
};
