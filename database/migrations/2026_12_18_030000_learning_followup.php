<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('learning_followup', function (Blueprint $table) {
            $table->id();
            $table->foreignId('lesson_id')->constrained('learning_lessons');
            $table->foreignId('user_id')->constrained();
            $table->dateTime('agreed_due_at')->nullable();
            $table->dateTime('extended_due_at')->nullable();
            $table->dateTime('deadline_changed_at')->nullable();
            $table->dateTime('extension_requested_at')->nullable();
            $table->text('help')->nullable();
            $table->dateTime('help_requested_at')->nullable();
            $table->text('private_note')->nullable();
            $table->unsignedTinyInteger('review_step')->default(0);
            $table->dateTime('review_at')->nullable();
            $table->timestamps();
            $table->unique(['lesson_id', 'user_id']);
            $table->index(['user_id', 'review_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('learning_followup');
    }
};
