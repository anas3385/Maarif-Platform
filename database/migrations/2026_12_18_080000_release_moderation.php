<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('account_state', 16)->default('active')->index();
            $table->timestamp('last_activity_at')->nullable()->index();
        });
        Schema::table('rooms', fn (Blueprint $table) => $table->boolean('admin_hold')->default(false));
        Schema::table('room_communication', fn (Blueprint $table) => $table->timestamp('hidden_at')->nullable());
        Schema::table('communication_reports', function (Blueprint $table) {
            $table->foreignId('item_id')->nullable()->change();
            $table->string('target_type', 24)->default('communication');
            $table->unsignedBigInteger('target_id')->nullable();
            $table->string('category', 24)->default('other');
            $table->string('status', 24)->default('new')->index();
            $table->foreignId('reviewer_id')->nullable()->constrained('users');
            $table->timestamp('updated_at')->nullable();
            $table->unique(['room_id', 'reporter_id', 'target_type', 'target_id'], 'reports_target_unique');
        });
        DB::table('communication_reports')->update(['target_id' => DB::raw('item_id')]);
        Schema::create('moderation_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('actor_id')->constrained('users');
            $table->string('target_type', 24);
            $table->unsignedBigInteger('target_id');
            $table->string('action', 24);
            $table->string('previous', 24)->nullable();
            $table->string('next', 24)->nullable();
            $table->text('reason');
            $table->timestamp('created_at');
            $table->index(['target_type', 'target_id', 'id']);
        });
        Schema::create('room_quality_reviews', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')->constrained();
            $table->foreignId('lesson_id')->constrained('learning_lessons');
            $table->foreignId('reviewer_id')->constrained('users');
            $table->json('checks');
            $table->text('evidence');
            $table->date('followup_at')->nullable();
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        // Generalized reports have no communication item; preserve them rather than silently deleting them.
        if (DB::table('communication_reports')->whereNull('item_id')->orWhere('status', '!=', 'new')->orWhere('category', '!=', 'other')->exists()
            || DB::table('moderation_events')->exists() || DB::table('room_quality_reviews')->exists()
            || DB::table('users')->where('account_state', '!=', 'active')->orWhereNotNull('last_activity_at')->exists()
            || DB::table('rooms')->where('admin_hold', true)->exists() || DB::table('room_communication')->whereNotNull('hidden_at')->exists()) {
            throw new RuntimeException('Cannot roll back recorded release moderation data without an approved restoration plan.');
        }
        Schema::dropIfExists('room_quality_reviews');
        Schema::dropIfExists('moderation_events');
        // MySQL can replace the original room foreign-key index with the composite unique index.
        if (! Schema::hasIndex('communication_reports', ['room_id'])) {
            Schema::table('communication_reports', fn (Blueprint $table) => $table->index('room_id', 'reports_room_fk_index'));
        }
        Schema::table('communication_reports', function (Blueprint $table) {
            $table->dropUnique('reports_target_unique');
            $table->dropConstrainedForeignId('reviewer_id');
            $table->dropIndex(['status']);
            $table->dropColumn(['target_type', 'target_id', 'category', 'status', 'updated_at']);
            $table->foreignId('item_id')->nullable(false)->change();
        });
        Schema::table('room_communication', fn (Blueprint $table) => $table->dropColumn('hidden_at'));
        Schema::table('rooms', fn (Blueprint $table) => $table->dropColumn('admin_hold'));
        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex(['account_state']);
            $table->dropIndex(['last_activity_at']);
            $table->dropColumn(['account_state', 'last_activity_at']);
        });
    }
};
