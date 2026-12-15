<?php

namespace App\Http\Controllers;

use App\Support\PermissionCatalog;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class RolePermissionManagementController extends Controller
{
    /**
     * Display the roles/permissions management screen.
     */
    public function index(Request $request): Response
    {
        $this->ensureAdmin($request);

        $roles = Role::query()
            ->with('permissions:id,name')
            ->orderBy('name')
            ->get(['id', 'name']);

        $permissions = Permission::query()
            ->orderBy('name')
            ->get(['id', 'name']);

        return Inertia::render('users/roles-permissions', [
            'roles' => $roles,
            'permissions' => $permissions,
            'officialPermissionNames' => PermissionCatalog::names(),
        ]);
    }

    /**
     * Create a new role.
     */
    public function storeRole(Request $request): RedirectResponse
    {
        $this->ensureAdmin($request);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255', Rule::unique('roles', 'name')],
        ]);

        Role::query()->create([
            'name' => trim($validated['name']),
            'guard_name' => 'web',
        ]);

        return to_route('users.roles_permissions.index')->with('success', 'Role created successfully');
    }

    /**
     * Create a new permission.
     */
    public function storePermission(Request $request): RedirectResponse
    {
        $this->ensureAdmin($request);

        $normalizedName = strtolower(trim((string) $request->input('name', '')));
        $request->merge(['name' => $normalizedName]);

        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'max:255',
                'regex:/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/',
                Rule::unique('permissions', 'name'),
                function (string $attribute, mixed $value, \Closure $fail): void {
                    $slug = (string) $value;
                    if (! in_array($slug, PermissionCatalog::names(), true)) {
                        $fail('Permission non autorisee. Utilisez un slug du catalogue officiel.');
                    }
                },
            ],
        ]);

        Permission::query()->create([
            'name' => trim($validated['name']),
            'guard_name' => 'web',
        ]);

        return to_route('users.roles_permissions.index')->with('success', 'Permission created successfully');
    }

    /**
     * Sync all permissions attached to a role.
     */
    public function updateRolePermissions(Request $request, Role $role): RedirectResponse
    {
        $this->ensureAdmin($request);

        $validated = $request->validate([
            'permissions' => ['nullable', 'array'],
            'permissions.*' => ['integer', 'exists:permissions,id'],
        ]);

        $permissionIds = array_map('intval', $validated['permissions'] ?? []);

        $permissions = Permission::query()
            ->whereIn('id', $permissionIds)
            ->get();

        // Keep Spatie registrar cache in sync with DB before resolving permissions.
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $role->syncPermissions($permissions);

        return redirect()
            ->route('users.roles_permissions.index', ['role' => $role->id])
            ->with('success', 'Role permissions updated successfully');
    }

    /**
     * Redirect legacy GET URL to index with selected role query.
     */
    public function redirectRoleToIndex(Request $request, Role $role): RedirectResponse
    {
        $this->ensureAdmin($request);

        return redirect()->route('users.roles_permissions.index', ['role' => $role->id]);
    }

    /**
     * Delete a role except protected ones.
     */
    public function destroyRole(Request $request, Role $role): RedirectResponse
    {
        $this->ensureAdmin($request);

        if (in_array($role->name, ['admin', 'dev'], true)) {
            abort(403, 'Protected role');
        }

        $role->delete();

        return to_route('users.roles_permissions.index')->with('success', 'Role deleted successfully');
    }

    /**
     * Delete a permission.
     */
    public function destroyPermission(Request $request, Permission $permission): RedirectResponse
    {
        $this->ensureAdmin($request);

        $permission->delete();

        return to_route('users.roles_permissions.index')->with('success', 'Permission deleted successfully');
    }

    private function ensureAdmin(Request $request): void
    {
        if (! $request->user() || ! $request->user()->hasRole('admin')) {
            abort(403, 'Unauthorized');
        }
    }
}
