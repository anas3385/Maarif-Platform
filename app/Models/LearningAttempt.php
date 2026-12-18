<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LearningAttempt extends Model
{
    protected $guarded = ['id'];

    protected $casts = ['response' => 'array', 'marks' => 'array', 'reviewed_at' => 'immutable_datetime'];

    protected $hidden = ['file', 'request_id'];
}
