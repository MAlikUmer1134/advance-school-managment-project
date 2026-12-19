<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias(['jwt' => \App\Http\Middleware\RequireAuth::class]);
        $middleware->api(prepend: [\App\Http\Middleware\ApiHeaders::class]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Same JSON error contract as the Express app: always {"message": "..."}.
        $exceptions->shouldRenderJsonWhen(fn (Request $r) => $r->is('api/*'));
        $exceptions->render(function (\Illuminate\Database\UniqueConstraintViolationException $e, Request $r) {
            if ($r->is('api/*')) return response()->json(['message' => 'A record with these details already exists.'], 409);
        });
        $exceptions->render(function (\Symfony\Component\HttpKernel\Exception\NotFoundHttpException $e, Request $r) {
            if ($r->is('api/*')) return response()->json(['message' => 'Unknown API route.'], 404);
        });
        $exceptions->render(function (\Throwable $e, Request $r) {
            if ($r->is('api/*') && !($e instanceof \Symfony\Component\HttpKernel\Exception\HttpExceptionInterface)) {
                report($e);
                return response()->json(['message' => config('app.debug') ? $e->getMessage() : 'Service error.'], 500);
            }
        });
    })->create();
