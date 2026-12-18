<?php

namespace App\Http\Controllers;

use App\Learning\RoomLearning;
use App\Models\LearningAttempt;
use App\Models\LearningLesson;
use App\Models\Room;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;

class RoomLearningController
{
    public function __construct(private RoomLearning $learning) {}

    public function index(Request $request, Room $room)
    {
        $this->learning->readable($room);
        $owner = Gate::allows('manage', $room);
        $lessons = $this->learning->lessons($room)->orderBy('position')->orderBy('id')
            ->when(! $owner, fn ($query) => $query->where('publish_at', '<=', now()))
            ->select(['id', 'learning_unit_id', 'title', 'minutes', 'prerequisite_id', 'publish_at', 'completion'])
            ->selectRaw("JSON_TYPE(JSON_EXTRACT(content, '$.task')) = 'STRING' AS has_task")
            ->get();
        $progress = DB::table('learning_progress')->where('user_id', $request->user()->id)
            ->whereIn('lesson_id', $lessons->modelKeys())->get()->keyBy('lesson_id');
        $units = $this->learning->units($room)->orderBy('position')->orderBy('id')->get()->keyBy('id');
        $plan = $lessons->groupBy('learning_unit_id');

        return [
            'editable' => $owner && in_array($room->state, ['setup', 'active', 'paused']),
            'active' => $room->state === 'active',
            'units' => $units->filter(fn ($unit) => $owner || $plan->has($unit->id))->values()->map(fn ($unit) => [
                'id' => $unit->id,
                'title' => $unit->title,
                'lessons' => ($plan->get($unit->id) ?? collect())->map(function (LearningLesson $lesson) use ($progress, $owner) {
                    $entry = $progress->get($lesson->id);
                    $state = match (true) {
                        $lesson->publish_at === null => 'draft',
                        $lesson->publish_at->isFuture() => 'scheduled',
                        $entry?->completed_at !== null => 'done',
                        ! $owner && $lesson->prerequisite_id && ! $progress->get($lesson->prerequisite_id)?->completed_at => 'locked',
                        default => 'available',
                    };

                    return $lesson->toArray() + ['state' => $state, 'opened_at' => $entry?->opened_at];
                }),
            ]),
        ];
    }

    public function show(Request $request, Room $room, int $lesson)
    {
        $this->learning->readable($room);
        $record = $this->learning->lessons($room)->findOrFail($lesson);
        $uid = $request->user()->id;
        $owner = Gate::allows('manage', $room);
        if (! $owner) {
            $this->learning->learner($room, $record, $uid);
        }
        $preview = $owner && $request->boolean('preview');

        return [
            'lesson' => array_replace($record->toArray(), ['content' => $owner && ! $preview ? $record->content : $this->learning->publicContent($record)]),
            'progress' => $owner ? null : $this->learning->progress($lesson, $uid)->first(),
            'attempts' => $owner ? [] : $this->learning->attempts($lesson, $uid)->latest('id')->get()->map(fn ($attempt) => $this->attemptData($attempt)),
        ];
    }

    public function progress(Request $request, Room $room, int $lesson)
    {
        $data = $request->validate(['read' => 'sometimes|boolean', 'confidence' => 'nullable|in:ready,practice,help']);

        return DB::transaction(function () use ($request, $room, $lesson, $data) {
            $locked = Room::lockForUpdate()->findOrFail($room->id);
            $record = $this->learning->lessons($locked)->findOrFail($lesson);
            $uid = $request->user()->id;
            $this->learning->learner($locked, $record, $uid, true);
            $patch = ['opened_at' => now()];
            if ($data['read'] ?? false) {
                $patch['read_at'] = now();
            }
            if (isset($data['confidence'])) {
                $patch['confidence'] = $data['confidence'];
            }
            DB::table('learning_progress')->upsert([['lesson_id' => $lesson, 'user_id' => $uid] + $patch], ['lesson_id', 'user_id'], array_keys($patch));
            $this->learning->updateCompletion($record, $uid);

            return ['ok' => true];
        });
    }

    public function submit(Request $request, Room $room, int $lesson)
    {
        $data = $request->validate([
            'kind' => 'required|in:task,quiz',
            'request_id' => 'required|uuid',
            'text' => 'nullable|string|max:5000',
            'attachment' => 'nullable|file|mimes:pdf,png,jpg,txt|max:5120',
            'answers' => 'nullable|array|list|max:20',
            'answers.*' => 'required|string|max:2000',
        ]);

        $path = null;
        try {
            return DB::transaction(function () use ($request, $room, $lesson, $data, &$path) {
                $locked = Room::lockForUpdate()->findOrFail($room->id);
                $record = $this->learning->lessons($locked)->findOrFail($lesson);
                $uid = $request->user()->id;
                $this->learning->learner($locked, $record, $uid, true);
                $attempts = $this->learning->attempts($lesson, $uid);
                $existing = (clone $attempts)->where('request_id', $data['request_id'])->first();
                if ($existing) {
                    return $this->attemptData($existing);
                }
                $kind = $data['kind'];
                $previous = $attempts->where('kind', $kind)->latest('number')->first();
                abort_if($previous && ! in_array($previous->status, ['returned', 'failed']), 409, 'توجد محاولة مقبولة أو قيد التصحيح.');
                abort_if($previous && $previous->number >= 20, 422, 'بلغت الحد الأقصى لعدد المحاولات.');
                $marks = null;
                if ($kind === 'task') {
                    abort_unless($record->content['task'] && (! empty($data['text']) || isset($data['attachment'])), 422, 'أضف نصًا أو ملفًا لتسليم التطبيق.');
                    if ($file = $request->file('attachment')) {
                        $path = $file->store('learning', 'local');
                        abort_unless($path, 503, 'تعذر حفظ الملف.');
                    }
                    $response = ['text' => $data['text'] ?? null];
                    $status = 'pending';
                } else {
                    $questions = $record->content['questions'];
                    $answers = $data['answers'] ?? [];
                    abort_unless($questions && count($answers) === count($questions), 422, 'أجب عن جميع الأسئلة.');
                    $marks = $this->mark($questions, $answers);
                    $status = in_array(null, $marks, true) ? 'pending' : (in_array(false, $marks, true) ? 'failed' : 'passed');
                    $response = ['answers' => $answers];
                }
                $attempt = LearningAttempt::create([
                    'lesson_id' => $lesson, 'user_id' => $uid, 'kind' => $kind, 'request_id' => $data['request_id'],
                    'number' => ($previous->number ?? 0) + 1, 'status' => $status, 'response' => $response,
                    'file' => $path, 'marks' => $marks,
                ]);
                $this->learning->updateCompletion($record, $uid);

                return $this->attemptData($attempt);
            });
        } catch (\Throwable $error) {
            if ($path) {
                Storage::disk('local')->delete($path);
            }
            throw $error;
        }
    }

