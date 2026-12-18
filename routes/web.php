<?php

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;

Route::inertia('/', 'home');
Route::get('/join', function (Request $r) {
    if ($r->has('invite')) {
        abort_unless(is_string($r->query('invite')) && preg_match('/^[a-zA-Z0-9_-]{1,128}$/D', $r->query('invite')), 404);
        $data = $r->validate(['invite' => 'required|string|max:128|alpha_dash:ascii']);
        session(['invite' => $data['invite']]);
    }

    return $r->user() ? redirect('/today') : Inertia::render('join');
});
Route::inertia('/contact', 'contact');
Route::post('/contact', function (Request $r) {
    $data = $r->validate(['email' => 'required|email|max:254', 'category' => 'required|in:question,technical,request,report,idea', 'message' => 'required|string|min:5|max:3000', 'reference' => 'nullable|string|max:80', 'website' => 'prohibited']);
    $id = (string) Str::ulid();
    unset($data['website']);
    DB::table('inquiries')->insert($data + ['id' => $id, 'created_at' => now(), 'updated_at' => now()]);

    return redirect('/contact')->with('status', $id);
})->middleware('throttle:5,1');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('/today', function (Request $r) {
        $u = $r->user();
        if (is_string($token = session()->pull('invite'))) {
            $u->forceFill(['invite' => encrypt($token)])->save();
        }

        return Inertia::render($u->preferences ? 'today' : 'start');
    });
    Route::inertia('/profile', 'profile');
    Route::post('/profile', function (Request $r) {
        $d = $r->validate(['name' => 'required|string|max:80', 'goal' => 'nullable|string|max:240', 'specialty' => 'nullable|string|max:100', 'hours' => 'required|integer|min:0|max:168', 'days' => 'array|max:7', 'days.*' => 'integer|between:0,6|distinct', 'weekly' => 'boolean', 'intent' => 'required|in:learn,teach,later', 'photo' => 'nullable|file|mimes:jpeg,png,webp|max:2048|dimensions:max_width=3000,max_height=3000']);
        $u = $r->user();
        $previous = $u->avatar;
        $photo = $r->file('photo')?->store('avatars', 'local');
        abort_if($photo === false, 503);
        $data = collect($d)->except(['name', 'photo'])->all();
        $u->forceFill(['name' => $d['name'], 'preferences' => $data, 'avatar' => $photo ?? $previous])->save();
        if ($photo && $previous) {
            Storage::disk('local')->delete($previous);
        }

        return redirect('/today')->with('status', 'saved');
    });
    Route::get('/avatar', function (Request $r) {
        $path = $r->user()->avatar;
        abort_unless(is_string($path) && $path !== '', 404);

        return Storage::disk('local')->response($path, null, ['Cache-Control' => 'private,no-store', 'X-Content-Type-Options' => 'nosniff']);
    });
    Route::middleware('can:admin')->group(function () {
        Route::get('/admin', function (Request $r) {
            if (session('admin_id') !== $r->user()->id || session('admin_until', 0) <= time()) {
                return Inertia::render('challenge');
            }

            return Inertia::render('admin', ['total' => User::count(), 'verified' => User::whereNotNull('email_verified_at')->count(), 'count' => DB::table('inquiries')->count(), 'inquiries' => DB::table('inquiries')->latest()->limit(20)->get()]);
        });
        Route::post('/admin/send', function (Request $r) {
            $code = (string) random_int(100000, 999999);
            // Explicit bcrypt cost 12: PHP 8.4's default, kept identical on PHP 8.3 (default 10).
            session(['challenge' => [password_hash($code, PASSWORD_BCRYPT, ['cost' => 12]), time() + 300, $r->user()->id]]);
            Mail::raw('رمز دخول الإدارة صالح لخمس دقائق '.$code, fn ($m) => $m->to($r->user()->email)->subject('نبراس | تحقق الإدارة'));

            return redirect('/admin')->with('status', 'sent');
        })->middleware('throttle:2,1,admin-send');
        Route::post('/admin/verify', function (Request $r) {
            $code = $r->validate(['code' => 'required|digits:6'])['code'];
            $challenge = session('challenge');
            if (! $challenge || $challenge[1] <= time() || $challenge[2] !== $r->user()->id || ! password_verify($code, $challenge[0])) {
                return back()->withErrors(['code' => 'الرمز غير صحيح أو منتهي الصلاحية']);
            }
            session()->forget('challenge');
            $r->session()->regenerate();
            session(['admin_id' => $r->user()->id, 'admin_until' => time() + 1800]);

            return redirect('/admin');
        })->middleware('throttle:5,5,admin-check');
    });
});

use App\Http\Controllers\AdminOperationsController;
use App\Http\Controllers\AlertPreferencesController;
use App\Http\Controllers\CommunicationReportController;
use App\Http\Controllers\CurriculumController;
use App\Http\Controllers\FollowupController;
use App\Http\Controllers\LessonEditorController;
use App\Http\Controllers\ProposalController;
use App\Http\Controllers\RoomCommunicationController;
use App\Http\Controllers\RoomController;
use App\Http\Controllers\RoomLearningController;

