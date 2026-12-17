<?php

namespace App\Enums;

enum RoomState: string
{
    case Setup = 'setup';
    case Active = 'active';
    case Paused = 'paused';
    case Done = 'completed';
    case Closed = 'closed';

    public function allows(string $next): bool
    {
        return in_array($next, match ($this) {
            self::Setup => ['active', 'closed'],self::Active => ['paused', 'completed', 'closed'],self::Paused => ['active', 'completed', 'closed'],self::Done => ['closed'],self::Closed => ['setup', 'active']
        }, true);
    }
}
