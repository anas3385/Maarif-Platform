<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('room_communication', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')->constrained();
            $table->foreignId('sender_id')->constrained('users');
            $table->foreignId('learner_id')->nullable()->constrained('users');
            $table->string('kind', 16);
            $table->uuid('request_id');
            $table->text('body');
            $table->timestamp('created_at');
            $table->unique(['room_id', 'sender_id', 'request_id'], 'room_communication_request_unique');
            $table->index(['room_id', 'kind', 'learner_id', 'id'], 'room_communication_thread_index');
        });
        Schema::table('room_alerts', fn (Blueprint $table) => $table->string('link')->nullable());
    }

    public function down(): void
    {
        Schema::table('room_alerts', fn (Blueprint $table) => $table->dropColumn('link'));
        Schema::dropIfExists('room_communication');
    }
};
