import { Head, router } from '@inertiajs/react';
import { confirmDelete } from '@/components/confirm-delete';
import { useMemo, useState } from 'react';
import { withAppLayout } from '@/layouts/app-layout';
import { type BreadcrumbItem } from '@/types';
import { useI18n } from '@/lib/i18n';
import { Card } from '@/components/ui/card';
import { SaveButton } from '@/components/save-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StickyBar } from '@/components/ui/sticky-bar';
import PermissionsChecklistCard from '@/components/users/permissions-checklist-card';
import { DeleteIcon } from '@/lib/icons';

type RoleItem = { id: number; name: string; permissions?: Array<{ id: number; name: string }> };
type PermissionItem = { id: number; name: string };

type Props = {
    roles: RoleItem[];
    permissions: PermissionItem[];
    officialPermissionNames: string[];
};

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Users',
        href: '/users',
    },
    {
        title: 'Roles & permissions',
        href: '/admin/users/roles-permissions',
    },
];

function permissionDomain(permissionName: string): string {
    const n = permissionName.toLowerCase();

    if (n.includes('product') || n.includes('category') || n.includes('tag') || n.includes('price') || n.includes('gencod')) {
        return 'Produits';
    }

    if (n.includes('user') || n.includes('client') || n.includes('supplier') || n.includes('commercial') || n.includes('guest') || n.includes('admin')) {
        return 'Utilisateurs';
    }

    if (n.includes('order') || n.includes('invoice')) {
        return 'Commandes';
    }

    return 'Autres';
}

function getInitialRoleId(roles: RoleItem[]): number | null {
    const param = new URLSearchParams(window.location.search).get('role');
    const fromUrl = param ? parseInt(param, 10) : null;
    if (fromUrl && roles.find((r) => r.id === fromUrl)) {
        return fromUrl;
    }
    return roles[0]?.id ?? null;
}

