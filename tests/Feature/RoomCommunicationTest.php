<?php

use App\Models\Room;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->room = Room::factory()->create();
    $this->learner = User::factory()->create();
    $this->peer = User::factory()->create();
    foreach ([$this->learner, $this->peer] as $user) {
        $this->room->members()->create(['user_id' => $user->id, 'state' => 'active', 'joined_at' => now()]);
    }
    $this->endpoint = '/hub/communication/'.$this->room->id;
});

it('isolates private threads, notifications and administrative history', function () {
    $message = ['channel' => 'messages', 'body' => 'سؤال خاص عن الدرس', 'request_id' => Str::uuid()->toString()];
    $this->actingAs($this->learner)->postJson($this->endpoint, $message)->assertOk();
    $this->actingAs($this->peer)->getJson($this->endpoint)->assertJsonCount(0, 'items');
    $this->getJson($this->endpoint.'?learner='.$this->learner->id)->assertForbidden();
    $this->postJson($this->endpoint, $message + ['learner' => $this->learner->id])->assertForbidden();
    $this->getJson('/hub')->assertJsonCount(0, 'alerts');
    $admin = User::factory()->create(['is_admin' => true]);
    $this->actingAs($admin)->withSession(['admin_id' => $admin->id, 'admin_until' => now()->addHour()->timestamp]);
    $this->getJson($this->endpoint)->assertForbidden();
    $this->getJson('/hub/rooms/'.$this->room->id.'?admin=1')->assertOk()->assertJsonMissing(['action' => 'direct_message']);
    $this->actingAs($this->room->owner)->getJson($this->endpoint.'?learner='.$this->learner->id)->assertJsonPath('items.0.body', $message['body']);
    $this->getJson('/hub')->assertJsonPath('alerts.0.message', 'رسالة جديدة في غرفتك')->assertJsonPath('alerts.0.link', "/rooms?room={$this->room->id}&channel=messages&learner={$this->learner->id}");
    $this->postJson($this->endpoint, ['channel' => 'messages', 'learner' => $this->learner->id, 'body' => 'راجع المثال أولًا', 'request_id' => Str::uuid()->toString()])->assertOk();
    $this->actingAs($this->learner)->getJson($this->endpoint)->assertJsonPath('items.0.body', 'راجع المثال أولًا');
});

it('copies no notifications or messages when a send is retried', function () {
    $payload = ['channel' => 'messages', 'body' => 'مرة واحدة', 'request_id' => Str::uuid()->toString()];
    $id = $this->actingAs($this->learner)->postJson($this->endpoint, $payload)->assertOk()->json('id');
    $this->postJson($this->endpoint, $payload)->assertJsonPath('id', $id);
    $this->postJson($this->endpoint, array_replace($payload, ['body' => 'محتوى مختلف']))->assertConflict();
    expect(DB::table('room_communication')->count())->toBe(1);
    expect(DB::table('room_alerts')->count())->toBe(1);
});

it('lets the supervisor publish announcements only to members of the room', function () {
    $payload = ['channel' => 'announcements', 'body' => 'راجعوا الدرس الأول', 'request_id' => Str::uuid()->toString()];
    $this->actingAs($this->learner)->postJson($this->endpoint, $payload)->assertForbidden();
    $id = $this->actingAs($this->room->owner)->postJson($this->endpoint, $payload)->assertOk()->json('id');
    $this->postJson($this->endpoint, $payload)->assertJsonPath('id', $id);
    $this->assertDatabaseCount('room_alerts', 2);
    $this->actingAs($this->peer)->getJson($this->endpoint.'?channel=announcements')->assertJsonPath('items.0.body', $payload['body']);
    $this->getJson('/hub')->assertJsonPath('alerts.0.link', "/rooms?room={$this->room->id}&channel=announcements");
    $this->actingAs(User::factory()->create())->getJson($this->endpoint.'?channel=announcements')->assertForbidden();
});

it('checks active membership and room state even when opening a notice link', function () {
    $other = Room::factory()->create()->owner;
    $this->actingAs($this->room->owner)->getJson($this->endpoint.'?learner='.$other->id)->assertNotFound();
    $this->room->update(['state' => 'paused']);
    $payload = ['channel' => 'messages', 'body' => 'رسالة', 'request_id' => Str::uuid()->toString()];
    $this->actingAs($this->learner)->getJson($this->endpoint)->assertJsonPath('writable', false);
    $this->postJson($this->endpoint, $payload)->assertConflict();
    $this->room->members()->where('user_id', $this->learner->id)->update(['state' => 'removed']);
    $this->getJson($this->endpoint)->assertForbidden();
});

it('delivers separate private copies in a group send', function () {
    $data = ['learners' => [$this->learner->id, $this->peer->id], 'body' => 'رسالة فردية للمجموعة', 'request_id' => Str::uuid()->toString()];
    $this->actingAs($this->learner)->postJson($this->endpoint.'/group', $data)->assertForbidden();
    $this->actingAs($this->room->owner)->postJson($this->endpoint.'/group', $data)->assertJsonPath('created', 2);
    $this->postJson($this->endpoint.'/group', $data)->assertJsonPath('created', 0);
    $this->actingAs($this->peer)->getJson($this->endpoint)->assertJsonCount(1, 'items')
        ->assertJsonMissingPath('items.0.learner_id')->assertJsonPath('items.0.body', $data['body']);
    $this->assertDatabaseCount('room_alerts', 2);
});
