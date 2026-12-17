<?php

namespace Database\Seeders;

use App\Models\Invite;
use App\Models\Membership;
use App\Models\Proposal;
use App\Models\Room;
use App\Models\User;
use Database\Factories\RoomFactory;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class RoomsDemoSeeder extends Seeder
{
    public function run(): void
    {
        abort_unless(app()->environment(['local', 'testing']) && in_array(config('database.connections.mysql.database'), ['nebras_demo', 'nebras_browser', 'nebras_test'], true), 403);
        $password = getenv('NEBRAS_DEMO_PASSWORD') ?: bin2hex(random_bytes(16));
        $hash = Hash::make($password);
        $users = [];
        foreach (range(0, 23) as $n) {
            $users[$n] = User::factory()->create(['email' => "demo$n@example.test", 'name' => ['إدارة نبراس', 'أنس', 'أحمد', 'ليلى', 'يوسف', 'ريم', 'سليم', 'رنا'][$n] ?? 'متعلّم '.$n, 'password' => $hash, 'preferences' => ['hours' => 3, 'intent' => 'learn'], 'is_admin' => $n === 0]);
        }
        foreach (['البرمجة', 'الرياضيات', 'اللغة الإنجليزية', 'التصميم', 'الفيزياء', 'مختبر المشاريع', 'علوم الحاسوب وتطبيقات الخوارزميات في الحياة اليومية لطلاب السنة الجامعية الأولى'] as $i => $name) {
            $plan = RoomFactory::plan($name);
            if ($i === 1) {
                $plan = array_merge($plan, ['schedule' => 'timed', 'start' => now()->toDateString(), 'end' => now()->addMonth()->toDateString()]);
            }
            $room = Room::factory()->create(['data' => $plan, 'owner_id' => $users[1 + $i % 3]->id, 'state' => $i === 3 ? 'paused' : 'active', 'capacity' => $i === 2 ? 1 : 12]);
            if ($i === 5) {
                $room->update(['state' => 'setup', 'settings' => null]);

                continue;
            }
            if ($i === 0 || $i === 2) {
                Membership::create(['room_id' => $room->id, 'user_id' => $users[4]->id, 'state' => 'active', 'joined_at' => now()]);
            }
            if ($i === 1) {
                Membership::create(['room_id' => $room->id, 'user_id' => $users[1]->id, 'state' => 'active', 'joined_at' => now()]);
            }
            if ($i === 0) {
                Membership::create(['room_id' => $room->id, 'user_id' => $users[15]->id, 'state' => 'active', 'joined_at' => now()]);
                foreach ([5, 6] as $n) {
                    Membership::create(['room_id' => $room->id, 'user_id' => $users[$n]->id, 'state' => 'pending']);
                }
                Invite::issue($room->id)->update(['expires_at' => now()->subDay()]);
                Invite::issue($room->id)->update(['state' => 'revoked']);
            }
            Invite::issue($room->id);
        }
        Invite::issue(Room::orderBy('id')->skip(1)->firstOrFail()->id, $users[4]->email);
        foreach (['pending', 'changes', 'pending'] as $i => $state) {
            Proposal::create(['data' => RoomFactory::plan(['التفكير النقدي', 'الكيمياء', 'الجبر'][$i]), 'state' => $state, 'user_id' => $users[2]->id]);
        }
    }
}