    public function reviewQueue(Room $room)
    {
        Gate::authorize('manage', $room);
        $lessons = $this->learning->lessons($room)->pluck('title', 'id');
        $attempts = LearningAttempt::whereIn('lesson_id', $lessons->keys())->where('status', 'pending')->oldest('id')->paginate(30);
        $names = DB::table('users')->whereIn('id', $attempts->pluck('user_id')->unique())->pluck('name', 'id');

        return $attempts->through(fn ($attempt) => $this->attemptData($attempt, true) + [
            'student' => $names->get($attempt->user_id),
            'title' => $lessons->get($attempt->lesson_id),
        ]);
    }

    public function review(Request $request, Room $room, int $attempt)
    {
        $data = $request->validate([
            'decision' => 'nullable|in:pass,return',
            'feedback' => 'nullable|required_if:decision,return|string|max:2000',
            'marks' => 'nullable|array|list|max:20',
            'marks.*' => 'nullable|boolean',
        ]);

        return DB::transaction(function () use ($request, $room, $attempt, $data) {
            $locked = Room::lockForUpdate()->findOrFail($room->id);
            $this->learning->editable($locked);
            $record = $this->roomAttempt($locked, $attempt);
            abort_unless($record->status === 'pending', 409, 'رُوجعت المحاولة من قبل.');
            $lesson = $this->learning->lessons($locked)->findOrFail($record->lesson_id);
            $marks = $record->marks;
            if ($record->kind === 'task') {
                abort_unless(isset($data['decision']), 422, 'اختر قبول التطبيق أو طلب التحسين.');
                $status = $data['decision'] === 'pass' ? 'passed' : 'returned';
            } else {
                foreach ($lesson->content['questions'] as $index => $question) {
                    if ($question['type'] === 'text') {
                        $value = $data['marks'][$index] ?? null;
                        abort_if($value === null, 422, 'قيّم كل إجابة نصية.');
                        $marks[$index] = (bool) $value;
                    }
                }
                $status = in_array(false, $marks, true) ? 'failed' : 'passed';
            }
            $record->update(['status' => $status, 'feedback' => $data['feedback'] ?? null, 'marks' => $marks,
                'reviewed_at' => now(), 'reviewer_id' => $request->user()->id]);
            $this->learning->updateCompletion($lesson, $record->user_id);

            return ['ok' => true];
        });
    }

    public function attachment(Request $request, Room $room, int $attempt)
    {
        $this->learning->readable($room);
        $record = $this->roomAttempt($room, $attempt);
        abort_unless(Gate::allows('manage', $room) || $record->user_id === $request->user()->id, 403);
        abort_unless($record->file && Storage::disk('local')->exists($record->file), 404);

        return Storage::disk('local')->download($record->file, 'application-'.$record->id.'.'.pathinfo($record->file, PATHINFO_EXTENSION), [
            'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function roomAttempt(Room $room, int $attempt): LearningAttempt
    {
        return LearningAttempt::whereIn('lesson_id', $this->learning->lessons($room)->select('id'))->findOrFail($attempt);
    }

    /** @param list<array{type:string,prompt:string,options?:list<string>,answer?:int}> $questions
     * @param  list<string>  $answers
     * @return list<bool|null>
     */
    private function mark(array $questions, array $answers): array
    {
        $marks = [];
        foreach ($questions as $index => $question) {
            if ($question['type'] === 'text') {
                $marks[] = null;

                continue;
            }
            $limit = $question['type'] === 'boolean' ? 2 : count($question['options'] ?? []);
            $answer = $answers[$index];
            abort_unless(ctype_digit($answer) && (int) $answer < $limit, 422, 'حدد خيارًا صالحًا.');
            $marks[] = (int) $answer === (int) $question['answer'];
        }

        return $marks;
    }

    /** @return array<string, mixed> */
    private function attemptData(LearningAttempt $attempt, bool $forReview = false): array
    {
        $result = $attempt->toArray() + ['attachment' => (bool) $attempt->file];
        if (! $forReview) {
            unset($result['marks']);
            $result['score'] = $attempt->marks !== null && $attempt->status !== 'pending'
                ? ['correct' => count(array_filter($attempt->marks)), 'total' => count($attempt->marks)]
                : null;
        }

        return $result;
    }
}
