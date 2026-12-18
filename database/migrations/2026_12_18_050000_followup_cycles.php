<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('room_followup_cycles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')->constrained();
            $table->timestamp('activity_at');
            $table->timestamp('warned_at');
            $table->timestamp('reminded_at')->nullable();
            $table->timestamp('escalated_at')->nullable();
            $table->timestamp('answered_at')->nullable();
            $table->timestamps();
            $table->unique(['room_id', 'activity_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('room_followup_cycles');
    }
};
