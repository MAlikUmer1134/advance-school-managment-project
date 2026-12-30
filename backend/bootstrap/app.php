<?php

use App\Http\Access;
use App\Http\Tenant;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(web: __DIR__.'/../routes/web.php', api: __DIR__.'/../routes/api.php', commands: __DIR__.'/../routes/console.php')
    ->withMiddleware(function ($m) {
        $m->api(prepend: [Tenant::class]);
        $m->alias(['access' => Access::class]);
    })
    ->withExceptions(function (Exceptions $e) {
        $e->shouldRenderJsonWhen(fn (Request $r) => $r->is('api/*') || $r->expectsJson());
        $e->render(fn (UniqueConstraintViolationException $ex) => response()->json(['message' => 'This record already exists. Check for duplicate entries.'], 409));
        $e->respond(function ($response) {
            if (request()->is('api/*')) {
                $response->headers->set('Cache-Control', 'private, no-store');
            }

            return $response;
        });
    })->create();