Route::middleware(['auth', 'verified'])->group(function () {
    Route::inertia('/rooms', 'rooms');
    Route::prefix('hub')->group(function () {
        Route::get('/', [RoomController::class, 'index']);
        Route::get('/rooms/{id}', [RoomController::class, 'view']);
        Route::get('/cover/{room}', [RoomController::class, 'cover']);
        Route::get('/alert-preferences', [AlertPreferencesController::class, 'show']);
        Route::post('/alert-preferences', [AlertPreferencesController::class, 'save']);
        Route::get('/today', [FollowupController::class, 'today']);
        Route::post('/followup/{room}/acknowledge', [FollowupController::class, 'acknowledge']);
        Route::get('/followup/{room}', [FollowupController::class, 'room']);
        Route::post('/followup/{room}/{lesson}', [FollowupController::class, 'update'])->middleware('throttle:30,1,learning-followup');
        Route::prefix('admin-operations')->group(function () {
            Route::get('/dashboard', [AdminOperationsController::class, 'dashboard']);
            Route::get('/users', [AdminOperationsController::class, 'users']);
            Route::get('/users/{user}', [AdminOperationsController::class, 'user']);
            Route::post('/users/{user}', [AdminOperationsController::class, 'account'])->middleware('throttle:20,1,admin-accounts');
            Route::get('/rooms/{room}', [AdminOperationsController::class, 'room']);
            Route::post('/rooms/{room}', [AdminOperationsController::class, 'roomAction'])->middleware('throttle:20,1,admin-rooms');
            Route::post('/rooms/{room}/quality', [AdminOperationsController::class, 'quality']);
        });
        Route::get('/communication-reports', [CommunicationReportController::class, 'index']);
        Route::get('/communication-reports/{report}/history', [CommunicationReportController::class, 'history']);
        Route::post('/communication-reports/{report}', [CommunicationReportController::class, 'decide'])->middleware('throttle:20,1,report-decisions');
        Route::post('/reports/{room}', [CommunicationReportController::class, 'general'])->middleware('throttle:10,1,communication-report');
        Route::post('/communication/{room}/report/{item}', [CommunicationReportController::class, 'store'])->middleware('throttle:10,1,communication-report');
        Route::get('/curriculum/{room}', [CurriculumController::class, 'index']);
        Route::post('/curriculum/{room}', [CurriculumController::class, 'store']);
        Route::post('/curriculum/{room}/prompt', [CurriculumController::class, 'prompt']);
        Route::post('/curriculum/{room}/{source}/link', [CurriculumController::class, 'link']);
        Route::post('/communication/{room}/group', [RoomCommunicationController::class, 'group'])->middleware('throttle:10,1,communication-group');
        Route::get('/communication/{room}', [RoomCommunicationController::class, 'index']);
        Route::post('/communication/{room}', [RoomCommunicationController::class, 'store'])->middleware('throttle:30,1,communication');
        Route::prefix('learning/{room}')->group(function () {
            Route::get('/', [RoomLearningController::class, 'index']);
            Route::post('/units', [LessonEditorController::class, 'unit']);
            Route::post('/move', [LessonEditorController::class, 'move']);
            Route::post('/lessons/{lesson?}', [LessonEditorController::class, 'edit']);
            Route::post('/lessons/{lesson}/publish', [LessonEditorController::class, 'publish']);
            Route::get('/lessons/{lesson}', [RoomLearningController::class, 'show']);
            Route::post('/lessons/{lesson}/progress', [RoomLearningController::class, 'progress']);
            Route::post('/lessons/{lesson}/attempt', [RoomLearningController::class, 'submit']);
            Route::get('/review', [RoomLearningController::class, 'reviewQueue']);
            Route::post('/review/{attempt}', [RoomLearningController::class, 'review']);
            Route::get('/attachment/{attempt}', [RoomLearningController::class, 'attachment']);
        });
        Route::post('/proposals', [ProposalController::class, 'create'])->middleware('throttle:15,1,draft');
        Route::post('/proposals/{id}', [ProposalController::class, 'save']);
        Route::post('/proposals/{id}/decision', [ProposalController::class, 'decide']);
        Route::post('/rooms/{id}/settings', [RoomController::class, 'settings']);
        Route::post('/rooms/{id}/state', [RoomController::class, 'transition']);
        Route::post('/rooms/{id}/invite', [RoomController::class, 'invite'])->middleware('throttle:20,1,issue');
        Route::post('/rooms/{id}/members/{member}', [RoomController::class, 'member']);
        Route::post('/enter', [RoomController::class, 'enter'])->middleware('throttle:20,1,enter');
        Route::post('/read', function () {
            DB::table('room_alerts')->where('user_id', auth()->id())->whereNull('read_at')->where(fn ($q) => $q->whereNull('visible_at')->orWhere('visible_at', '<=', now()))->update(['read_at' => now()]);

            return ['ok' => true];
        });
    });
});
