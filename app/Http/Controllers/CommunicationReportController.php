<?php

namespace App\Http\Controllers;

use App\Actions\RoomLog;
use App\Learning\RoomLearning;
use App\Models\Room;
use App\Moderation\Audit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class CommunicationReportController
{
    private const REASONS = 'nullable|in:abuse,bullying,defamation,privacy,inappropriate,spam,impersonation,authority,offtopic,other';

    public function store(Request $request, Room $room, int $item, RoomLearning $learning)
    {
        $data = $request->validate(['reason' => 'required|string|min:3|max:1000', 'category' => self::REASONS]);

        return DB::transaction(function () use ($request, $room, $item, $learning, $data) {
            $locked = Room::lockForUpdate()->findOrFail($room->id);
            Gate::authorize('view', $locked);
            $uid = $request->user()->id;
            $entry = DB::table('room_communication')->where(['room_id' => $locked->id, 'id' => $item])->whereNull('hidden_at')->first();
            abort_unless($entry !== null, 404);
            if ($entry->kind === 'messages' && $locked->owner_id !== $uid) {
                abort_unless($entry->learner_id === $uid, 403);
            }
            if ($entry->kind === 'discussion' && $locked->owner_id !== $uid) {
                $lesson = $learning->lessons($locked)->findOrFail($entry->lesson_id);
                $learning->learner($locked, $lesson, $uid);
            }
            $this->save($locked, $uid, 'communication', $item, $entry->body, $data, $item);

            return ['ok' => true];
        });
    }

    public function general(Request $request, Room $room, RoomLearning $learning)
    {
        $data = $request->validate(['type' => 'required|in:lesson,user,room', 'target' => 'nullable|required_unless:type,room|integer|min:1', 'reason' => 'required|string|min:3|max:1000', 'category' => self::REASONS]);

        return DB::transaction(function () use ($request, $room, $learning, $data) {
            $locked = Room::lockForUpdate()->findOrFail($room->id);
            Gate::authorize('view', $locked);
            $uid = $request->user()->id;
            $target = (int) ($data['target'] ?? $locked->id);
            if ($data['type'] === 'lesson') {
                $lesson = $learning->lessons($locked)->where('publish_at', '<=', now())->findOrFail($target);
                if ($locked->owner_id !== $uid) {
                    $learning->learner($locked, $lesson, $uid);
                }
                $snapshot = $lesson->title.' — '.$lesson->content['idea'];
            } elseif ($data['type'] === 'user') {
                $allowed = $target === $locked->owner_id || (($locked->owner_id === $uid || ($locked->settings['visible'] ?? false)) && $locked->members()->where(['user_id' => $target, 'state' => 'active'])->exists());
                abort_unless($allowed && $target !== $uid, 403);
                $snapshot = (string) DB::table('users')->where('id', $target)->value('name');
            } else {
                $target = $locked->id;
                $snapshot = $locked->data['name'];
            }
            $this->save($locked, $uid, $data['type'], $target, $snapshot, $data);

            return ['ok' => true];
        });
    }

    private function save(Room $room, int $uid, string $type, int $target, string $snapshot, array $data, ?int $item = null): void
    {
        DB::table('communication_reports')->insertOrIgnore([
            'room_id' => $room->id, 'reporter_id' => $uid, 'item_id' => $item, 'target_type' => $type, 'target_id' => $target,
            'category' => $data['category'] ?? 'other', 'reason' => $data['reason'], 'snapshot' => $snapshot, 'created_at' => now(),
        ]);
    }

    public function index(Request $request)
    {
        Gate::authorize('inspect', Room::class);
        $filter = $request->validate(['status' => 'nullable|in:new,reviewing,needs_info,resolved,rejected,closed']);

        return DB::table('communication_reports as report')
            ->join('users as reporter', 'reporter.id', '=', 'report.reporter_id')
            ->join('rooms', 'rooms.id', '=', 'report.room_id')
            ->leftJoin('room_communication as item', 'item.id', '=', 'report.item_id')
            ->leftJoin('users as reviewer', 'reviewer.id', '=', 'report.reviewer_id')
            ->when(isset($filter['status']), fn ($query) => $query->where('report.status', $filter['status']))
            ->select(['report.id', 'report.reason', 'report.snapshot', 'report.created_at', 'report.status', 'report.target_type', 'report.category', 'report.room_id', 'report.target_id', 'reporter.name as reporter', 'reviewer.name as reviewer', 'item.kind as kind', 'item.sender_id as sender_id', 'item.hidden_at as hidden_at'])
            ->selectRaw("JSON_UNQUOTE(JSON_EXTRACT(rooms.data, '$.name')) AS room")
            ->orderByDesc('report.id')->paginate(30);
    }

    public function history(int $report)
    {
        Gate::authorize('inspect', Room::class);
        abort_unless(DB::table('communication_reports')->where('id', $report)->exists(), 404);

        return Audit::history('report', $report);
    }

    public function decide(Request $request, int $report)
    {
        Gate::authorize('inspect', Room::class);
        $data = $request->validate(['status' => 'required|in:reviewing,needs_info,resolved,rejected,closed', 'note' => 'required|string|min:3|max:1000', 'hide' => 'nullable|boolean']);

        return DB::transaction(function () use ($report, $data) {
            $record = DB::table('communication_reports')->where('id', $report)->lockForUpdate()->first();
            abort_unless($record !== null, 404);
            abort_if($record->status === 'closed', 409);
            if ($data['hide'] ?? false) {
                abort_unless($record->item_id && $data['status'] === 'resolved', 422);
                DB::table('room_communication')->where(['id' => $record->item_id, 'room_id' => $record->room_id])->whereNull('hidden_at')->update(['hidden_at' => now()]);
            }
            DB::table('communication_reports')->where('id', $report)->update(['status' => $data['status'], 'reviewer_id' => auth()->id(), 'updated_at' => now()]);
            Audit::record('report', $report, ($data['hide'] ?? false) ? 'hide' : 'decision', $record->status, $data['status'], $data['note']);
            // No reporter identity, snapshot or private thread is included in alerts or room history.
            RoomLog::alert(RoomLog::add('report_status', target: $record->reporter_id), [$record->reporter_id], 'تم تحديث حالة بلاغك.');

            return ['ok' => true];
        });
    }
}
