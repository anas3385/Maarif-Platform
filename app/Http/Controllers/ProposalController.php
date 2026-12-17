<?php

namespace App\Http\Controllers;

use App\Actions\RoomLog as Log;
use App\Http\Requests\ProposalInput;
use App\Models\Proposal;
use App\Models\Room;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProposalController
{
    public function create(Request $r)
    {
        $id = $r->validate(['room' => 'nullable|integer'])['room'] ?? null;

        return DB::transaction(function () use ($id) {
            $data = ['schedule' => 'open'];
            if ($id) {
                $room = Room::lockForUpdate()->findOrFail($id);
                abort_unless(auth()->user()->can('manage', $room), 403);
                abort_if($room->state === 'closed' || Proposal::where('room_id', $id)->whereIn('state', ['draft', 'pending', 'changes'])->exists(), 409, 'يوجد طلب تعديل أو الغرفة مغلقة');
                $data = $room->data;
            }

            return Proposal::create(['user_id' => auth()->id(), 'room_id' => $id, 'data' => $data])->refresh();
        });
    }

    public function save(ProposalInput $r, int $id)
    {
        return DB::transaction(function () use ($r, $id) {
            $p = Proposal::lockForUpdate()->findOrFail($id);
            abort_unless($p->user_id === auth()->id(), 403);
            abort_unless(in_array($p->state, ['draft', 'changes']) && $p->revision === $r->integer('revision'), 409, 'تغيّرت المسودة. أعد فتح الطلب');
            $data = $r->validated()['data'];
            if (($data['schedule'] ?? '') === 'open') {
                unset($data['start'], $data['end']);
            }
            if ($p->room_id) {
                abort_if(($data['subject'] ?? null) !== $p->data['subject'], 422, 'لا يمكن تغيير المادة');
            }
            $p->data = $data;
            $p->revision++;
            if ($r->boolean('submit')) {
                $event = Log::add($p->state === 'draft' ? 'submitted' : 'resubmitted', null, $id);
                Log::alert($event, User::where('is_admin', true)->pluck('id')->push($p->user_id), 'طلب للمراجعة · '.$data['name']);
                $p->state = 'pending';
            }
            $p->save();

            return $p;
        });
    }

    public function decide(Request $r, int $id)
    {
        $d = $r->validate(['state' => 'required|in:approved,rejected,changes,cancelled', 'reason' => 'nullable|required_if:state,changes,rejected|string|max:1500', 'internal' => 'nullable|string|max:1500', 'capacity' => 'nullable|required_if:state,approved|integer|min:1|max:10000']);

        return DB::transaction(function () use ($d, $id) {
            $p = Proposal::lockForUpdate()->findOrFail($id);
            $state = $d['state'];
            $cancel = $state === 'cancelled';
            abort_unless($cancel ? $p->user_id === auth()->id() : auth()->user()->can('inspect', Room::class), 403);
            abort_unless($cancel ? in_array($p->state, ['draft', 'pending', 'changes']) : $p->state === 'pending', 409, 'القرار مسجّل مسبقاً');
            $room = null;
            if ($state === 'approved') {
                $room = $p->room_id ? Room::lockForUpdate()->findOrFail($p->room_id) : new Room(['owner_id' => $p->user_id, 'proposal_id' => $id]);
                abort_if($room->state === 'closed' || ($room->exists && $room->members()->where('state', 'active')->count() > $d['capacity']), 409, 'تحقق من السعة وحالة الغرفة');
                $room->capacity = $d['capacity'];
                $room->data = $p->data;
                $room->save();
            }
            $p->state = $state;
            $p->save();
            $event = Log::add($state, $room?->id, $id, $d['reason'] ?? null, $cancel ? null : ($d['internal'] ?? null));
            Log::alert($event, [$p->user_id], ['approved' => 'اعتمد الطلب', 'rejected' => 'رُفض الطلب', 'changes' => 'تعديل مطلوب', 'cancelled' => 'أُلغي الطلب'][$state].' · '.($p->data['name'] ?? $id));

            return ['room' => $room?->id];
        });
    }
}
