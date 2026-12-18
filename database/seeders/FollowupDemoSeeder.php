<?php

namespace Database\Seeders;

use App\Models\LearningLesson;
use App\Models\Room;
use App\Models\User;
use Database\Factories\RoomFactory;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class FollowupDemoSeeder extends Seeder
{
    public function run(): void
    {
        abort_unless(app()->environment(['local', 'testing']) && config('database.connections.mysql.database') === 'nebras_browser', 403);
        $owner = User::where('email', 'demo3@example.test')->firstOrFail();
        $student = User::where('email', 'demo16@example.test')->firstOrFail();
        foreach (['غرفة المتابعة', 'غرفة بلا موعد', 'غرفة متوقفة', 'غرفة المصادر', 'غرفة التطبيق'] as $index => $name) {
            $room = Room::factory()->create([
                'owner_id' => $owner->id, 'data' => RoomFactory::plan($name), 'state' => $index === 2 ? 'paused' : 'active',
            ]);
            $room->members()->create(['user_id' => $student->id, 'state' => 'active', 'joined_at' => now()->subMonth()]);
            $unit = DB::table('learning_units')->insertGetId(['room_id' => $room->id, 'title' => 'وحدة المراجعة', 'position' => 1]);
            $lesson = LearningLesson::create([
                'learning_unit_id' => $unit, 'title' => 'استرجاع الفكرة', 'minutes' => 30, 'position' => 1,
                'completion' => 'reading', 'publish_at' => now()->subWeek(),
                'content' => ['goal' => 'أتذكر الفكرة', 'idea' => 'المحتوى التدريبي', 'source' => 'دليل التجربة', 'example' => 'نموذج', 'task' => null, 'questions' => []],
            ]);
            if ($index === 0 || $index === 2) {
                DB::table('learning_followup')->insert(['lesson_id' => $lesson->id, 'user_id' => $student->id, 'agreed_due_at' => now()->subDay()]);
            }
        }
    }
}
