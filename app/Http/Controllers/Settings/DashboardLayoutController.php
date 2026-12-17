<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\DashboardAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class DashboardLayoutController extends Controller
{
    public const LAYOUT_KEY = 'dashboard_layout';

    private const MAX_WIDGETS = 24;

    private const MAX_SETTINGS = 30;

    public static function layoutFor(?User $user): ?array
    {
        if (! $user) {
            return null;
        }

        $value = $user->usersMeta()
            ->where('key', self::LAYOUT_KEY)
            ->value('value');

        if (! is_string($value)) {
            return null;
        }

        $layout = json_decode($value, true);

        return is_array($layout) ? $layout : null;
    }

    public function show(Request $request, DashboardAccessService $access): JsonResponse
    {
        return response()->json([
            'layout' => $access->layoutFor($request->user()),
        ]);
    }

    public function update(Request $request, DashboardAccessService $access): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = $request->user();

        // Un widget au-dessus du rôle de l'utilisateur est retiré de son layout.
        $widgets = $access->filter(self::validatedWidgets($request), $access->roleOf($user));

        $payload = json_encode($widgets, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        $user->usersMeta()->updateOrCreate(
            ['key' => self::LAYOUT_KEY],
            [
                'title' => 'Dashboard',
                'value' => $payload,
                'type' => 'json',
                'sort_order' => 0,
            ],
        );

        return response()->json(['layout' => $widgets]);
    }

    /**
     * Valide une liste de widgets (layout d'un utilisateur ou agencement prédéfini).
     *
     * @return array<int, array<string, mixed>>
     */
    public static function validatedWidgets(Request $request): array
    {
        $validated = $request->validate([
            'widgets' => ['required', 'array', 'max:'.self::MAX_WIDGETS],
            'widgets.*.id' => ['required', 'string', 'max:64'],
            'widgets.*.type' => ['required', 'string', 'max:64'],
            'widgets.*.title' => ['required', 'string', 'max:255'],
            'widgets.*.x' => ['required', 'integer', 'min:0'],
            'widgets.*.y' => ['required', 'integer', 'min:0'],
            'widgets.*.w' => ['required', 'integer', 'min:1', 'max:12'],
            'widgets.*.h' => ['required', 'integer', 'min:1', 'max:100'],
            // Paramètres propres au widget (affichage, filtres…) : valeurs scalaires uniquement.
            'widgets.*.settings' => ['sometimes', 'array', 'max:'.self::MAX_SETTINGS],
            'widgets.*.settings.*' => [
                'nullable',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if ($value !== null && ! is_bool($value) && ! is_int($value) && ! is_float($value)
                        && ! (is_string($value) && mb_strlen($value) <= 255)) {
                        $fail('Paramètre de widget invalide.');
                    }
                },
            ],
        ]);

        foreach ($validated['widgets'] as $index => $widget) {
            foreach (array_keys($widget['settings'] ?? []) as $key) {
                if (! is_string($key) || ! preg_match('/^[A-Za-z][A-Za-z0-9_]{0,63}$/', $key)) {
                    throw ValidationException::withMessages([
                        "widgets.$index.settings" => 'Paramètres de widget invalides.',
                    ]);
                }
            }
            if (isset($widget['settings']) && $widget['settings'] === []) {
                unset($validated['widgets'][$index]['settings']);
            }
        }

        return array_values($validated['widgets']);
    }
}
