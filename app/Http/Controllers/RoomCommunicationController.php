<?php

namespace App\Http\Controllers;

use App\Actions\RoomLog;
use App\Learning\RoomLearning;
use App\Models\Room;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Ramsey\Uuid\Uuid;

class RoomCommunicationController
{
    public function __construct(private RoomLearning $learning) {}

    public function index(Request $request, Room $room)
    {
        Gate::authorize('view', $room);
        $input = $request->validate([
            'learner' => 'nullable|integer|min:1',
            'lesson' => 'nullable|required_if:channel,discussion|integer|min:1',
            'channel' => 'nullable|in:messages,announcements,discussion',
            'before' => 'nullable|integer|min:1',
        ]);
        $channel = $input['channel'] ?? 'messages';
        $owner = Gate::allows('manage', $room);
        $learners = $owner && $channel === 'messages' ? $room->members()->where('state', 'active')
            ->join('users', 'users.id', '=', 'memberships.user_id')
            ->orderBy('users.name')->orderBy('users.id')->get(['users.id', 'users.name']) : [];
        $learner = $channel === 'messages'
            ? $this->learner($room, $request->user()->id, isset($input['learner']) ? (int) $input['learner'] : null)
            : null;
        $lesson = $channel === 'discussion' ? $this->discussionLesson($room, (int) $input['lesson'], $request->user()->id) : null;
        $query = $this->items($room, $channel, $learner, $lesson)
            ->when(isset($input['before']), fn ($query) => $query->where('room_communication.id', '<', $input['before']))
            ->join('users', 'users.id', '=', 'room_communication.sender_id')
            ->orderByDesc('room_communication.id');
        $items = $channel === 'messages' && $learner === null ? collect() : $query
            ->limit(51)->get(['room_communication.id', 'sender_id', 'users.name as sender', 'body', 'room_communication.created_at']);

        return [
            'owner' => $owner,
            'writable' => $room->state === 'active' && $request->user()->account_state === 'active',
            'learner' => $learner,
            'learners' => $learners,
            'items' => $items->take(50)->values(),
            'before' => $items->count() > 50 ? $items->get(49)->id : null,
        ];
    }

    public function store(Request $request, Room $room)
    {
        abort_unless($request->user()->account_state === 'active', 403, 'المشاركة مقيدة مؤقتاً.');
        $input = $request->validate([
            'channel' => 'required|in:messages,announcements,discussion',
            'learner' => 'nullable|integer|min:1',
            'lesson' => 'nullable|required_if:channel,discussion|integer|min:1',
            'body' => 'required|string|min:1|max:3000',
            'request_id' => 'required|uuid',
        ]);

        return DB::transaction(function () use ($request, $room, $input) {
            $room = Room::lockForUpdate()->findOrFail($room->id);
            Gate::authorize('view', $room);
            abort_unless($room->state === 'active', 409, 'الإرسال متاح في الغرف النشطة.');
            $uid = $request->user()->id;
            $channel = $input['channel'];
            $learner = null;
            if ($channel === 'announcements') {
                Gate::authorize('manage', $room);
            } elseif ($channel === 'messages') {
                $learner = $this->learner($room, $uid, isset($input['learner']) ? (int) $input['learner'] : null);
                abort_unless($learner !== null, 422, 'اختر طالبًا من الغرفة.');
            }

            $lesson = $channel === 'discussion' ? $this->discussionLesson($room, (int) $input['lesson'], $uid, true) : null;
            $previous = DB::table('room_communication')->where(['room_id' => $room->id, 'sender_id' => $uid, 'request_id' => $input['request_id']])->first();
            if ($previous) {
                abort_unless($previous->kind === $channel && $previous->learner_id === $learner && $previous->lesson_id === $lesson && $previous->body === $input['body'], 409, 'استُخدم معرّف الإرسال لمحتوى آخر.');

                return ['id' => $previous->id];
            }
            $id = DB::table('room_communication')->insertGetId([
                'room_id' => $room->id,
                'sender_id' => $uid,
                'learner_id' => $learner,
                'lesson_id' => $lesson,
                'kind' => $channel,
                'body' => $input['body'],
                'request_id' => $input['request_id'],
                'created_at' => now(),
            ]);

            $link = '/rooms?room='.$room->id.'&channel='.$channel;
            if ($channel === 'announcements') {
                $ids = $room->members()->where('state', 'active')->where('user_id', '!=', $uid)->pluck('user_id');
                RoomLog::alert(RoomLog::add('announcement', $room->id), $ids, 'إعلان جديد في غرفتك', $link);
            } elseif ($channel === 'messages') {
                $recipient = $uid === $room->owner_id ? $learner : $room->owner_id;
                $link .= $recipient === $room->owner_id ? '&learner='.$learner : '';
                // Private events carry neither the room identifier nor the message body.
                RoomLog::alert(RoomLog::add('direct_message'), [$recipient], 'رسالة جديدة في غرفتك', $link);
            }

            return ['id' => $id];
        });
    }

    public function group(Request $request, Room $room)
    {
        abort_unless($request->user()->account_state === 'active', 403, 'المشاركة مقيدة مؤقتاً.');
        $input = $request->validate([
            'learners' => 'required|array|list|min:2|max:50',
            'learners.*' => 'required|integer|min:1|distinct',
            'body' => 'required|string|max:3000',
            'request_id' => 'required|uuid',
        ]);

        return DB::transaction(function () use ($request, $room, $input) {
            $locked = Room::lockForUpdate()->findOrFail($room->id);
            Gate::authorize('manage', $locked);
            abort_unless($locked->state === 'active', 409, 'الإرسال متاح في الغرف النشطة.');
            $ids = $locked->members()->where('state', 'active')->whereIn('user_id', $input['learners'])->pluck('user_id');
            abort_unless($ids->count() === count($input['learners']), 404);
            $uid = $request->user()->id;
            $created = 0;
            foreach ($ids as $learner) {
                $key = Uuid::uuid5($input['request_id'], "room-{$locked->id}-member-$learner")->toString();
                $changed = DB::table('room_communication')->insertOrIgnore([
                    'room_id' => $locked->id, 'sender_id' => $uid, 'learner_id' => $learner,
                    'kind' => 'messages', 'body' => $input['body'], 'request_id' => $key, 'created_at' => now(),
                ]);
                if ($changed) {
                    $created++;
                    RoomLog::alert(RoomLog::add('direct_message'), [$learner], 'رسالة جديدة في غرفتك', '/rooms?room='.$locked->id.'&channel=messages');
                }
            }

            return ['created' => $created];
        });
    }

    private function learner(Room $room, int $uid, ?int $target): ?int
    {
        if ($room->owner_id !== $uid) {
            abort_if($target !== null && $target !== $uid, 403);

            return $uid;
        }

        abort_if($target !== null && ! $room->members()->where(['user_id' => $target, 'state' => 'active'])->exists(), 404);

        return $target;
    }

    private function discussionLesson(Room $room, int $id, int $uid, bool $action = false): int
    {
        $lesson = $this->learning->lessons($room)->findOrFail($id);
        abort_unless($lesson->publish_at?->lte(now()), 404);
        if ($room->owner_id !== $uid) {
            $this->learning->learner($room, $lesson, $uid, $action);
        }

        return $lesson->id;
    }

    private function items(Room $room, string $channel, ?int $learner, ?int $lesson): Builder
    {
        return DB::table('room_communication')->whereNull('hidden_at')->where([
            'room_id' => $room->id,
            'kind' => $channel,
            'learner_id' => $learner,
            'lesson_id' => $lesson,
        ]);
    }
}
