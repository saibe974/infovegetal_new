import { type BreadcrumbItem, type SharedData, type User } from '@/types';
import { Head, router, usePage, InfiniteScroll } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import SettingsLayout from '@/layouts/settings/layout';
import { useI18n } from '@/lib/i18n';
import AppLayout, { withAppLayout } from '@/layouts/app-layout';
import { Loader2Icon, UserCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Link } from '@inertiajs/react';
import SearchSelect from '@/components/app/search-select';
import { DialogUpload } from '@/components/dialog-upload';
import { canAccessUsers, canCreateUsers, getEffectiveUser, isDev, isAdmin, hasPermission } from '@/lib/roles';
import usersRoutes from '@/routes/users';
import UsersTable from '@/components/users/users-table';
import UsersCardsList from '@/components/users/users-cards-list';
import UsersAccordion from '@/components/users/users-accordion';
import UsersImportTreatment from '@/components/users/import';
import { StickyBar } from '@/components/ui/sticky-bar';
import { ViewModeToggle, type ViewMode } from '@/components/ui/view-mode-toggle';
import SortableTree, {
    invalidateSortableTreeMemoryCache,
    type RenderItemProps,
} from '@/components/sortable-tree';
import { SortableTreeItem } from '@/components/sortable-tree-item';
import { toast } from 'sonner';
import { ButtonsActions } from '@/components/buttons-actions';
import { take as impersonateTake } from '@/actions/App/Http/Controllers/ImpersonationController';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';

type UsersImportTreatmentProps = ComponentProps<typeof UsersImportTreatment>;

const USERS_TREE_CACHE_TTL_MS = 5 * 60 * 1000;
const usersTreeSearchCache = new Map<
    string,
    { payload: Record<string, unknown>; cachedAt: number }
>();

const invalidateUsersTreeSearchCache = (prefix: string) => {
    for (const key of usersTreeSearchCache.keys()) {
        if (key.startsWith(prefix)) usersTreeSearchCache.delete(key);
    }
};

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Users management',
        href: usersRoutes.index().url,
    },
];

interface UsersPageProps {
    collection: {
        data: User[];
        next_page_url?: string | null;
        meta: {
            total: number;
            per_page: number;
            current_page: number;
            last_page: number;
        }
    };
    roles: Array<{ id: number; name: string }>;
    q?: string | null;
    searchPropositions?: string[];
}

const dedupeUsersById = (users: User[]): User[] => {
    const seen = new Set<number>();
    const unique: User[] = [];

    for (const user of users) {
        if (!user || typeof user.id !== 'number' || seen.has(user.id)) {
            continue;
        }
        seen.add(user.id);
        unique.push(user);
    }

    return unique;
};

const sortUserHierarchy = <T extends User & { parent_id: number | null }>(
    items: T[],
    sort: string | null,
    direction: string | null,
): T[] => {
    if (!sort || !['name', 'email', 'roles', 'created_at'].includes(sort)) return items;

    const ids = new Set(items.map((item) => item.id));
    const children = new Map<number | null, T[]>();
    const value = (item: T) => {
        if (sort === 'roles') return (item.roles ?? []).map((role) => role.name).sort().join(' ');
        return String(item[sort] ?? '');
    };
    const multiplier = direction === 'asc' ? 1 : -1;
    const compare = (a: T, b: T) => value(a).localeCompare(value(b), undefined, { numeric: true }) * multiplier;

    for (const item of items) {
        const parentId = item.parent_id !== null && ids.has(item.parent_id) ? item.parent_id : null;
        children.set(parentId, [...(children.get(parentId) ?? []), item]);
    }

    children.forEach((siblings) => siblings.sort(compare));

    const sorted: T[] = [];
    const visited = new Set<number>();
    const append = (parentId: number | null) => {
        for (const item of children.get(parentId) ?? []) {
            if (visited.has(item.id)) continue;
            visited.add(item.id);
            sorted.push(item);
            append(item.id);
        }
    };

    append(null);
    items.forEach((item) => {
        if (!visited.has(item.id)) sorted.push(item);
    });

    return sorted;
};



