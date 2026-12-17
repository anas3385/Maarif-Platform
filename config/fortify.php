<?php

use Laravel\Fortify\Features;

return [
    'guard' => 'web', 'middleware' => ['web', 'throttle:auth-flow'], 'passwords' => 'users', 'username' => 'email', 'email' => 'email', 'lowercase_usernames' => true,
    'home' => '/today', 'views' => true,
    'features' => [Features::registration(), Features::resetPasswords(), Features::emailVerification()],
];
