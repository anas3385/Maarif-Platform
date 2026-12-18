<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AccountAccess
{
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();
        if ($user !== null) {
            abort_if($user->account_state === 'suspended' && ! $request->is('logout', 'contact', '/'), 403, 'الحساب موقوف مؤقتاً. تواصل مع الإدارة.');
            if ($user->account_state !== 'suspended' && (! $user->last_activity_at || $user->last_activity_at->lt(now()->subMinutes(5)))) {
                DB::table('users')->where('id', $user->id)->where(fn ($query) => $query->whereNull('last_activity_at')->orWhere('last_activity_at', '<', now()->subMinutes(5)))->update(['last_activity_at' => now()]);
            }
        }

        return $next($request);
    }
}
