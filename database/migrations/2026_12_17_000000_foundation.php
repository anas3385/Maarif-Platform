<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            $t->boolean('is_admin')->default(false);
            $t->json('preferences')->nullable();
            $t->text('invite')->nullable();
            $t->string('avatar')->nullable();
        });
        Schema::create('inquiries', function (Blueprint $t) {
            $t->ulid('id')->primary();
            $t->string('email');
            $t->string('category');
            $t->string('reference')->nullable();
            $t->text('message');
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inquiries');
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['is_admin', 'preferences', 'invite', 'avatar']));
    }
};
