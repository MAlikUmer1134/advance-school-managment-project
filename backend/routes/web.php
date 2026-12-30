<?php

use Illuminate\Support\Facades\Route;

Route::get('/{path?}', function () {
    $file = public_path('index.html');

    return is_file($file) ? response()->file($file) : response('Learnova API');
})->where('path', '(?!api(?:/|$)|uploads(?:/|$)|assets(?:/|$)).*');
