<?php

use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\SetLocale;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->encryptCookies(except: ['appearance', 'sidebar_state', 'locale']);

        // File templates may intentionally contain tabs and leading/trailing text.
        $middleware->trimStrings(except: [fn (\Illuminate\Http\Request $request) => $request->is('admin/products/export', 'file-export-templates', 'file-export-templates/*', 'db-products/*/billing')]);

        $middleware->web(append: [
            SetLocale::class,
            HandleAppearance::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);

        // Enregistrer les alias de middleware Spatie Permission
        $middleware->alias([
            'role' => \Spatie\Permission\Middleware\RoleMiddleware::class,
            'permission' => \Spatie\Permission\Middleware\PermissionMiddleware::class,
            'role_or_permission' => \Spatie\Permission\Middleware\RoleOrPermissionMiddleware::class,
            'role_or_impersonator' => \App\Http\Middleware\ImpersonateRoleMiddleware::class,
            'role_or_permission_or_impersonator' => \App\Http\Middleware\ImpersonateRoleOrPermissionMiddleware::class,
            'dashboard.widget' => \App\Http\Middleware\EnsureDashboardWidgetAllowed::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->respond(function (\Symfony\Component\HttpFoundation\Response $response) {
            $statusCode = $response->getStatusCode();
            
            if (in_array($statusCode, [403, 404, 419, 500, 503])) {
                return \Inertia\Inertia::render("errors/{$statusCode}")
                    ->toResponse(request())
                    ->setStatusCode($statusCode);
            }

            return $response;
        });
    })->create();
