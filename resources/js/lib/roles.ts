import { User } from '@/types';

type AuthLike = {
    user?: User | null;
    impersonator?: User | null;
    impersonation_strict_mode?: boolean;
} | null | undefined;

export function getEffectiveUser(auth: AuthLike): User | null | undefined {
    if (!auth) return undefined;
    if (typeof auth === 'object' && 'user' in auth) {
        if (auth.impersonation_strict_mode) {
            return auth.user ?? null;
        }
        return auth.impersonator ?? auth.user ?? null;
    }
    return auth as User;
}

/**
 * Vérifie si l'utilisateur a un rôle spécifique
 */
export function hasRole(user: User | null | undefined, role: string): boolean {
    if (!user || !user.roles) return false;
    return user.roles.some(r => r.name === role);
}

/**
 * Vérifie si l'utilisateur a l'un des rôles spécifiés
 */
export function hasAnyRole(user: User | null | undefined, roles: string[]): boolean {
    if (!user || !user.roles) return false;
    return user.roles.some(r => roles.includes(r.name));
}

export function canViewProducerNames(user: User | null | undefined): boolean {
    return hasAnyRole(user, ['dev', 'admin', 'commercial']);
}

/**
 * Vérifie si l'utilisateur a tous les rôles spécifiés
 */
export function hasAllRoles(user: User | null | undefined, roles: string[]): boolean {
    if (!user || !user.roles) return false;
    return roles.every(role => user.roles!.some(r => r.name === role));
}

/**
 * Vérifie si l'utilisateur a une permission spécifique
 */
export function hasPermission(user: User | null | undefined, permission: string): boolean {
    if (!user || !user.permissions) return false;
    return user.permissions.some(p => p.name === permission);
}

/**
 * Vérifie si l'utilisateur a l'une des permissions spécifiées
 */
export function hasAnyPermission(user: User | null | undefined, permissions: string[]): boolean {
    if (!user || !user.permissions) return false;
    return user.permissions.some(p => permissions.includes(p.name));
}

const hierarchicalUserPermissions = [
    'users.view.branch',
    'users.view.all',
    'users.create.branch',
    'users.create.all',
    'users.update.branch',
    'users.update.all',
    'users.delete.branch',
    'users.delete.all',
    'users.assign_roles.branch',
    'users.assign_roles.all',
    'users.assign_permissions.branch',
    'users.assign_permissions.all',
];

export function canAccessUsers(user: User | null | undefined): boolean {
    return isAdmin(user) || isDev(user) || hasAnyPermission(user, hierarchicalUserPermissions);
}

export function canCreateUsers(user: User | null | undefined): boolean {
    return isAdmin(user) || isDev(user) || hasAnyPermission(user, [
        'users.create.branch',
        'users.create.all',
    ]);
}

/**
 * Accès à la gestion des bases produits (la portée exacte, par base, vient du serveur).
 */
export function canManageDbProducts(user: User | null | undefined): boolean {
    return isAdmin(user) || hasAnyPermission(user, ['db_products.manage.all', 'db_products.manage.own']);
}


/**
 * Vérifie si l'utilisateur a un rôle spécifique (Raccourci pour 'dev')
 */
export function isDev(user: User | null | undefined): boolean { return hasRole(user, 'dev'); }
export function isAdmin(user: User | null | undefined): boolean { return hasRole(user, 'admin'); }
export function isClient(user: User | null | undefined): boolean { return hasRole(user, 'client'); }
export function isGuest(user: User | null | undefined): boolean { return hasRole(user, 'guest'); }
