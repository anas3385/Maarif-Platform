<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('proposals', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained();
            $t->string('state')->default('draft')->index();
            $t->json('data');
            $t->unsignedInteger('revision')->default(0);
            $t->timestamps();
        });
        Schema::create('rooms', function (Blueprint $t) {
            $t->id();
            $t->foreignId('proposal_id')->unique()->constrained();
            $t->foreignId('owner_id')->constrained('users');
            $t->string('state')->default('setup')->index();
            $t->unsignedInteger('capacity');
            $t->json('data');
            $t->json('settings')->nullable();
            $t->string('cover')->nullable();
            $t->date('resume_at')->nullable();
            $t->boolean('closing')->default(false);
            $t->timestamps();
        });
        Schema::table('proposals', fn (Blueprint $t) => $t->foreignId('room_id')->nullable()->constrained());
        Schema::create('invites', function (Blueprint $t) {
            $t->id();
            $t->foreignId('room_id')->constrained();
            $t->string('digest', 64)->unique();
            $t->uuid('nonce');
            $t->string('email')->nullable()->index();
            $t->string('state')->default('open');
            $t->timestamp('expires_at');
            $t->timestamps();
        });
        Schema::create('memberships', function (Blueprint $t) {
            $t->id();
            $t->foreignId('room_id')->constrained();
            $t->foreignId('user_id')->constrained();
            $t->foreignId('invite_id')->nullable()->constrained('invites');
            $t->string('state');
            $t->timestamp('joined_at')->nullable();
            $t->timestamps();
            $t->unique(['room_id', 'user_id']);
            $t->index(['room_id', 'state']);
        });
        Schema::create('room_events', function (Blueprint $t) {
            $t->id();
            $t->foreignId('actor_id')->constrained('users');
            $t->foreignId('room_id')->nullable()->constrained();
            $t->foreignId('proposal_id')->nullable()->constrained();
            $t->string('action');
            $t->text('reason')->nullable();
            $t->text('internal')->nullable();
            $t->foreignId('target_id')->nullable()->constrained('users');
            $t->timestamp('created_at');
        });
        Schema::create('room_alerts', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained();
            $t->foreignId('event_id')->constrained('room_events');
            $t->string('message');
            $t->timestamp('read_at')->nullable();
            $t->timestamp('created_at');
            $t->unique(['user_id', 'event_id']);
        });
    }

    public function down(): void
    {
        foreach (['room_alerts', 'room_events', 'memberships', 'invites'] as $name) {
            Schema::dropIfExists($name);
        }
        Schema::table('proposals', fn (Blueprint $t) => $t->dropConstrainedForeignId('room_id'));
        Schema::dropIfExists('rooms');
        Schema::dropIfExists('proposals');
    }
};
