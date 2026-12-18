<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AlertPreferencesController
{
    public function show(Request $request)
    {
        return ['quiet' => DB::table('room_alert_preferences')->where('user_id', $request->user()->id)
            ->first(['timezone', 'quiet_start', 'quiet_end'])];
    }

    public function save(Request $request)
    {
        $data = $request->validate([
            'enabled' => 'required|boolean',
            'timezone' => 'required_if:enabled,true|nullable|timezone',
            'quiet_start' => 'required_if:enabled,true|nullable|date_format:H:i',
            'quiet_end' => 'required_if:enabled,true|nullable|date_format:H:i|different:quiet_start',
        ]);
        $uid = $request->user()->id;
        if ($request->boolean('enabled')) {
            DB::table('room_alert_preferences')->updateOrInsert(['user_id' => $uid], [
                'timezone' => $data['timezone'], 'quiet_start' => $data['quiet_start'], 'quiet_end' => $data['quiet_end'],
            ]);
        } else {
            DB::table('room_alert_preferences')->where('user_id', $uid)->delete();
            DB::table('room_alerts')->where('user_id', $uid)->where('visible_at', '>', now())->update(['visible_at' => null]);
        }

        return ['ok' => true];
    }
}
