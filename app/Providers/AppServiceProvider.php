<?php

namespace App\Providers;

use App\Actions\Accounts;
use App\Models\User;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Inertia\Inertia;
use Laravel\Fortify\Fortify;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        RateLimiter::for('auth-flow', fn (Request $r) => Limit::perMinute($r->isMethod('POST') ? 12 : 60)->by($r->ip().'|'.$r->method().'|'.$r->path()));
        Gate::define('admin', fn (User $u) => $u->is_admin);
        Fortify::createUsersUsing(Accounts::class);
        Fortify::resetUserPasswordsUsing(Accounts::class);
        Fortify::loginView(fn () => Inertia::render('login'));
        Fortify::registerView(fn () => redirect('/join'));
        Fortify::requestPasswordResetLinkView(fn () => Inertia::render('forgot'));
        Fortify::resetPasswordView(fn (Request $r) => Inertia::render('reset', ['token' => $r->route('token'), 'email' => $r->query('email')]));
        Fortify::verifyEmailView(fn () => Inertia::render('verify'));
        Fortify::confirmPasswordView(fn () => Inertia::render('confirm'));
    }
}
