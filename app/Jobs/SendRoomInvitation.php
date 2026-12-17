<?php

namespace App\Jobs;

use App\Models\Invite;
use App\Models\Room;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Mail;

class SendRoomInvitation implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(public readonly int $inviteId) {}

    public function uniqueId(): string
    {
        return (string) $this->inviteId;
    }

    public function handle(): void
    {
        $invite = Invite::find($this->inviteId);
        if (! $invite || ! $invite->email || ! $invite->valid()) {
            return;
        }

        $room = Room::findOrFail($invite->room_id);
        $url = url('/join').'?invite='.$invite->code();
        Mail::raw('دعوة إلى '.$room->data['name']."\n".$url, fn ($message) => $message->to($invite->email)->subject('دعوة نبراس'));
    }
}
