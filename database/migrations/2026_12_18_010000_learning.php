<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('learning_units', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')->constrained();
            $table->string('title', 120);
            $table->unsignedInteger('position');
            $table->index(['room_id', 'position']);
        });

        Schema::create('learning_lessons', function (Blueprint $table) {
            $table->id();
            $table->foreignId('learning_unit_id')->constrained();
            $table->foreignId('prerequisite_id')->nullable()->constrained('learning_lessons');
            $table->string('title', 120);
            $table->unsignedSmallInteger('minutes');
            $table->unsignedInteger('position');
            $table->unsignedInteger('revision')->default(1);
            $table->json('content');
            $table->string('completion', 16);
            $table->dateTime('publish_at')->nullable();
            $table->timestamps();
            $table->index(['learning_unit_id', 'position']);
        });

        Schema::create('learning_progress', function (Blueprint $table) {
            $table->id();
            $table->foreignId('lesson_id')->constrained('learning_lessons');
            $table->foreignId('user_id')->constrained();
            $table->dateTime('opened_at')->nullable();
            $table->dateTime('completed_at')->nullable();
            $table->dateTime('read_at')->nullable();
            $table->string('confidence', 16)->nullable();
            $table->unique(['lesson_id', 'user_id']);
            $table->index(['user_id', 'opened_at']);
        });

        Schema::create('learning_attempts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('lesson_id')->constrained('learning_lessons');
            $table->foreignId('user_id')->constrained();
            $table->string('kind', 12);
            $table->uuid('request_id');
            $table->unsignedSmallInteger('number');
            $table->string('status', 16);
            $table->json('response');
            $table->json('marks')->nullable();
            $table->string('file')->nullable();
            $table->text('feedback')->nullable();
            $table->foreignId('reviewer_id')->nullable()->constrained('users');
            $table->dateTime('reviewed_at')->nullable();
            $table->timestamps();
            $table->unique(['lesson_id', 'user_id', 'request_id']);
            $table->unique(['lesson_id', 'user_id', 'kind', 'number']);
            $table->index(['lesson_id', 'status']);
        });
    }

    public function down(): void
    {
        foreach (['learning_attempts', 'learning_progress', 'learning_lessons', 'learning_units'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
