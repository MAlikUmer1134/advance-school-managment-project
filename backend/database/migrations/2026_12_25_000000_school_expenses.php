<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('school_expenses', function (Blueprint $table) {
            $table->id();
            $table->date('date')->index();
            $table->string('category', 60);
            $table->decimal('amount', 14, 2);
            $table->string('note', 255)->nullable();
        });
    }
    public function down(): void
    {
        Schema::dropIfExists('school_expenses');
    }
};
