<?php

namespace App\Policies;

use App\Models\DbProducts;
use App\Models\User;

/**
 * Who may do what on a product database.
 *
 * - Global managers (admin, dev, db_products.manage.all): everything, on every database.
 * - With db_products.manage.own, on a database he works on:
 *   - manager (owner, active billing user, or seller with delegated management):
 *     edit, mapping, import, billing users and sellers;
 *   - owner only: delete, choose the other owners;
 *   - seller: billing screen, limited to his own conditions.
 */
class DbProductsPolicy
{
    public const MANAGE_ALL = 'db_products.manage.all';

    public const MANAGE_OWN = 'db_products.manage.own';

    public const CREATE = 'db_products.create';

    public function viewAny(User $user): bool
    {
        return $this->isGlobalManager($user) || $this->hasPermission($user, self::MANAGE_OWN);
    }

    public function create(User $user): bool
    {
        return $this->isGlobalManager($user) || $this->hasPermission($user, self::CREATE);
    }

    /**
     * Opening the billing screen.
     */
    public function view(User $user, DbProducts $dbProduct): bool
    {
        return $this->isGlobalManager($user)
            || ($this->hasPermission($user, self::MANAGE_OWN)
                && ($dbProduct->isManagedBy($user) || $dbProduct->isSoldBy($user)));
    }

    /**
     * Edit, mapping, import configuration, product import, billing users and sellers.
     */
    public function update(User $user, DbProducts $dbProduct): bool
    {
        return $this->isGlobalManager($user)
            || ($this->hasPermission($user, self::MANAGE_OWN) && $dbProduct->isManagedBy($user));
    }

    public function delete(User $user, DbProducts $dbProduct): bool
    {
        return $this->isGlobalManager($user) || $dbProduct->isOwnedBy($user);
    }

    public function manageOwners(User $user, DbProducts $dbProduct): bool
    {
        return $this->delete($user, $dbProduct);
    }

    public function isGlobalManager(User $user): bool
    {
        // hasAnyRole also answers for the impersonator (outside strict mode).
        return $user->hasAnyRole(['admin', 'dev'])
            || $this->hasPermission($user, self::MANAGE_ALL);
    }

    private function hasPermission(User $user, string $permission): bool
    {
        // checkPermissionTo returns false instead of throwing when the permission does not exist.
        return $user->checkPermissionTo($permission)
            || $user->authorizationActor()->checkPermissionTo($permission);
    }
}
