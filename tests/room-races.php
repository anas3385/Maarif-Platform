<?php

use App\Http\Controllers\ProposalController;
use App\Http\Controllers\RoomController;
use App\Models\Proposal;
use App\Models\Room;
use App\Models\User;
use Database\Factories\RoomFactory;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (! app()->environment('local', 'testing') || DB::connection()->getDatabaseName() !== 'nebras_test' || DB::connection()->getDriverName() !== 'mysql') {
    throw new RuntimeException('Use isolated nebras_test');
}
if (isset($argv[1])) {
    [, $kind,$uid,$row,$member] = $argv;
    auth()->loginUsingId((int) $uid);
    session(['admin_id' => (int) $uid, 'admin_until' => time() + 60]);
    echo "ready\n";
    try {
        if ($kind === 'approve') {
            app(ProposalController::class)->decide(Request::create('/', 'POST', ['state' => 'approved', 'capacity' => 1]), (int) $row);
        } else {
            app(RoomController::class)->member(Request::create('/', 'POST', ['state' => 'active']), (int) $row, (int) $member);
        }
        echo '200';
    } catch (HttpExceptionInterface $e) {
        echo $e->getStatusCode();
    }
    exit;
}
$owner = User::factory()->create();
$admin = User::factory()->create(['is_admin' => true]);
$p = Proposal::create(['user_id' => $owner->id, 'state' => 'pending', 'data' => RoomFactory::plan()]);
foreach (['approve', 'seat'] as $kind) {
    $review = $kind === 'approve';
    $row = $review ? $p : Room::where('proposal_id', $p->id)->sole();
    if (! $review) {
        $row->update(['state' => 'active', 'settings' => ['intro' => 'تجربة']]);
    }
    $ids = $review ? [0, 0] : User::factory()->count(2)->create()->map(fn ($u) => $row->members()->create(['user_id' => $u->id, 'state' => 'pending'])->id)->all();
    DB::beginTransaction();
    $row->newQuery()->lockForUpdate()->findOrFail($row->id);
    $workers = [];
    foreach ($ids as $id) {
        $proc = proc_open([PHP_BINARY, __FILE__, $kind, ($review ? $admin : $owner)->id, $row->id, $id], [1 => ['pipe', 'w']], $pipes);
        $workers[] = [$proc, $pipes[1]];
    }
    foreach ($workers as [,$out]) {
        if (trim(fgets($out)) !== 'ready') {
            throw new RuntimeException('startup failed');
        }
    }
    usleep(300000);
    DB::commit();
    $results = [];
    foreach ($workers as [$proc,$out]) {
        $results[] = stream_get_contents($out);
        fclose($out);
        proc_close($proc);
    }
    sort($results);
    $count = $review ? Room::where('proposal_id', $p->id)->count() : $row->members()->where('state', 'active')->count();
    echo "$kind ".json_encode($results)." count=$count\n";
    if ($results !== ['200', '409'] || $count !== 1) {
        throw new RuntimeException('Race failed');
    }
}