export default withAppLayout<Props>(breadcrumbs, true, ({ roles, permissions, officialPermissionNames }) => {
    const { t } = useI18n();
    const [selectedRoleId, setSelectedRoleId] = useState<number | null>(() => getInitialRoleId(roles));
    const [newRoleName, setNewRoleName] = useState('');
    const [newPermissionName, setNewPermissionName] = useState('');

    const selectedRole = useMemo(
        () => roles.find((r) => r.id === selectedRoleId) ?? null,
        [roles, selectedRoleId],
    );

    const [selectedPermissionIds, setSelectedPermissionIds] = useState<number[]>(
        (selectedRole?.permissions ?? []).map((p) => p.id),
    );

    const permissionsByDomain = useMemo(() => {
        const grouped = new Map<string, PermissionItem[]>();

        permissions.forEach((p) => {
            const domain = permissionDomain(p.name);
            const current = grouped.get(domain) ?? [];
            current.push(p);
            grouped.set(domain, current);
        });

        return Array.from(grouped.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    }, [permissions]);

    const creatablePermissionsByDomain = useMemo(() => {
        const existing = new Set(permissions.map((p) => p.name));
        const grouped = new Map<string, Array<{ value: string; label: string }>>();

        officialPermissionNames
            .filter((name) => !existing.has(name))
            .forEach((name) => {
                const domain = permissionDomain(name);
                const current = grouped.get(domain) ?? [];
                current.push({ value: name, label: name });
                grouped.set(domain, current);
            });

        return Array.from(grouped.entries())
            .map(([domain, items]): [string, Array<{ value: string; label: string }>] => [
                domain,
                items.sort((a, b) => a.label.localeCompare(b.label)),
            ])
            .sort((a, b) => a[0].localeCompare(b[0]));
    }, [officialPermissionNames, permissions]);

    // Référence = permissions du rôle renvoyées par le serveur.
    const idsKey = (ids: number[]) => [...ids].sort((a, b) => a - b).join(',');
    const dirty =
        !!selectedRole &&
        idsKey(selectedPermissionIds) !==
            idsKey((selectedRole.permissions ?? []).map((p) => p.id));

    const syncRolePermissions = () => {
        if (!selectedRoleId) {
            return;
        }

        router.put(`/admin/users/roles-permissions/roles/${selectedRoleId}`, {
            permissions: selectedPermissionIds,
        }, {
            preserveScroll: true,
            preserveState: true,
        });
    };

    const createRole = () => {
        if (!newRoleName.trim()) {
            return;
        }

        router.post('/admin/users/roles-permissions/roles', {
            name: newRoleName.trim(),
        }, {
            preserveScroll: true,
            onSuccess: () => setNewRoleName(''),
        });
    };

    const createPermission = () => {
        const normalized = newPermissionName.trim().toLowerCase();

        if (!normalized) {
            return;
        }

        router.post('/admin/users/roles-permissions/permissions', {
            name: normalized,
        }, {
            preserveScroll: true,
            onSuccess: () => setNewPermissionName(''),
        });
    };

    const deleteRole = async (role: RoleItem) => {
        if (!(await confirmDelete({ name: role.name }))) {
            return;
        }

        router.delete(`/admin/users/roles-permissions/roles/${role.id}`, {
            preserveScroll: true,
        });
    };

    const deletePermission = async (permission: PermissionItem) => {
        if (!(await confirmDelete({ name: permission.name }))) {
            return;
        }

        router.delete(`/admin/users/roles-permissions/permissions/${permission.id}`, {
            preserveScroll: true,
        });
    };

    const onSelectRole = (role: RoleItem) => {
        setSelectedRoleId(role.id);
        setSelectedPermissionIds((role.permissions ?? []).map((p) => p.id));
        window.history.replaceState(null, '', `?role=${role.id}`);
    };

    const onTogglePermission = (permissionId: number, checked: boolean) => {
        if (checked) {
            setSelectedPermissionIds((prev) => Array.from(new Set([...prev, permissionId])));
            return;
        }

        setSelectedPermissionIds((prev) => prev.filter((id) => id !== permissionId));
    };

    return (
        <>
            <Head title={t('Roles & permissions')} />

            <div className='space-y-6'>
                <StickyBar>
                    <div className='ml-auto'>
                        <SaveButton
                            type='button'
                            onClick={syncRolePermissions}
                            disabled={!selectedRoleId}
                            dirty={dirty}
                        >
                            {t('Save')}
                        </SaveButton>
                    </div>
                </StickyBar>

                <Card className='p-6'>
                    <h1 className='text-2xl font-semibold'>{t('Roles & permissions')}</h1>
                    <p className='text-sm text-muted-foreground mt-2'>
                        {t('Manage role and permission catalogs, then attach permissions to each role.')}
                    </p>
                </Card>

                <div className='grid grid-cols-1 xl:grid-cols-3 gap-6'>
                    <Card className='p-6 space-y-4'>
                        <h2 className='text-lg font-medium'>{t('Roles')}</h2>

                        <div className='flex gap-2'>
                            <Input
                                value={newRoleName}
                                onChange={(e) => setNewRoleName(e.target.value)}
                                placeholder={t('Role name')}
                            />
                            <Button type='button' onClick={createRole}>{t('Add')}</Button>
                        </div>

                        <div className='space-y-2 max-h-[420px] overflow-y-auto'>
                            {[...roles].sort((a, b) => (b.permissions?.length ?? 0) - (a.permissions?.length ?? 0)).map((role) => (
                                <div key={role.id} className='flex items-center justify-between gap-2'>
                                    <button
                                        type='button'
                                        className={`text-left rounded-md px-3 py-2 w-full border ${selectedRoleId === role.id ? 'bg-muted border-primary' : 'border-border'}`}
                                        onClick={() => onSelectRole(role)}
                                    >
                                        <span className='font-medium'>{t(role.name)}</span>
                                        <span className='ml-2 text-xs text-muted-foreground'>({role.permissions?.length ?? 0})</span>
                                    </button>

                                    {!['admin', 'dev'].includes(role.name) && (
                                        <Button
                                            type='button'
                                            variant='destructive-outline'
                                            size='icon'
                                            onClick={() => deleteRole(role)}
                                            aria-label={t('Delete')}
                                        >
                                            <DeleteIcon className='h-4 w-4' />
                                        </Button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </Card>

                    <PermissionsChecklistCard
                        title={`${t('Permissions for role')}: ${selectedRole ? t(selectedRole.name) : '-'}`}
                        permissionsByDomain={permissionsByDomain}
                        selectedPermissionIds={selectedPermissionIds}
                        onTogglePermission={onTogglePermission}
                        translate={t}
                        createPermission={{
                            value: newPermissionName,
                            onChange: setNewPermissionName,
                            onCreate: createPermission,
                            placeholder: t('Select permission'),
                            addLabel: t('Add'),
                            helpText: t('Only official permissions not yet created are proposed.'),
                            optionsByDomain: creatablePermissionsByDomain,
                            disabled: !newPermissionName,
                        }}
                        onDeletePermission={deletePermission}
                    />
                </div>
            </div>
        </>
    );
});
