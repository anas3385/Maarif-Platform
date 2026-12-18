<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('room_alert_preferences', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained('users');
            $table->string('timezone', 64);
            $table->char('quiet_start', 5);
            $table->char('quiet_end', 5);
        });
        Schema::table('room_alerts', fn (Blueprint $table) => $table->timestamp('visible_at')->nullable()->index());
    }

    public function down(): void
    {
        Schema::table('room_alerts', fn (Blueprint $table) => $table->dropColumn('visible_at'));
        Schema::dropIfExists('room_alert_preferences');
    }
};