export default withAppLayout<UsersPageProps>(
    breadcrumbs,
    true,
    ({ collection, roles, q, searchPropositions = [] }: UsersPageProps) => {

        // console.log(collection)
        const { t } = useI18n();
        type TreeUser = User & { depth: number; parent_id: number | null; has_children?: boolean };
        const [pending, setPending] = useState<TreeUser[] | null>(null);
        const [treeSearchItems, setTreeSearchItems] = useState<TreeUser[] | null>(null);
        const [treeSearchExpandedIds, setTreeSearchExpandedIds] = useState<number[]>([]);
        const [treeSearchLoading, setTreeSearchLoading] = useState(false);
        const [saving, setSaving] = useState(false);
        const [allUsers, setAllUsers] = useState<User[]>(() => dedupeUsersById(collection?.data || []));
        const [search, setSearch] = useState(q || '');
        const [fetching, setFetching] = useState(false);
        const [searchPropositionsState, setSearchPropositions] = useState<string[]>(searchPropositions ?? []);
        const [pendingDeleteUserId, setPendingDeleteUserId] = useState<number | null>(null);

        useEffect(() => {
            const nextUsers = dedupeUsersById(collection?.data || []);

            setAllUsers((previousUsers) => {
                if (
                    previousUsers.length === nextUsers.length
                    && previousUsers.every((user, index) => user.id === nextUsers[index]?.id)
                ) {
                    return previousUsers;
                }

                return nextUsers;
            });
        }, [collection?.data]);

        const { auth, query } = usePage<SharedData>().props;
        const effectiveUser = getEffectiveUser(auth);
        const treeMemoryCachePrefix = `users:${effectiveUser?.id ?? 'anonymous'}:`;
        const treeMemoryCacheKey = `${treeMemoryCachePrefix}${(q ?? '').trim()}:${String(query?.sort ?? '')}:${String(query?.dir ?? '')}`;
        const invalidateUserTreeCaches = () => {
            invalidateSortableTreeMemoryCache(treeMemoryCachePrefix);
            invalidateUsersTreeSearchCache(treeMemoryCachePrefix);
        };
        const canManageUsers = canAccessUsers(effectiveUser);
        const canPreview = isDev(effectiveUser) || hasPermission(effectiveUser, 'preview');


        const breadcrumbs: BreadcrumbItem[] = [
            {
                title: t('Users management'),
                href: '/users',
            },
        ];

        if (!canManageUsers) {
            return (
                <AppLayout breadcrumbs={breadcrumbs}>
                    <Head title={t('Users management')} />
                    <SettingsLayout>
                        <Card>
                            <CardHeader>
                                <CardTitle>{t('Access denied')}</CardTitle>
                                <CardDescription>
                                    {t('You do not have permission to access this page')}
                                </CardDescription>
                            </CardHeader>
                        </Card>
                    </SettingsLayout>
                </AppLayout>
            );
        }

        const canEdit = isAdmin(effectiveUser) || isDev(effectiveUser) || hasPermission(effectiveUser, 'edit users') || hasPermission(effectiveUser, 'manage users');
        const canDelete = isAdmin(effectiveUser) || hasPermission(effectiveUser, 'delete users') || hasPermission(effectiveUser, 'manage users');
        const canImportExport = isAdmin(effectiveUser) || hasPermission(effectiveUser, 'import users') || hasPermission(effectiveUser, 'export users') || hasPermission(effectiveUser, 'manage users');
        const canAddUsers = canCreateUsers(effectiveUser);
        const canImpersonateUsers = !auth?.impersonate_from;

        // const timerRef = useRef<ReturnType<typeof setTimeout>(undefined);
        const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

        const [viewMode, setViewMode] = useState<ViewMode>(() => {
            if (typeof window === 'undefined') return 'table';
            const views = JSON.parse(localStorage.getItem('views') || '{}');
            return (views.users || 'table') as ViewMode;
        });

        const treeSearchQuery = (q ?? '').trim();
        const isHierarchyView = viewMode === 'tree' || viewMode === 'accordion';
        const isTreeSearchMode = isHierarchyView && treeSearchQuery.length > 0;

        const handleSearch = (s: string) => {
            setSearch(s);
            if (timerRef.current) {
                clearTimeout(timerRef.current);
            }
            router.cancelAll();
            if (s.length < 2) {
                return;
            }
            setFetching(true);
            timerRef.current = setTimeout(async () => {
                try {
                    const res = await fetch(`/search-propositions?context=users&q=${encodeURIComponent(s)}&limit=10`);
                    const json = await res.json();
                    setSearchPropositions((json.propositions || []) as string[]);
                } finally {
                    setFetching(false);
                }
            }, 300);
        }

        const onSelect = (mysearch: string, options?: { force?: boolean }) => {
            const trimmed = (mysearch ?? '').trim();
            // If explicit clear requested, remove q from URL instead of setting q=""
            if (options?.force && trimmed.length === 0) {
                const url = new URL(window.location.href);
                url.searchParams.delete('q');
                router.visit(url.toString(), { replace: true });
                setSearch('');
                return;
            }

            // Otherwise ignore empty submissions
            if (trimmed.length === 0) {
                return;
            }

            // Validation: navigation complète pour réactualiser la page
            setSearch('');
            router.get(window.location.pathname, { q: trimmed }, {
                preserveState: false,
                replace: true,
                preserveScroll: false,
            });

            // console.log("selected:", trimmed);
        };
        const handleEdit = (userId: number) => {
            router.visit(`/admin/users/${userId}/edit`);
        };

        const handleDelete = (userId: number) => {
            setPendingDeleteUserId(userId);
        };

        const confirmDelete = () => {
            if (pendingDeleteUserId === null) return;

            const userId = pendingDeleteUserId;
            setPendingDeleteUserId(null);
            router.delete(`/admin/users/${userId}`, {
                preserveScroll: true,
                preserveState: false,
                onStart: invalidateUserTreeCaches,
                onSuccess: invalidateUserTreeCaches,
                onError: () => toast.error(t('Error while deleting user')),
            });
        };

        const handleImpersonate = (targetUserId: number) => {
            if (!canImpersonateUsers) {
                return;
            }

            const url = impersonateTake({ id: targetUserId }).url;
            window.location.href = url;
        };

        const hasChanges = useMemo(() => !isTreeSearchMode && pending !== null, [pending, isTreeSearchMode]);
        const canSaveOrder = isHierarchyView && !isTreeSearchMode;
        const emptyTreeItems = useMemo<TreeUser[]>(() => [], []);

        useEffect(() => {
            if (!isTreeSearchMode) {
                setTreeSearchItems((previousItems) => (previousItems === null ? previousItems : null));
                setTreeSearchExpandedIds((previousIds) => (previousIds.length === 0 ? previousIds : []));
                setTreeSearchLoading((previousLoading) => (previousLoading ? false : previousLoading));
                return;
            }

            const controller = new AbortController();
            const cacheKey = `${treeMemoryCachePrefix}search:${treeSearchQuery.toLocaleLowerCase()}`;
            const applyPayload = (payload: Record<string, unknown>) => {
                const currentUrl = new URL(window.location.href);
                const rawItems = Array.isArray(payload.items) ? payload.items : [];
                const nextItems = (rawItems as Array<Record<string, unknown>>).map((item) => ({
                    ...item,
                    parent_id: (item.parent_id as number | null | undefined) ?? null,
                    depth: Number(item.depth ?? 0),
                    has_children: Boolean(item.has_children),
                })) as TreeUser[];

                setTreeSearchItems(sortUserHierarchy(
                    nextItems,
                    currentUrl.searchParams.get('sort'),
                    currentUrl.searchParams.get('dir'),
                ));
                setTreeSearchExpandedIds(
                    (Array.isArray(payload.expanded_ids) ? payload.expanded_ids : [])
                        .map((id: unknown) => Number(id))
                        .filter((id: number) => Number.isFinite(id)),
                );
            };
            const cached = usersTreeSearchCache.get(cacheKey);

            if (cached && Date.now() - cached.cachedAt <= USERS_TREE_CACHE_TTL_MS) {
                applyPayload(cached.payload);
                setTreeSearchLoading(false);
                return;
            }

            if (cached) usersTreeSearchCache.delete(cacheKey);
            setTreeSearchLoading(true);

            fetch(`/admin/users/tree-search?q=${encodeURIComponent(treeSearchQuery)}`, {
                headers: {
                    'Accept': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                signal: controller.signal,
            })
                .then(async (response) => {
                    if (!response.ok) {
                        throw new Error('Failed to load users tree search fragment');
                    }
                    return response.json() as Promise<Record<string, unknown>>;
                })
                .then((payload) => {
                    usersTreeSearchCache.set(cacheKey, {
                        payload,
                        cachedAt: Date.now(),
                    });
                    applyPayload(payload);
                })
                .catch((error) => {
                    if (error?.name === 'AbortError') {
                        return;
                    }
                    console.error(error);
                    toast.error('Error while loading tree search');
                })
                .finally(() => {
                    if (!controller.signal.aborted) {
                        setTreeSearchLoading(false);
                    }
                });

            return () => {
                controller.abort();
            };
        }, [isTreeSearchMode, treeSearchQuery, treeMemoryCachePrefix]);

        const loadTreePage = async (
            parent: TreeUser | null,
            args: { offset: number; limit: number },
        ): Promise<{ items: TreeUser[]; hasMore: boolean; nextOffset: number }> => {
            const params = new URLSearchParams();
            params.set('offset', String(args.offset));
            params.set('limit', String(args.limit));

            if (parent && parent.id) {
                params.set('parent_id', String(parent.id));
            }

            const currentSearch = (search || '').trim();
            if (currentSearch.length >= 2) {
                params.set('q', currentSearch);
            }

            const currentUrl = new URL(window.location.href);
            const currentSort = currentUrl.searchParams.get('sort');
            const currentDirection = currentUrl.searchParams.get('dir');
            if (currentSort) params.set('sort', currentSort);
            if (currentDirection) params.set('dir', currentDirection);

            const response = await fetch(`/admin/users/tree-children?${params.toString()}`, {
                headers: {
                    'Accept': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
            });

            if (!response.ok) {
                throw new Error('Failed to load users tree page');
            }

            const payload = await response.json();
            const parentDepth = parent?.depth ?? -1;
            const items = (payload.items || []).map((item: Record<string, unknown>) => ({
                ...item,
                parent_id: (item.parent_id as number | null | undefined) ?? (parent ? parent.id : null),
                depth:
                    item.depth !== null &&
                        item.depth !== undefined &&
                        Number.isFinite(Number(item.depth))
                        ? Number(item.depth)
                        : parentDepth + 1,
                has_children: Boolean(item.has_children),
            }));

            return {
                items,
                hasMore: Boolean(payload.has_more),
                nextOffset: Number(payload.next_offset ?? (args.offset + items.length)),
            };
        };

        const handleTreeChange = (items: TreeUser[], reason?: 'drag' | 'expand' | 'collapse' | 'lazy-load') => {
            if (isTreeSearchMode) return;
            if (reason === 'expand' || reason === 'collapse') return;
            if (reason === 'lazy-load') return;
            if (reason === 'drag') {
                // Réordonner en parcours DFS pour garantir parent avant enfants
                const reorderedItems = (() => {
                    const result: TreeUser[] = [];
                    const visited = new Set<number>();

                    const dfs = (parentId: number | null) => {
                        for (const item of items) {
                            if (visited.has(item.id)) continue;
                            if ((item.parent_id ?? null) !== parentId) continue;

                            visited.add(item.id);
                            result.push(item);
                            dfs(item.id);
                        }
                    };

                    dfs(null);
                    return result;
                })();

                setPending(reorderedItems);
            }
        };

        const save = async () => {
            if (!pending) return;

            setSaving(true);
            try {
                const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';

                const payload = (() => {
                    const items = pending.map((i) => ({
                        id: i.id,
                        parent_id: i.parent_id ?? null,
                        position: 0,
                    }));

                    const posByParent = new Map<number | null, number>();
                    for (const it of items) {
                        const pid = it.parent_id;
                        const pos = posByParent.get(pid) ?? 0;
                        it.position = pos;
                        posByParent.set(pid, pos + 1);
                    }

                    return { items };
                })();
                console.log("Saving hierarchy payload:", payload);
                const reorderUrl = '/admin/users/reorder';
                const res = await fetch(reorderUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                        'X-CSRF-TOKEN': csrf,
                    },
                    body: JSON.stringify(payload),
                });

                if (!res.ok) throw new Error(await res.text());

                toast.success(t('Hierarchy saved successfully'));
                invalidateUserTreeCaches();
                setPending(null);

                // Refetch users to update the tree with fresh nested set values
                // router.reload({ preserveState: false });
            } catch (e) {
                console.error(e);
                toast.error(t('Error while saving'));
            } finally {
                setSaving(false);
            }
        };

        const cancel = () => {
            invalidateUserTreeCaches();
            setPending(null);
            router.reload();
        };

        // Rendu personnalisé de chaque item
        const renderItem = (props: RenderItemProps<User>) => (
            <SortableTreeItem
                props={props}
                hasChildren={(item) => Boolean((item as User & { has_children?: boolean })?.has_children)}
                nameHref={(item) => '/admin/users/' + item.id}
                canEdit={canEdit && (props.item.id !== 1 || effectiveUser?.id === 1)}
                canDelete={canDelete && props.item.id !== 1}
                onEdit={(item) => handleEdit(item.id)}
                onDelete={(item) => handleDelete(item.id)}
                renderName={(item, name, loading) => {
                    return (
                        <Link href={'/admin/users/' + item.id} className="truncate font-medium flex-1 flex items-center gap-2 hover:underline">
                            {item.logo_url ? (
                                <img
                                    src={item.logo_url as string}
                                    alt={name}
                                    className="size-6 rounded border object-contain shrink-0"
                                />
                            ) : null}
                            <span className="truncate">{name}</span>
                            {(item.roles ?? []).map((role) => (
                                <Badge
                                    key={role.id}
                                    variant={
                                        role.name === 'dev'
                                            ? 'destructive'
                                            : role.name === 'admin'
                                                ? 'default'
                                                : role.name === 'client'
                                                    ? 'secondary'
                                                    : 'outline'
                                    }
                                    className={
                                        role.name === 'commercial'
                                            ? 'border-transparent bg-blue-500 text-white hover:bg-blue-500/90'
                                            : role.name === 'group'
                                                ? 'border-transparent bg-purple-500 text-white hover:bg-purple-500/90'
                                                : role.name === 'supplier'
                                                    ? 'border-transparent bg-amber-500 text-white hover:bg-amber-500/90'
                                                    : undefined
                                    }
                                >
                                    {t(role.name)}
                                </Badge>
                            ))}
                            {loading && <Loader2Icon size={15} className="animate-spin" />}
                        </Link>
                    );
                }}
                extraContent={(item) => (
                    canImpersonateUsers && item.abilities?.impersonate ? (
                        <Button
                            size="icon"
                            variant="secondary"
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleImpersonate(item.id);
                            }}
                            title={t('Impersonate')}
                        >
                            <UserCheck size={16} />
                        </Button>
                    ) : null
                )}
            />
        );

        const uniqueCount = allUsers.length;

        // console.log(usersRoutes.import.process.url())
        return (
            <div>
                <Head title="Users" />
                <StickyBar
                    zIndex={20}
                    borderBottom={false}
                    className='mb-4 users-search-sticky'
                >
                    <ViewModeToggle
                        viewMode={viewMode}
                        onViewModeChange={setViewMode}
                        pageKey="users"
                        modes={[/*'table', 'tree',*/ 'accordion', 'grid']}
                        mobileMenuModes={['accordion', 'grid']}
                    />
                    <div className="w-200 left-0 top-1 mr-2 max-sm:w-auto max-sm:min-w-0 max-sm:flex-1">
                        <SearchSelect
                            value={search}
                            onChange={handleSearch}
                            onSubmit={onSelect}
                            propositions={searchPropositionsState}
                            loading={fetching}
                            count={collection.meta?.total ?? collection.data?.length ?? 0}
                            query={q ?? ''}
                            minQueryLength={2}
                            compactMobile
                        />
                    </div>

                    {(canImportExport || canAddUsers || canSaveOrder) && (
                        <ButtonsActions
                            cancel={hasChanges ? cancel : undefined}
                            save={canSaveOrder ? save : undefined}
                            dirty={hasChanges}
                            saving={saving}
                            import={canImportExport ? (
                                <DialogUpload
                                    title="Upload CSV"
                                    description="Uploadez un fichier CSV"
                                    uploadUrl="/upload"
                                    importProcessUrl={usersRoutes.import.process.url()}
                                    importProcessChunkUrl={usersRoutes.import.process_chunk.url()}
                                    importCancelUrl={usersRoutes.import.cancel.url()}
                                    importProgressUrl={(id) => usersRoutes.import.progress.url({ id })}
                                    onImportQueued={invalidateUserTreeCaches}
                                    postTreatmentComponent={(props) => (
                                        <UsersImportTreatment {...(props as unknown as UsersImportTreatmentProps)} />
                                    )}
                                    successRedirectUrl={usersRoutes.index().url}
                                    buttonLabel=""
                                />
                            ) : undefined}
                            export={canImportExport ? "/admin/users/export" : undefined}
                            add={canAddUsers ? () => {
                                router.visit('/admin/users/create');
                            } : undefined}
                        />

                    )}
                </StickyBar>

                {viewMode === 'table' ? (
                    <InfiniteScroll data="collection" className=''>
                        <UsersTable
                            users={allUsers}
                            roles={roles}
                            auth={auth}
                            canEdit={canEdit}
                            canDelete={canDelete}
                            canPreview={canPreview}
                            canImpersonate={canImpersonateUsers}
                            deleteUser={handleDelete}
                            onImpersonate={handleImpersonate}
                        />
                    </InfiniteScroll>
                ) : viewMode === 'grid' ? (
                    <InfiniteScroll data="collection" className=''>
                        <UsersCardsList
                            users={allUsers}
                            roles={roles}
                            auth={auth}
                            canEdit={canEdit}
                            canDelete={canDelete}
                            canChangeRole={canPreview}
                            canImpersonate={canImpersonateUsers}
                            deleteUser={handleDelete}
                            impersonateUser={handleImpersonate}
                        />
                    </InfiniteScroll>
                ) : viewMode === 'tree' ? (
                    <div className="space-y-2">
                        {isTreeSearchMode && treeSearchLoading && (
                            <div className="text-sm text-muted-foreground px-1">Chargement du fragment...</div>
                        )}
                        <div className="border rounded-md overflow-hidden">
                            <SortableTree
                                key={isTreeSearchMode ? `users-search:${treeSearchQuery}` : treeMemoryCacheKey}
                                items={isTreeSearchMode ? (treeSearchItems ?? emptyTreeItems) : (pending ?? emptyTreeItems)}
                                idKey="id"
                                parentKey="parent_id"
                                depthKey="depth"
                                storageKey="users"
                                memoryCacheKey={isTreeSearchMode ? undefined : treeMemoryCacheKey}
                                expandOnInside={false}
                                forcedExpandedIds={isTreeSearchMode ? treeSearchExpandedIds : undefined}
                                lazy={isTreeSearchMode ? undefined : {
                                    pageSize: 30,
                                    loadPage: loadTreePage,
                                }}
                                onChange={handleTreeChange}
                                renderItem={renderItem}
                            />
                        </div>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {isTreeSearchMode && treeSearchLoading && (
                            <div className="px-1 text-sm text-muted-foreground">Chargement du fragment...</div>
                        )}
                        <UsersAccordion
                            memoryCacheKey={isTreeSearchMode ? undefined : treeMemoryCacheKey}
                            items={isTreeSearchMode ? (treeSearchItems ?? emptyTreeItems) : (pending ?? emptyTreeItems)}
                            forcedExpandedIds={isTreeSearchMode ? treeSearchExpandedIds : undefined}
                            lazy={isTreeSearchMode ? undefined : {
                                pageSize: 30,
                                loadPage: loadTreePage,
                            }}
                            onChange={handleTreeChange}
                            canEdit={canEdit}
                            canDelete={canDelete}
                            canImpersonate={canImpersonateUsers}
                            effectiveUserId={effectiveUser?.id}
                            onEdit={handleEdit}
                            onDelete={handleDelete}
                            onImpersonate={handleImpersonate}
                        />
                    </div>
                )}

                {uniqueCount < collection.meta.total && (viewMode === 'table' || viewMode === 'grid') &&
                    <div className='w-full h-50 flex items-center justify-center mt-4'>
                        <Loader2Icon size={50} className='animate-spin text-brand-main' />
                    </div>
                }

                <ConfirmationDialog
                    open={pendingDeleteUserId !== null}
                    title={t('Are you sure you want to delete this user?')}
                    description={t('Please proceed with caution, this cannot be undone.')}
                    confirmLabel={t('Delete')}
                    confirmationEnabled={true}
                    showConfirmationPreference={false}
                    onConfirmationEnabledChange={() => {}}
                    onCancel={() => setPendingDeleteUserId(null)}
                    onConfirm={confirmDelete}
                />
            </div>

        );

    })
