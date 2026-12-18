<?php

namespace Database\Seeders;

use App\Models\Room;
use App\Models\User;
use Database\Factories\RoomFactory;
use Illuminate\Database\Seeder;

class LearningDemoSeeder extends Seeder
{
    public function run(): void
    {
        abort_unless(app()->environment(['local', 'testing']) && in_array(config('database.connections.mysql.database'), ['nebras_demo', 'nebras_browser', 'nebras_test'], true), 403);
        $owner = User::where('email', 'demo3@example.test')->firstOrFail();
        $room = Room::factory()->create(['owner_id' => $owner->id, 'data' => RoomFactory::plan('مختبر مهارات البيانات')]);
        foreach (User::whereIn('email', ['demo16@example.test', 'demo17@example.test'])->get() as $learner) {
            $room->members()->create(['user_id' => $learner->id, 'state' => 'active', 'joined_at' => now()]);
        }
    }
}
