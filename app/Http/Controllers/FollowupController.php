<?php

namespace App\Http\Controllers;

use App\Actions\RoomLog;
use App\Learning\Followup;
use App\Learning\RoomLearning;
use App\Models\Room;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class FollowupController
{
    public function __construct(private Followup $followup, private RoomLearning $learning) {}

    public function today(Request $request)
    {
        $uid = $request->user()->id;
        $rooms = Room::whereHas('members', fn ($query) => $query->where(['user_id' => $uid, 'state' => 'active']))
            ->allowsMemberReading()->orderBy('id')->get();
        $lessons = $this->followup->published($rooms->modelKeys());
        $records = $this->followup->records($lessons, [$uid]);
        $byRoom = $lessons->groupBy('room_id');
        $timezone = DB::table('room_alert_preferences')->where('user_id', $uid)->value('timezone') ?? 'UTC';
        $localToday = CarbonImmutable::today($timezone);
        $weekEnd = $localToday->startOfWeek()->addWeek()->utc();
        $historyEnd = $weekEnd->subWeek();
        $historyStart = $historyEnd->subWeeks(2);
        $joined = DB::table('memberships')->where('user_id', $uid)->whereIn('room_id', $rooms->modelKeys())->pluck('joined_at', 'room_id');
        $roomChanges = DB::table('room_events')->whereIn('room_id', $rooms->modelKeys())
            ->whereIn('action', ['paused', 'active', 'reopen', 'completed', 'closed'])
            ->where('created_at', '>=', $historyStart)->where('created_at', '<', $historyEnd)->pluck('room_id')->all();
        $required = 0;
        $overdue = 0;
        $available = (int) ($request->user()->preferences['hours'] ?? 0) * 60;
        $result = [];
        $backlog = collect();
        $scheduledMinutes = [];
        $weeklyDone = 0;
        foreach ($rooms as $room) {
            $cells = ($byRoom->get($room->id) ?? collect())->map(fn ($lesson) => $this->followup->cell($lesson, $uid, $records));
            $active = $room->state === 'active';
            $scheduled = $cells->filter(fn ($cell) => $cell['due'] && CarbonImmutable::parse($cell['due'])->isPast());
            $onTime = $scheduled->filter(fn ($cell) => $cell['completed'] && $cell['completed'] <= $cell['due'])->count();
            $next = $cells->first(fn ($cell) => ! $cell['locked'] && ! $cell['completed'] && ! $cell['pending']);
            if ($active) {
                $future = $cells->filter(fn ($cell) => $cell['due'] && ! $cell['completed'] && ! $cell['overdue'] && CarbonImmutable::parse($cell['due'])->lt($weekEnd));
                $required += $future->sum('minutes');
                foreach ($future as $entry) {
                    $day = CarbonImmutable::parse($entry['due'])->tz($timezone)->toDateString();
                    $scheduledMinutes[$day] = ($scheduledMinutes[$day] ?? 0) + $entry['minutes'];
                }
                $late = $cells->where('overdue', true);
                $overdue += $late->sum('minutes');
                $backlog = $backlog->concat($late->where('locked', false)->where('pending', false));

            }
            $weeklyDone += $cells->filter(fn ($cell) => $cell['completed'] && CarbonImmutable::parse($cell['completed'])->gte($historyEnd))->count();
            $ETA = null;
            if ($active && $joined->get($room->id) && CarbonImmutable::parse($joined->get($room->id))->lte($historyStart)
                && $room->created_at->lte($historyStart) && ! in_array($room->id, $roomChanges, true)) {
                $doneMinutes = $cells->filter(fn ($cell) => $cell['completed'] && CarbonImmutable::parse($cell['completed'])->betweenIncluded($historyStart, $historyEnd->subSecond()))->sum('minutes');
                $remaining = $cells->whereNull('completed')->sum('minutes');
                if ($doneMinutes > 0) {
                    $ETA = round(2 * $remaining / $doneMinutes, 1);
                }
            }

            $result[] = [
                'id' => $room->id, 'title' => $room->data['name'] ?? '', 'active' => $active,
                'published' => $cells->count(), 'completed' => $cells->whereNotNull('completed')->count(),
                'planned' => (int) ($room->data['lessons'] ?? 0),
                'on_time' => $onTime, 'past_due' => $scheduled->count(),
                'pending' => $cells->where('pending', true)->count(), 'next' => $active ? $next : null, 'estimated_weeks' => $ETA,
                'reviews' => $active ? $cells->filter(fn ($cell) => $cell['review'] && CarbonImmutable::parse($cell['review'])->isPast())->values() : [],
            ];
        }

        $budget = max(0, $available - $required);
        $days = array_map('intval', $request->user()->preferences['days'] ?? []);
        $recovery = $this->followup->recoveryPlan($backlog->sortBy('due'), $localToday, $days ?: range(0, 6), $budget, $scheduledMinutes);

        return ['rooms' => $result, 'weekly_minutes' => $required, 'weekly_available' => $available, 'overdue_minutes' => $overdue,
            'recovery_budget' => $budget, 'recovery' => $recovery, 'weekly_done' => $weeklyDone];
    }

    public function room(Request $request, Room $room)
    {
        Gate::authorize('view', $room);
        $owner = Gate::allows('manage', $room);
        $uid = $request->user()->id;
        $lessons = $this->followup->published([$room->id]);
        $students = $owner ? $room->members()->where('state', 'active')->join('users', 'users.id', '=', 'memberships.user_id')
            ->orderBy('users.id')->toBase()->paginate(12, ['users.id', 'users.name']) : null;
        $ids = $students?->pluck('id')->all() ?? [$uid];
        $records = $this->followup->records($lessons, $ids);
        $rows = $students ? $students->getCollection()->map(fn ($student) => [
            'id' => $student->id, 'name' => $student->name,
            'cells' => $lessons->map(fn ($lesson) => $this->followup->cell($lesson, $student->id, $records, true)),
        ]) : [['id' => $uid, 'name' => $request->user()->name, 'cells' => $lessons->map(fn ($lesson) => $this->followup->cell($lesson, $uid, $records))]];

        return ['owner' => $owner, 'active' => $room->state === 'active', 'rows' => $rows,
            'page' => $students?->currentPage() ?? 1, 'pages' => $students?->lastPage() ?? 1,
            'summary' => $owner ? $this->followup->roomSummary($room, $lessons) : null,
            'unanswered' => $owner && DB::table('room_followup_cycles')->where('room_id', $room->id)->whereNull('answered_at')->exists()];
    }

    public function acknowledge(Room $room)
    {
        return DB::transaction(function () use ($room) {
            $room = Room::lockForUpdate()->findOrFail($room->id);
            Gate::authorize('manage', $room);
            DB::table('room_followup_cycles')->where('room_id', $room->id)->whereNull('answered_at')->update(['answered_at' => now()]);

            return ['ok' => true];
        });
    }

    public function update(Request $request, Room $room, int $lesson)
    {
        $data = $request->validate([
            'action' => 'required|in:agree,extend,request_extension,help,resolve,note,review,suggest_review',
            'student' => 'nullable|integer',
            'at' => 'nullable|date|after:now',
            'text' => 'nullable|string|max:1500',
            'remembered' => 'nullable|boolean',
        ]);

        return DB::transaction(function () use ($request, $room, $lesson, $data) {
            $room = Room::lockForUpdate()->findOrFail($room->id);
            Gate::authorize('view', $room);
            abort_unless($room->state === 'active', 409, 'تتوقف تحديثات المتابعة عند توقف الغرفة.');
            $record = $this->learning->lessons($room)->findOrFail($lesson);
            abort_unless($record->publish_at?->lte(now()), 404);
            $actor = $request->user()->id;
            $ownerAction = in_array($data['action'], ['extend', 'resolve', 'note', 'suggest_review'], true);
            $uid = $ownerAction ? (int) ($data['student'] ?? 0) : $actor;
            if ($ownerAction) {
                Gate::authorize('manage', $room);
                abort_unless($room->members()->where(['user_id' => $uid, 'state' => 'active'])->exists(), 404);
            } else {
                $this->learning->learner($room, $record, $actor, true);
            }

            $key = ['lesson_id' => $lesson, 'user_id' => $uid];
            $previous = DB::table('learning_followup')->where($key)->first();
            $progress = $this->learning->progress($lesson, $uid)->first();
            $due = $this->followup->effectiveDue($previous, $this->followup->pauseEvents([$room->id])->get($room->id, collect()));
            $at = isset($data['at']) ? CarbonImmutable::parse($data['at'])->utc() : null;
            $patch = match ($data['action']) {
                'agree' => $at && ! $due && ! $progress?->completed_at ? ['agreed_due_at' => $at, 'deadline_changed_at' => now()] : [],
                'extend' => $at && $due && $at->gt(CarbonImmutable::parse($due)) && ! $progress?->completed_at ? ['extended_due_at' => $at, 'extension_requested_at' => null, 'deadline_changed_at' => now()] : [],
                'request_extension' => $due && ! $previous?->extension_requested_at && ! $progress?->completed_at ? ['extension_requested_at' => now()] : [],
                'help' => filled($data['text'] ?? null) && ! $previous?->help ? ['help' => $data['text'], 'help_requested_at' => now()] : [],
                'resolve' => $previous?->help ? ['help' => null] : [],
                'note' => ['private_note' => $data['text'] ?? null],
                'suggest_review' => $at ? ['review_at' => $at] : [],
                'review' => ($progress?->read_at || $progress?->completed_at) && array_key_exists('remembered', $data) && $data['remembered'] !== null
                    ? $this->reviewPatch((int) ($previous->review_step ?? 0), (bool) $data['remembered']) : [],
                default => [],
            };
            abort_if($patch === [], 422, 'الإجراء غير متاح بهذه القيم في الحالة الحالية.');
            DB::table('learning_followup')->upsert([$key + $patch + ['created_at' => now(), 'updated_at' => now()]], ['lesson_id', 'user_id'], [...array_keys($patch), 'updated_at']);
            $notice = match ($data['action']) {
                'help' => 'طلب مساعدة في درس',
                'request_extension' => 'طلب تمديد مهلة',
                'extend' => 'مُدّدت مهلة درسك',
                'suggest_review' => 'اقترح المشرف موعد مراجعة',
                default => null,
            };
            if ($notice !== null) {
                RoomLog::alert(RoomLog::add('learning_followup'), [$ownerAction ? $uid : $room->owner_id], $notice, '/rooms?room='.$room->id.'&channel=followup');
            }

            return ['ok' => true];
        });
    }

    private function reviewPatch(int $step, bool $remembered): array
    {
        $step = $remembered ? min($step + 1, 3) : 0;

        return ['review_step' => $step, 'review_at' => now()->addDays([1, 3, 7, 7][$step])];
    }
}
