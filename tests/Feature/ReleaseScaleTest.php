<?php

use App\Models\LearningLesson;
use App\Models\Room;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

it('measures isolated release endpoint scale', function (int $users, int $rooms) {
    if (getenv('NEBRAS_SCALE') !== '1') {
        $this->markTestSkipped('Opt in with NEBRAS_SCALE=1 on isolated nebras_test.');
    }
    expect(config('database.connections.mysql.database'))->toBe('nebras_test');
    $admin = User::factory()->create(['is_admin' => true]);
    $owner = User::factory()->create();
    $student = User::factory()->create();
    $hash = Hash::make('isolated-benchmark-password');
    for ($i = 3; $i < $users; $i += 250) {
        $rows = [];
        for ($j = $i; $j < min($i + 250, $users); $j++) {
            $rows[] = ['name' => 'متعلم '.$j, 'email' => "scale$j@example.test", 'password' => $hash, 'email_verified_at' => now(), 'created_at' => now(), 'updated_at' => now()];
        }
        DB::table('users')->insert($rows);
    }
    $ids = User::where('id', '>', $student->id)->pluck('id')->all();
    $first = null;
    for ($i = 0; $i < $rooms; $i++) {
        $room = Room::factory()->create(['owner_id' => $owner->id]);
        $first ??= $room;
        $unit = DB::table('learning_units')->insertGetId(['room_id' => $room->id, 'title' => 'وحدة', 'position' => 1]);
        $lesson = LearningLesson::create(['learning_unit_id' => $unit, 'title' => 'فكرة', 'minutes' => 15, 'position' => 1, 'completion' => 'reading', 'publish_at' => now()->subDay(), 'content' => ['goal' => 'هدف', 'idea' => 'شرح', 'source' => 'دليل', 'example' => 'مثال', 'task' => null, 'questions' => []]]);
        $members = array_slice($ids, $i * 5, 5);
        if ($i < 5) {
            $members[] = $student->id;
        }
        $event = DB::table('room_events')->insertGetId(['actor_id' => $owner->id, 'room_id' => $room->id, 'action' => 'test', 'created_at' => now()]);
        foreach ($members as $id) {
            DB::table('memberships')->insert(['room_id' => $room->id, 'user_id' => $id, 'state' => 'active', 'joined_at' => now()]);
            DB::table('learning_progress')->insert(['lesson_id' => $lesson->id, 'user_id' => $id, 'opened_at' => now()]);
            DB::table('learning_attempts')->insert(['lesson_id' => $lesson->id, 'user_id' => $id, 'kind' => 'task', 'request_id' => Str::uuid()->toString(), 'number' => 1, 'status' => 'pending', 'response' => json_encode(['text' => 'fixture']), 'created_at' => now(), 'updated_at' => now()]);
            DB::table('room_alerts')->insert(['user_id' => $id, 'event_id' => $event, 'message' => 'test notification', 'created_at' => now()]);
            DB::table('room_communication')->insert(['room_id' => $room->id, 'sender_id' => $id, 'learner_id' => $id, 'kind' => 'messages', 'request_id' => Str::uuid()->toString(), 'body' => 'test message', 'created_at' => now()]);
        }
    }
    $id = $first->id;
    $paths = [[$student, '/hub/today'], [$student, '/hub/'], [$student, "/hub/communication/$id"], [$owner, "/hub/followup/$id"], [$owner, "/hub/learning/$id/review"], [$admin, '/hub/admin-operations/users'], [$admin, '/hub/admin-operations/dashboard'], [$admin, '/hub/?admin=1']];
    foreach ($paths as [$actor, $path]) {
        $this->actingAs($actor)->withSession(['admin_id' => $admin->id, 'admin_until' => now()->addHour()->timestamp]);
        $results = [];
        for ($i = 0; $i < 3; $i++) {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $start = hrtime(true);
            $result = $this->getJson($path);
            $ms = (hrtime(true) - $start) / 1e6;
            $queries = count(DB::getQueryLog());
            DB::disableQueryLog();
            $result->assertOk();
            $results[] = ['ms' => round($ms, 2), 'queries' => $queries, 'bytes' => strlen($result->getContent())];
        }
        fwrite(STDOUT, 'SCALE '.json_encode(['users' => $users, 'rooms' => $rooms, 'path' => $path, 'measurements' => $results, 'peak_php_bytes' => memory_get_peak_usage(true)])."\n");
    }
})->with([[100, 10], [1000, 100], [5000, 500]])->group('scale');
