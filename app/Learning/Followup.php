<?php

namespace App\Learning;

use App\Models\Room;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class Followup
{
    public function published(array $ids): Collection
    {
        return DB::table('learning_lessons as lesson')
            ->join('learning_units as unit', 'unit.id', '=', 'lesson.learning_unit_id')
            ->whereIn('unit.room_id', $ids)->where('lesson.publish_at', '<=', now())
            ->orderBy('unit.position')->orderBy('lesson.position')->orderBy('lesson.id')
            ->get(['lesson.id', 'unit.room_id', 'lesson.title', 'lesson.minutes', 'lesson.prerequisite_id']);
    }

    public function records(Collection $lessons, array $users): array
    {
        $scope = ['learning_progress', 'learning_followup', 'learning_attempts'];
        $result = [];
        foreach ($scope as $table) {
            $columns = $table === 'learning_attempts'
                ? ['id', 'lesson_id', 'user_id', 'kind', 'status', 'number', 'created_at'] : ['*'];
            $result[$table] = DB::table($table)->whereIn('lesson_id', $lessons->pluck('id'))->whereIn('user_id', $users)
                ->orderBy('id')->get($columns)->groupBy(fn ($entry) => $entry->user_id.':'.$entry->lesson_id);
        }

        $result['room_pauses'] = $this->pauseEvents($lessons->pluck('room_id')->unique()->all());

        return $result;
    }

    public function cell(object $lesson, int $uid, array $records, bool $supervisor = false): array
    {
        $key = $uid.':'.$lesson->id;
        $progress = $records['learning_progress']->get($key)?->first();
        $followup = $records['learning_followup']->get($key)?->first();
        $attempts = $records['learning_attempts']->get($key) ?? collect();
        $due = $this->effectiveDue($followup, $records['room_pauses']->get($lesson->room_id, collect()));
        $locked = $lesson->prerequisite_id && ! $records['learning_progress']->get($uid.':'.$lesson->prerequisite_id)?->first()?->completed_at;
        $review = $followup?->review_at;
        $evidence = $progress->read_at ?? $progress?->completed_at;
        if ($review === null && $evidence && ! $followup?->review_step) {
            $review = CarbonImmutable::parse($evidence)->addDay()->toDateTimeString();
        }

        return [
            'id' => $lesson->id, 'room_id' => $lesson->room_id, 'title' => $lesson->title,
            'minutes' => $lesson->minutes, 'locked' => (bool) $locked, 'opened' => $progress?->opened_at,
            'completed' => $progress?->completed_at, 'due' => $due,
            'overdue' => ! $progress?->completed_at && $due && CarbonImmutable::parse($due)->isPast(),
            'pending' => $attempts->contains('status', 'pending'),
            'attempt' => $attempts->last(),
            'evidence' => $attempts->contains(fn ($attempt) => $attempt->kind === 'task' && $attempt->status === 'passed')
                ? 'applied' : ($progress?->read_at ? 'read' : ($progress?->completed_at ? 'completed' : null)),
            'review' => $review,
            'help' => $followup?->help,
            'extension_requested' => $followup?->extension_requested_at,
        ] + ($supervisor ? ['private_note' => $followup?->private_note] : []);
    }

    public function pauseEvents(array $roomIds): Collection
    {
        return DB::table('room_events')->whereIn('room_id', $roomIds)->whereIn('action', ['paused', 'active', 'reopen', 'completed', 'closed'])
            ->orderBy('created_at')->orderBy('id')->get(['room_id', 'action', 'created_at'])->groupBy('room_id');
    }

    public function effectiveDue(?object $followup, Collection $events): ?string
    {
        $raw = $followup->extended_due_at ?? $followup?->agreed_due_at;
        if (! $raw || ! $followup?->deadline_changed_at) {
            return $raw;
        }
        $due = CarbonImmutable::parse($raw);
        $changed = CarbonImmutable::parse($followup->deadline_changed_at);
        $paused = null;
        foreach ($events as $event) {
            $time = CarbonImmutable::parse($event->created_at);
            if ($event->action === 'paused') {
                $paused = $time;
            } elseif ($paused !== null) {
                $start = $paused->max($changed);
                if ($time->gt($start) && $start->lt($due)) {
                    $due = $due->addSeconds($start->diffInSeconds($time));
                }
                $paused = null;
            }
        }

        return $due->toDateTimeString();
    }

    public function recoveryPlan(Collection $backlog, CarbonImmutable $today, array $studyDays, int $budget, array $scheduled): array
    {
        $limits = [];
        for ($offset = 0; $offset < 7; $offset++) {
            $day = $today->addDays($offset);
            if (in_array($day->dayOfWeek, $studyDays, true)) {
                $limits[$day->toDateString()] = 0;
            }
        }
        $count = count($limits);
        if (! $count || ! $budget) {
            return [];
        }
        $planned = $budget + array_sum($scheduled);
        foreach (array_keys($limits) as $index => $day) {
            $limits[$day] = max(0, intdiv($planned, $count) + ($index < $planned % $count ? 1 : 0) - ($scheduled[$day] ?? 0));
        }

        $plan = [];
        foreach ($backlog as $task) {
            if ($task['minutes'] > $budget || $task['minutes'] > array_sum($limits)) {
                continue;
            }
            $left = $task['minutes'];
            $slots = [];
            foreach ($limits as $day => $remaining) {
                $minutes = min($left, $remaining);
                if ($minutes > 0) {
                    $slots[] = ['date' => $day, 'minutes' => $minutes];
                    $limits[$day] -= $minutes;
                    $left -= $minutes;
                }
                if (! $left) {
                    break;
                }
            }
            $budget -= $task['minutes'];
            $plan[] = $task + ['slots' => $slots];
        }

        return $plan;
    }

    public function roomSummary(Room $room, Collection $lessons): array
    {
        $members = $room->members()->where('state', 'active')->select('user_id');
        $attempts = DB::table('learning_attempts')->whereIn('lesson_id', $lessons->pluck('id'))->whereIn('user_id', clone $members);
        $help = DB::table('learning_followup')->whereIn('lesson_id', $lessons->pluck('id'))->whereIn('user_id', clone $members);
        $people = (clone $attempts)->select('lesson_id', 'user_id')->distinct()->get()->groupBy('lesson_id');
        $problem = (clone $attempts)->where(['number' => 1, 'status' => 'failed'])->select('lesson_id', 'user_id')
            ->union((clone $help)->whereNotNull('help_requested_at')->select('lesson_id', 'user_id'))
            ->get()->groupBy('lesson_id');
        $hardest = $lessons->map(function ($lesson) use ($problem, $people) {
            $attempted = $people->get($lesson->id, collect())->pluck('user_id');
            $affected = $problem->get($lesson->id, collect())->pluck('user_id')->intersect($attempted)->unique()->count();
            $total = $attempted->count();

            return ['title' => $lesson->title, 'affected' => $affected, 'attempted' => $total,
                'rate' => $total >= 5 ? $affected / $total : null,
                'notice' => $total >= 5 && $affected / $total >= 0.4];
        })->filter(fn ($row) => $row['affected'] > 0)->sortByDesc(fn ($row) => [$row['rate'] !== null, $row['rate'] ?? 0, $row['affected']])->first();
        $waiting = $attempts->where(['kind' => 'task', 'status' => 'pending'])->orderBy('created_at')->first(['lesson_id', 'created_at']);
        $next = $help->whereNotExists(fn ($q) => $q->selectRaw('1')->from('learning_progress as p')
            ->whereColumn('p.user_id', 'learning_followup.user_id')->whereColumn('p.lesson_id', 'learning_followup.lesson_id')->whereNotNull('p.completed_at'))
            ->selectRaw('MIN(COALESCE(extended_due_at, agreed_due_at)) AS due')
            ->whereRaw('COALESCE(extended_due_at, agreed_due_at) >= ?', [now()])->first();

        return ['difficulty' => $hardest, 'waiting' => $waiting?->created_at, 'next_due' => $next?->due];
    }
}
