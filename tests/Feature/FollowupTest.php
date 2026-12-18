<?php

use App\Learning\RoomActivity;
use App\Models\LearningAttempt;
use App\Models\LearningLesson;
use App\Models\Room;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->room = Room::factory()->create(['created_at' => now()->subMonth()]);
    $this->student = User::factory()->create(['preferences' => ['hours' => 3]]);
    $this->room->members()->create(['user_id' => $this->student->id, 'state' => 'active', 'joined_at' => now()->subMonth()]);
    $unit = DB::table('learning_units')->insertGetId(['room_id' => $this->room->id, 'title' => 'الوحدة الأولى', 'position' => 1]);
    $this->lesson = LearningLesson::create([
        'learning_unit_id' => $unit, 'title' => 'الدراسة الأولى', 'minutes' => 30, 'position' => 1,
        'completion' => 'reading', 'publish_at' => now()->subMonth(),
        'content' => ['goal' => 'هدف', 'idea' => 'فكرة', 'source' => 'مرجع', 'example' => 'مثال', 'task' => null, 'questions' => []],
    ]);
    $this->path = '/hub/followup/'.$this->room->id;
    $this->action = $this->path.'/'.$this->lesson->id;
});

it('counts only agreed deadlines, honors an extension, and keeps notes private', function () {
    $this->actingAs($this->student)->getJson('/hub/today')->assertJsonPath('rooms.0.past_due', 0)
        ->assertJsonPath('rooms.0.published', 1)->assertJsonPath('rooms.0.estimated_weeks', null);
    $this->postJson($this->action, ['action' => 'agree', 'at' => now()->addHour()->toISOString()])->assertOk();
    $this->postJson($this->action, ['action' => 'agree', 'at' => now()->addDay()->toISOString()])->assertUnprocessable();
    $this->travel(2)->hours();
    $this->getJson('/hub/today')->assertJsonPath('overdue_minutes', 30)->assertJsonPath('recovery.0.id', $this->lesson->id);
    $this->postJson($this->action, ['action' => 'request_extension'])->assertOk();
    $this->postJson($this->action, ['action' => 'help', 'text' => 'أحتاج شرح المثال'])->assertOk();
    $this->actingAs($this->room->owner)->getJson($this->path)->assertJsonPath('rows.0.cells.0.help', 'أحتاج شرح المثال');
    $this->postJson($this->action, ['action' => 'note', 'student' => $this->student->id, 'text' => 'ملاحظة المشرف'])->assertOk();
    $this->postJson($this->action, ['action' => 'extend', 'student' => $this->student->id, 'at' => now()->addDays(2)->toISOString()])->assertOk();
    $this->actingAs($this->student)->getJson($this->path)->assertJsonPath('rows.0.cells.0.overdue', false)
        ->assertJsonPath('rows.0.cells.0.extension_requested', null)->assertJsonMissingPath('rows.0.cells.0.private_note');
    $this->getJson('/hub/today')->assertJsonPath('overdue_minutes', 0);
});

it('preserves completion and tracks a review separately', function () {
    $path = '/hub/learning/'.$this->room->id.'/lessons/'.$this->lesson->id.'/progress';
    $this->actingAs($this->student)->postJson($path, ['read' => true])->assertOk();
    $this->getJson('/hub/today')->assertJsonPath('rooms.0.completed', 1)->assertJsonPath('rooms.0.reviews', []);
    $this->travel(2)->days();
    $this->getJson('/hub/today')->assertJsonPath('rooms.0.reviews.0.evidence', 'read');
    $this->postJson($this->action, ['action' => 'review', 'remembered' => true])->assertOk();
    $this->getJson('/hub/today')->assertJsonPath('rooms.0.completed', 1)->assertJsonPath('rooms.0.reviews', []);
});

it('separates the supervisor roster and ignores paused rooms for current workload', function () {
    $this->actingAs($this->student)->postJson($this->action, ['action' => 'agree', 'at' => now()->addMinute()->toISOString()])->assertOk();
    $this->postJson($this->action, ['action' => 'note', 'student' => $this->student->id, 'text' => 'خاص'])->assertForbidden();
    $this->travel(2)->minutes();
    $this->room->update(['state' => 'paused']);
    $this->getJson('/hub/today')->assertJsonPath('rooms.0.active', false)->assertJsonPath('overdue_minutes', 0);
    $this->postJson($this->action, ['action' => 'help', 'text' => 'اختبار'])->assertConflict();
    $other = Room::factory()->create();
    $this->getJson('/hub/followup/'.$other->id)->assertForbidden();
});

it('signals lesson difficulty at forty percent using distinct attempts', function () {
    foreach ([$this->student, ...User::factory()->count(4)->create()] as $index => $user) {
        if ($index > 0) {
            $this->room->members()->create(['user_id' => $user->id, 'state' => 'active']);
        }
        LearningAttempt::create(['lesson_id' => $this->lesson->id, 'user_id' => $user->id,
            'kind' => 'quiz', 'request_id' => Str::uuid()->toString(), 'number' => 1,
            'status' => $index < 2 ? 'failed' : 'passed', 'response' => []]);
    }
    $this->actingAs($this->room->owner)->getJson($this->path)
        ->assertJsonPath('summary.difficulty.affected', 2)->assertJsonPath('summary.difficulty.attempted', 5)
        ->assertJsonPath('summary.difficulty.notice', true);
});

