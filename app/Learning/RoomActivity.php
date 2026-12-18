<?php

namespace App\Learning;

use App\Actions\RoomLog;
use App\Models\Room;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class RoomActivity
{
    public function __construct(private RoomLearning $learning) {}

    public function scan(): void
    {
        Room::where('state', 'active')->chunkById(100, function ($rooms) {
            foreach ($rooms as $room) {
                DB::transaction(function () use ($room) {
                    $locked = Room::lockForUpdate()->findOrFail($room->id);
                    if ($locked->state === 'active') {
                        $this->check($locked);
                    }
                });
            }
        });
    }

    public function measure(Room $room): array
    {
        $lessons = $this->learning->lessons($room);
        $attempts = DB::table('learning_attempts')->whereIn('lesson_id', (clone $lessons)->select('id'));
        $events = DB::table('room_events')->where('room_id', $room->id);
        $firstActive = (clone $events)->whereIn('action', ['active', 'reopen'])->max('created_at');
        $plan = (clone $lessons)->where('publish_at', '<=', now())->max('updated_at');
        $review = (clone $attempts)->max('reviewed_at');
        $reply = DB::table('room_communication')->where(['room_id' => $room->id, 'sender_id' => $room->owner_id])->max('created_at');
        $learnerPost = DB::table('room_communication')->where('room_id', $room->id)->where('sender_id', '!=', $room->owner_id)->max('created_at');
        $learner = max($attempts->max('created_at') ?? '', $learnerPost ?? '');
        $trainer = max($plan ?? '', $review ?? '', $reply ?? '', $firstActive ?? '');
        $published = (clone $lessons)->where('publish_at', '<=', now())->exists();

        return ['trainer' => $trainer ?: null, 'learner' => $learner ?: null, 'begun' => $published && $trainer !== ''];
    }

    private function check(Room $room): void
    {
        $signals = $this->measure($room);
        if (! $signals['begun'] || $signals['trainer'] > now()->subDays(7)->toDateTimeString()) {
            return;
        }
        $cycle = DB::table('room_followup_cycles')->where(['room_id' => $room->id, 'activity_at' => $signals['trainer']])->first();
        if (! $cycle) {
            DB::table('room_followup_cycles')->insert(['room_id' => $room->id, 'activity_at' => $signals['trainer'], 'warned_at' => now(), 'created_at' => now()]);
            $this->notice($room, 'inactivity_warning', [$room->owner_id], 'مرت دورة دون نشاط للمشرف. تابع وضع الغرفة.');

            return;
        }
        if ($cycle->answered_at) {
            return;
        }
        if (! $cycle->reminded_at && $cycle->warned_at <= now()->subDays(3)->toDateTimeString()) {
            DB::table('room_followup_cycles')->where('id', $cycle->id)->update(['reminded_at' => now()]);
            $this->notice($room, 'inactivity_reminder', [$room->owner_id], 'تذكير بمتابعة وضع الغرفة.');
        }
        if (! $cycle->escalated_at && $cycle->warned_at <= now()->subDays(7)->toDateTimeString()) {
            DB::table('room_followup_cycles')->where('id', $cycle->id)->update(['escalated_at' => now()]);
            $this->notice($room, 'inactivity_escalation', User::where('is_admin', true)->pluck('id'), 'غرفة بلا متابعة منذ التنبيه الأول.');
        }
    }

    private function notice(Room $room, string $action, iterable $recipients, string $message): void
    {
        $event = DB::table('room_events')->insertGetId([
            'actor_id' => $room->owner_id, 'room_id' => $room->id, 'action' => $action, 'created_at' => now(),
        ]);
        $channel = $action === 'inactivity_escalation' ? '/rooms?admin=1&room=' : '/rooms?channel=followup&room=';
        RoomLog::alert($event, $recipients, $message, $channel.$room->id);
    }
}
