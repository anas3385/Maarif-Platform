<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class Invite extends Model
{
    protected $guarded = ['id'];

    protected $hidden = ['digest', 'nonce'];

    protected $casts = ['expires_at' => 'datetime'];

    public static function issue(int $roomId, ?string $email = null): self
    {
        $invite = new self(['nonce' => (string) Str::uuid(), 'room_id' => $roomId, 'email' => $email, 'expires_at' => now()->addWeek(), 'state' => 'open']);
        $invite->digest = hash('sha256', $invite->code());
        $invite->save();

        return $invite;
    }

    public function code(): string
    {
        return strtoupper(substr(hash_hmac('sha256', $this->nonce, config('app.key')), 0, 16));
    }

    public function valid(): bool
    {
        return $this->state === 'open' && $this->expires_at->isFuture();
    }
}
