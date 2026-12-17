<?php

namespace Database\Factories;

use App\Models\Proposal;
use App\Models\Room;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

class RoomFactory extends Factory
{
    protected $model = Room::class;

    public static function plan(string $name = 'أساسيات البرمجة'): array
    {
        return ['name' => $name, 'subject' => $name, 'category' => 'علوم', 'level' => 'مبتدئ', 'audience' => 'طلاب الجامعة', 'summary' => 'لقاء أسبوعي مع تدريب عملي ومراجعة مشتركة', 'goal' => 'إنجاز مشروع تطبيقي', 'capacity' => 12, 'expected' => 8, 'schedule' => 'open', 'frequency' => 2, 'lessons' => 10, 'hours' => 3, 'sources' => 'ملخصات المشرف', 'method' => 'تعلّم تعاوني', 'cadence' => 'أسبوعياً', 'conditions' => 'الالتزام بالوقت', 'completion' => 'تسليم المشروع', 'assessment' => 'تقييم عملي', 'communication' => 'الاحترام المتبادل', 'access' => 'members', 'visibility' => 'كاملة', 'delivery' => 'ملف', 'retry' => 'مرة واحدة', 'absence' => 'اعتذار', 'late' => 'بالتنسيق مع المشرف'];
    }

    public function definition(): array
    {
        return ['owner_id' => User::factory(), 'data' => self::plan(), 'capacity' => 12, 'settings' => ['intro' => 'مرحباً بكم في رحلتنا', 'color' => 'blue', 'icon' => 'book', 'privacy' => 'link', 'visible' => false, 'alerts' => true], 'state' => 'active', 'proposal_id' => fn ($a) => Proposal::create(['user_id' => $a['owner_id'], 'state' => 'approved', 'data' => is_array($a['data']) ? $a['data'] : json_decode($a['data'], true)])->id];
    }
}
