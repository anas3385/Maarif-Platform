<?php

use App\Models\LearningLesson;
use App\Models\Room;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->admin = User::factory()->create(['is_admin' => true]);
    $this->room = Room::factory()->create();
    $this->student = User::factory()->create();
    $this->room->members()->create(['user_id' => $this->student->id, 'state' => 'active']);
    $this->adminSession = ['admin_id' => $this->admin->id, 'admin_until' => now()->addHour()->timestamp];
});

it('requires a current administrative verification for dashboard and accounts', function () {
    $this->actingAs($this->student)->getJson('/hub/admin-operations/users')->assertForbidden();
    $this->actingAs($this->admin)->getJson('/hub/admin-operations/dashboard')->assertForbidden();
    $this->withSession($this->adminSession)->getJson('/hub/admin-operations/dashboard')->assertOk()->assertJsonPath('metrics.الغرف', 1);
    $this->getJson('/hub/admin-operations/users?role=student')->assertOk()->assertJsonCount(1, 'data')->assertJsonMissingPath('data.0.password');
    $this->getJson('/hub/admin-operations/users/'.$this->student->id)->assertOk()->assertJsonCount(1, 'learning');
});

it('restricts communication without deleting learning, suspends supervisor and resumes explicitly', function () {
    $path = '/hub/admin-operations/users/'.$this->room->owner_id;
    $this->actingAs($this->admin)->withSession($this->adminSession)->postJson($path, ['action' => 'restrict', 'reason' => 'تقييد تجريبي'])->assertOk();
    $this->actingAs($this->room->owner->fresh())->postJson('/hub/communication/'.$this->room->id, ['channel' => 'announcements', 'body' => 'محاولة', 'request_id' => Str::uuid()->toString()])->assertForbidden();
    $this->getJson('/hub/learning/'.$this->room->id)->assertOk();
    $this->actingAs($this->admin)->withSession($this->adminSession)->postJson($path, ['action' => 'suspend', 'reason' => 'إيقاف تجريبي'])->assertOk();
    $this->assertDatabaseHas('rooms', ['id' => $this->room->id, 'state' => 'paused', 'admin_hold' => true]);
    $this->assertDatabaseHas('memberships', ['room_id' => $this->room->id, 'user_id' => $this->student->id, 'state' => 'active']);
    $this->actingAs($this->room->owner->fresh())->getJson('/hub')->assertForbidden();
    $this->actingAs($this->student)->getJson('/hub/learning/'.$this->room->id)->assertOk();
    $this->actingAs($this->admin)->withSession($this->adminSession)->postJson($path, ['action' => 'activate', 'reason' => 'إعادة تفعيل'])->assertOk();
    $this->actingAs($this->room->owner->fresh())->postJson('/hub/rooms/'.$this->room->id.'/state', ['state' => 'active'])->assertForbidden();
    $this->actingAs($this->admin)->withSession($this->adminSession)->postJson('/hub/admin-operations/rooms/'.$this->room->id, ['action' => 'resume', 'reason' => 'استئناف إداري'])->assertOk();
    $this->assertDatabaseHas('rooms', ['id' => $this->room->id, 'state' => 'active', 'admin_hold' => false]);
    $this->assertDatabaseHas('moderation_events', ['target_type' => 'user', 'action' => 'suspend']);
});

it('accepts a scoped report once and lets only the verified administrator hide its selected item', function () {
    $path = '/hub/communication/'.$this->room->id;
    $this->actingAs($this->room->owner)->postJson($path, ['channel' => 'messages', 'learner' => $this->student->id, 'body' => 'نص خاص غير مبلّغ عنه', 'request_id' => Str::uuid()->toString()])->assertOk();
    $id = $this->postJson($path, ['channel' => 'messages', 'learner' => $this->student->id, 'body' => 'نص البلاغ المحدد', 'request_id' => Str::uuid()->toString()])->assertOk()->json('id');
    $this->actingAs($this->student)->postJson($path.'/report/'.$id, ['reason' => 'طلب مراجعة', 'category' => 'abuse'])->assertOk();
    $this->postJson($path.'/report/'.$id, ['reason' => 'تكرار الطلب'])->assertOk();
    $this->assertDatabaseCount('communication_reports', 1);
    $report = DB::table('communication_reports')->value('id');
    $this->postJson('/hub/communication-reports/'.$report, ['status' => 'resolved', 'note' => 'قرار', 'hide' => true])->assertForbidden();
    $this->actingAs($this->admin)->withSession($this->adminSession)->getJson('/hub/communication-reports')->assertOk()->assertJsonPath('data.0.snapshot', 'نص البلاغ المحدد')->assertDontSee('نص خاص غير مبلّغ عنه');
    $this->postJson('/hub/communication-reports/'.$report, ['status' => 'resolved', 'note' => 'معالجة البلاغ', 'hide' => true])->assertOk();
    $this->getJson('/hub/communication-reports/'.$report.'/history')->assertJsonPath('0.action', 'hide');
    $this->actingAs($this->student)->getJson($path)->assertJsonCount(1, 'items')->assertJsonPath('items.0.body', 'نص خاص غير مبلّغ عنه');
});

it('accepts room reports but rejects targets in unrelated rooms and records quality evidence', function () {
    $path = '/hub/reports/'.$this->room->id;
    $other = Room::factory()->create();
    $this->actingAs($this->student)->postJson($path, ['type' => 'user', 'target' => $other->owner_id, 'reason' => 'بلاغ غير صالح'])->assertForbidden();
    $this->postJson($path, ['type' => 'room', 'reason' => 'سلوك غير مناسب'])->assertOk();
    $this->assertDatabaseHas('communication_reports', ['target_type' => 'room', 'target_id' => $this->room->id]);
    $unit = DB::table('learning_units')->insertGetId(['room_id' => $this->room->id, 'title' => 'وحدة', 'position' => 1]);
    $lesson = LearningLesson::create(['learning_unit_id' => $unit, 'title' => 'فكرة', 'minutes' => 15, 'position' => 1, 'completion' => 'reading', 'publish_at' => now()->subDay(), 'content' => ['goal' => 'هدف', 'idea' => 'شرح', 'source' => 'دليل', 'example' => 'مثال', 'task' => null, 'questions' => []]]);
    $this->actingAs($this->admin)->withSession($this->adminSession)->postJson('/hub/admin-operations/rooms/'.$this->room->id.'/quality', ['lesson' => $lesson->id, 'checks' => ['goal' => 'met', 'source' => 'met', 'practice' => 'improve', 'feedback' => 'na'], 'evidence' => 'يحتاج تطبيقاً'])->assertOk();
    $this->getJson('/hub/admin-operations/rooms/'.$this->room->id)->assertJsonPath('reviews.0.evidence', 'يحتاج تطبيقاً');
});
