<?php

use App\Jobs\SendRoomInvitation;
use App\Models\Invite;
use App\Models\Membership;
use App\Models\Proposal;
use App\Models\Room;
use App\Models\User;
use Database\Factories\RoomFactory;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    $this->user = User::factory()->create();
    $this->admin = User::factory()->create(['is_admin' => true]);
    $this->actingAs($this->user);
    $this->root = function () {
        $this->actingAs($this->admin)->withSession(['admin_id' => $this->admin->id, 'admin_until' => time() + 60]);
    };
});
it('keeps drafts private with optimistic revisions, decisions and one approved room', function () {
    $id = $this->postJson('/hub/proposals')->assertCreated()->json('id');
    $url = "/hub/proposals/$id";
    $d = ['revision' => 0, 'data' => RoomFactory::plan()];
    $this->postJson($url, $d)->assertOk();
    $this->postJson($url, $d)->assertConflict();
    $this->getJson('/hub')->assertJsonPath('requests.0.revision', 1);
    ($this->root)();
    $this->getJson('/hub?admin=1')->assertJsonCount(0, 'requests');
    $this->postJson($url, $d)->assertForbidden();
    $this->actingAs($this->user);
    $d['revision'] = 1;
    $d['submit'] = true;
    $this->postJson($url, $d)->assertUnprocessable();
    $d['confirmed'] = true;
    $this->postJson($url, $d)->assertOk();
    $a = ['state' => 'approved', 'capacity' => 12];
    $this->postJson("$url/decision", $a)->assertForbidden();
    expect(Room::count())->toBe(0);
    ($this->root)();
    $this->postJson("$url/decision", ['state' => 'changes', 'reason' => 'المصادر', 'internal' => 'سري'])->assertOk();
    $this->actingAs($this->user)->getJson('/hub')->assertDontSee('سري', false)->assertJsonMissingPath("history.$id.0.internal");
    $d['revision'] = 2;
    $this->postJson($url, $d)->assertOk();
    ($this->root)();
    $this->postJson("$url/decision", $a)->assertOk();
    $this->postJson("$url/decision", $a)->assertConflict();
    $this->assertDatabaseCount('rooms', 1)->assertDatabaseHas('rooms', ['state' => 'setup', 'owner_id' => $this->user->id])->assertDatabaseCount('room_alerts', 6);
});
it('handles final decisions', function ($state) {
    $p = Proposal::create(['user_id' => $this->user->id, 'state' => 'pending', 'data' => RoomFactory::plan()]);
    if ($state === 'rejected') {
        ($this->root)();
    }
    $this->postJson("/hub/proposals/$p->id/decision", ['state' => $state, 'reason' => 'سبب'])->assertOk();
    expect($p->fresh()->state)->toBe($state)->and(Room::count())->toBe(0);
})->with(['rejected', 'cancelled']);
it('isolates private files, moderation, membership and administrative previews', function () {
    Storage::fake('local');
    $r = Room::factory()->create();
    $b = Room::factory()->create(['owner_id' => $this->user->id]);
    $url = "/hub/rooms/$r->id";
    $this->getJson($url)->assertForbidden();
    $this->getJson("/hub/cover/$r->id")->assertForbidden();
    $this->postJson("$url/settings", $r->settings)->assertForbidden();
    $this->postJson("$url/invite")->assertForbidden();
    $this->getJson('/hub?admin=1')->assertForbidden();
    $m = $r->members()->create(['user_id' => $this->user->id, 'state' => 'active']);
    $this->postJson("/hub/rooms/$b->id/members/$m->id", ['state' => 'removed', 'reason' => 'سبب'])->assertNotFound();
    $this->getJson($url)->assertJsonCount(0, 'members')->assertJsonCount(0, 'invites')->assertJsonMissingPath('room.data.sources');
    $this->actingAs($r->owner)->post("$url/settings", $r->settings + ['cover' => UploadedFile::fake()->createWithContent('a.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='))])->assertOk();
    $this->get("/hub/cover/$r->id")->assertOk();
    $this->actingAs(User::factory()->create())->getJson("/hub/cover/$r->id")->assertForbidden();
    $this->actingAs($this->admin)->getJson("$url?admin=1")->assertForbidden();
    ($this->root)();
    $this->getJson("$url?admin=1")->assertOk();
    $this->assertDatabaseHas('room_events', ['action' => 'preview', 'room_id' => $r->id]);
});
it('binds personal invitation and enforces capacity', function () {
    Bus::fake([SendRoomInvitation::class]);
    $r = Room::factory()->create(['capacity' => 1]);
    $url = "/hub/rooms/$r->id/invite";
    $c = $this->actingAs($r->owner)->postJson($url, ['email' => $this->user->email])->assertOk()->json('code');
    $this->assertDatabaseMissing('invites', ['digest' => $c]);
    Bus::assertDispatched(SendRoomInvitation::class, fn ($job) => $job->afterCommit === true);
    $d = ['code' => $c, 'join' => true, 'confirmed' => true];
    $this->postJson('/hub/enter', $d)->assertForbidden();
    $this->actingAs($this->user)->postJson('/hub/enter', $d)->assertJsonPath('joined', 'active');
    $this->postJson('/hub/enter', $d)->assertStatus(410);
    $d['code'] = Invite::issue($r->id)->code();
    $this->actingAs($this->admin)->postJson('/hub/enter', $d)->assertConflict();
    $this->assertDatabaseCount('memberships', 1);
});
it('handles cancellation, removal and readmission', function () {
    $r = Room::factory()->create();
    $d = ['code' => Invite::issue($r->id)->code(), 'join' => true, 'confirmed' => true];
    $this->postJson('/hub/enter', $d)->assertOk();
    $this->postJson('/hub/enter', $d)->assertConflict();
    $m = Membership::first();
    $url = "/hub/rooms/$r->id/members/$m->id";
    $this->postJson($url, ['state' => 'cancelled'])->assertOk();
    $this->postJson('/hub/enter', $d)->assertOk();
    $this->actingAs($r->owner)->postJson($url, ['state' => 'active'])->assertOk();
    $this->postJson($url, ['state' => 'left'])->assertForbidden();
    $this->postJson($url, ['state' => 'removed', 'reason' => 'مخالفة'])->assertOk();
    $this->actingAs($this->user)->postJson('/hub/enter', $d)->assertForbidden();
    $this->travel(2)->seconds();
    $d['code'] = Invite::issue($r->id, $this->user->email)->code();
    $this->postJson('/hub/enter', $d)->assertOk();
    $this->postJson($url, ['state' => 'left'])->assertOk();
    $this->assertDatabaseCount('memberships', 1);
});
it('invalidates old links on renewal, expiry and privacy changes', function () {
    $r = Room::factory()->create();
    $i = Invite::issue($r->id);
    $url = "/hub/rooms/$r->id";
    $new = $this->actingAs($r->owner)->postJson("$url/invite", ['previous' => $i->id])->assertOk()->json('code');
    $this->postJson('/hub/enter', ['code' => $i->code()])->assertStatus(410);
    $this->postJson("$url/settings", array_replace($r->settings, ['privacy' => 'private']))->assertOk();
    $this->postJson('/hub/enter', ['code' => $new])->assertStatus(410);
    $this->postJson("$url/invite")->assertConflict();
    $i = Invite::issue($r->id, $this->user->email);
    $this->travel(8)->days();
    $this->actingAs($this->user)->postJson('/hub/enter', ['code' => $i->code()])->assertStatus(410);
});
it('guards lifecycle transitions and locked subject', function () {
    $r = Room::factory()->create(['owner_id' => $this->user->id, 'settings' => null, 'state' => 'setup']);
    $url = "/hub/rooms/$r->id";
    $id = $this->postJson('/hub/proposals', ['room' => $r->id])->json('id');
    $this->postJson("/hub/proposals/$id", ['revision' => 0, 'data' => ['schedule' => 'open', 'subject' => 'مختلف']])->assertUnprocessable();
    $this->postJson("$url/state", ['state' => 'active'])->assertUnprocessable();
    $this->postJson("$url/settings", Room::factory()->make(['proposal_id' => $r->proposal_id])->settings)->assertOk();
    foreach (['active', 'paused', 'active', 'requestClose'] as $s) {
        $this->postJson("$url/state", ['state' => $s, 'reason' => 'تجربة'])->assertOk();
    }
    $this->postJson("$url/state", ['state' => 'closed', 'reason' => 'قرار'])->assertForbidden();
    ($this->root)();
    $this->postJson("$url/state", ['state' => 'closed', 'reason' => 'قرار'])->assertOk();
    $this->actingAs($this->user)->postJson("$url/invite")->assertConflict();
    ($this->root)();
    $this->postJson("$url/state", ['state' => 'reopen', 'reason' => 'قرار'])->assertOk();
    $this->actingAs($this->user)->postJson("$url/state", ['state' => 'completed'])->assertOk();
    $this->postJson("$url/state", ['state' => 'active'])->assertConflict();
});
it('bounds queries as the room directory grows', function () {
    $count = function () {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson('/hub')->assertOk();
        $n = count(DB::getQueryLog());
        DB::disableQueryLog();

        return $n;
    };
    Room::factory()->create(['owner_id' => $this->user->id]);
    $a = $count();
    Room::factory()->count(30)->create(['owner_id' => $this->user->id]);
    $b = $count();
    file_put_contents('php://stderr', "queries 1=$a 31=$b\n");
    expect($b)->toBeLessThanOrEqual($a + 1);
});
it('limits reading after closure according to the approved plan', function () {
    $room = Room::factory()->create(['state' => 'closed', 'data' => array_replace(RoomFactory::plan(), ['access' => 'staff'])]);
    $room->members()->create(['user_id' => $this->user->id, 'state' => 'active']);
    $this->getJson('/hub')->assertJsonCount(0, 'rooms');
    $this->getJson("/hub/rooms/$room->id")->assertForbidden();
    $room->update(['data' => RoomFactory::plan()]);
    $this->getJson('/hub')->assertJsonCount(1, 'rooms');
    $this->getJson("/hub/rooms/$room->id")->assertOk();
});
