<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('room_communication', function (Blueprint $table) {
            $table->foreignId('lesson_id')->nullable()->constrained('learning_lessons');
            $table->index(['room_id', 'lesson_id', 'id']);
        });
        Schema::create('communication_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')->constrained();
            $table->foreignId('reporter_id')->constrained('users');
            $table->foreignId('item_id')->constrained('room_communication');
            $table->text('reason');
            $table->text('snapshot');
            $table->timestamp('created_at');
            $table->unique(['reporter_id', 'item_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('communication_reports');
        Schema::table('room_communication', function (Blueprint $table) {
            $table->dropIndex(['room_id', 'lesson_id', 'id']);
            $table->dropConstrainedForeignId('lesson_id');
        });
    }
};
