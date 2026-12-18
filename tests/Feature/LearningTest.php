<?php

use App\Models\Room;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->room = Room::factory()->create();
    $this->owner = $this->room->owner;
    $this->first = User::factory()->create();
    $this->second = User::factory()->create();
    foreach ([$this->first, $this->second] as $user) {
        $this->room->members()->create(['user_id' => $user->id, 'state' => 'active', 'joined_at' => now()]);
    }
    $this->path = '/hub/learning/'.$this->room->id;
    $unit = $this->actingAs($this->owner)->postJson($this->path.'/units', ['title' => 'التمهيد'])->assertOk()->json('id');
    $this->draft = [
        'unit_id' => $unit, 'title' => 'سجل المخزون', 'minutes' => 12,
        'goal' => 'أحسب الرصيد', 'idea' => 'الوارد ناقص الصادر', 'source' => 'ورقة التدريب ص ٣',
        'example' => 'عشرة ناقص اثنين', 'task' => 'احسب الرصيد', 'completion' => 'both',
        'questions' => [
            ['type' => 'choice', 'prompt' => 'كم الناتج؟', 'options' => ['ثمانية', 'عشرة'], 'answer' => 0],
            ['type' => 'boolean', 'prompt' => 'الطرح مطلوب؟', 'answer' => 0],
            ['type' => 'text', 'prompt' => 'اشرح السبب'],
        ],
    ];
    $this->lesson = $this->postJson($this->path.'/lessons', $this->draft)->assertOk()->json('id');
    $this->lessonPath = $this->path.'/lessons/'.$this->lesson;
});

it('previews as a learner and hides scheduled or draft lessons and answers', function () {
    $this->getJson($this->lessonPath.'?preview=1')->assertOk()->assertJsonMissingPath('lesson.content.questions.0.answer');
    $this->actingAs($this->first)->getJson($this->path)->assertJsonCount(0, 'units');
    $this->getJson($this->lessonPath)->assertNotFound();
    $this->actingAs($this->owner)->postJson($this->lessonPath.'/publish', ['at' => now()->addHour()->toISOString(), 'revision' => 1])->assertOk();
    $this->actingAs($this->first)->getJson($this->lessonPath)->assertNotFound();
    $this->travel(61)->minutes();
    $this->getJson($this->lessonPath)->assertOk()->assertJsonMissingPath('lesson.content.questions.0.answer');
    $this->actingAs(User::factory()->create())->getJson($this->path)->assertForbidden();
});

it('rejects dependency cycles and checks prerequisites on direct requests', function () {
    $second = $this->postJson($this->path.'/lessons', array_replace($this->draft, ['title' => 'التحليل', 'prerequisite_id' => $this->lesson]))->assertOk()->json('id');
    $this->postJson($this->lessonPath, $this->draft + ['prerequisite_id' => $second, 'revision' => 1])->assertUnprocessable();
    $this->postJson($this->path."/lessons/$second/publish", ['revision' => 1])->assertUnprocessable();
    $this->postJson($this->lessonPath.'/publish', ['revision' => 1])->assertOk();
    $this->postJson($this->path."/lessons/$second/publish", ['revision' => 1])->assertOk();
    $this->actingAs($this->first)->getJson($this->path)->assertJsonPath('units.0.lessons.1.state', 'locked');
    $this->getJson($this->path."/lessons/$second")->assertForbidden();
    $this->postJson($this->path."/lessons/$second/progress", ['read' => true])->assertForbidden();
});

