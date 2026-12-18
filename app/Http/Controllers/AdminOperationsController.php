<?php

namespace App\Http\Controllers;

use App\Actions\RoomLog;
use App\Learning\RoomLearning;
use App\Models\Room;
use App\Models\User;
use App\Moderation\Audit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class AdminOperationsController
{
    private function authorize(): void
    {
        Gate::authorize('inspect', Room::class);
    }

    public function dashboard(Request $request)
    {
        $this->authorize();
        $range = $request->validate(['from' => 'nullable|date_format:Y-m-d', 'to' => 'nullable|date_format:Y-m-d|after_or_equal:from']);
        $from = isset($range['from']) ? $range['from'].' 00:00:00' : now()->subDays(30)->startOfDay();
        $to = isset($range['to']) ? $range['to'].' 23:59:59' : now();
        $active = User::whereBetween('last_activity_at', [$from, $to])->count();
        $total = User::count();

        return [
            'metrics' => [
                'الحسابات' => $total, 'الطلاب' => DB::table('memberships')->where('state', 'active')->distinct()->count('user_id'),
                'المشرفون' => Room::distinct()->count('owner_id'), 'النشطون في الفترة' => $active,
                'بلا نشاط مسجل في الفترة' => $total - $active,
                'العضويات النشطة' => DB::table('memberships')->where('state', 'active')->count(),
                'الغرف' => Room::count(), 'نشطة' => Room::where('state', 'active')->count(), 'متوقفة' => Room::where('state', 'paused')->count(),
                'مكتملة' => Room::where('state', 'completed')->count(), 'مغلقة' => Room::where('state', 'closed')->count(),
                'طلبات إنشاء/تعديل' => DB::table('proposals')->where('state', '!=', 'draft')->count(),
                'طلبات تنتظر قراراً' => DB::table('proposals')->where('state', 'pending')->count(),
                'دروس منشورة' => DB::table('learning_lessons')->where('publish_at', '<=', now())->count(),
                'تطبيقات خلال الفترة' => DB::table('learning_attempts')->where('kind', 'task')->whereBetween('created_at', [$from, $to])->count(),
                'تطبيقات تنتظر التقييم' => DB::table('learning_attempts')->where(['kind' => 'task', 'status' => 'pending'])->count(),
                'بلاغات مفتوحة' => DB::table('communication_reports')->whereIn('status', ['new', 'reviewing', 'needs_info'])->count(),
                'تصعيدات بلا رد' => DB::table('room_followup_cycles')->whereNotNull('escalated_at')->whereNull('answered_at')->count(),
            ],
            'operations' => [
                'database' => 'connected', 'pending_jobs' => DB::table('jobs')->count(), 'failed_jobs' => DB::table('failed_jobs')->count(),
                'last_scheduler' => cache()->get('nebras:scheduler-heartbeat'), 'last_worker' => cache()->get('nebras:worker-heartbeat'),
                'backup' => cache()->get('nebras:last-backup'), 'version' => 'v0.5.0-candidate',
                'disk_free_bytes' => disk_free_space(storage_path()) ?: null,
            ],
        ];
    }

    public function users(Request $request)
    {
        $this->authorize();
        $input = $request->validate(['q' => 'nullable|string|max:100', 'state' => 'nullable|in:active,restricted,suspended', 'role' => 'nullable|in:admin,student,teacher']);
        $query = DB::table('users')->select(['id', 'name', 'email', 'is_admin', 'account_state', 'last_activity_at', 'created_at', 'email_verified_at']);
        if (! empty($input['q'])) {
            $q = '%'.$input['q'].'%';
            $query->where(fn ($builder) => $builder->where('name', 'like', $q)->orWhere('email', 'like', $q));
        }
        if (! empty($input['state'])) {
            $query->where('account_state', $input['state']);
        }
        match ($input['role'] ?? '') {
            'admin' => $query->where('is_admin', true),
            'teacher' => $query->whereIn('id', DB::table('rooms')->select('owner_id')),
            'student' => $query->whereIn('id', DB::table('memberships')->where('state', 'active')->select('user_id')),
            default => null,
        };

        return $query->latest('id')->paginate(30);
    }

    public function user(User $user)
    {
        $this->authorize();

        return [
            'user' => $user->only(['id', 'name', 'email', 'account_state', 'is_admin', 'created_at', 'email_verified_at', 'last_activity_at']),
            'teaching' => Room::where('owner_id', $user->id)->get(['id', 'data', 'state']),
            'learning' => Room::whereIn('id', DB::table('memberships')->where(['user_id' => $user->id, 'state' => 'active'])->select('room_id'))->get(['id', 'data', 'state']),
            'history' => Audit::history('user', $user->id),
        ];
    }

    public function account(Request $request, User $user)
    {
        $this->authorize();
        $input = $request->validate(['action' => 'required|in:warn,restrict,suspend,activate,deletion_request', 'reason' => 'required|string|min:3|max:1000']);
        abort_if($user->is_admin, 403, 'لا يمكن تقييد الحسابات الإدارية من هذه الواجهة.');

        return DB::transaction(function () use ($user, $input) {
            $locked = User::lockForUpdate()->findOrFail($user->id);
            abort_if($locked->is_admin, 403);
            $previous = $locked->account_state;
            $next = match ($input['action']) {
                'restrict' => 'restricted', 'suspend' => 'suspended', 'activate' => 'active', default => $previous,
            };
            abort_if($previous === 'suspended' && $next === 'restricted', 409, 'أعد التفعيل أولاً.');
            $locked->forceFill(['account_state' => $next])->save();
            Audit::record('user', $locked->id, $input['action'], $previous, $next, $input['reason']);
            if ($next === 'suspended' && $previous !== $next) {
                DB::table('sessions')->where('user_id', $locked->id)->delete();
                foreach (Room::where('owner_id', $locked->id)->whereIn('state', ['active', 'paused'])->lockForUpdate()->get() as $room) {
                    $old = $room->state;
                    $room->forceFill(['state' => 'paused', 'admin_hold' => true, 'resume_at' => null])->save();
                    Audit::record('room', $room->id, 'hold', $old, 'paused', $input['reason']);
                    if ($old !== 'paused') {
                        RoomLog::alert(RoomLog::add('paused', $room->id, null, 'توقف إداري'), $room->members()->where('state', 'active')->pluck('user_id'), 'توقفت الغرفة مؤقتاً بقرار الإدارة. تقدمك محفوظ.');
                    }
                }
            }
            if ($input['action'] !== 'deletion_request') {
                RoomLog::alert(RoomLog::add('account_notice', target: $locked->id), [$locked->id], 'إجراء إداري على حسابك. تواصل مع الإدارة للاستفسار.');
            }

            return ['ok' => true];
        });
    }

    public function room(Request $request, Room $room, RoomLearning $learning)
    {
        $this->authorize();
        $lessons = $learning->lessons($room)->where('publish_at', '<=', now())->orderBy('position')->get();

        return [
            'lessons' => $lessons->map(fn ($lesson) => ['id' => $lesson->id, 'title' => $lesson->title, 'content' => $learning->publicContent($lesson)]),
            'reviews' => DB::table('room_quality_reviews')->where('room_id', $room->id)->latest('id')->limit(30)->get(),
            'history' => Audit::history('room', $room->id),
            'open_reports' => DB::table('communication_reports')->where('room_id', $room->id)->whereIn('status', ['new', 'reviewing', 'needs_info'])->count(),
            'escalations' => DB::table('room_followup_cycles')->where('room_id', $room->id)->whereNotNull('escalated_at')->whereNull('answered_at')->get(),
            'hold' => $room->admin_hold,
        ];
    }

    public function roomAction(Request $request, Room $room)
    {
        $this->authorize();
        $data = $request->validate(['action' => 'required|in:warn,hold,resume,followup', 'reason' => 'required|string|min:3|max:1000']);

        return DB::transaction(function () use ($room, $data) {
            $locked = Room::lockForUpdate()->findOrFail($room->id);
            $old = $locked->state;
            if ($data['action'] === 'hold') {
                abort_unless(in_array($old, ['active', 'paused'], true), 409);
                $locked->forceFill(['state' => 'paused', 'admin_hold' => true, 'resume_at' => null])->save();
            } elseif ($data['action'] === 'resume') {
                abort_unless($old === 'paused' && $locked->admin_hold && $locked->owner->account_state !== 'suspended', 409);
                $locked->forceFill(['state' => 'active', 'admin_hold' => false, 'resume_at' => null])->save();
            }
            Audit::record('room', $locked->id, $data['action'], $old, $locked->state, $data['reason']);
            $event = RoomLog::add($old !== $locked->state ? $locked->state : 'admin_followup', $locked->id, null, $data['reason']);
            RoomLog::alert($event, [$locked->owner_id], 'متابعة إدارية للغرفة: '.$data['reason']);

            return ['ok' => true];
        });
    }

    public function quality(Request $request, Room $room, RoomLearning $learning)
    {
        $this->authorize();
        $data = $request->validate(['lesson' => 'required|integer', 'checks' => 'required|array:goal,source,practice,feedback', 'checks.*' => 'required|in:met,improve,na', 'evidence' => 'required|string|max:2000', 'followup_at' => 'nullable|date|after_or_equal:today']);
        abort_unless(count($data['checks']) === 4, 422);
        $lesson = $learning->lessons($room)->where('publish_at', '<=', now())->findOrFail($data['lesson']);
        DB::transaction(function () use ($room, $lesson, $data) {
            DB::table('room_quality_reviews')->insert(['room_id' => $room->id, 'lesson_id' => $lesson->id, 'reviewer_id' => auth()->id(), 'checks' => json_encode($data['checks'], JSON_THROW_ON_ERROR), 'evidence' => $data['evidence'], 'followup_at' => $data['followup_at'] ?? null, 'created_at' => now()]);
            Audit::record('room', $room->id, 'quality', null, null, $data['evidence']);
        });

        return ['ok' => true];
    }
}
