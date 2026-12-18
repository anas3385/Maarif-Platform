<?php

namespace App\Actions;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class RoomLog
{
    public static function add(string $action, ?int $room = null, ?int $proposal = null, ?string $reason = null, ?string $internal = null, ?int $target = null): int
    {
        return DB::table('room_events')->insertGetId(['actor_id' => auth()->id(), 'action' => $action, 'room_id' => $room, 'proposal_id' => $proposal, 'reason' => $reason, 'internal' => $internal, 'target_id' => $target, 'created_at' => now()]);
    }

    public static function alert(int $event, iterable $ids, string $message, ?string $link = null): void
    {
        foreach (collect($ids)->unique()->chunk(500) as $chunk) {
            $preferences = DB::table('room_alert_preferences')->whereIn('user_id', $chunk)->get()->keyBy('user_id');
            DB::table('room_alerts')->insertOrIgnore($chunk->map(fn ($id) => [
                'user_id' => $id, 'event_id' => $event, 'message' => $message, 'link' => $link,
                'visible_at' => self::visibility($preferences->get($id)), 'created_at' => now(),
            ])->all());
        }
    }

    private static function visibility(?object $preference): ?CarbonImmutable
    {
        if (! $preference) {
            return null;
        }
        $local = CarbonImmutable::now($preference->timezone);
        $clock = $local->format('H:i');
        $start = $preference->quiet_start;
        $end = $preference->quiet_end;
        $overnight = $start > $end;
        $quiet = $overnight ? ($clock >= $start || $clock < $end) : ($clock >= $start && $clock < $end);
        if (! $quiet) {
            return null;
        }
        $resume = $overnight && $clock >= $start ? $local->addDay() : $local;

        return $resume->setTimeFromTimeString($end)->utc();
    }
}