it('records one inactivity warning, reminder and escalation and accepts a response', function () {
    $activity = app(RoomActivity::class);
    $this->lesson->forceFill(['updated_at' => now()->subDays(8)])->save();
    $admin = User::factory()->create(['is_admin' => true]);
    $activity->scan();
    $activity->scan();
    $this->assertDatabaseCount('room_followup_cycles', 1)->assertDatabaseCount('room_alerts', 1);
    $this->travel(3)->days();
    $activity->scan();
    $activity->scan();
    $this->assertDatabaseCount('room_alerts', 2);
    $this->travel(4)->days();
    $activity->scan();
    $activity->scan();
    $this->assertDatabaseCount('room_alerts', 3)->assertDatabaseHas('room_alerts', ['user_id' => $admin->id]);
    $this->actingAs($this->room->owner)->postJson($this->path.'/acknowledge')->assertOk();
    $this->getJson($this->path)->assertJsonPath('unanswered', false);
});

it('limits the copied prompt to selected sources and checks discussion and report access', function () {
    $room = $this->room;
    $path = '/hub/curriculum/'.$room->id;
    $private = '/hub/communication/'.$room->id;
    $source = $this->actingAs($room->owner)->postJson($path, [
        'reference' => 'مرجع أول', 'locator' => 'ص ٥', 'excerpt' => 'مقتطف مصرح به',
    ])->assertOk()->json('id');
    $this->postJson($path, ['reference' => 'مرجع آخر', 'locator' => 'ص ٤', 'excerpt' => 'مقتطف محجوب'])->assertOk();
    $this->postJson($path.'/'.$source.'/link', ['lesson' => $this->lesson->id, 'kind' => 'objective'])->assertOk();
    $this->getJson($path)->assertJsonPath('sources.0.coverage', 'partial');
    $prompt = $this->postJson($path.'/prompt', ['sources' => [$source]])->assertOk()->json('prompt');
    expect($prompt)->toContain('مقتطف مصرح به')->not->toContain('مقتطف محجوب');
    $this->actingAs($this->student)->getJson($path)->assertForbidden();
    $message = $this->postJson($private, ['channel' => 'discussion', 'lesson' => $this->lesson->id, 'request_id' => Str::uuid()->toString(), 'body' => 'تعليق على المثال'])->assertOk()->json('id');
    $this->actingAs($room->owner)->getJson($private.'?channel=discussion&lesson='.$this->lesson->id)->assertJsonPath('items.0.body', 'تعليق على المثال');
    $this->postJson($private.'/report/'.$message, ['reason' => 'مراجعة المحتوى'])->assertOk();
    $this->getJson('/hub/communication-reports')->assertForbidden();
    $admin = User::factory()->create(['is_admin' => true]);
    $this->actingAs($admin)->withSession(['admin_id' => $admin->id, 'admin_until' => now()->addHour()->timestamp]);
    $this->getJson('/hub/communication-reports')->assertOk()->assertJsonPath('data.0.snapshot', 'تعليق على المثال');
});

it('holds quiet-hour alerts until the configured local end', function () {
    $this->travelTo(now()->setTime(20, 0));
    $this->actingAs($this->student)->postJson('/hub/alert-preferences', [
        'enabled' => true, 'timezone' => 'Asia/Damascus', 'quiet_start' => '22:00', 'quiet_end' => '07:00',
    ])->assertOk();
    $this->actingAs($this->room->owner)->postJson('/hub/communication/'.$this->room->id, [
        'channel' => 'announcements', 'request_id' => Str::uuid()->toString(), 'body' => 'تنبيه هادئ',
    ])->assertOk();
    $this->actingAs($this->student)->getJson('/hub')->assertJsonCount(0, 'alerts');
    $this->postJson('/hub/read')->assertOk();
    $this->travel(9)->hours();
    $this->getJson('/hub')->assertJsonCount(1, 'alerts')->assertJsonPath('alerts.0.read_at', null);
});

it('moves a deadline by the time spent in a recorded pause', function () {
    $due = now()->addHours(4);
    $this->actingAs($this->student)->postJson($this->action, ['action' => 'agree', 'at' => $due->toISOString()])->assertOk();
    $this->travel(2)->hours();
    $this->actingAs($this->room->owner)->postJson('/hub/rooms/'.$this->room->id.'/state', ['state' => 'paused', 'reason' => 'توقف تجريبي'])->assertOk();
    $this->travel(3)->hours();
    $this->postJson('/hub/rooms/'.$this->room->id.'/state', ['state' => 'active'])->assertOk();
    $this->actingAs($this->student)->getJson($this->path)->assertJsonPath('rows.0.cells.0.overdue', false)
        ->assertJsonPath('rows.0.cells.0.due', $due->addHours(3)->toDateTimeString());
});
