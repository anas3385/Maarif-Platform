<?php

namespace App\Learning;

use App\Models\LearningAttempt;
use App\Models\LearningLesson;
use App\Models\Room;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as Query;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class RoomLearning
{
    /** @return Builder<LearningLesson> */
    public function lessons(Room $room): Builder
    {
        return LearningLesson::whereIn('learning_unit_id', $this->units($room)->select('id'));
    }

    public function units(Room $room): Query
    {
        return DB::table('learning_units')->where('room_id', $room->id);
    }

    public function readable(Room $room): void
    {
        Gate::authorize('view', $room);
    }

    public function editable(Room $room): void
    {
        Gate::authorize('manage', $room);
        abort_unless(in_array($room->state, ['setup', 'active', 'paused']), 409, 'المادة للقراءة فقط.');
    }

    public function learner(Room $room, LearningLesson $lesson, int $userId, bool $action = false): void
    {
        $this->readable($room);
        abort_if($room->owner_id === $userId, 403);
        abort_unless($lesson->publish_at?->lte(now()), 404);
        abort_if($lesson->prerequisite_id && ! $this->completed($lesson->prerequisite_id, $userId), 403, 'أكمل الدرس السابق المطلوب أولًا.');
        if ($action) {
            abort_unless($room->state === 'active', 409, 'الأنشطة متاحة أثناء نشاط الغرفة.');
        }
    }

    public function completed(int $lessonId, int $userId): bool
    {
        return $this->progress($lessonId, $userId)->whereNotNull('completed_at')->exists();
    }

    public function progress(int $lessonId, int $userId): Query
    {
        return DB::table('learning_progress')->where(['lesson_id' => $lessonId, 'user_id' => $userId]);
    }

    /** @return Builder<LearningAttempt> */
    public function attempts(int $lessonId, int $userId): Builder
    {
        return LearningAttempt::where(['lesson_id' => $lessonId, 'user_id' => $userId]);
    }

    /** @return array<string, mixed> */
    public function publicContent(LearningLesson $lesson): array
    {
        $content = $lesson->content;
        $content['questions'] = array_map(fn (array $question) => array_diff_key($question, ['answer' => true]), $content['questions']);

        return $content;
    }

    public function updateCompletion(LearningLesson $lesson, int $userId): void
    {
        $progress = $this->progress($lesson->id, $userId);
        $attempts = $this->attempts($lesson->id, $userId);
        $accepted = (clone $attempts)->where(['kind' => 'task', 'status' => 'passed'])->exists();
        $passed = $attempts->where(['kind' => 'quiz', 'status' => 'passed'])->exists();
        $complete = match ($lesson->completion) {
            'reading' => (clone $progress)->whereNotNull('read_at')->exists(),
            'task' => $accepted,
            'quiz' => $passed,
            'both' => $accepted && $passed,
            default => false,
        };
        if ($complete) {
            DB::table('learning_progress')->insertOrIgnore(['lesson_id' => $lesson->id, 'user_id' => $userId]);
            $progress->whereNull('completed_at')->update(['completed_at' => now()]);
        }
    }
}
