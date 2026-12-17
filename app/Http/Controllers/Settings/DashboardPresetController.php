<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Services\DashboardAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Réglages globaux du dashboard, réservés aux dev : agencements nommés de chaque rôle
 * et rôle minimum de chaque type de widget.
 */
class DashboardPresetController extends Controller
{
    public function __construct(private readonly DashboardAccessService $access) {}

    public function store(Request $request): JsonResponse
    {
        return response()->json(['preset' => $this->save($request, null)], 201);
    }

    /** Renommer, changer de rôle et/ou remplacer les widgets (si `widgets` est envoyé). */
    public function update(Request $request, int $preset): JsonResponse
    {
        return response()->json(['preset' => $this->save($request, $this->existing($request, $preset))]);
    }

    public function destroy(Request $request, int $preset): JsonResponse
    {
        $this->access->deletePreset($this->existing($request, $preset));

        return response()->json(['id' => $preset]);
    }

    private function save(Request $request, ?int $id): array
    {
        abort_unless($this->access->canManage($request->user()), 403);

        $validated = $request->validate([
            'role' => ['required', 'string', Rule::in(DashboardAccessService::ROLES)],
            'name' => [
                'required', 'string', 'max:100',
                Rule::unique('dashboard_presets', 'name')->where('role', $request->input('role'))->ignore($id),
            ],
        ]);

        // Les widgets au-dessus du rôle de l'agencement en sont retirés.
        $widgets = $id === null || $request->has('widgets')
            ? DashboardLayoutController::validatedWidgets($request)
            : null;

        return $this->access->savePreset($id, $validated['role'], trim($validated['name']), $widgets);
    }

    private function existing(Request $request, int $id): int
    {
        abort_unless($this->access->canManage($request->user()), 403);
        abort_unless(DB::table('dashboard_presets')->where('id', $id)->exists(), 404);

        return $id;
    }

    public function updateWidgetRole(Request $request, string $type): JsonResponse
    {
        abort_unless($this->access->canManage($request->user()), 403);
        abort_unless(preg_match('/^[a-z0-9][a-z0-9-]{0,63}$/', $type) === 1, 404);

        $validated = $request->validate([
            'min_role' => ['present', 'nullable', 'string', Rule::in(DashboardAccessService::ROLES)],
        ]);
        $this->access->setMinRole($type, $validated['min_role']);

        return response()->json(['type' => $type, 'min_role' => $validated['min_role']]);
    }
}
