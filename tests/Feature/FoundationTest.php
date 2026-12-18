<?php

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    $this->withoutVite();
});
it('uses an isolated MySQL database', function () {
    expect(DB::connection()->getDriverName())->toBe('mysql')->and(DB::connection()->getDatabaseName())->toBe('nebras_test');
});
it('shows public pages', function (string $path) {
    $this->get($path)->assertOk()->assertSee('dir="rtl"', false);
})->with(['/', '/join', '/login', '/contact', '/forgot-password']);
it('registers verifies and retains invite', function () {
    Notification::fake();
    $this->get('/join?invite=ABC-123')->assertSessionHas('invite', 'ABC-123');
    $this->post('/register', ['name' => 'سليم', 'email' => 'test@example.com', 'password' => 'passphrase12', 'password_confirmation' => 'passphrase12', 'is_admin' => true])->assertRedirect('/today');
    $u = User::firstOrFail();
    expect($u->is_admin)->toBeFalse();
    $this->get('/today')->assertRedirect('/email/verify');
    Notification::assertSentTo($u, VerifyEmail::class, function ($n) use ($u) {
        $url = $n->toMail($u)->actionUrl;
        $this->get($url.'x')->assertForbidden();
        $this->get($url)->assertRedirect();

        return true;
    });
    $this->get('/today')->assertOk();
    expect(decrypt($u->fresh()->invite))->toBe('ABC-123');
    $this->post('/logout')->assertRedirect();
    $this->assertGuest();
    $this->post('/login', ['email' => $u->email, 'password' => 'passphrase12'])->assertRedirect();
    $this->assertAuthenticatedAs($u);
});
it('rejects invalid registration', function () {
    $this->post('/register', ['email' => 'bad'])->assertSessionHasErrors(['email', 'name', 'password']);
});
it('resets password once', function () {
    Notification::fake();
    $u = User::factory()->create();
    $this->post('/forgot-password', ['email' => $u->email])->assertSessionHasNoErrors();
    Notification::assertSentTo($u, ResetPassword::class, function ($n) use ($u) {
        $d = ['email' => $u->email, 'token' => $n->token, 'password' => 'changed-9876', 'password_confirmation' => 'changed-9876'];
        $this->post('/reset-password', $d)->assertSessionHasNoErrors();
        expect(Hash::check($d['password'], $u->fresh()->password))->toBeTrue();
        $this->post('/reset-password', $d)->assertSessionHasErrors();

        return true;
    });
});
it('protects management', function () {
    $this->get('/admin')->assertRedirect('/login');
    $this->actingAs(User::factory()->create())->get('/admin')->assertForbidden();
    $this->post('/admin/send')->assertForbidden();
    $this->post('/admin/verify')->assertForbidden();
});
it('checks administrator challenge and expiry', function () {
    Mail::fake();
    $u = User::factory()->create(['is_admin' => true]);
    $this->actingAs($u)->post('/admin/send')->assertSessionHas('challenge');
    expect(password_get_info(session('challenge')[0]))->toMatchArray(['algoName' => 'bcrypt', 'options' => ['cost' => 12]]);
    $this->withSession(['challenge' => [password_hash('123456', PASSWORD_DEFAULT), time() + 30, $u->id]])->post('/admin/verify', ['code' => '000000'])->assertSessionHasErrors();
    $this->post('/admin/verify', ['code' => '123456'])->assertSessionHas('admin_id', $u->id)->assertSessionMissing('challenge');
    $this->get('/admin')->assertSee('inquiries');
    $this->withSession(['admin_until' => 1])->get('/admin')->assertDontSee('inquiries');
});
it('stores valid inquiries and rejects spam', function () {
    $d = ['email' => 'ask@example.com', 'message' => 'أريد التعلم', 'category' => 'idea'];
    $this->post('/contact', $d + ['website' => 'spam'])->assertSessionHasErrors();
    $this->post('/contact', $d)->assertSessionHas('status');
    $this->assertDatabaseCount('inquiries', 1);
});
it('stores profile and limits avatar access', function () {
    Storage::fake('local');
    $u = User::factory()->create();
    $d = ['name' => 'نور', 'goal' => 'الرسم', 'hours' => 4, 'days' => [1, 2], 'weekly' => true, 'intent' => 'teach', 'is_admin' => true];
    $this->actingAs($u)->post('/profile', ['hours' => 200] + $d)->assertSessionHasErrors('hours');
    $this->post('/profile', $d + ['photo' => UploadedFile::fake()->createWithContent('avatar.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='))])->assertSessionHasNoErrors();
    expect($u->fresh()->preferences['hours'])->toBe(4)->and($u->fresh()->is_admin)->toBeFalse();
    $this->get('/avatar')->assertOk();
    $this->actingAs(User::factory()->create())->get('/avatar')->assertNotFound();
});
it('limits repeated messages', function () {
    $data = ['email' => 'ask@example.com', 'message' => 'أريد التعلم', 'category' => 'idea'];
    for ($i = 0; $i < 5; $i++) {
        $this->post('/contact', $data)->assertRedirect();
    }
    $this->post('/contact', $data)->assertStatus(429);
});
it('does not disclose a stored invitation in page data', function () {
    $u = User::factory()->create(['invite' => encrypt('private-token')]);
    $this->actingAs($u)->get('/today')->assertDontSee('private-token')->assertDontSee($u->invite);
});
it('returns Arabic error pages for bad links', function () {
    $this->get('/join?invite[]=bad')->assertNotFound()->assertSee('تعذّر');
    $this->get('/not-found')->assertNotFound()->assertSee('نبراس');
});
