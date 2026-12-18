<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('curriculum_sources', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')->constrained();
            $table->string('reference', 200);
            $table->string('locator', 160);
            $table->text('excerpt');
            $table->timestamps();
        });
        Schema::create('curriculum_links', function (Blueprint $table) {
            $table->foreignId('source_id')->constrained('curriculum_sources');
            $table->foreignId('lesson_id')->constrained('learning_lessons');
            $table->string('kind', 16);
            $table->unique(['source_id', 'lesson_id', 'kind']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('curriculum_links');
        Schema::dropIfExists('curriculum_sources');
    }
};
