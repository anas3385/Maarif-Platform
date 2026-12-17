<?php

namespace App\Http\Middleware;

use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    public function share(Request $request): array
    {
        $u = $request->user();

        return [...parent::share($request), 'member' => $u?->only(['id', 'name', 'email', 'is_admin', 'preferences', 'avatar']), 'status' => fn () => $request->session()->get('status'), 'invited' => fn () => $request->session()->has('invite') || $u?->invite !== null];
    }
}
