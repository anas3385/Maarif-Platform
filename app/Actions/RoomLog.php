<?php

namespace App\Actions;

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
            DB::table('room_alerts')->insertOrIgnore($chunk->map(fn ($id) => ['user_id' => $id, 'event_id' => $event, 'message' => $message, 'link' => $link, 'created_at' => now()])->all());
        }
    }
}
