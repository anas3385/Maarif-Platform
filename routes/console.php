<?php

use App\Learning\RoomActivity;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;

Artisan::command('nebras:admin {email}', function () {
    $user = User::whereNotNull('email_verified_at')->where('email', $this->argument('email'))->firstOrFail();
    if ($this->confirm('Grant administrator access to '.$user->email.'?')) {
        $user->forceFill(['is_admin' => true])->save();
        $this->info('Administrator enabled');
    }
});

Artisan::command('nebras:followup', function () {
    app(RoomActivity::class)->scan();
})->purpose('Check room follow-up cycles')->daily()->withoutOverlapping();
