<?php

namespace App\Http\Controllers;

use App\Http\Requests\Users\UserStoreRequest;
use App\Http\Requests\Users\UserUpdateRequest;
use App\Http\Resources\DbProductsResource;
use App\Http\Resources\UserResource;
use App\Models\Cart;
use App\Models\ClientSalesCondition;
use App\Models\DbProducts;
use App\Models\User;
use App\Models\UserMeta;
use App\Models\UserOption;
use App\Services\PriceCalculatorService;
use App\Services\UserImportService;
use App\Services\UserManagementAuthorizationService;
use App\Services\UserMetaSyncService;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Builder as EloquentBuilder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Symfony\Component\HttpFoundation\RedirectResponse as HttpFoundationRedirectResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

use function Illuminate\Log\log;

class UserManagementController extends Controller
{
    /**
     * Show the users management page.
     */
    public function index(Request $request): Response
    {
        $this->authorize('viewAny', User::class);

        $query = User::with(['roles', 'permissions', 'usersMeta' => fn ($q) => $q->where('key', 'logo')]);
        $this->authorization()->scopeManageableUsers($request->user(), $query);

        $search = $request->get('q');
        if ($search) {
            $normalized = trim($search);
            $tokens = preg_split('/\s+/', $normalized, -1, PREG_SPLIT_NO_EMPTY) ?: [];
            $isSingleNumeric = count($tokens) === 1 && ctype_digit($tokens[0]);

            $query->where(function ($q) use ($tokens, $isSingleNumeric) {
                // Si un seul terme numérique, tenter l'ID exact
                if ($isSingleNumeric) {
                    $q->where('id', '=', (int) $tokens[0]);
                }

                // Et toujours proposer une recherche sur le nom qui contient tous les termes
                $q->orWhere(function ($qq) use ($tokens) {
                    foreach ($tokens as $t) {
                        $qq->where('name', 'like', '%'.$t.'%');
                    }
                });
            });
        }

        $sort = $request->get('sort');
        $dir = in_array($request->get('dir'), ['asc', 'desc'], true) ? $request->get('dir') : 'desc';

        if ($sort && in_array($sort, ['name', 'email', 'created_at'], true)) {
            $query->orderBy($sort, $dir);
        } elseif ($sort === 'roles') {
            $query->orderByRaw(
                "(SELECT COUNT(DISTINCT rp.permission_id) FROM model_has_roles mhr JOIN role_has_permissions rp ON rp.role_id = mhr.role_id WHERE mhr.model_type = 'App\\\\Models\\\\User' AND mhr.model_id = users.id) {$dir}"
            );
        }
        $query->orderBy('_lft', 'asc');

        $users = $query->paginate(24);
        $roles = $this->assignableRolesQuery($request)->get(['id', 'name']);

        return Inertia::render('users/index', [
            'q' => $search,
            'collection' => Inertia::scroll(fn () => UserResource::collection($users)),
            'roles' => $roles,
            'searchPropositions' => Inertia::optional(fn () => $this->getSearchPropositions($query, $search)),
        ]);
    }

