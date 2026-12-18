<?php

namespace App\Moderation;

use Illuminate\Support\Facades\DB;

class Audit
{
    public static function record(string $type, int $id, string $action, ?string $previous, ?string $next, string $reason): void
    {
        DB::table('moderation_events')->insert([
            'actor_id' => auth()->id(), 'target_type' => $type, 'target_id' => $id,
            'action' => $action, 'previous' => $previous, 'next' => $next, 'reason' => $reason, 'created_at' => now(),
        ]);
    }

    public static function history(string $type, int $id)
    {
        return DB::table('moderation_events')->where(['target_type' => $type, 'target_id' => $id])->latest('id')->limit(100)->get();
    }
}
