<?php

namespace App\Actions;

use App\Models\User;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Laravel\Fortify\Contracts\CreatesNewUsers;
use Laravel\Fortify\Contracts\ResetsUserPasswords;

class Accounts implements CreatesNewUsers, ResetsUserPasswords
{
    private const PASSWORD = ['required', 'string', 'min:10', 'max:72', 'confirmed'];

    public function create(array $input): User
    {
        $data = Validator::make($input, ['name' => 'required|string|max:80', 'email' => 'required|email|max:254|unique:users', 'password' => self::PASSWORD])->validate();

        return User::create($data);
    }

    public function reset($user, array $input): void
    {
        Validator::make($input, ['password' => self::PASSWORD])->validate();
        $user->forceFill(['password' => $input['password'], 'remember_token' => Str::random(60)])->save();
    }
}
