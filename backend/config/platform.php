<?php

return [
    'domain' => env('PLATFORM_DOMAIN'),
    'email' => env('OWNER_EMAIL'),
    'hash' => env('OWNER_PASSWORD_HASH'),
    'whatsapp' => env('OWNER_WHATSAPP'),
    'pool' => array_values(array_filter(array_map('trim', explode(',', env('SCHOOL_DATABASES', ''))))),
];
