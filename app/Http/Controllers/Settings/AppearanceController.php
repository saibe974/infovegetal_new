<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\UserMeta;
use App\Services\PromotionAuthorizationService;
use App\Services\UserManagementAuthorizationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class AppearanceController extends Controller
{
    /**
     * Modes d'affichage autorisés pour chaque page de préférences.
     */
    private const PAGE_VIEWS = [
        'dashboard' => ['table'],
        'products' => ['table', 'list', 'grid'],
        'offers' => ['table'],
        'categories' => ['table'],
        'tags' => ['table'],
        'db-products' => ['table'],
        'missing-images' => ['table'],
        'users' => ['accordion', 'grid'],
        'promotions' => ['table'],
        'carriers' => ['table'],
        'media' => ['table'],
    ];

    /**
     * Modèles d'apparence prédéfinis (resources/js/lib/appearance-templates.ts).
     */
    public const PRESET_TEMPLATES = ['brand', 'green', 'blue', 'neutral', 'terracotta', 'lavender', 'workshop'];

    public const MAX_CUSTOM_TEMPLATES = 12;

    /**
     * Confirmations réglables (CONFIRMATION_KINDS de resources/js/lib/display-preferences.ts).
     */
    public const CONFIRMATIONS = [
        'removeItem',
        'clearCart',
        'deleteProduct',
        'deleteDbProduct',
        'deleteTag',
        'removeMissingImageLink',
        'removeMissingImageLinks',
        'deletePromotion',
        'deleteCoupon',
        'deleteMailing',
        'removePromotionUser',
        'clearPromotionUsers',
        'clearPromotionProducts',
        'deleteUser',
        'deleteRole',
        'deletePermission',
        'deleteCarrier',
        'removeWidget',
        'deleteDashboardPreset',
        'deleteAppearanceTemplate',
        'deleteOther',
    ];

    public function __construct(
        private readonly UserManagementAuthorizationService $authorization,
    ) {}

    /**
     * @return array<string, mixed>|null
     */
    public static function preferencesFor(?User $user): ?array
    {
        if (! $user) {
            return null;
        }

        $value = $user->usersMeta()
            ->where('key', UserMeta::APPEARANCE_PREFERENCES_KEY)
            ->value('value');

        if (! is_string($value)) {
            return null;
        }

        $preferences = json_decode($value, true);

        return is_array($preferences) ? $preferences : null;
    }

    public function editGuest(): Response
    {
        return Inertia::render('appearance');
    }

    public function edit(Request $request, ?User $user = null): Response
    {
        $target = $user ?? $request->user();

        $this->authorize('update', $target);

        return Inertia::render('settings/appearance', [
            'editingUser' => $target->loadMissing(['roles', 'permissions']),
            'appearancePreferences' => self::preferencesFor($target),
            'userAbilities' => [
                'manage_db' => $this->authorization->canManageClientDatabase($request->user(), $target),
                'can_access_contracts' => $target->canInvoiceAnyDbProduct(),
                'can_manage_promotions' => app(PromotionAuthorizationService::class)->canViewModule($target),
            ],
        ]);
    }

    public function update(Request $request, ?User $user = null): JsonResponse|RedirectResponse
    {
        $target = $user ?? $request->user();

        $this->authorize('update', $target);

        $rules = [
            'version' => ['required', 'integer', Rule::in([1])],
            'general' => ['required', 'array'],
            'general.theme' => ['required', Rule::in(['light', 'dark', 'system'])],
            'general.template' => [
                'required',
                'string',
                'max:40',
                function (string $attribute, mixed $value, \Closure $fail) use ($request): void {
                    $custom = collect($request->input('templates', []))->pluck('id')->all();
                    if (! in_array($value, [...self::PRESET_TEMPLATES, ...$custom], true)) {
                        $fail('Le modèle d’apparence choisi est inconnu.');
                    }
                },
            ],
            'general.density' => ['required', Rule::in(['comfortable', 'compact'])],
            'confirmations' => ['required', 'array'],
            'pages' => ['required', 'array'],
            // Valeurs injectées dans une feuille de style : uniquement des couleurs, nombres et énumérations.
            'templates' => ['sometimes', 'array', 'max:'.self::MAX_CUSTOM_TEMPLATES],
            'templates.*' => ['array'],
            'templates.*.id' => ['required', 'string', 'regex:/^custom-[a-z0-9]{4,32}$/', 'distinct'],
            'templates.*.name' => ['required', 'string', 'max:40'],
            'templates.*.accent' => ['required', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'templates.*.accentDark' => ['required', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'templates.*.buttons' => ['required', Rule::in(['accent', 'neutral'])],
            'templates.*.surface' => ['required', Rule::in(['neutral', 'tinted'])],
            'templates.*.radius' => ['required', 'numeric', 'between:0,1.5'],
            'templates.*.font' => ['required', Rule::in(['system', 'instrument', 'serif'])],
        ];

        // Les clés ajoutées après coup restent facultatives : un client plus ancien peut encore enregistrer.
        foreach (self::CONFIRMATIONS as $confirmation) {
            $rules["confirmations.{$confirmation}"] = ['sometimes', 'boolean'];
        }

        foreach (self::PAGE_VIEWS as $page => $views) {
            $rules["pages.{$page}"] = ['required', 'array'];
            $rules["pages.{$page}.enabled"] = ['required', 'boolean'];
            $rules["pages.{$page}.view"] = ['required', Rule::in($views)];
            $rules["pages.{$page}.rightSidebarOpen"] = ['required', 'boolean'];
        }

        $rules['pages.products.autoOpenCartOnAdd'] = ['required', 'boolean'];
        $rules['pages.products.filtersLayout'] = ['sometimes', Rule::in(['popover', 'docked'])];

        $validated = $request->validate($rules);

        $target->usersMeta()->updateOrCreate(
            ['key' => UserMeta::APPEARANCE_PREFERENCES_KEY],
            [
                'title' => 'Préférences d’affichage',
                'value' => json_encode($validated, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                'type' => 'json',
                'sort_order' => 0,
            ],
        );

        if ($request->expectsJson()) {
            return response()->json(['preferences' => $validated]);
        }

        return back()->with('success', 'Préférences d’affichage enregistrées');
    }
}
