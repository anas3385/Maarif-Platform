<?php

namespace Database\Seeders;

use App\Models\LearningLesson;
use App\Models\Room;
use App\Models\User;
use Database\Factories\RoomFactory;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class ReleaseDemoSeeder extends Seeder
{
    public function run(): void
    {
        abort_unless(app()->environment(['local', 'testing']) && in_array(config('database.connections.mysql.database'), ['nebras_demo', 'nebras_browser', 'nebras_test'], true), 403);
        abort_unless(User::count() === 0 && getenv('NEBRAS_DEMO_PASSWORD'), 409, 'Use an empty demo database and an explicit temporary password.');
        $this->call(RoomsDemoSeeder::class);
        $hash = Hash::make((string) getenv('NEBRAS_DEMO_PASSWORD'));
        for ($i = 24; $i < 38; $i++) {
            User::factory()->create(['email' => "demo$i@example.test", 'name' => 'متعلم '.$i, 'password' => $hash, 'preferences' => ['hours' => 3, 'intent' => 'learn'], 'account_state' => $i === 37 ? 'restricted' : 'active']);
        }
        foreach (['اللغة العربية', 'المهارات الرقمية', 'علوم الحاسوب'] as $index => $name) {
            $owner = User::where('email', 'demo'.(4 + $index % 2).'@example.test')->firstOrFail();
            $room = Room::factory()->create(['owner_id' => $owner->id, 'data' => RoomFactory::plan($name), 'state' => $index === 2 ? 'completed' : 'active']);
            foreach (User::whereBetween('id', [25, 30])->get() as $user) {
                $room->members()->create(['user_id' => $user->id, 'state' => 'active', 'joined_at' => now()->subWeek()]);
            }
        }
        foreach (Room::where('state', 'active')->get() as $room) {
            $unit = DB::table('learning_units')->insertGetId(['room_id' => $room->id, 'title' => 'الوحدة الأولى', 'position' => 1]);
            $lesson = LearningLesson::create(['learning_unit_id' => $unit, 'title' => 'الفكرة الأولى', 'minutes' => 25, 'position' => 1, 'completion' => 'reading', 'publish_at' => now()->subDay(), 'content' => ['goal' => 'أشرح الفكرة وأطبقها', 'idea' => 'اقرأ المثال ثم اكتب ملخصاً قصيراً بأسلوبك.', 'source' => 'مذكرة المشرف', 'example' => 'خطوة صغيرة كل يوم', 'task' => null, 'questions' => []]]);
            $learner = $room->members()->where('state', 'active')->first();
            if ($learner) {
                DB::table('learning_progress')->insert(['lesson_id' => $lesson->id, 'user_id' => $learner->user_id, 'opened_at' => now(), 'read_at' => now(), 'completed_at' => now()]);
                $id = DB::table('room_communication')->insertGetId(['room_id' => $room->id, 'sender_id' => $room->owner_id, 'kind' => 'announcements', 'request_id' => Str::uuid()->toString(), 'body' => 'مرحباً بكم في الوحدة الأولى.', 'created_at' => now()]);
                DB::table('communication_reports')->insert(['room_id' => $room->id, 'reporter_id' => $learner->user_id, 'item_id' => $id, 'target_type' => 'communication', 'target_id' => $id, 'reason' => 'بلاغ تجريبي للمراجعة', 'snapshot' => 'مرحباً بكم في الوحدة الأولى.', 'created_at' => now()]);
            }
        }
    }
}
