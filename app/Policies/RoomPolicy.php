<?php

namespace App\Policies;

use App\Models\Room;
use App\Models\User;

class RoomPolicy
{
    public function manage(User $user, Room $room): bool
    {
        return $user->account_state !== 'suspended' && $room->owner_id === $user->id;
    }

    public function view(User $user, Room $room): bool
    {
        return $user->account_state !== 'suspended' && ($this->manage($user, $room) || ($room->allowsMemberReading() && $room->members()->where('user_id', $user->id)->where('state', 'active')->exists()));
    }

    public function inspect(User $user): bool
    {
        return $user->account_state === 'active' && $user->is_admin && session('admin_id') === $user->id && session('admin_until', 0) > time();
    }
}
