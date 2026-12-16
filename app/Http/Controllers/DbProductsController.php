<?php

namespace App\Http\Controllers;

use App\Http\Resources\DbProductsResource;
use App\Models\CategoryProducts;
use App\Models\DbProductBillingUser;
use App\Models\DbProducts;
use App\Models\DbProductSellerUser;
use App\Models\User;
use App\Policies\DbProductsPolicy;
use App\Services\ProductImportPreAnalyzer;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class DbProductsController extends Controller
{
    /** Roles allowed to invoice (and sell) a database. */
    private const BILLING_ROLES = ['admin', 'dev', 'commercial', 'seller', 'vendeur', 'facturant'];

    /**
     * Display a listing of the resource.
     */
    public function index(Request $request)
    {
        $user = $request->user();
        $this->authorize('viewAny', DbProducts::class);

        $search = $request->get('q');
        $query = DbProducts::query();

        if (! $this->policy()->isGlobalManager($user)) {
            $query->workedOnBy($user);
        }

        if ($search) {
            $query->where('name', 'like', '%'.$search.'%');
        }

        // Compteurs et tri sur une copie : les propositions de recherche
        // regroupent $query par nom, et le tri peut porter sur un compteur.
        $listQuery = (clone $query)
            ->withCount([
                'products',
                'products as active_products_count' => fn ($products) => $products->where('active', true),
            ])
            ->orderFromRequest($request);

        return Inertia::render('products/db-index', [
            'q' => $search,
            'canCreate' => $user->can('create', DbProducts::class),
            'collection' => Inertia::scroll(fn () => DbProductsResource::collection(
                $listQuery->paginate(12)
            )),
            'searchPropositions' => Inertia::optional(fn () => $this->getSearchPropositions($query, $search)),
        ]);
    }

    /**
     * Show the form for creating a new resource.
     */
    public function create(Request $request)
    {
        $this->authorize('create', DbProducts::class);

        return Inertia::render('products/db-edit', [
            'dbProduct' => [
                'id' => null,
                'name' => '',
                'description' => null,
                'champs' => [],
                'update_fields' => null,
                'category_mode' => 'column',
                'category_block_prefix' => null,
                'category_block_column' => null,
                'categories' => [],
                'traitement' => null,
                'header_row_index' => null,
                'source_delimiter' => null,
                'country' => null,
                'mod_liv' => null,
                'mini' => null,
                'created_at' => null,
                'updated_at' => null,
            ],
            'categoryOptions' => $this->categoryOptions(),
        ]);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(Request $request)
    {
        $this->authorize('create', DbProducts::class);
        $validated = $this->validatePayload($request);

        DB::transaction(function () use ($validated, $request) {
            $creator = $request->user();
            $dbProduct = DbProducts::create($validated);
            // The creator owns his database: he alone (with admin and dev) may delete or share it.
            $dbProduct->owners()->attach($creator->id);

            // He also invoices it by default, when his role allows invoicing; he can remove himself later.
            if ($creator->roles()->whereIn('name', self::BILLING_ROLES)->exists()) {
                DbProductBillingUser::query()->create([
                    'db_product_id' => (int) $dbProduct->id,
                    'billing_user_id' => (int) $creator->id,
                    'defaults' => [],
                    'active' => true,
                ]);
                $this->syncBillableUsers($dbProduct, [$creator->id]);
            }
        });

        return redirect()->route('db-products.index')->with('success', __('Database created.'));
    }

    /**
     * Display the specified resource.
     */
    public function show(DbProducts $db_product)
    {
        //
    }

    /**
     * Show the form for editing the specified resource.
     */
    public function edit(Request $request, DbProducts $db_product)
    {
        $this->authorize('update', $db_product);
        $canManageOwners = $request->user()->can('manageOwners', $db_product);

        return Inertia::render('products/db-edit', [
            'dbProduct' => DbProductsResource::make($db_product)->resolve(),
            'categoryOptions' => $this->categoryOptions(),
            'ownerIds' => $db_product->owners()->pluck('users.id')->map(fn ($id) => (int) $id)->values()->all(),
            'eligibleOwners' => $canManageOwners ? $this->eligibleBillingUsers() : [],
            'canManageOwners' => $canManageOwners,
        ]);
    }

    public function billing(Request $request, DbProducts $db_product)
    {
        $user = $request->user();
        $this->authorize('view', $db_product);
        $permissions = $this->resolveBillingPermissions($user, $db_product);

        $db_product->load([
            'billingRules' => fn ($query) => $query
                ->where('active', true)
                ->with([
                    'billingUser' => fn ($billingUserQuery) => $billingUserQuery
                        ->select('users.id', 'users.name', 'users.email'),
                ]),
            'sellerRules' => fn ($query) => $query
                ->with('sellerUser:id,name,email')
                ->where('active', true)
                ->select('id', 'db_product_id', 'seller_user_id', 'billing_user_id', 'conditions', 'use_billing_profile', 'billing_profile_id', 'seller_defaults', 'can_manage', 'active'),
        ]);

        if (! $permissions['can_manage_all'] && ! $permissions['is_db_manager']) {
            $filteredRules = $db_product->billingRules
                ->filter(function (DbProductBillingUser $rule) use ($user, $db_product) {
                    $billingUser = $rule->relationLoaded('billingUser') ? $rule->billingUser : null;

                    if (! $billingUser) {
                        return false;
                    }

                    if ((int) $billingUser->id === (int) $user->id) {
                        return true;
                    }

                    return $db_product->sellerRules->contains(fn (DbProductSellerUser $sellerRule) => (int) $sellerRule->billing_user_id === (int) $billingUser->id
                        && (int) $sellerRule->seller_user_id === (int) $user->id);
                })
                ->values();

            $db_product->setRelation('billingRules', $filteredRules);
        }

        return Inertia::render('products/db-billing', [
            'dbProduct' => DbProductsResource::make($db_product)->resolve(),
            'eligibleBillingUsers' => $permissions['can_manage_billing_users']
                ? $this->eligibleBillingUsers()
                : [],
            'eligibleSellerUsers' => $permissions['can_manage_sellers']
                ? $this->eligibleSellerUsers()
                : [],
            'carriers' => $this->carrierOptions(),
            'billingAbilities' => [
                'can_manage_billing_users' => $permissions['can_manage_billing_users'],
                'can_manage_sellers' => $permissions['can_manage_sellers'],
                'can_delegate_manage' => $permissions['can_delegate_manage'],
                'is_global_manager' => $permissions['can_manage_all'],
                // Owner, billing user or delegated seller: full billing screen.
                'is_db_manager' => $permissions['is_db_manager'],
            ],
            'currentUserId' => (int) $user->id,
        ]);
    }

    public function mapping(Request $request, DbProducts $db_product)
    {
        $this->authorize('update', $db_product);

        return Inertia::render('products/db-mapping', [
            'dbProduct' => DbProductsResource::make($db_product)->resolve(),
            'categoryOptions' => $this->categoryOptions(),
        ]);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(Request $request, DbProducts $db_product)
    {
        $this->authorize('update', $db_product);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255', Rule::unique('db_products', 'name')->ignore($db_product->id)],
            'description' => ['nullable', 'string', 'max:500'],
            'traitement' => ['nullable', 'string', 'max:255'],
            'country' => ['nullable', 'string', 'size:2'],
            'mod_liv' => ['nullable', 'string', 'max:100'],
            'mini' => ['nullable', 'integer', 'min:0'],
            'owner_ids' => ['sometimes', 'array'],
            'owner_ids.*' => ['integer', 'distinct'],
        ]);

        $ownerIds = $validated['owner_ids'] ?? null;
        unset($validated['owner_ids']);

        if ($ownerIds !== null) {
            $this->authorize('manageOwners', $db_product);
            $eligibleIds = array_column($this->eligibleBillingUsers(), 'id');
            if (array_diff(array_map('intval', $ownerIds), $eligibleIds) !== []) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    'owner_ids' => __('An owner must be an administrator or a sales representative.'),
                ]);
            }
        }

        DB::transaction(function () use ($db_product, $validated, $ownerIds) {
            $db_product->update($validated);
            if ($ownerIds !== null) {
                $db_product->owners()->sync(array_map('intval', $ownerIds));
            }
        });

        return redirect()->route('db-products.index')->with('success', __('Database updated.'));
    }

    public function updateMapping(Request $request, DbProducts $db_product)
    {
        $this->authorize('update', $db_product);
        $validated = $request->validate([
            'champs' => ['nullable', 'array'],
            'champs.*' => ['nullable', 'string'],
            'update_fields' => ['nullable', 'array'],
            'update_fields.*' => ['string', 'max:255'],
            'category_mode' => ['required', Rule::in(['column', 'block'])],
            'category_block_prefix' => ['exclude_unless:category_mode,block', 'nullable', 'string', 'max:255', 'required_without:category_block_column', 'prohibits:category_block_column'],
            'category_block_column' => ['exclude_unless:category_mode,block', 'nullable', 'integer', 'min:1', 'max:1000', 'required_without:category_block_prefix', 'prohibits:category_block_prefix'],
            'categories' => ['nullable', 'array'],
            'categories.*' => ['nullable', 'string'],
        ]);
        $db_product->update($validated);

        return redirect()->route('db-products.mapping', $db_product)->with('success', __('Database mapping updated.'));
    }

    public function updateBilling(Request $request, DbProducts $db_product)
    {
        $user = $request->user();
        $this->authorize('view', $db_product);
        $permissions = $this->resolveBillingPermissions($user, $db_product);

        $validated = $this->validateBillingPayload($request);
        $billingUsers = $this->sanitizeBillingPayload(
            $db_product,
            $user,
            $validated['billing_users'] ?? [],
            $permissions,
        );

        $billableUserIds = collect($billingUsers)
            ->map(fn ($rule) => (int) ($rule['billing_user_id'] ?? 0))
            ->filter(fn ($id) => $id > 0)
            ->values()
            ->all();

        if ($permissions['can_manage_billing_users']) {
            $this->syncBillableUsers($db_product, $billableUserIds);
        }

        $this->syncDbProductBillingRules($db_product, $billingUsers, $permissions['can_manage_billing_users']);

        return redirect()->route('db-products.billing', $db_product)->with('success', __('Billing rules updated.'));
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(Request $request, DbProducts $db_product)
    {
        $this->authorize('delete', $db_product);

        $db_product->delete();

        return redirect()->route('db-products.index')->with('success', __('Database deleted.'));
    }

    public function analyzeSample(Request $request, ProductImportPreAnalyzer $analyzer)
    {
        $data = $request->validate([
            'id' => ['required', 'string'],
            'header_row_index' => ['nullable', 'integer', 'min:0'],
            'source_delimiter' => ['nullable', 'string', 'max:8'],
        ]);

        $state = Cache::get('import:'.$data['id'], []);
        if (! $state || empty($state['path'])) {
            return response()->json(['message' => 'Fichier exemple introuvable.'], 404);
        }

        $fullPath = Storage::path((string) $state['path']);
        if (! is_file($fullPath)) {
            return response()->json(['message' => 'Impossible d’accéder au fichier exemple.'], 400);
        }

        return response()->json($analyzer->analyze(
            $fullPath,
            isset($data['header_row_index']) ? (int) $data['header_row_index'] : null,
            $data['source_delimiter'] ?? null,
        ));
    }

    public function updateImportConfig(Request $request, DbProducts $db_product)
    {
        $this->authorize('update', $db_product);

        $validated = $request->validate([
            'champs' => ['required', 'array'],
            'champs.*' => ['nullable', 'string'],
            'header_row_index' => ['required', 'integer', 'min:0'],
            'source_delimiter' => ['nullable', 'string', 'max:8'],
        ]);

        $db_product->update([
            'champs' => $validated['champs'],
            'header_row_index' => $validated['header_row_index'],
            'source_delimiter' => $validated['source_delimiter'] ?: null,
        ]);

        return response()->json([
            'message' => __('Import configuration updated.'),
            'dbProduct' => DbProductsResource::make($db_product->fresh())->resolve(),
        ]);
    }

    /**
     * Génère les propositions triées selon la logique de recherche.
     *
     * @param  Builder<DbProducts>  $query
     */
    private function getSearchPropositions(Builder $query, ?string $search): array
    {
        if (empty($search)) {
            return [];
        }

        $lowerSearch = mb_strtolower($search);

        // Récupération des noms distincts
        $suggestions = (clone $query)
            ->selectRaw('MIN(id) as id, name, MIN(created_at) as created_at')
            ->groupBy('name')
            ->pluck('name');
        // ->get();

        // --- 🧹 Nettoyage et déduplication ---
        $clean = function (string $str): string {
            $str = mb_strtolower($str);
            // garde uniquement lettres, espaces et tirets (supprime chiffres, /, etc.)
            $str = preg_replace('/[^\p{L}\s-]/u', ' ', $str);
            // espaces multiples → un seul
            $str = trim(preg_replace('/\s+/', ' ', $str));

            return $str;
        };

        // Applique le nettoyage
        $cleaned = $suggestions
            ->map(fn ($name) => $clean($name))
            ->filter(fn ($name) => ! empty($name))
            ->unique()
            ->values();

        // --- 🔢 Tri selon priorités ---
        $items = $cleaned->all();

        usort($items, function ($a, $b) use ($lowerSearch) {
            // Priorité :
            // 1 = mot unique (sans espace ni tiret) qui commence par le terme
            // 2 = commence par le terme
            // 3 = contient le terme ailleurs
            // 4 = autres
            $pa = (
                ! preg_match('/[-\s]/', $a) && str_starts_with($a, $lowerSearch)
            ) ? 1 : (
                str_starts_with($a, $lowerSearch) ? 2 : (
                    str_contains($a, $lowerSearch) ? 3 : 4
                ));

            $pb = (
                ! preg_match('/[-\s]/', $b) && str_starts_with($b, $lowerSearch)
            ) ? 1 : (
                str_starts_with($b, $lowerSearch) ? 2 : (
                    str_contains($b, $lowerSearch) ? 3 : 4
                ));

            if ($pa !== $pb) {
                return $pa <=> $pb;
            }

            // Second critère : longueur
            $la = mb_strlen($a);
            $lb = mb_strlen($b);
            if ($la !== $lb) {
                return $la <=> $lb;
            }

            // Troisième : ordre alphabétique
            return strnatcmp($a, $b);
        });

        // dd($items);
        // Prend les 7 premiers
        return array_slice($items, 0, 7);
    }

    private function validatePayload(Request $request, ?DbProducts $dbProduct = null): array
    {
        $data = $request->validate([
            'name' => [
                'required',
                'string',
                'max:255',
                Rule::unique('db_products', 'name')->ignore($dbProduct?->id),
            ],
            'description' => ['nullable', 'string', 'max:500'],
            'champs' => ['nullable', 'array'],
            'champs.*' => ['nullable', 'string'],
            'update_fields' => ['nullable', 'array'],
            'update_fields.*' => ['string', 'max:255'],
            'category_mode' => ['required', Rule::in(['column', 'block'])],
            'category_block_prefix' => [
                'exclude_unless:category_mode,block',
                'nullable',
                'string',
                'max:255',
                'required_without:category_block_column',
                'prohibits:category_block_column',
            ],
            'category_block_column' => [
                'exclude_unless:category_mode,block',
                'nullable',
                'integer',
                'min:1',
                'max:1000',
                'required_without:category_block_prefix',
                'prohibits:category_block_prefix',
            ],
            'categories' => ['nullable', 'array'],
            'categories.*' => ['nullable', 'string'],
            'traitement' => ['nullable', 'string', 'max:255'],
            'header_row_index' => ['nullable', 'integer', 'min:0'],
            'source_delimiter' => ['nullable', 'string', 'max:8'],
            'country' => ['nullable', 'string', 'size:2'],
            'mod_liv' => ['nullable', 'string', 'max:100'],
            'mini' => ['nullable', 'integer', 'min:0'],
        ]);

        return $data;
    }

    private function validateBillingPayload(Request $request): array
    {
        $data = $request->validate([
            'billing_users' => ['nullable', 'array'],
            'billing_users.*.billing_user_id' => ['required', 'integer', 'exists:users,id'],
            'billing_users.*.defaults' => ['nullable', 'array'],
            'billing_users.*.defaults.default_profile_id' => ['nullable', 'string', 'max:190'],
            'billing_users.*.defaults.profiles' => ['nullable', 'array'],
            'billing_users.*.defaults.profiles.*.id' => ['required', 'string', 'max:190'],
            'billing_users.*.defaults.profiles.*.name' => ['required', 'string', 'max:190'],
            'billing_users.*.defaults.profiles.*.conditions' => ['nullable', 'array'],
            'billing_users.*.defaults.profiles.*.conditions.*' => ['nullable'],
            'billing_users.*.defaults.files' => ['nullable', 'array'],
            'billing_users.*.defaults.files.*.id' => ['required', 'string', 'max:190'],
            'billing_users.*.defaults.files.*.template_id' => ['nullable', 'string', 'max:100'],
            'billing_users.*.defaults.files.*.name' => ['required', 'string', 'max:190'],
            'billing_users.*.defaults.files.*.filename' => ['nullable', 'string', 'max:5000'],
            'billing_users.*.defaults.files.*.event' => ['required', Rule::in(['order', 'delivery', 'invoice', 'credit_note'])],
            'billing_users.*.defaults.files.*.events' => ['nullable', 'array', 'min:1'],
            'billing_users.*.defaults.files.*.events.*' => ['required', Rule::in(['order', 'delivery', 'invoice', 'credit_note'])],
            'billing_users.*.defaults.files.*.enabled' => ['required', 'boolean'],
            'billing_users.*.defaults.files.*.shared' => ['nullable', 'boolean'],
            // A tab is a valid delimiter, but Laravel's required rule treats it as blank.
            'billing_users.*.defaults.files.*.delimiter' => ['present', Rule::in([';', ',', "\t", '|'])],
            'billing_users.*.defaults.files.*.extension' => ['nullable', Rule::in(['csv', 'tsv', 'xlsx', 'pdf', 'xls'])],
            'billing_users.*.defaults.files.*.scope' => ['nullable', Rule::in(['items', 'document'])],
            'billing_users.*.defaults.files.*.system' => ['nullable', 'boolean'],
            'billing_users.*.defaults.files.*.columns' => ['nullable', 'array', 'min:1'],
            'billing_users.*.defaults.files.*.columns.*.id' => ['required', 'string', 'max:190'],
            'billing_users.*.defaults.files.*.columns.*.name' => ['present', 'nullable', 'string', 'max:190'],
            'billing_users.*.defaults.files.*.rows' => ['nullable', 'array'],
            'billing_users.*.defaults.files.*.rows.*.id' => ['required', 'string', 'max:190'],
            'billing_users.*.defaults.files.*.rows.*.cells' => ['present', 'array'],
            'billing_users.*.defaults.files.*.rows.*.cells.*' => ['nullable', 'string', 'max:5000'],
            'billing_users.*.defaults.files.*.blocks' => ['nullable', 'array'],
            'billing_users.*.defaults.files.*.blocks.*.id' => ['required', 'string', 'max:190'],
            'billing_users.*.defaults.files.*.blocks.*.name' => ['required', 'string', 'max:190'],
            'billing_users.*.defaults.files.*.blocks.*.type' => ['required', Rule::in(['header', 'items', 'footer'])],
            'billing_users.*.defaults.files.*.blocks.*.enabled' => ['required', 'boolean'],
            'billing_users.*.defaults.files.*.blocks.*.show_headers' => ['required', 'boolean'],
            'billing_users.*.defaults.files.*.blocks.*.columns' => ['required', 'array', 'min:1'],
            'billing_users.*.defaults.files.*.blocks.*.columns.*.id' => ['required', 'string', 'max:190'],
            'billing_users.*.defaults.files.*.blocks.*.columns.*.name' => ['present', 'nullable', 'string', 'max:190'],
            'billing_users.*.defaults.files.*.blocks.*.rows' => ['present', 'array'],
            'billing_users.*.defaults.files.*.blocks.*.rows.*.id' => ['required', 'string', 'max:190'],
            'billing_users.*.defaults.files.*.blocks.*.rows.*.cells' => ['present', 'array'],
            'billing_users.*.defaults.files.*.blocks.*.rows.*.cells.*' => ['nullable', 'string', 'max:5000'],
            'billing_users.*.sellers' => ['nullable', 'array'],
            'billing_users.*.sellers.*.seller_user_id' => ['required', 'integer', 'exists:users,id'],
            'billing_users.*.sellers.*.conditions' => ['nullable', 'array'],
            'billing_users.*.sellers.*.use_billing_profile' => ['nullable', 'boolean'],
            'billing_users.*.sellers.*.billing_profile_id' => ['nullable', 'string', 'max:190'],
            'billing_users.*.sellers.*.seller_defaults' => ['nullable', 'array'],
            'billing_users.*.sellers.*.can_manage' => ['nullable', 'boolean'],
        ]);
        app(\App\Services\FileImageRuleService::class)->assertOwnedRules($data, $request->user());

        return $data;
    }

    private function categoryOptions(): array
    {
        return CategoryProducts::query()
            ->select(['id', 'name'])
            ->orderBy('name')
            ->get()
            ->map(fn (CategoryProducts $category) => [
                'id' => (int) $category->id,
                'name' => (string) $category->name,
            ])
            ->values()
            ->all();
    }

    private function eligibleBillingUsers(): array
    {
        $query = User::query()
            ->whereHas('roles', fn ($q) => $q->whereIn('name', self::BILLING_ROLES))
            ->orderBy('name');

        return $query
            ->get(['id', 'name', 'email'])
            ->map(fn (User $user) => [
                'id' => (int) $user->id,
                'name' => (string) $user->name,
                'email' => (string) $user->email,
            ])
            ->values()
            ->all();
    }

    private function eligibleSellerUsers(): array
    {
        return $this->eligibleBillingUsers();
    }

    private function carrierOptions(): array
    {
        return \App\Models\Carrier::query()
            ->with(['zones:id,carrier_id,name', 'dbProducts:id,name'])
            ->orderBy('name')
            ->get(['id', 'name'])
            ->map(fn (\App\Models\Carrier $carrier) => [
                'id' => (int) $carrier->id,
                'name' => (string) $carrier->name,
                'db_products' => $carrier->dbProducts->map(fn ($db) => ['id' => (int) $db->id])->all(),
                'zones' => $carrier->zones
                    ->map(fn ($zone) => [
                        'id' => (int) $zone->id,
                        'carrier_id' => (int) $zone->carrier_id,
                        'name' => (string) $zone->name,
                    ])
                    ->values()
                    ->all(),
            ])
            ->values()
            ->all();
    }

    private function syncBillableUsers(DbProducts $dbProduct, array $billableUserIds): void
    {
        $selectedIds = collect($billableUserIds)
            ->map(fn ($id) => (int) $id)
            ->filter(fn ($id) => $id > 0)
            ->unique()
            ->values()
            ->all();

        // A billing user sees the database's catalogue: link him to it.
        if (! empty($selectedIds)) {
            $dbProduct->users()->syncWithoutDetaching($selectedIds);
        }
    }

    private function normalizeSalesConditions(?array $value): array
    {
        if (! $value) {
            return [];
        }

        $normalized = [];
        foreach ($value as $key => $item) {
            if (is_array($item)) {
                $normalized[$key] = $this->normalizeSalesConditions($item);

                continue;
            }

            $normalized[$key] = $item;
        }

        ksort($normalized);

        return $normalized;
    }

    private function syncDbProductBillingRules(DbProducts $dbProduct, array $billingUsers, bool $canManageBillingUsers): void
    {
        $billingUsers = array_values(array_filter($billingUsers, fn ($rule) => is_array($rule) && ! empty($rule['billing_user_id'])));

        $billingUserIds = [];

        foreach ($billingUsers as $rule) {
            $billingUserId = (int) $rule['billing_user_id'];
            $billingUserIds[] = $billingUserId;

            DbProductBillingUser::query()->updateOrCreate(
                [
                    'db_product_id' => (int) $dbProduct->id,
                    'billing_user_id' => $billingUserId,
                ],
                [
                    'defaults' => $this->normalizeSalesConditions($rule['defaults'] ?? []),
                    'active' => true,
                ]
            );

            $sellers = collect($rule['sellers'] ?? [])
                ->filter(fn ($seller) => is_array($seller) && ! empty($seller['seller_user_id']))
                ->map(fn ($seller) => [
                    'seller_user_id' => (int) $seller['seller_user_id'],
                    'conditions' => $this->normalizeSalesConditions($seller['conditions'] ?? []),
                    'use_billing_profile' => array_key_exists('use_billing_profile', $seller)
                        ? (bool) $seller['use_billing_profile']
                        : true,
                    'billing_profile_id' => ! empty($seller['billing_profile_id'])
                        ? (string) $seller['billing_profile_id']
                        : null,
                    'seller_defaults' => array_key_exists('seller_defaults', $seller)
                        ? $this->normalizeSalesConditions(is_array($seller['seller_defaults'] ?? null) ? $seller['seller_defaults'] : [])
                        : null,
                    'can_manage' => (bool) ($seller['can_manage'] ?? false),
                ])
                ->values();

            $sellerIds = $sellers->pluck('seller_user_id')->unique()->values()->all();

            $billingUser = User::query()->find($billingUserId);

            if (! $billingUser) {
                continue;
            }

            if (! empty($sellerIds)) {
                foreach ($sellerIds as $sellerId) {
                    $sellerRule = DbProductSellerUser::query()->firstOrNew([
                        'db_product_id' => (int) $dbProduct->id,
                        'seller_user_id' => (int) $sellerId,
                        'billing_user_id' => (int) $billingUserId,
                    ]);

                    $sellerRule->active = true;
                    $sellerRulePayload = $sellers->firstWhere('seller_user_id', $sellerId) ?? [];

                    $sellerRule->conditions = is_array($sellerRulePayload['conditions'] ?? null)
                        ? $sellerRulePayload['conditions']
                        : [];
                    $sellerRule->use_billing_profile = array_key_exists('use_billing_profile', $sellerRulePayload)
                        ? (bool) $sellerRulePayload['use_billing_profile']
                        : true;
                    $sellerRule->billing_profile_id = ! empty($sellerRulePayload['billing_profile_id'])
                        ? (string) $sellerRulePayload['billing_profile_id']
                        : null;
                    $sellerRule->can_manage = (bool) ($sellerRulePayload['can_manage'] ?? false);

                    $incomingSellerDefaults = $sellerRulePayload['seller_defaults'] ?? null;

                    if (! $sellerRule->exists) {
                        $sellerRule->seller_defaults = is_array($incomingSellerDefaults) ? $incomingSellerDefaults : null;
                    } elseif (is_array($incomingSellerDefaults)) {
                        $sellerRule->seller_defaults = $incomingSellerDefaults;
                    }

                    $sellerRule->save();

                    // A seller sees the database's catalogue: link him to it.
                    $dbProduct->users()->syncWithoutDetaching([$sellerId]);
                }

                DbProductSellerUser::query()
                    ->where('db_product_id', (int) $dbProduct->id)
                    ->where('billing_user_id', (int) $billingUserId)
                    ->whereNotIn('seller_user_id', $sellerIds)
                    ->update(['active' => false, 'updated_at' => now()]);
            } else {
                DbProductSellerUser::query()
                    ->where('db_product_id', (int) $dbProduct->id)
                    ->where('billing_user_id', (int) $billingUserId)
                    ->update(['active' => false, 'updated_at' => now()]);
            }
        }

        if (! $canManageBillingUsers) {
            return;
        }

        if (! empty($billingUserIds)) {
            DbProductBillingUser::query()
                ->where('db_product_id', (int) $dbProduct->id)
                ->whereNotIn('billing_user_id', $billingUserIds)
                ->update(['active' => false]);
        } else {
            DbProductBillingUser::query()
                ->where('db_product_id', (int) $dbProduct->id)
                ->update(['active' => false]);
        }
    }

    private function decodeJsonPivotAttributes(mixed $value): array
    {
        if (is_array($value)) {
            return $value;
        }

        if (is_string($value)) {
            $decoded = json_decode($value, true);

            return is_array($decoded) ? $decoded : [];
        }

        return [];
    }

    private function policy(): DbProductsPolicy
    {
        return app(DbProductsPolicy::class);
    }

    private function resolveBillingPermissions(User $user, DbProducts $dbProduct): array
    {
        $canManageAll = $this->policy()->isGlobalManager($user);
        // Owner, billing user or delegated seller: manages the whole billing screen.
        $isDbManager = $user->can('update', $dbProduct);

        $canManageSellersByPermission = $user->checkPermissionTo('db_products.billing.manage_sellers');
        $canDelegateByPermission = $user->checkPermissionTo('db_products.billing.delegate_manage');

        return [
            'can_manage_all' => $canManageAll,
            'is_db_manager' => $isDbManager,
            'can_manage_billing_users' => $isDbManager,
            'can_manage_sellers' => $isDbManager || $canManageSellersByPermission,
            'can_delegate_manage' => $isDbManager || $canDelegateByPermission,
        ];
    }

    private function sanitizeBillingPayload(DbProducts $dbProduct, User $actor, array $billingUsers, array $permissions): array
    {
        if ($permissions['can_manage_billing_users']) {
            return $billingUsers;
        }

        $allowedBillingUserIds = DbProductBillingUser::query()
            ->where('db_product_id', (int) $dbProduct->id)
            ->where('active', true)
            ->where(function ($q) use ($actor) {
                $q->where('billing_user_id', (int) $actor->id)
                    ->orWhereExists(function ($sub) use ($actor) {
                        $sub->selectRaw('1')
                            ->from('db_product_seller_user as bs')
                            ->whereColumn('bs.db_product_id', 'db_product_billing_user.db_product_id')
                            ->whereColumn('bs.billing_user_id', 'db_product_billing_user.billing_user_id')
                            ->where('bs.seller_user_id', (int) $actor->id)
                            ->where('bs.active', true);
                    });
            })
            ->pluck('billing_user_id')
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();

        $allowedSet = array_fill_keys($allowedBillingUserIds, true);

        return collect($billingUsers)
            ->filter(fn ($rule) => is_array($rule) && isset($allowedSet[(int) ($rule['billing_user_id'] ?? 0)]))
            ->map(function ($rule) use ($dbProduct, $permissions, $actor) {
                $billingUserId = (int) $rule['billing_user_id'];

                $existingSellers = DbProductSellerUser::query()
                    ->where('db_product_id', (int) $dbProduct->id)
                    ->where('billing_user_id', $billingUserId)
                    ->where('active', true)
                    ->get()
                    ->keyBy('seller_user_id');

                $filteredSellers = collect($rule['sellers'] ?? [])
                    ->filter(fn ($seller) => is_array($seller) && ! empty($seller['seller_user_id']))
                    ->map(function ($seller) use ($permissions, $actor, $existingSellers) {
                        $sellerId = (int) $seller['seller_user_id'];

                        // Un commercial non manager ne peut modifier que ses propres conditions.
                        // Les autres commerciaux existants sont conservés sans modification.
                        if (! $permissions['can_manage_sellers'] && $sellerId !== (int) $actor->id) {
                            $existing = $existingSellers->get($sellerId);
                            if (! $existing) {
                                return null;
                            }

                            return [
                                'seller_user_id' => $sellerId,
                                'conditions' => $existing->conditions ?? [],
                                'use_billing_profile' => $existing->use_billing_profile ?? true,
                                'billing_profile_id' => $existing->billing_profile_id ?? null,
                                'seller_defaults' => $existing->seller_defaults,
                                'can_manage' => $existing->can_manage ?? false,
                            ];
                        }

                        return [
                            'seller_user_id' => $sellerId,
                            'conditions' => is_array($seller['conditions'] ?? null) ? $seller['conditions'] : [],
                            'use_billing_profile' => array_key_exists('use_billing_profile', $seller)
                                ? (bool) $seller['use_billing_profile']
                                : true,
                            'billing_profile_id' => ! empty($seller['billing_profile_id']) ? (string) $seller['billing_profile_id'] : null,
                            'seller_defaults' => array_key_exists('seller_defaults', $seller) && is_array($seller['seller_defaults'])
                                ? $seller['seller_defaults']
                                : null,
                            'can_manage' => $permissions['can_delegate_manage'] ? (bool) ($seller['can_manage'] ?? false) : false,
                        ];
                    })
                    ->filter()
                    ->values()
                    ->all();

                // Inclure les vendeurs existants qui n'ont pas été envoyés par le client
                // pour éviter la désactivation des vendeurs que l'utilisateur ne peut pas gérer.
                $incomingIds = collect($filteredSellers)->pluck('seller_user_id')->map(fn ($id) => (int) $id)->all();
                foreach ($existingSellers as $sellerId => $existing) {
                    if (! in_array($sellerId, $incomingIds, true)) {
                        $filteredSellers[] = [
                            'seller_user_id' => $sellerId,
                            'conditions' => $existing->conditions ?? [],
                            'use_billing_profile' => $existing->use_billing_profile ?? true,
                            'billing_profile_id' => $existing->billing_profile_id ?? null,
                            'seller_defaults' => $existing->seller_defaults,
                            'can_manage' => $existing->can_manage ?? false,
                        ];
                    }
                }

                return [
                    'billing_user_id' => $billingUserId,
                    'defaults' => is_array($rule['defaults'] ?? null) ? $rule['defaults'] : [],
                    'sellers' => $filteredSellers,
                ];
            })
            ->values()
            ->all();
    }
}