it('corrects work independently for two students and supports idempotent resubmission', function () {
    Storage::fake('local');
    $this->postJson($this->lessonPath.'/publish', ['revision' => 1])->assertOk();
    $this->actingAs($this->first)->postJson($this->lessonPath.'/progress', ['read' => true, 'confidence' => 'practice'])->assertOk();
    $this->getJson($this->lessonPath)->assertJsonPath('progress.confidence', 'practice')->assertJsonPath('progress.completed_at', null);
    $task = $this->postJson($this->lessonPath.'/attempt', [
        'kind' => 'task', 'request_id' => Str::uuid()->toString(), 'text' => '٨',
        'attachment' => UploadedFile::fake()->createWithContent('answer.txt', 'Training answer'),
    ])->assertOk()->json('id');
    $file = $this->path.'/attachment/'.$task;
    $this->get($file)->assertOk()->assertDownload("application-$task.txt");
    $this->actingAs($this->second)->get($file)->assertForbidden();
    $this->getJson($this->lessonPath)->assertJsonCount(0, 'attempts');
    $this->actingAs($this->owner)->get($file)->assertOk();
    $this->postJson($this->path.'/review/'.$task, ['decision' => 'return', 'feedback' => 'اذكر القانون'])->assertOk();
    $data = ['kind' => 'task', 'request_id' => Str::uuid()->toString(), 'text' => 'الرصيد هو الوارد ناقص الصادر'];
    $resubmission = $this->actingAs($this->first)->postJson($this->lessonPath.'/attempt', $data)->assertOk()->assertJsonPath('number', 2)->json('id');
    $this->postJson($this->lessonPath.'/attempt', $data)->assertJsonPath('id', $resubmission);
    $quiz = $this->postJson($this->lessonPath.'/attempt', [
        'kind' => 'quiz', 'request_id' => Str::uuid()->toString(), 'answers' => ['0', '0', 'لأنه يخرج من المخزون'],
    ])->assertJsonPath('status', 'pending')->assertJsonMissingPath('marks')->json('id');
    $this->actingAs($this->owner)->postJson($this->path.'/review/'.$resubmission, ['decision' => 'pass'])->assertOk();
    $this->postJson($this->path.'/review/'.$quiz, ['marks' => [null, null, true]])->assertOk();
    $this->actingAs($this->first)->getJson($this->path)->assertJsonPath('units.0.lessons.0.state', 'done');
    $this->getJson($this->lessonPath)->assertJsonPath('attempts.0.score.correct', 3)->assertJsonCount(3, 'attempts');
    $this->actingAs($this->second)->getJson($this->path)->assertJsonPath('units.0.lessons.0.state', 'available');
    $this->assertDatabaseCount('learning_attempts', 3);
});

it('keeps published assessments and progress when the owner edits or moves the lesson', function () {
    $this->postJson($this->lessonPath.'/publish', ['revision' => 1])->assertOk();
    $this->postJson($this->lessonPath, array_replace($this->draft, ['revision' => 2, 'task' => 'تطبيق مختلف']))->assertConflict();
    $new = $this->postJson($this->path.'/units', ['title' => 'التالي'])->assertOk()->json('id');
    $this->postJson($this->lessonPath, array_replace($this->draft, ['revision' => 2, 'unit_id' => $new, 'title' => 'رصيد المخزون']))->assertOk();
    $this->postJson($this->path.'/move', ['id' => $new, 'kind' => 'unit', 'direction' => 'earlier'])->assertOk();
    $this->getJson($this->path)->assertJsonPath('units.0.lessons.0.title', 'رصيد المخزون');
    $this->postJson($this->lessonPath, $this->draft + ['revision' => 2])->assertConflict();
});

it('does not allow cross-room editing and honors room lifecycle', function () {
    $outside = Room::factory()->create(['owner_id' => $this->owner->id]);
    $this->postJson('/hub/learning/'.$outside->id.'/lessons/'.$this->lesson, $this->draft + ['revision' => 1])->assertNotFound();
    $this->postJson($this->lessonPath.'/publish', ['revision' => 1])->assertOk();
    $this->room->update(['state' => 'paused']);
    $this->actingAs($this->first)->getJson($this->lessonPath)->assertOk();
    $this->postJson($this->lessonPath.'/progress', ['read' => true])->assertConflict();
    $this->postJson($this->path.'/units', ['title' => 'محاولة'])->assertForbidden();
    $this->room->update(['state' => 'closed', 'data' => array_replace($this->room->data, ['access' => 'staff'])]);
    $this->getJson($this->lessonPath)->assertForbidden();
    expect(DB::table('learning_progress')->count())->toBe(0);
});
