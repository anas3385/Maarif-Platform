<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * @property array{goal:string, idea:string, source:string, example:string, task:?string, questions:list<array{type:string,prompt:string,options?:list<string>,answer?:int}>} $content
 */
class LearningLesson extends Model
{
    protected $guarded = ['id'];

    protected $casts = ['content' => 'array', 'publish_at' => 'immutable_datetime', 'has_task' => 'boolean'];
}
