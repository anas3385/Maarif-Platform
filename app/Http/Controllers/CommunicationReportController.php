<?php

namespace App\Http\Controllers;

use App\Learning\RoomLearning;
use App\Models\Room;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class CommunicationReportController
{
    public function store(Request $request, Room $room, int $item, RoomLearning $learning)
    {
        $data = $request->validate(['reason' => 'required|string|min:3|max:1000']);

        return DB::transaction(function () use ($request, $room, $item, $learning, $data) {
            $locked = Room::lockForUpdate()->findOrFail($room->id);
            Gate::authorize('view', $locked);
            $uid = $request->user()->id;
            $entry = DB::table('room_communication')->where(['room_id' => $locked->id, 'id' => $item])->first();
            abort_unless($entry !== null, 404);
            if ($entry->kind === 'messages' && $locked->owner_id !== $uid) {
                abort_unless($entry->learner_id === $uid, 403);
            }
            if ($entry->kind === 'discussion' && $locked->owner_id !== $uid) {
                $lesson = $learning->lessons($locked)->findOrFail($entry->lesson_id);
                $learning->learner($locked, $lesson, $uid);
            }
            DB::table('communication_reports')->insertOrIgnore([
                'room_id' => $locked->id, 'reporter_id' => $uid, 'item_id' => $item,
                'reason' => $data['reason'], 'snapshot' => $entry->body, 'created_at' => now(),
            ]);

            return ['ok' => true];
        });
    }

    public function index()
    {
        Gate::authorize('inspect', Room::class);

        return DB::table('communication_reports as report')
            ->join('users as reporter', 'reporter.id', '=', 'report.reporter_id')
            ->join('rooms', 'rooms.id', '=', 'report.room_id')
            ->select(['report.id', 'report.reason', 'report.snapshot', 'report.created_at', 'reporter.name as reporter'])
            ->selectRaw("JSON_UNQUOTE(JSON_EXTRACT(rooms.data, '$.name')) AS room")
            ->orderByDesc('report.id')->paginate(30);
    }
}