    /**
     * Lazy-load direct children for a branch of the users tree.
     */
    public function treeChildren(Request $request): JsonResponse
    {
        $this->authorize('viewAny', User::class);

        $validated = $request->validate([
            'parent_id' => ['nullable', 'integer', 'exists:users,id'],
            'offset' => ['nullable', 'integer', 'min:0'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:100'],
            'q' => ['nullable', 'string', 'max:255'],
            'sort' => ['nullable', 'in:name,email,roles,created_at'],
            'dir' => ['nullable', 'in:asc,desc'],
        ]);

        $treeRootParentId = $this->authorization()->treeRootParentId($request->user());

        $parentId = array_key_exists('parent_id', $validated)
            ? ($validated['parent_id'] !== null ? (int) $validated['parent_id'] : null)
            : null;

        if ($parentId === null && $treeRootParentId !== null) {
            $parentId = $treeRootParentId;
        }

        $offset = (int) ($validated['offset'] ?? 0);
        $limit = (int) ($validated['limit'] ?? 30);
        $search = trim((string) ($validated['q'] ?? ''));
        $sort = $validated['sort'] ?? null;
        $dir = $validated['dir'] ?? 'desc';

        $query = User::query()
            ->select([
                'id',
                'name',
                'alias',
                'ref',
                'email',
                'phone',
                'address_road',
                'address_zip',
                'address_town',
                'created_at',
                'active',
                'parent_id',
                '_lft',
                '_rgt',
            ])
            ->with(['roles:id,name', 'usersMeta' => fn ($q) => $q->where('key', 'logo')->select(['id', 'user_id', 'key', 'value'])])
            ->where('parent_id', $parentId);

        if ($sort && in_array($sort, ['name', 'email', 'created_at'], true)) {
            $query->orderBy($sort, $dir);
        } elseif ($sort === 'roles') {
            $query->withCount('roles')->orderBy('roles_count', $dir);
        }

        $query->orderBy('_lft', 'asc');

        $this->authorization()->scopeManageableUsers($request->user(), $query);

        if ($search !== '') {
            $tokens = preg_split('/\s+/', $search, -1, PREG_SPLIT_NO_EMPTY) ?: [];
            $isSingleNumeric = count($tokens) === 1 && ctype_digit($tokens[0]);

            $query->where(function ($q) use ($tokens, $isSingleNumeric) {
                if ($isSingleNumeric) {
                    $q->where('id', '=', (int) $tokens[0]);
                }

                $q->orWhere(function ($qq) use ($tokens) {
                    foreach ($tokens as $token) {
                        $qq->where('name', 'like', '%'.$token.'%');
                    }
                });
            });
        }

        $total = (clone $query)->count();
        $users = $query->offset($offset)->limit($limit)->get();

        $userIds = $users->pluck('id')->map(fn ($id) => (int) $id)->all();
        $parentsWithChildren = [];

        if (! empty($userIds)) {
            $parentsWithChildren = User::query()
                ->whereIn('parent_id', $userIds)
                ->whereNotNull('parent_id')
                ->distinct()
                ->pluck('parent_id')
                ->map(fn ($id) => (int) $id)
                ->all();
        }

        $hasChildrenLookup = array_fill_keys($parentsWithChildren, true);

        $items = $users->map(function (User $user) use ($parentId, $treeRootParentId, $request) {
            $logoMeta = $user->usersMeta->firstWhere('key', 'logo');
            $logoUrl = null;
            if ($logoMeta && $logoMeta->value) {
                $decoded = json_decode($logoMeta->value, true);
                $logoUrl = $decoded['url'] ?? null;
            }

            return [
                'id' => $user->id,
                'name' => $user->name,
                'alias' => $user->alias,
                'ref' => $user->ref,
                'email' => $user->email,
                'phone' => $user->phone,
                'address_road' => $user->address_road,
                'address_zip' => $user->address_zip,
                'address_town' => $user->address_town,
                'created_at' => $user->created_at?->toISOString(),
                'active' => (bool) $user->active,
                'parent_id' => $user->parent_id,
                '_lft' => $user->_lft,
                '_rgt' => $user->_rgt,
                'depth' => $parentId === null || $parentId === $treeRootParentId ? 0 : null,
                'has_children' => false,
                'roles' => $user->roles->map(fn ($role) => ['id' => $role->id, 'name' => $role->name])->values()->all(),
                'logo_url' => $logoUrl,
                'abilities' => [
                    'impersonate' => $request->user()->can('impersonate', $user),
                    'manage_db' => $this->authorization()->canManageClientDatabase($request->user(), $user),
                ],
            ];
        })->map(function (array $item) use ($hasChildrenLookup) {
            $item['has_children'] = isset($hasChildrenLookup[(int) $item['id']]);

            return $item;
        })->values();

        $nextOffset = $offset + $items->count();

        return response()->json([
            'items' => $items,
            'offset' => $offset,
            'next_offset' => $nextOffset,
            'limit' => $limit,
            'total' => $total,
            'has_more' => $nextOffset < $total,
        ]);
    }

    /**
     * Return only matching users and their ancestor chain as a tree fragment.
     */
    public function treeSearch(Request $request): JsonResponse
    {
        $this->authorize('viewAny', User::class);

        $validated = $request->validate([
            'q' => ['required', 'string', 'max:255'],
        ]);

        $search = trim((string) $validated['q']);
        if ($search === '') {
            return response()->json([
                'items' => [],
                'expanded_ids' => [],
                'matched_ids' => [],
            ]);
        }

        $tokens = preg_split('/\s+/', $search, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $isSingleNumeric = count($tokens) === 1 && ctype_digit($tokens[0]);

        $matchedQuery = User::query()->select('id');
        $this->authorization()->scopeManageableUsers($request->user(), $matchedQuery);

        $matchedIds = $matchedQuery
            ->select('id')
            ->where(function ($q) use ($tokens, $isSingleNumeric) {
                if ($isSingleNumeric) {
                    $q->where('id', '=', (int) $tokens[0]);
                }

                $q->orWhere(function ($qq) use ($tokens) {
                    foreach ($tokens as $token) {
                        $qq->where('name', 'like', '%'.$token.'%');
                    }
                });
            })
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->all();

        if (empty($matchedIds)) {
            return response()->json([
                'items' => [],
                'expanded_ids' => [],
                'matched_ids' => [],
            ]);
        }

        $allUsersQuery = User::query()
            ->select([
                'id',
                'name',
                'alias',
                'ref',
                'email',
                'phone',
                'address_road',
                'address_zip',
                'address_town',
                'created_at',
                'active',
                'parent_id',
                '_lft',
                '_rgt',
            ])
            ->with(['roles:id,name', 'usersMeta' => fn ($q) => $q->where('key', 'logo')->select(['id', 'user_id', 'key', 'value'])])
            ->orderBy('_lft', 'asc');

        $this->authorization()->scopeManageableUsers($request->user(), $allUsersQuery);

        $allUsers = $allUsersQuery->get();

        $byId = $allUsers->keyBy('id');
        $keepIds = [];

        foreach ($matchedIds as $matchedId) {
            $cursor = $matchedId;

            while ($cursor !== null && ! isset($keepIds[$cursor])) {
                $keepIds[$cursor] = true;
                $node = $byId->get($cursor);

                if (! $node) {
                    break;
                }

                $cursor = $node->parent_id !== null ? (int) $node->parent_id : null;
            }
        }

        $subset = $allUsers
            ->filter(fn (User $user) => isset($keepIds[(int) $user->id]))
            ->values();

        $subsetChildrenByParent = [];
        foreach ($subset as $node) {
            $pid = $node->parent_id !== null ? (int) $node->parent_id : null;
            if ($pid === null) {
                continue;
            }

            $subsetChildrenByParent[$pid] = true;
        }

        $items = $subset->map(function (User $user) use ($keepIds, $subsetChildrenByParent, $byId, $request) {
            $depth = 0;
            $cursor = $user->parent_id !== null ? (int) $user->parent_id : null;

            while ($cursor !== null && isset($keepIds[$cursor])) {
                $depth++;
                $parent = $byId->get($cursor);
                if (! $parent) {
                    break;
                }
                $cursor = $parent->parent_id !== null ? (int) $parent->parent_id : null;
            }

            $logoMeta = $user->usersMeta->firstWhere('key', 'logo');
            $logoUrl = null;
            if ($logoMeta && $logoMeta->value) {
                $decoded = json_decode($logoMeta->value, true);
                $logoUrl = $decoded['url'] ?? null;
            }

            return [
                'id' => (int) $user->id,
                'name' => $user->name,
                'alias' => $user->alias,
                'ref' => $user->ref,
                'email' => $user->email,
                'phone' => $user->phone,
                'address_road' => $user->address_road,
                'address_zip' => $user->address_zip,
                'address_town' => $user->address_town,
                'created_at' => $user->created_at?->toISOString(),
                'active' => (bool) $user->active,
                'parent_id' => $user->parent_id,
                '_lft' => $user->_lft,
                '_rgt' => $user->_rgt,
                'depth' => $depth,
                'has_children' => isset($subsetChildrenByParent[(int) $user->id]),
                'roles' => $user->roles->map(fn ($role) => ['id' => $role->id, 'name' => $role->name])->values()->all(),
                'logo_url' => $logoUrl,
                'abilities' => [
                    'impersonate' => $request->user()->can('impersonate', $user),
                    'manage_db' => $this->authorization()->canManageClientDatabase($request->user(), $user),
                ],
            ];
        })->values();

        $expandedIds = collect($items)
            ->filter(fn (array $item) => (bool) ($item['has_children'] ?? false))
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->values();

        return response()->json([
            'items' => $items,
            'expanded_ids' => $expandedIds,
            'matched_ids' => array_values(array_unique($matchedIds)),
        ]);
    }

    public function parentOptions(Request $request): JsonResponse
    {
        $this->authorize('viewAny', User::class);

        $validated = $request->validate([
            'target_user_id' => ['nullable', 'integer', 'exists:users,id'],
        ]);

        $query = User::query()
            ->select(['id', 'name', 'email', 'ref', '_lft', '_rgt'])
            ->whereHas('roles', fn ($roles) => $roles->whereIn(
                'name',
                ['admin', 'supplier', 'commercial', 'group'],
            ))
            ->orderBy('_lft');

        $this->authorization()->scopeManageableUsers($request->user(), $query);

        $target = null;
        if (! empty($validated['target_user_id'])) {
            $target = User::findOrFail((int) $validated['target_user_id']);
            $this->authorize('moveAny', User::class);
            $query->where(function ($candidate) use ($target) {
                $candidate
                    ->where('_lft', '<', $target->_lft)
                    ->orWhere('_lft', '>', $target->_rgt);
            });
        }

        $candidates = $query->get();
        if ($target) {
            $candidates = $candidates
                ->filter(fn (User $candidate) => $request->user()->can('move', [$target, $candidate]))
                ->values();
        }

        return response()->json([
            'items' => $candidates->map(fn (User $candidate) => [
                'id' => (int) $candidate->id,
                'name' => (string) $candidate->name,
                'description' => (string) ($candidate->email ?: $candidate->ref ?: ''),
            ])->values(),
        ]);
    }

    /**
     * Display a read-only user overview.
     */
    public function show(Request $request, User $user): Response
    {
        $this->authorize('view', $user);

        $user->load(['roles', 'permissions', 'usersMeta' => fn ($query) => $query
            ->orderBy('sort_order')
            ->orderBy('id')]);

        return Inertia::render('users/show', [
            'user' => UserResource::make($user)->resolve($request),
            'parent' => $user->parent
                ? $user->parent->only(['id', 'name'])
                : null,
            'childrenCount' => $user->children()->count(),
            'userMeta' => $user->usersMeta
                ->whereNotIn('key', UserMeta::SYSTEM_KEYS)
                ->values()
                ->map(fn ($meta) => $meta->only([
                    'id', 'key', 'title', 'value', 'type', 'sort_order',
                ])),
            'metaKeyOptions' => UserOption::query()
                ->where('key', 'users_meta.allowed_key')
                ->where('active', true)
                ->orderBy('sort_order')
                ->get(['value', 'label'])
                ->map(fn (UserOption $row) => [
                    'value' => (string) $row->value,
                    'label' => (string) ($row->label ?: $row->value),
                ])
                ->values()
                ->all(),
            'metaKeyConfig' => $this->metaKeyConfig(),
        ]);
    }

    public function edit(Request $request, User $user): Response
    {
        $this->authorize('update', $user);

        // Charger les rôles avec leurs permissions (role_has_permissions)
        $user->load(['roles.permissions', 'parent']);
        $permissions = $user->roles->flatMap(fn ($role) => $role->permissions)->unique('id')->values();

        return Inertia::render('settings/profile', [
            // Indiquer si la cible supporte la vérification d'email
            'mustVerifyEmail' => $user instanceof MustVerifyEmail,
            'status' => $request->session()->get('status'),
            // Fournir l'utilisateur à éditer (peut être différent de l'utilisateur connecté)
            'editingUser' => $user->setAttribute('permissions', $permissions),
            'isEditingOther' => $request->user()->id !== $user->id,
            'parent' => $user->parent?->only(['id', 'name']),
            // Provide lists for roles and permissions to populate selects
            'allRoles' => $this->assignableRolesQuery($request, $user)->get(['id', 'name']),
            'allPermissions' => $request->user()->can('assignPermissions', $user)
                ? Permission::query()
                    ->whereIn('name', $this->authorization()->assignablePermissionNames($request->user(), $user))
                    ->get(['id', 'name'])
                : collect(),
            'userAbilities' => $this->userAbilities($request, $user),
            'userMeta' => $user->usersMeta()
                ->where('key', '!=', UserMeta::APPEARANCE_PREFERENCES_KEY)
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get(['id', 'user_id', 'key', 'title', 'value', 'type', 'sort_order']),
            'metaKeyOptions' => UserOption::query()
                ->where('key', 'users_meta.allowed_key')
                ->where('active', true)
                ->orderBy('sort_order')
                ->get(['value', 'label'])
                ->map(fn (UserOption $row) => [
                    'value' => (string) $row->value,
                    'label' => (string) ($row->label ?: $row->value),
                ])
                ->values()
                ->all(),
            'metaKeyConfig' => $this->metaKeyConfig(),
        ]);
    }

    private function metaKeyConfig(): array
    {
        $kinds = UserOption::query()
            ->where('key', 'users_meta.input_kind')
            ->where('active', true)
            ->get(['value', 'label', 'type'])
            ->keyBy('value');

        $fields = UserOption::query()
            ->where('key', 'users_meta.input_fields')
            ->where('active', true)
            ->get(['value', 'label'])
            ->keyBy('value');

        $config = [];
        foreach ($kinds as $value => $row) {
            $fieldRow = $fields->get($value);
            $config[$value] = [
                'input' => (string) ($row->label ?: $row->type ?: 'input'),
                'fields' => $fieldRow && $fieldRow->label
                    ? array_values(array_filter(array_map('trim', explode(',', (string) $fieldRow->label))))
                    : [],
            ];
        }

        return $config;
    }

    public function create(Request $request): Response
    {
        $this->authorize('createAny', User::class);

        return Inertia::render('users/form', [
            // Provide lists for roles and permissions to populate selects
            'allRoles' => $this->assignableRolesQuery($request)->get(['id', 'name']),
            'allPermissions' => Permission::all(['id', 'name']),
            'metaKeyOptions' => UserOption::query()
                ->where('key', 'users_meta.allowed_key')
                ->where('active', true)
                ->orderBy('sort_order')
                ->get(['value', 'label'])
                ->map(fn (UserOption $row) => [
                    'value' => (string) $row->value,
                    'label' => (string) ($row->label ?: $row->value),
                ])
                ->values()
                ->all(),
            'metaKeyConfig' => $this->metaKeyConfig(),
        ]);
    }

    public function store(UserStoreRequest $request): HttpFoundationRedirectResponse
    {
        Log::info('Creating new user by '.$request->user()->id);
        $validated = $request->validated();
        $shouldSyncMetas = (bool) ($validated['sync_metas'] ?? false);
        $metas = $validated['metas'] ?? [];
        unset($validated['metas'], $validated['sync_metas']);

        $requestedRoleIds = array_map('intval', $validated['roles'] ?? []);
        $requestedRoles = Role::whereIn('id', $requestedRoleIds)->get(['id', 'name']);
        $requestedRoleNames = $requestedRoles->pluck('name')->all();
        $parent = ! empty($validated['parent_id']) ? User::findOrFail((int) $validated['parent_id']) : $request->user();

        $this->authorize('create', [User::class, $parent, $requestedRoleNames]);

        $scopeAll = $request->user()->hasRole('admin')
            || $request->user()->hasRole('dev')
            || $request->user()->getAllPermissions()->contains('name', 'users.create.all');
        $canCreateClients = $request->user()->getAllPermissions()->contains('name', 'create clients');

        if (
            ! $scopeAll
            && ! $canCreateClients
            && $parent
            && (int) $parent->id === (int) $request->user()->id
        ) {
            abort(403, 'Unauthorized');
        }

        $hasGroupRole = $requestedRoles->contains(fn (Role $role) => $role->name === 'group');

        $email = trim((string) ($validated['email'] ?? ''));
        if ($email === '' && ! $hasGroupRole) {
            throw ValidationException::withMessages([
                'email' => 'Le champ email est obligatoire sauf pour le role group.',
            ]);
        }
        if ($email === '' && $hasGroupRole) {
            // Email technique pour respecter la contrainte NOT NULL + UNIQUE.
            $email = 'group+'.Str::uuid().'@local.invalid';
        }

        $password = (string) ($validated['password'] ?? '');
        if ($password === '' && ! $hasGroupRole) {
            throw ValidationException::withMessages([
                'password' => 'Le mot de passe est obligatoire sauf pour le role group.',
            ]);
        }
        if ($password === '' && $hasGroupRole) {
            // Mot de passe aléatoire: le compte group n'est pas destiné à une connexion email/password.
            $password = Str::random(40);
        }

        // Crée le noeud racine immédiatement pour initialiser _lft/_rgt (nested set)
        $user = new User([
            'name' => $validated['name'],
            'alias' => $validated['alias'] ?? null,
            'ref' => $validated['ref'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'address_road' => $validated['address_road'] ?? null,
            'address_zip' => $validated['address_zip'] ?? null,
            'address_town' => $validated['address_town'] ?? null,
            'active' => array_key_exists('active', $validated) ? (bool) $validated['active'] : true,
            'mailing' => array_key_exists('mailing', $validated) ? (bool) $validated['mailing'] : false,
            'email' => $email,
            'password' => bcrypt($password),
        ]);

        // Positionner le nouvel utilisateur dans l'arbre en utilisant le parent resolu.
        if ($parent) {
            $user->appendToNode($parent)->save();
        } else {
            $user->saveAsRoot();
        }

        // Assign roles
        if ($requestedRoles->isNotEmpty()) {
            $user->syncRoles($requestedRoles->pluck('name')->toArray());
        }

        // Assign permissions
        if (isset($validated['permissions'])) {
            $this->authorize('assignPermissions', $user);

            $selectedPermIds = array_map('intval', $validated['permissions']);
            if (! $this->authorization()->arePermissionIdsDelegable($request->user(), $user, $selectedPermIds)) {
                abort(403, 'Unauthorized');
            }

            $permissionNames = $this->authorization()->explicitPermissionNames($selectedPermIds, $requestedRoleIds);
            $user->syncPermissions($permissionNames);
        }

        if ($shouldSyncMetas) {
            app(UserMetaSyncService::class)->sync($user, $metas);
        }

        // Redirige vers la page d'édition du nouvel utilisateur
        return to_route('users.edit', ['user' => $user->id]);
    }

    /**
     * Update a user's role.
     */
    public function updateRole(Request $request, User $user): RedirectResponse
    {
        $request->validate([
            'role' => ['required', 'string', 'exists:roles,name'],
        ]);

        $this->authorize('assignRoles', [$user, [$request->role]]);

        // Supprimer tous les rôles existants et assigner le nouveau
        $user->syncRoles([$request->role]);

        return back()->with('success', 'User role updated successfully');
    }

    /**
     * Update user's basic info, roles and permissions (admin or self limited).
     */
    public function update(UserUpdateRequest $request, User $user): RedirectResponse
    {
        $me = $request->user();
        Log::info("Updating user $user->id by $me->id");
        $this->authorize('update', $user);

        $validated = $request->validated();
        $shouldSyncMetas = (bool) ($validated['sync_metas'] ?? false);
        $metas = $validated['metas'] ?? [];
        $hasSellingPrice = array_key_exists('selling_price', $validated);
        $sellingPrice = $validated['selling_price'] ?? null;
        unset($validated['metas'], $validated['sync_metas'], $validated['selling_price']);

        // Détecter le rôle group pour rendre l'email optionnel
        $requestedRoleIds = array_map('intval', $validated['roles'] ?? $user->roles()->pluck('id')->toArray());
        $hasGroupRole = \Spatie\Permission\Models\Role::whereIn('id', $requestedRoleIds)
            ->where('name', 'group')
            ->exists();
        if ($hasGroupRole) {
            $validated['email'] = $validated['email'] ?? $user->email;
        }

        $user->name = $validated['name'];
        $user->alias = $validated['alias'] ?? null;
        $user->ref = $validated['ref'] ?? null;
        $user->phone = $validated['phone'] ?? null;
        $user->address_road = $validated['address_road'] ?? null;
        $user->address_zip = $validated['address_zip'] ?? null;
        $user->address_town = $validated['address_town'] ?? null;
        $user->active = array_key_exists('active', $validated) ? (bool) $validated['active'] : $user->active;
        $user->mailing = array_key_exists('mailing', $validated) ? (bool) $validated['mailing'] : $user->mailing;
        $user->email = $validated['email'];
        $user->save();

        if (array_key_exists('parent_id', $validated)) {
            $newParentId = $validated['parent_id'] !== null ? (int) $validated['parent_id'] : null;
            $newParent = $newParentId ? User::findOrFail($newParentId) : null;

            if ($newParentId !== (int) $user->parent_id || ($newParent === null && $user->parent_id !== null)) {
                $this->authorize('move', [$user, $newParent]);

                if ($newParent) {
                    $user->appendToNode($newParent)->save();
                } elseif ($user->parent_id !== null) {
                    $user->saveAsRoot();
                }
            }
        }

        if (isset($validated['roles'])) {
            $requestedRoles = \Spatie\Permission\Models\Role::whereIn('id', $validated['roles'])->get(['id', 'name']);
            $requestedRoleNames = $requestedRoles->pluck('name')->toArray();

            $this->authorize('assignRoles', [$user, $requestedRoleNames]);

            $user->syncRoles($requestedRoleNames);
        }

        if (isset($validated['permissions'])) {
            $this->authorize('assignPermissions', $user);
            $selectedPermIds = array_map('intval', $validated['permissions']);
            if (! $this->authorization()->arePermissionIdsDelegable($me, $user, $selectedPermIds)) {
                abort(403, 'Unauthorized');
            }

            // Determine role ids to compute inherited permissions. If roles were provided in this update
            // use them; otherwise fall back to the user's current roles.
            $roleIds = [];
            if (isset($validated['roles'])) {
                $roleIds = array_map('intval', $validated['roles']);
            } else {
                $roleIds = $user->roles()->pluck('id')->map(fn ($v) => (int) $v)->toArray();
            }

            $permissionNames = $this->authorization()->explicitPermissionNames($selectedPermIds, $roleIds);
            $user->syncPermissions($permissionNames);
        }

        if ($shouldSyncMetas) {
            app(UserMetaSyncService::class)->sync($user, $metas);
        }

        if ($hasSellingPrice) {
            app(UserMetaSyncService::class)->syncSellingPrice($user, $sellingPrice);
        }

        // Redirection vers la page d'édition du profil avec confirmation visuelle
        return to_route('users.edit', ['user' => $user->id])
            ->with('success', 'Utilisateur mis a jour avec succes');

    }

    /**
     * Delete the user's account (fusionne ProfileController::destroy).
     */
    public function destroy(Request $request, User $user): RedirectResponse
    {
        $me = $request->user();
        $this->authorize('delete', $user);

        // Si suppression de son propre compte, demander le mot de passe et déconnecter
        if ($me->id === $user->id) {
            $request->validate([
                'password' => ['required', 'current_password'],
            ]);
            \Illuminate\Support\Facades\Auth::logout();
            $user->delete();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return redirect('/');
        }

        // Suppression par un admin
        $user->delete();

        return to_route('users.index');
    }

    /**
     * Reorder users with nested set structure.
     * Payload: { items: [{ id, parent_id|null, position } ...] }
     */
    public function reorder(Request $request)
    {
        $this->authorize('moveAny', User::class);

        $requestId = (string) \Illuminate\Support\Str::uuid();
        $startedAt = microtime(true);

        Log::info('users.reorder.start', [
            'request_id' => $requestId,
            'user_id' => optional($request->user())->id,
            'item_count' => count($request->input('items', [])),
        ]);

        $validated = $request->validate([
            'items' => ['required', 'array'],
            'items.*.id' => ['required', 'integer', 'exists:users,id'],
            'items.*.parent_id' => ['nullable', 'integer', 'exists:users,id'],
            'items.*.position' => ['required', 'integer', 'min:0'],
        ]);

        $allReferencedIds = collect($validated['items'])
            ->flatMap(fn (array $item) => [(int) $item['id'], $item['parent_id'] !== null ? (int) $item['parent_id'] : null])
            ->filter(fn ($id) => $id !== null)
            ->unique()
            ->values();

        $usersById = User::query()
            ->whereIn('id', $allReferencedIds)
            ->get()
            ->keyBy('id');

        foreach ($validated['items'] as $item) {
            $target = $usersById->get((int) $item['id']);

            if (! $target instanceof User) {
                abort(422, 'Invalid target user.');
            }

            $newParent = null;
            if ($item['parent_id'] !== null) {
                $newParent = $usersById->get((int) $item['parent_id']);

                if (! $newParent instanceof User) {
                    abort(422, 'Invalid parent user.');
                }
            }

            $this->authorize('move', [$target, $newParent]);
        }

        Log::info('users.reorder.validated', [
            'request_id' => $requestId,
            'item_count' => count($validated['items'] ?? []),
        ]);

        try {
            $response = DB::transaction(function () use ($validated, $requestId, $startedAt) {
                $rows = collect($validated['items']);

                // Sécurité anti-cycles simple : parent_id != id
                foreach ($rows as $r) {
                    if (! is_null($r['parent_id']) && (int) $r['parent_id'] === (int) $r['id']) {
                        Log::warning('users.reorder.invalid_parent', [
                            'request_id' => $requestId,
                            'id' => (int) $r['id'],
                        ]);
                        abort(422, 'Invalid parent.');
                    }
                }

                // Anti-cycles basique via parcours parent -> racine
                $rows->each(function ($r) use ($rows, $requestId) {
                    $parentId = $r['parent_id'];
                    $visited = [];
                    while ($parentId !== null) {
                        if (in_array($parentId, $visited, true)) {
                            Log::warning('users.reorder.circular_reference', [
                                'request_id' => $requestId,
                                'id' => (int) $r['id'],
                                'parent_id' => (int) $parentId,
                            ]);
                            abort(422, 'Circular parent reference detected.');
                        }
                        $visited[] = $parentId;
                        $parent = $rows->firstWhere('id', $parentId);
                        $parentId = $parent ? $parent['parent_id'] : null;
                        if (count($visited) > 1000) {
                            break;
                        } // garde-fou
                    }
                });

                if ($this->canUseOptimizedUsersReorder($rows)) {
                    User::rebuildTree($this->buildUsersReorderTree($rows));

                    $durationMs = (int) round((microtime(true) - $startedAt) * 1000);
                    Log::info('users.reorder.done', [
                        'request_id' => $requestId,
                        'mode' => 'optimized',
                        'item_count' => $rows->count(),
                        'duration_ms' => $durationMs,
                    ]);

                    return response()->json([
                        'ok' => true,
                        'mode' => 'optimized',
                    ]);
                }

                Log::warning('users.reorder.fallback', [
                    'request_id' => $requestId,
                    'item_count' => $rows->count(),
                ]);

                $groups = $rows->groupBy(fn ($r) => $r['parent_id'] ?? null);

                // Détacher puis reconstruire l'arbre pour éviter toute corruption
                $allIds = $rows->pluck('id')->toArray();
                $allNodes = User::whereIn('id', $allIds)->get();

                foreach ($allNodes as $node) {
                    $node->parent_id = null;
                    $node->save();
                }

                // Rebuild the tree using nested set helpers (same approach as categories)
                $placeChildren = function ($parentId) use (&$placeChildren, $groups) {
                    $children = ($groups->get($parentId, collect()))->sortBy('position')->values();
                    $prev = null;

                    foreach ($children as $r) {
                        $node = User::findOrFail($r['id']);
                        $node->refresh();

                        if ($parentId === null) {
                            $node->saveAsRoot();
                        } else {
                            $parent = User::findOrFail($parentId);
                            $parent->refresh();
                            $node->appendToNode($parent)->save();
                        }

                        if ($prev) {
                            $prev->refresh();
                            $node->afterNode($prev)->save();
                        }

                        $prev = $node;

                        // recurse
                        $placeChildren($node->id);
                    }
                };

                // Démarrer par les racines
                $placeChildren(null);

                $durationMs = (int) round((microtime(true) - $startedAt) * 1000);
                Log::info('users.reorder.done', [
                    'request_id' => $requestId,
                    'mode' => 'fallback',
                    'item_count' => $rows->count(),
                    'duration_ms' => $durationMs,
                ]);

                return response()->json([
                    'ok' => true,
                    'mode' => 'fallback',
                ]);
            });

            return $response;
        } catch (\Throwable $e) {
            $durationMs = (int) round((microtime(true) - $startedAt) * 1000);
            Log::error('users.reorder.failed', [
                'request_id' => $requestId,
                'duration_ms' => $durationMs,
                'message' => $e->getMessage(),
                'exception' => get_class($e),
            ]);

            throw $e;
        }
    }

    private function canUseOptimizedUsersReorder(\Illuminate\Support\Collection $rows): bool
    {
        $submittedIds = $rows
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();

        if ($submittedIds->isEmpty()) {
            return false;
        }

        $submittedIdSet = array_fill_keys($submittedIds->all(), true);
        $hasRoot = false;

        foreach ($rows as $row) {
            $parentId = $row['parent_id'] ?? null;

            if ($parentId === null) {
                $hasRoot = true;

                continue;
            }

            if (! isset($submittedIdSet[(int) $parentId])) {
                return false;
            }
        }

        return $hasRoot;
    }

    private function buildUsersReorderTree(\Illuminate\Support\Collection $rows, ?int $parentId = null): array
    {
        return $rows
            ->filter(fn (array $row) => ($row['parent_id'] ?? null) === $parentId)
            ->sortBy('position')
            ->values()
            ->map(fn (array $row) => [
                'id' => (int) $row['id'],
                'children' => $this->buildUsersReorderTree($rows, (int) $row['id']),
            ])
            ->all();
    }

    public function editDb(Request $request, User $user): RedirectResponse
    {
        if (! $this->authorization()->canManageClientDatabase($request->user(), $user)) {
            abort(403, 'Unauthorized');
        }

        $actor = $request->user();
        // En impersonation, c'est l'admin qui agit : ce n'est pas une auto-gestion.
        $isImpersonated = method_exists($actor, 'isImpersonated') && $actor->isImpersonated();
        $isSelfManagement = (int) $actor->id === (int) $user->id && ! $isImpersonated;
        $hasCanAccessColumn = Schema::hasColumn('db_product_user', 'can_access');
        $canManageAllDb = $actor
            && (
                $actor->hasRole('admin')
                || $actor->hasRole('dev')
                || $actor->getAllPermissions()->contains('name', 'users.db_products.manage.all')
            );
        $canSelectAnyDbProducts = $actor && $this->authorization()->canSelectAnyDbProducts($actor);
        $allowedDbIds = $this->selectableDbProductIds($request->user(), $user);

        $request->validate([
            'db_ids' => ['nullable', 'array'],
            'db_ids.*' => ['integer', 'exists:db_products,id'],
            'attributes' => ['nullable', 'array'],
            'merge' => ['nullable', 'boolean'],
            'sales_conditions' => ['nullable', 'array'],
            'sales_conditions.*.db_product_id' => ['required', 'integer', 'distinct', 'exists:db_products,id'],
            'sales_conditions.*.billing_user_id' => ['required', 'integer', 'exists:users,id'],
            'sales_conditions.*.seller_user_id' => ['nullable', 'integer', 'exists:users,id'],
            'sales_conditions.*.conditions_override' => ['nullable', 'array'],
        ]);

        $dbIds = array_map('intval', (array) $request->input('db_ids', []));
        $attributes = $request->input('attributes', []);
        $merge = $request->boolean('merge');

        foreach ((array) $request->input('sales_conditions', []) as $index => $condition) {
            $dbId = (int) $condition['db_product_id'];
            $billingId = (int) $condition['billing_user_id'];
            $billingExists = \App\Models\DbProductBillingUser::query()
                ->where('db_product_id', $dbId)
                ->where('billing_user_id', $billingId)
                ->where('active', true)
                ->exists();

            if (! in_array($dbId, $dbIds, true) || ! $billingExists) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    "sales_conditions.$index.billing_user_id" => 'Le facturant doit être associé à la base sélectionnée.',
                ]);
            }

            if (isset($condition['seller_user_id']) && ! \App\Models\DbProductSellerUser::query()
                ->where('db_product_id', $dbId)
                ->where('billing_user_id', $billingId)
                ->where('seller_user_id', (int) $condition['seller_user_id'])
                ->where('active', true)
                ->exists()) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    "sales_conditions.$index.seller_user_id" => 'Le commercial doit être associé à ce facturant dans cette base.',
                ]);
            }
        }

        $allCurrent = $user->dbProducts()
            ->get()
            ->mapWithKeys(function ($dbProduct) {
                $attrs = $this->normalizeSalesConditions(
                    $this->decodeJsonPivotAttributes($dbProduct->pivot?->attributes)
                );

                return [(int) $dbProduct->id => $attrs];
            })
            ->toArray();

        $editableCurrent = $allCurrent;
        if ($isSelfManagement && $hasCanAccessColumn) {
            $editableCurrent = $user->dbProducts()
                ->where('db_product_user.can_access', true)
                ->get()
                ->mapWithKeys(function ($dbProduct) {
                    $attrs = $this->normalizeSalesConditions(
                        $this->decodeJsonPivotAttributes($dbProduct->pivot?->attributes)
                    );

                    return [(int) $dbProduct->id => $attrs];
                })
                ->toArray();
        }

        if (! $canManageAllDb && ! $canSelectAnyDbProducts) {
            $unauthorizedIds = array_diff($dbIds, $allowedDbIds);
            if (! empty($unauthorizedIds)) {
                abort(403, 'Unauthorized');
            }
        }

        // On prépare le tableau pour sync : [db_product_id => ['attributes' => ...], ...]
        $syncData = [];
        $next = [];

        // merge : on conserve tout l'existant. Auto-gestion : on ne conserve que les
        // bases que l'utilisateur ne peut pas modifier ; celles qu'il retire sont détachées.
        $preserved = $merge
            ? $allCurrent
            : ($isSelfManagement ? array_diff_key($allCurrent, $editableCurrent) : []);

        if (! empty($preserved)) {
            $next = $preserved;
            foreach ($preserved as $dbId => $attrs) {
                $syncData[$dbId] = [
                    'attributes' => json_encode($attrs),
                ];
            }
        }

        foreach ($dbIds as $dbId) {
            if (! array_key_exists($dbId, $attributes) && array_key_exists((int) $dbId, $next)) {
                continue;
            }

            // En auto-gestion, une base conservée garde ses attributs existants.
            $attr = $attributes[$dbId] ?? ($isSelfManagement ? ($allCurrent[(int) $dbId] ?? []) : []);
            // Si c'est une string JSON (cas rare), on la décode
            if (is_string($attr)) {
                $decoded = json_decode($attr, true);
                $attr = is_array($decoded) ? $decoded : [];
            }
            if (! is_array($attr)) {
                $attr = [];
            }
            $normalizedAttr = $this->normalizeSalesConditions($attr);
            $next[(int) $dbId] = $normalizedAttr;
            $syncData[$dbId] = [
                'can_access' => true,
                'attributes' => json_encode($normalizedAttr),
            ];
        }

        foreach (array_keys($syncData) as $dbId) {
            if (! isset($syncData[$dbId]['can_sell'])) {
                $syncData[$dbId]['can_sell'] = false;
            }
            if (! isset($syncData[$dbId]['can_invoice'])) {
                $syncData[$dbId]['can_invoice'] = false;
            }
            if (! isset($syncData[$dbId]['can_buy'])) {
                $syncData[$dbId]['can_buy'] = true;
            }
            if (! isset($syncData[$dbId]['can_manage'])) {
                $syncData[$dbId]['can_manage'] = false;
            }
        }

        // Keep legacy consumers in sync, including an explicit absence of a seller.
        foreach ((array) $request->input('sales_conditions', []) as $condition) {
            $dbId = (int) $condition['db_product_id'];
            if (! isset($syncData[$dbId])) {
                continue;
            }
            $attrs = $this->decodeJsonPivotAttributes($syncData[$dbId]['attributes'] ?? null);
            $attrs['fact'] = (int) $condition['billing_user_id'];
            $attrs['com'] = isset($condition['seller_user_id']) ? (int) $condition['seller_user_id'] : null;
            $syncData[$dbId]['attributes'] = json_encode($this->normalizeSalesConditions($attrs));
            $next[$dbId] = $this->normalizeSalesConditions($attrs);
        }

        $user->dbProducts()->sync($syncData);

        $salesChanged = $this->syncClientSalesConditions($user, (array) $request->input('sales_conditions', []));

        $currentIds = array_keys($allCurrent);
        $nextIds = array_keys($next);
        sort($currentIds);
        sort($nextIds);
        $hasChanges = $currentIds !== $nextIds;

        if (! $hasChanges) {
            foreach ($nextIds as $dbId) {
                $currentJson = json_encode($allCurrent[$dbId] ?? []);
                $nextJson = json_encode($next[$dbId] ?? []);
                if ($currentJson !== $nextJson) {
                    $hasChanges = true;
                    break;
                }
            }
        }

        if ($salesChanged) {
            $hasChanges = true;
        }

        if ($hasChanges) {
            $this->recalculateActiveCartTotals($user);
            Cache::put('cart:refresh:'.$user->id, now()->getTimestamp(), now()->addHour());
        }

        return back()->with('success', 'User DB association and sales conditions updated successfully');
    }

    private function recalculateActiveCartTotals(User $user): void
    {
        $cart = Cart::query()
            ->where('user_id', $user->id)
            ->with('products')
            ->first();

        if (! $cart || $cart->products->isEmpty()) {
            return;
        }

        $priceCalculator = app(PriceCalculatorService::class);
        $itemsTotal = 0.0;

        foreach ($cart->products as $product) {
            $quantity = (int) ($product->pivot->quantity ?? 0);
            if ($quantity <= 0) {
                continue;
            }

            $unitPrice = (float) ($product->price ?? 0);
            $dbProductId = (int) ($product->db_products_id ?? 0);

            if ($dbProductId > 0) {
                $calculated = $priceCalculator->calculatePrice($product, $user, $dbProductId);
                $unitPrice = (float) ($calculated[0] ?? $unitPrice);
            }

            $itemsTotal += $unitPrice * $quantity;
        }

        $cart->items_total = round($itemsTotal, 2);
        $cart->save();
    }

    /**
     * Export users as CSV.
     */
    public function export(Request $request)
    {
        $filename = 'users_export_'.date('Ymd_His').'.csv';

        $headers = [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
        ];

        $callback = function () {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, ['id', 'email', 'name', 'roles', 'permissions'], ';');

            User::with(['roles:id,name', 'permissions:id,name'])->chunk(100, function ($users) use ($handle) {
                foreach ($users as $u) {
                    fputcsv($handle, [
                        $u->id,
                        $u->email,
                        $u->name,
                        $u->roles->pluck('name')->implode('|'),
                        $u->permissions->pluck('name')->implode('|'),
                    ], ';');
                }
            });

            fclose($handle);
        };

        return new StreamedResponse($callback, 200, $headers);
    }

    /**
     * Show the DB association form for a user.
     */
    public function db(Request $request, User $user): Response
    {
        if (! $this->authorization()->canManageClientDatabase($request->user(), $user)) {
            abort(403, 'Unauthorized');
        }

        $actor = $request->user();
        $isSelfManagement = (int) $request->user()->id === (int) $user->id;
        $hasCanInvoiceColumn = Schema::hasColumn('db_product_user', 'can_invoice');

        $canManageAllDb = $actor
            && (
                $actor->hasRole('admin')
                || $actor->hasRole('dev')
                || $actor->getAllPermissions()->contains('name', 'users.db_products.manage.all')
            );

        $dbProductsQuery = $canManageAllDb
            ? DbProducts::query()->orderBy('name')
            : $this->selectableDbProducts($actor, $user);

        $dbProducts = $dbProductsQuery
            ->with([
                'billingRules' => fn ($query) => $query
                    ->where('active', true)
                    ->with([
                        'billingUser' => fn ($billingQuery) => $billingQuery
                            ->select('users.id', 'users.name', 'users.email'),
                    ]),
                'sellerRules' => fn ($query) => $query
                    ->with('sellerUser:id,name,email')
                    ->where('active', true)
                    ->select('id', 'db_product_id', 'seller_user_id', 'billing_user_id', 'conditions', 'use_billing_profile', 'billing_profile_id', 'seller_defaults', 'can_manage', 'active'),
            ])
            ->get(['id', 'name', 'description', 'country']);

        $eligibleUsersQuery = User::query()
            ->whereHas('roles', fn ($q) => $q->whereIn('name', ['commercial', 'admin', 'dev']))
            ->orderBy('name');

        $this->authorization()->scopeManageableUsers($request->user(), $eligibleUsersQuery);
        $eligibleUsers = $eligibleUsersQuery
            ->get(['id', 'name', 'email'])
            ->map(fn (User $eligibleUser) => [
                'id' => (int) $eligibleUser->id,
                'name' => (string) $eligibleUser->name,
                'email' => (string) $eligibleUser->email,
            ])
            ->values()
            ->all();

        $billableUsersQuery = User::query()
            ->whereHas('roles', fn ($q) => $q->whereIn('name', ['commercial', 'admin', 'dev']))
            ->orderBy('name');

        if ($hasCanInvoiceColumn) {
            $billableUsersQuery->whereHas('dbProducts', fn ($q) => $q->where('db_product_user.can_invoice', true));
        }

        $billableEligibleUsers = $billableUsersQuery
            ->with(['dbProducts' => function ($query) use ($hasCanInvoiceColumn) {
                $query->select('db_products.id');
                if ($hasCanInvoiceColumn) {
                    $query->where('db_product_user.can_invoice', true);
                }
            }])
            ->get(['id', 'name', 'email'])
            ->map(function (User $billableUser) {
                return [
                    'id' => (int) $billableUser->id,
                    'name' => (string) $billableUser->name,
                    'email' => (string) $billableUser->email,
                    'can_invoice_db_ids' => $billableUser->dbProducts->pluck('id')->map(fn ($id) => (int) $id)->values()->all(),
                    'can_sell_db_ids' => $billableUser->dbProducts->pluck('id')->map(fn ($id) => (int) $id)->values()->all(),
                ];
            })
            ->values()
            ->all();
        $carriers = \App\Models\Carrier::query()
            ->with(['zones:id,carrier_id,name', 'dbProducts:id,name'])
            ->orderBy('name')
            ->get(['id', 'name']);

        // On charge les pivots pour récupérer les attributs
        $userWithPivots = $user->load(['dbProducts' => function ($q) {
            $q->select('db_products.id');
        }]);
        $selected = $userWithPivots->dbProducts->pluck('id')->toArray();

        // On prépare les attributs par db_product_id
        $dbUserAttributes = [];
        foreach ($userWithPivots->dbProducts as $dbProduct) {
            $dbUserAttributes[$dbProduct->id] = $this->decodeJsonPivotAttributes($dbProduct->pivot?->attributes);
        }

        $salesConditions = $user->clientSalesConditions()
            ->where('active', true)
            ->get(['db_product_id', 'billing_user_id', 'seller_user_id', 'conditions_override'])
            ->map(fn (ClientSalesCondition $condition) => [
                'db_product_id' => (int) $condition->db_product_id,
                'billing_user_id' => (int) $condition->billing_user_id,
                'seller_user_id' => $condition->seller_user_id !== null ? (int) $condition->seller_user_id : null,
                'conditions_override' => $condition->conditions_override ?? [],
            ])
            ->values()
            ->all();

        return Inertia::render('users/db', [
            'user' => $user->load(['roles', 'permissions']),
            'editingUser' => $user,
            'userAbilities' => $this->userAbilities($request, $user),
            'dbProducts' => DbProductsResource::collection($dbProducts)->resolve(),
            'eligibleUsers' => $eligibleUsers,
            'billableEligibleUsers' => $billableEligibleUsers,
            'carriers' => $carriers,
            'selectedDbId' => $selected,
            'dbUserAttributes' => $dbUserAttributes,
            'salesConditions' => $salesConditions,
        ]);
    }

    /**
     * Import users process - handle initial upload.
     */
    public function process(Request $request, UserImportService $importService)
    {
        // Vérifier que l'utilisateur est admin
        if (! $request->user()->hasRole('admin')) {
            abort(403, 'Unauthorized');
        }

        $data = $request->validate([
            'id' => 'required|string',
            'strategy' => ['nullable', 'in:basique,old_DB'],
        ]);
        $id = $data['id'];
        $strategy = $data['strategy'] ?? null;

        $state = Cache::get("import:$id", []);
        Log::info('ok '.json_encode($state));
        if (! $state || empty($state['path'])) {
            return response()->json(['message' => 'Import inconnu'], 404);
        }

        // Log::info("ok " . $state['path']);
        $path = $state['path'];
        $disk = $state['disk'] ?? 'local';
        $fullPath = Storage::disk($disk)->path($path);

        if (! is_string($fullPath) || ! is_file($fullPath)) {
            return response()->json(['message' => "Impossible d'accéder au fichier importé"], 400);
        }

        $relativePath = $path;

        $this->updateImportState($id, [
            'status' => 'processing',
            'processed' => 0,
            'total' => 0,
            'errors' => 0,
            'progress' => 0,
            'current' => null,
            'report' => null,
            'path' => $relativePath,
            'disk' => $disk,
            'next_offset' => 0,
            'has_more' => true,
            'strategy' => $strategy,
        ]);

        // Log::info("User import started synchronously for ID: $id");

        // Découper uniquement (le service ne traite plus le premier chunk synchronement)
        $importService->run($id, $fullPath, $relativePath);

        // Vérifier la présence du premier chunk et ajuster l'état initial
        $tmpDir = Storage::path('imports/tmp/'.$id);
        $firstChunk = $tmpDir.DIRECTORY_SEPARATOR.'data_0.csv';
        $hasFirst = is_file($firstChunk);
        $this->updateImportState($id, [
            'next_offset' => 0,
            'has_more' => $hasFirst,
        ]);

        // on renvoie l'état courant du cache
        $final = Cache::get("import:$id") ?? [
            'status' => 'processing',
            'processed' => 0,
            'total' => 0,
            'errors' => 0,
            'progress' => 0,
        ];

        return response()->json($final);
    }

    /**
     * Import users process chunk - continue processing.
     */
    public function processChunk(Request $request, UserImportService $importService)
    {
        // Vérifier que l'utilisateur est admin
        if (! $request->user()->hasRole('admin')) {
            abort(403, 'Unauthorized');
        }

        $data = $request->validate([
            'id' => 'required|string',
        ]);

        $id = $data['id'];

        $state = Cache::get("import:$id");
        if (! $state || empty($state['path'])) {
            return response()->json(['message' => 'Import inconnu'], 404);
        }

        $path = $state['path'];
        $disk = $state['disk'] ?? 'local';
        $fullPath = Storage::disk($disk)->path($path);

        if (! is_string($fullPath) || ! is_file($fullPath)) {
            return response()->json(['message' => "Impossible d'accéder au fichier importé"], 400);
        }

        $relativePath = $path;
        $chunkIndex = isset($state['next_offset']) ? (int) $state['next_offset'] : 0;

        Log::info("User import chunk requested for ID: $id at chunk index $chunkIndex");

        $importService->runChunk($id, $relativePath, $chunkIndex);

        $final = Cache::get("import:$id") ?? [
            'status' => 'done',
            'processed' => 0,
            'total' => 0,
            'errors' => 0,
            'progress' => 100,
        ];

        return response()->json($final);
    }

    /**
     * Get import progress.
     */
    public function progress(string $id)
    {
        $progress = Cache::get("import:$id");

        if (! $progress) {
            return response()->json(['status' => 'waiting', 'progress' => 0]);
        }

        return response()->json([
            'status' => $progress['status'] ?? 'processing',
            'processed' => $progress['processed'] ?? 0,
            'total' => $progress['total'] ?? 0,
            'errors' => $progress['errors'] ?? 0,
            'current' => $progress['current'] ?? null,
            'progress' => $progress['progress'] ?? null,
            'report' => $progress['report'] ?? null,
            'next_offset' => $progress['next_offset'] ?? null,
            'has_more' => $progress['has_more'] ?? false,
        ]);
    }

    /**
     * Cancel import.
     */
    public function cancel(Request $request)
    {
        // Vérifier que l'utilisateur est admin
        if (! $request->user()->hasRole('admin')) {
            abort(403, 'Unauthorized');
        }

        $data = $request->validate([
            'id' => ['required', 'string'],
        ]);
        $id = $data['id'];
        Cache::put("import:$id:cancel", true, now()->addHour());
        $state = Cache::get("import:$id", []);
        Cache::put("import:$id", array_merge($state, ['status' => 'cancelling']), now()->addHour());

        return response()->json(['status' => 'cancelling']);
    }

    /**
     * Download import report.
     */
    public function report(string $id)
    {
        $reportPath = 'imports/reports/'.$id.'.csv';
        if (! Storage::exists($reportPath)) {
            return response()->json(['message' => 'Rapport introuvable'], 404);
        }

        $full = Storage::path($reportPath);
        $filename = 'users_import_report_'.$id.'.csv';
        $headers = [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
        ];

        $callback = function () use ($full) {
            $h = fopen($full, 'r');
            while (! feof($h)) {
                echo fread($h, 8192);
            }
            fclose($h);
        };

        return new StreamedResponse($callback, 200, $headers);
    }

    /**
     * Update import state in cache (helper).
     */
    private function updateImportState(string $id, array $state): void
    {
        $current = Cache::get("import:$id", []);
        $merged = array_merge($current, $state);
        Cache::put("import:$id", $merged, now()->addHour());
    }

    private function selectableDbProducts(User $actor, User $target)
    {
        if ($this->authorization()->canSelectAnyDbProducts($actor)) {
            return DbProducts::query()
                ->select('db_products.id', 'db_products.name', 'db_products.description')
                ->orderBy('db_products.name');
        }

        $sourceUser = $target->parent_id ? User::find((int) $target->parent_id) : $target;

        if (! $sourceUser) {
            return DbProducts::query()->whereRaw('1 = 0');
        }

        return $sourceUser->dbProducts()
            ->select('db_products.id', 'db_products.name', 'db_products.description')
            ->orderBy('db_products.name');
    }

    /**
     * @return array<int, int>
     */
    private function selectableDbProductIds(User $actor, User $target): array
    {
        if ($this->authorization()->canSelectAnyDbProducts($actor)) {
            return DbProducts::query()
                ->pluck('db_products.id')
                ->map(fn ($id) => (int) $id)
                ->values()
                ->all();
        }

        $sourceUser = $target->parent_id ? User::find((int) $target->parent_id) : $target;

        if (! $sourceUser) {
            return [];
        }

        return $sourceUser->dbProducts()
            ->pluck('db_products.id')
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();
    }

    private function authorization(): UserManagementAuthorizationService
    {
        return app(UserManagementAuthorizationService::class);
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

    private function syncClientSalesConditions(User $user, array $salesConditions): bool
    {
        $rows = collect($salesConditions)
            ->filter(fn ($row) => is_array($row) && ! empty($row['db_product_id']) && ! empty($row['billing_user_id']))
            ->map(function (array $row) {
                return [
                    'client_user_id' => (int) ($row['client_user_id'] ?? 0),
                    'db_product_id' => (int) $row['db_product_id'],
                    'billing_user_id' => (int) $row['billing_user_id'],
                    'seller_user_id' => isset($row['seller_user_id']) && $row['seller_user_id'] !== null
                        ? (int) $row['seller_user_id']
                        : null,
                    'conditions_override' => $this->normalizeSalesConditions($row['conditions_override'] ?? []),
                ];
            })
            ->values();

        $current = $user->clientSalesConditions()
            ->where('active', true)
            ->get(['db_product_id', 'billing_user_id', 'seller_user_id', 'conditions_override'])
            ->map(fn (ClientSalesCondition $row) => [
                'db_product_id' => (int) $row->db_product_id,
                'billing_user_id' => (int) $row->billing_user_id,
                'seller_user_id' => $row->seller_user_id !== null ? (int) $row->seller_user_id : null,
                'conditions_override' => $this->normalizeSalesConditions($row->conditions_override ?? []),
            ])
            ->sortBy(fn (array $row) => implode(':', [
                $row['db_product_id'],
                $row['billing_user_id'],
                $row['seller_user_id'] ?? 'null',
                json_encode($row['conditions_override']),
            ]))
            ->values()
            ->all();

        $next = $rows
            ->map(fn (array $row) => [
                'db_product_id' => (int) $row['db_product_id'],
                'billing_user_id' => (int) $row['billing_user_id'],
                'seller_user_id' => $row['seller_user_id'] !== null ? (int) $row['seller_user_id'] : null,
                'conditions_override' => $row['conditions_override'],
            ])
            ->sortBy(fn (array $row) => implode(':', [
                $row['db_product_id'],
                $row['billing_user_id'],
                $row['seller_user_id'] ?? 'null',
                json_encode($row['conditions_override']),
            ]))
            ->values()
            ->all();

        $changed = json_encode($current) !== json_encode($next);

        $activeMap = [];
        foreach ($rows as $row) {
            $key = implode(':', [
                $row['db_product_id'],
                $row['billing_user_id'],
                $row['seller_user_id'] ?? 'null',
            ]);
            $activeMap[$key] = $row;

            ClientSalesCondition::query()->updateOrCreate(
                [
                    'client_user_id' => (int) $user->id,
                    'db_product_id' => (int) $row['db_product_id'],
                    'billing_user_id' => (int) $row['billing_user_id'],
                    'seller_user_id' => $row['seller_user_id'],
                ],
                [
                    'conditions_override' => $row['conditions_override'],
                    'active' => true,
                ]
            );
        }

        $user->clientSalesConditions()
            ->where('active', true)
            ->get()
            ->each(function (ClientSalesCondition $condition) use ($activeMap): void {
                $key = implode(':', [
                    (int) $condition->db_product_id,
                    (int) $condition->billing_user_id,
                    $condition->seller_user_id !== null ? (int) $condition->seller_user_id : 'null',
                ]);

                if (! isset($activeMap[$key])) {
                    $condition->update(['active' => false]);
                }
            });

        return $changed;
    }

    private function assignableRolesQuery(Request $request, ?User $target = null)
    {
        $assignableRoleNames = $this->authorization()->assignableRoleNames($request->user(), $target);

        return Role::with('permissions:id,name')
            ->when(
                empty($assignableRoleNames),
                fn ($query) => $query->whereRaw('1 = 0'),
                fn ($query) => $query->whereIn('name', $assignableRoleNames)
            );
    }

    private function userAbilities(Request $request, User $user): array
    {
        return [
            'view' => $request->user()->can('view', $user),
            'update' => $request->user()->can('update', $user),
            'delete' => $request->user()->can('delete', $user),
            'assign_roles' => $request->user()->can('assignRoles', $user),
            'assign_permissions' => $request->user()->can('assignPermissions', $user),
            'move' => $request->user()->can('move', $user),
            'impersonate' => $request->user()->can('impersonate', $user),
            'manage_db' => $this->authorization()->canManageClientDatabase($request->user(), $user),
            'can_access_contracts' => $user->canInvoiceAnyDbProduct(),
        ];
    }

    /**
     * Génère les propositions de recherche triées selon la logique.
     */
    private function getSearchPropositions(EloquentBuilder $query, ?string $search)
    {
        if (empty($search)) {
            return [];
        }

        $lowerSearch = mb_strtolower($search);

        // Récupération des noms distincts - réinitialiser le ORDER BY pour éviter les conflits
        $clonedQuery = clone $query;
        $clonedQuery->getQuery()->orders = null; // Supprime les ORDER BY

        $propositions = $clonedQuery
            ->selectRaw('MIN(id) as id, name, MIN(created_at) as created_at')
            ->groupBy('name')
            ->pluck('name');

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
        $cleaned = $propositions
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

        // Prend les 7 premiers
        return $items;
    }
}
