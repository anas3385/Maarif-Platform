<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Room extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = ['data' => 'array', 'settings' => 'array', 'closing' => 'boolean', 'admin_hold' => 'boolean'];

    protected $hidden = ['cover'];

    /** @return BelongsTo<User, $this> */
    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    /** @return HasMany<Membership, $this> */
    public function members(): HasMany
    {
        return $this->hasMany(Membership::class);
    }

    public function scopeAllowsMemberReading($query)
    {
        return $query->where(fn ($rooms) => $rooms->whereNotIn('state', ['completed', 'closed'])
            ->orWhereNull('data->access')
            ->orWhere('data->access', '!=', 'staff'));
    }

    public function allowsMemberReading(): bool
    {
        return ! in_array($this->state, ['completed', 'closed'], true) || ($this->data['access'] ?? 'members') !== 'staff';
    }

    public function scopeCards($query)
    {
        return $query->with('owner:id,name')->withCount(['members as occupied' => fn ($q) => $q->where('state', 'active')]);
    }
}
