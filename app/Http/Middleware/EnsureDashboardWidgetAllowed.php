<?php

namespace App\Http\Middleware;

use App\Services\DashboardAccessService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Endpoint dédié à un widget : refusé si le rôle de l'utilisateur est sous le rôle minimum du widget.
 * Usage : ->middleware('dashboard.widget:recent-logins')
 */
class EnsureDashboardWidgetAllowed
{
    public function __construct(private readonly DashboardAccessService $access) {}

    public function handle(Request $request, Closure $next, string $type): Response
    {
        $user = $request->user();
        abort_unless($user && $this->access->allows($this->access->roleOf($user), $type), 403);

        return $next($request);
    }
}
