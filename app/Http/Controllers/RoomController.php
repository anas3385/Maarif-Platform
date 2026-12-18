<?php

namespace App\Http\Controllers;

use App\Actions\RoomLog as Log;
use App\Enums\RoomState;
use App\Jobs\SendRoomInvitation;
use App\Models\Invite;
use App\Models\Membership;
use App\Models\Proposal;
use App\Models\Room;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class RoomController
{
    private function admin(): bool
    {
        return auth()->user()->can('inspect', Room::class);
    }

    private function owner(Room $room): void
    {
        abort_unless(auth()->user()->can('manage', $room), 403);
    }

    public function index(Request $r)
    {
        $admin = $r->boolean('admin');
        abort_if($admin && ! $this->admin(), 403);
        $uid = auth()->id();
        $rooms = Room::cards()->latest('id');
        $proposals = Proposal::with('user:id,name,email')->latest('id');
        if (! $admin) {
            $rooms->where(fn ($q) => $q->where('owner_id', $uid)->orWhere(fn ($memberRooms) => $memberRooms->allowsMemberReading()->whereHas('members', fn ($m) => $m->where(['user_id' => $uid, 'state' => 'active']))));
            $proposals->where('user_id', $uid);
        } else {
            $proposals->where('state', '!=', 'draft');
        }
        $list = $proposals->get();
        $events = DB::table('room_events')->whereIn('proposal_id', $list->modelKeys())->latest('id')->get($admin ? ['*'] : ['action', 'reason', 'created_at', 'proposal_id'])->groupBy('proposal_id');
        $alerts = DB::table('room_alerts')->where('user_id', $uid)->where(fn ($q) => $q->whereNull('visible_at')->orWhere('visible_at', '<=', now()))->latest('id')->limit(50)->get();
        $joins = Membership::query()->join('rooms', 'rooms.id', '=', 'memberships.room_id')->when(! $admin, fn ($q) => $q->where('user_id', $uid))->with('user:id,name')->selectRaw("memberships.*,json_unquote(json_extract(rooms.data,'$.name')) as title")->get();
        $invites = $admin ? [] : Invite::where('email', auth()->user()->email)->where('state', 'open')->whereFuture('expires_at')->get()->map(fn ($i) => ['id' => $i->id, 'code' => $i->code(), 'room' => $i->room_id]);

        return ['rooms' => $rooms->get()->map(fn ($room) => $this->card($room, $admin || $room->owner_id === $uid)), 'requests' => $list, 'history' => $events, 'alerts' => $alerts, 'joins' => $joins, 'inbox' => $invites, 'uid' => $uid];
    }

    private function card(Room $room, bool $manage)
    {
        $card = $room->toArray();
        $card['photo'] = (bool) $room->cover;
        if (! $manage) {
            $card['data'] = collect($room->data)->except('sources', 'expected', 'capacity')->all();
            unset($card['proposal_id']);
        }

        return $card;
    }

    public function view(Request $r, int $id)
    {
        $room = Room::cards()->findOrFail($id);
        $u = $r->user();
        $admin = $r->boolean('admin');
        $manage = $u->can('manage', $room);
        abort_unless($admin ? $this->admin() : $u->can('view', $room), 403);
        if ($admin) {
            Log::add('preview', $id);
        }
        $staff = $admin || $manage;
        $members = $staff ? $room->members()->with('user:id,name')->get() : (($room->settings['visible'] ?? false) ? $room->members()->where('state', 'active')->join('users', 'users.id', '=', 'memberships.user_id')->get(['users.name', 'users.id']) : []);
        $invites = (! $admin && $manage) ? Invite::where('room_id', $id)->latest('id')->get()->map(fn ($i) => $i->toArray() + ['code' => $i->valid() ? $i->code() : null]) : [];
        $events = $staff ? DB::table('room_events')->where('room_id', $id)->orderByDesc('id')->limit(100)->get($admin ? ['*'] : ['action', 'target_id', 'created_at', 'reason']) : [];

        return ['room' => $this->card($room, $staff), 'members' => $members, 'invites' => $invites, 'events' => $events];
    }

    public function cover(Room $room)
    {
        abort_unless(auth()->user()->can('view', $room) || $this->admin(), 403);
        abort_unless($room->cover !== null, 404);

        return Storage::disk('local')->response($room->cover, null, ['Cache-Control' => 'private,no-store', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function settings(Request $r, int $id)
    {
        $settings = $r->validate(['intro' => 'required|string|max:1500', 'color' => 'required|in:blue,navy,teal', 'icon' => 'required|in:book,code,math', 'privacy' => 'required|in:private,link', 'visible' => 'required|boolean', 'alerts' => 'required|boolean', 'cover' => 'nullable|file|mimes:jpeg,png,webp|max:2048|dimensions:max_width=3000,max_height=3000']);

        return DB::transaction(function () use ($id, $settings, $r) {
            $room = Room::lockForUpdate()->findOrFail($id);
            $this->owner($room);
            abort_if(in_array($room->state, ['closed', 'completed']), 409);
            if ($cover = $r->file('cover')) {
                $path = $cover->store('covers', 'local');
                abort_if($path === false, 503);
                $previous = $room->cover;
                $room->cover = $path;
                if ($previous) {
                    DB::afterCommit(fn () => Storage::disk('local')->delete($previous));
                }
            }
            unset($settings['cover']);
            $settings['visible'] = $r->boolean('visible');
            $settings['alerts'] = $r->boolean('alerts');
            if ($settings['privacy'] === 'private') {
                Invite::where('room_id', $id)->whereNull('email')->where('state', 'open')->update(['state' => 'revoked']);
            }
            $room->settings = $settings;
            $room->save();
            Log::add('settings', $id);

            return ['ok' => true];
        });
    }

    public function transition(Request $r, int $id)
    {
        $d = $r->validate(['state' => 'required|in:active,paused,completed,closed,requestClose,reopen', 'reason' => 'nullable|required_if:state,closed,paused,requestClose,reopen|string|max:500', 'resume_at' => 'nullable|date|after:today']);

        return DB::transaction(function () use ($id, $d) {
            $room = Room::lockForUpdate()->findOrFail($id);
            $action = $d['state'];
            $next = $action;
            abort_if($room->admin_hold && ! $this->admin() && $action !== 'requestClose', 403, 'الغرفة موقوفة بقرار إداري.');
            if (in_array($action, ['closed', 'reopen'])) {
                abort_unless($this->admin(), 403);
                abort_if($action === 'reopen' && $room->owner->account_state === 'suspended', 409);
            } else {
                $this->owner($room);
            }
            if ($action === 'requestClose') {
                abort_if($room->closing || $room->state === 'closed', 409);
                $room->closing = true;
            } else {
                if ($action === 'reopen') {
                    abort_unless($room->state === 'closed', 409);
                    $next = empty($room->settings['intro']) ? 'setup' : 'active';
                }
                abort_if($next === 'active' && $action !== 'reopen' && $room->state === 'closed', 403);
                abort_unless(RoomState::from($room->state)->allows($next), 409);
                abort_if($next === 'active' && empty($room->settings['intro']), 422, 'انشر المقدمة أولاً');
                $room->state = $next;
                if ($action === 'reopen') {
                    $room->admin_hold = false;
                }
                $room->resume_at = $next === 'paused' ? ($d['resume_at'] ?? null) : null;
                if (in_array($next, ['closed', 'completed'])) {
                    $room->closing = false;
                    Invite::where('room_id', $id)->where('state', 'open')->update(['state' => 'revoked']);
                    $room->members()->where('state', 'pending')->update(['state' => 'cancelled']);
                }
            }
            $room->save();
            $event = Log::add($action, $id, null, $d['reason'] ?? null);
            $ids = $action === 'requestClose' ? User::where('is_admin', true)->pluck('id') : $room->members()->where('state', 'active')->pluck('user_id')->push($room->owner_id);
            Log::alert($event, $ids, ['requestClose' => 'طلب إغلاق', 'closed' => 'أغلقت', 'active' => 'نشطة', 'paused' => 'توقفت مؤقتاً', 'completed' => 'اكتملت', 'reopen' => 'أعيد فتحها'][$action].' · '.$room->data['name']);

            return ['ok' => true];
        });
    }

    public function invite(Request $r, int $id)
    {
        $d = $r->validate(['email' => 'nullable|email|max:254', 'previous' => 'nullable|integer', 'revoke' => 'boolean']);

        return DB::transaction(function () use ($d, $id) {
            $room = Room::lockForUpdate()->findOrFail($id);
            $this->owner($room);
            $email = isset($d['email']) ? strtolower($d['email']) : null;
            if (isset($d['previous'])) {
                $old = Invite::where('room_id', $id)->findOrFail($d['previous']);
                abort_if($old->state === 'used', 409);
                $email = $old->email;
                if ($old->state === 'open') {
                    $old->update(['state' => 'revoked']);
                    Log::add('revoked', $id);
                }
                if ($d['revoke'] ?? false) {
                    return ['ok' => true];
                }
            }
            abort_if($room->state !== 'active' || (! $email && $room->settings['privacy'] === 'private'), 409, 'الدعوة غير متاحة');
            if ($email) {
                abort_if($email === auth()->user()->email || Invite::where(['room_id' => $id, 'email' => $email, 'state' => 'open'])->whereFuture('expires_at')->exists(), 409, 'تحقق من البريد أو ألغِ الدعوة السابقة');
            }
            $invite = Invite::issue($id, $email);
            $event = Log::add('invited', $id);
            if ($email) {
                Log::alert($event, User::where('email', $email)->pluck('id'), 'دعوة إلى '.$room->data['name']);
                SendRoomInvitation::dispatch($invite->id)->afterCommit();
            }

            return ['code' => $invite->code()];
        });
    }

    public function enter(Request $r)
    {
        $r->validate(['code' => 'nullable|string|max:128', 'join' => 'boolean', 'confirmed' => 'accepted_if:join,true']);
        $u = $r->user();
        $code = $r->input('code') ?: ($u->invite ? decrypt($u->invite) : '');
        $digest = hash('sha256', strtoupper(trim($code)));
        $lookup = Invite::where('digest', $digest)->first();
        abort_unless($lookup !== null, 404, 'رمز غير صالح');

        return DB::transaction(function () use ($lookup, $u, $r, $code) {
            $room = Room::lockForUpdate()->findOrFail($lookup->room_id);
            $i = Invite::findOrFail($lookup->id);
            abort_if(! $i->valid(), 410, 'انتهت الدعوة أو أُلغيت');
            abort_if($i->email && $i->email !== $u->email, 403);
            abort_if(! $i->email && ($room->settings['privacy'] ?? 'private') === 'private', 403);
            $count = $room->members()->where('state', 'active')->count();
            if (! $r->boolean('join')) {
                return ['data' => collect($room->data)->except('sources', 'capacity', 'expected')->all(), 'teacher' => $room->owner->name, 'full' => $count >= $room->capacity, 'state' => $room->state, 'direct' => (bool) $i->email, 'code' => $code];
            }
            abort_unless($r->boolean('confirmed'), 422);
            abort_if($room->state !== 'active' || $room->owner_id === $u->id || $count >= $room->capacity, 409, 'التسجيل مغلق أو السعة مكتملة أو أنت المشرف');
            $m = Membership::firstOrNew(['room_id' => $room->id, 'user_id' => $u->id]);
            abort_if(in_array($m->state, ['active', 'pending']), 409, 'لديك عضوية أو طلب معلّق');
            abort_if($m->state === 'removed' && (! $i->email || $i->created_at->lte($m->updated_at)), 403, 'تحتاج دعوة شخصية جديدة');
            $m->state = $i->email ? 'active' : 'pending';
            $m->invite_id = $i->id;
            $m->joined_at = $i->email ? now() : null;
            $m->save();
            if ($i->email) {
                $i->update(['state' => 'used']);
            }
            if ($u->invite && decrypt($u->invite) === $code) {
                $u->forceFill(['invite' => null])->save();
            }
            $event = Log::add($i->email ? 'joined' : 'requested', $room->id, null, null, null, $u->id);
            $ids = [$u->id];
            if ($room->settings['alerts'] ?? true) {
                $ids[] = $room->owner_id;
            }
            Log::alert($event, $ids, ($i->email ? 'انضمام' : 'طلب انضمام').' · '.$room->data['name']);

            return ['joined' => $m->state, 'direct' => (bool) $i->email];
        });
    }

    public function member(Request $r, int $id, int $member)
    {
        $d = $r->validate(['state' => 'required|in:active,rejected,cancelled,left,removed', 'reason' => 'nullable|required_if:state,removed|string|max:500']);

        return DB::transaction(function () use ($id, $member, $d) {
            $room = Room::lockForUpdate()->findOrFail($id);
            $m = $room->members()->findOrFail($member);
            $state = $d['state'];
            if (in_array($state, ['cancelled', 'left'])) {
                abort_unless($m->user_id === auth()->id() && $room->owner_id !== auth()->id(), 403);
            } else {
                $this->owner($room);
            }
            abort_if($room->state === 'closed' || $m->state !== (in_array($state, ['left', 'removed']) ? 'active' : 'pending'), 409);
            if ($state === 'active') {
                abort_if($room->state !== 'active' || $room->members()->where('state', 'active')->count() >= $room->capacity, 409, 'اكتملت السعة أو توقف التسجيل');
                $m->joined_at = now();
            }
            $m->state = $state;
            $m->save();
            $event = Log::add('member_'.$state, $id, null, $d['reason'] ?? null, null, $m->user_id);
            Log::alert($event, [$m->user_id, $room->owner_id], ['active' => 'قُبل الطلب', 'rejected' => 'رُفض الطلب', 'cancelled' => 'أُلغي الطلب', 'left' => 'مغادرة', 'removed' => 'إزالة العضوية'][$state].' · '.$room->data['name']);

            return ['ok' => true];
        });
    }
}
