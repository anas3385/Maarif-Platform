<?php

namespace App\Http\Controllers;

use App\Http\Requests\LessonInput;
use App\Learning\RoomLearning;
use App\Models\LearningLesson;
use App\Models\Room;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

class LessonEditorController
{
    public function __construct(private RoomLearning $learning) {}

    public function unit(Request $request, Room $room)
    {
        $input = $request->validate(['title' => 'required|string|max:120']);

        return DB::transaction(function () use ($room, $input) {
            $locked = Room::lockForUpdate()->findOrFail($room->id);
            $this->learning->editable($locked);
            $units = $this->learning->units($locked);
            abort_if((clone $units)->count() >= 40, 422, 'بلغت الغرفة الحد الأقصى لعدد الوحدات.');

            return ['id' => DB::table('learning_units')->insertGetId([
                'room_id' => $locked->id,
                'title' => $input['title'],
                'position' => (int) $units->max('position') + 1,
            ])];
        });
    }

    public function edit(LessonInput $request, Room $room, ?int $lesson = null)
    {
        $input = $request->validated();

        return DB::transaction(function () use ($room, $lesson, $input) {
            $locked = Room::lockForUpdate()->findOrFail($room->id);
            $this->learning->editable($locked);
            $lessons = $this->learning->lessons($locked);
            $record = $lesson ? (clone $lessons)->findOrFail($lesson) : new LearningLesson;
            abort_if($record->exists && $record->revision !== (int) ($input['revision'] ?? 0), 409, 'حُفظت نسخة أحدث من الدرس. أعد فتحه.');
            $unit = $this->learning->units($locked)->where('id', $input['unit_id'])->first();
            abort_unless($unit !== null, 404);
            $content = Arr::only($input, ['goal', 'idea', 'source', 'example', 'task', 'questions']);
            $content['task'] ??= null;
            $prerequisite = (int) ($input['prerequisite_id'] ?? 0) ?: null;
            if ($record->publish_at !== null) {
                abort_if($record->prerequisite_id !== $prerequisite || $record->completion !== $input['completion']
                    || $record->content['task'] !== $content['task'] || $record->content['questions'] != $content['questions'],
                    409, 'قواعد التقييم والأسئلة والتطبيق ثابتة بعد النشر. أنشئ درسًا جديدًا لتغييرها.');
            } else {
                $next = $prerequisite;
                while ($next !== null) {
                    abort_if($next === $lesson, 422, 'لا يمكن أن يعتمد الدرس على نفسه مباشرةً أو عبر درس آخر.');
                    $next = (clone $lessons)->findOrFail($next)->prerequisite_id;
                }
            }
            if (! $record->exists) {
                abort_if((clone $lessons)->count() >= 300, 422, 'بلغت الغرفة الحد الأقصى لعدد الدروس.');
                $record->revision = 0;
            }
            if ($record->learning_unit_id !== $unit->id) {
                $record->position = (int) (clone $lessons)->where('learning_unit_id', $unit->id)->max('position') + 1;
            }
            $record->fill([
                'learning_unit_id' => $unit->id,
                'title' => $input['title'],
                'minutes' => $input['minutes'],
                'prerequisite_id' => $prerequisite,
                'content' => $content,
                'completion' => $input['completion'],
                'revision' => $record->revision + 1,
            ])->save();

            return ['id' => $record->id, 'revision' => $record->revision];
        });
    }

    public function publish(Request $request, Room $room, int $lesson)
    {
        $input = $request->validate(['at' => 'nullable|date|after:now', 'revision' => 'required|integer|min:1']);

        return DB::transaction(function () use ($room, $lesson, $input) {
            $locked = Room::lockForUpdate()->findOrFail($room->id);
            $this->learning->editable($locked);
            $lessons = $this->learning->lessons($locked);
            $record = (clone $lessons)->findOrFail($lesson);
            abort_if($record->publish_at || $record->revision !== (int) $input['revision'], 409, 'حالة الدرس تغيّرت. أعد فتحه.');
            $at = isset($input['at']) ? CarbonImmutable::parse($input['at'])->utc() : now();
            if ($record->prerequisite_id) {
                $dependency = $lessons->findOrFail($record->prerequisite_id);
                abort_unless($dependency->publish_at?->lte($at), 422, 'انشر الدرس المطلوب أولًا أو جدوله قبل هذا الدرس.');
            }
            $record->update(['publish_at' => $at, 'revision' => $record->revision + 1]);

            return ['id' => $record->id];
        });
    }

    public function move(Request $request, Room $room)
    {
        $data = $request->validate(['kind' => 'required|in:unit,lesson', 'id' => 'required|integer', 'direction' => 'required|in:earlier,later']);

        return DB::transaction(function () use ($room, $data) {
            $locked = Room::lockForUpdate()->findOrFail($room->id);
            $this->learning->editable($locked);
            $lessons = $this->learning->lessons($locked);
            if ($data['kind'] === 'unit') {
                $siblings = $this->learning->units($locked);
            } else {
                $record = (clone $lessons)->findOrFail($data['id']);
                $siblings = $lessons->where('learning_unit_id', $record->learning_unit_id)->toBase();
            }
            $rows = (clone $siblings)->orderBy('position')->orderBy('id')->get(['id', 'position'])->all();
            $index = array_search((int) $data['id'], array_column($rows, 'id'), true);
            abort_if($index === false, 404);
            $other = $rows[$index + ($data['direction'] === 'earlier' ? -1 : 1)] ?? null;
            if ($other) {
                (clone $siblings)->where('id', $other->id)->update(['position' => $rows[$index]->position]);
                $siblings->where('id', $data['id'])->update(['position' => $other->position]);
            }

            return ['ok' => true];
        });
    }
}
