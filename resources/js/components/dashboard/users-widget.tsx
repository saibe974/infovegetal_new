import { useCallback } from 'react';
import { take as impersonateTake } from '@/actions/App/Http/Controllers/ImpersonationController';
import { RowActions } from '@/components/row-actions';
import { Button } from '@/components/ui/button';
import { RoleBadges } from '@/components/users/role-badges';
import { useI18n } from '@/lib/i18n';
import api from '@/routes/api';
import usersRoutes from '@/routes/users';
import { Link } from '@inertiajs/react';
import { UserCheck } from 'lucide-react';
import { formatRelative } from './recent-logins-widget';
import { useWidgetLimit, useWidgetList, WidgetBody, WidgetMore, WidgetSearchBar, type WidgetListResponse } from './widget-list';
import {
    VIEW_OPTIONS,
    limitField,
    settingBool,
    settingNumber,
    settingString,
    viewField,
    type WidgetSettings,
    type WidgetSettingsSchema,
} from './widget-settings';

type UserItem = {
    id: number;
    name: string;
    email?: string | null;
    logo_url?: string | null;
    created_at?: string | null;
    last_login_at?: string | null;
    roles?: Array<{ id: number; name: string }>;
    abilities?: { update?: boolean; impersonate?: boolean } | null;
};

type UsersResponse = WidgetListResponse<UserItem> & { can_impersonate?: boolean };

export const usersWidgetSettings: WidgetSettingsSchema = {
    fields: [
        viewField([VIEW_OPTIONS.list, VIEW_OPTIONS.table]),
        limitField('Number of users'),
        {
            key: 'sort',
            label: 'Sort',
            type: 'select',
            options: [
                { value: 'login', label: 'Last login' },
                { value: 'recent', label: 'Most recent' },
                { value: 'name', label: 'Name' },
            ],
        },
        { key: 'showSearch', label: 'Show the search field', type: 'boolean' },
        { key: 'showEmail', label: 'Show the email address', type: 'boolean' },
        { key: 'showRoles', label: 'Show the roles', type: 'boolean' },
        { key: 'showLastLogin', label: 'Show the last login', type: 'boolean' },
        { key: 'showCreatedAt', label: 'Show the creation date', type: 'boolean' },
    ],
    defaults: {
        view: 'list',
        limit: 8,
        sort: 'login',
        showSearch: true,
        showEmail: true,
        showRoles: true,
        showLastLogin: true,
        showCreatedAt: false,
    },
};

function Avatar({ user }: { user: UserItem }) {
    return user.logo_url ? (
        <img src={user.logo_url} alt={user.name} className="size-6 shrink-0 rounded border object-contain" />
    ) : (
        <span className="flex size-6 shrink-0 items-center justify-center rounded border bg-muted text-xs font-medium text-muted-foreground">
            {user.name?.charAt(0)?.toUpperCase() ?? '?'}
        </span>
    );
}

export function UsersWidget({ settings = usersWidgetSettings.defaults }: { settings?: WidgetSettings }) {
    const { t, locale } = useI18n();
    const view = settingString(settings, 'view', 'list');
    const { requested, expandable, expand } = useWidgetLimit(settingNumber(settings, 'limit', 8));
    const sort = settingString(settings, 'sort', 'login');
    const showSearch = settingBool(settings, 'showSearch', true);
    const showEmail = settingBool(settings, 'showEmail', true);
    const showRoles = settingBool(settings, 'showRoles', true);
    const showLastLogin = settingBool(settings, 'showLastLogin', true);
    const showCreatedAt = settingBool(settings, 'showCreatedAt', false);

    const url = useCallback(
        (q: string) => api.usersWidget.index.url({ query: q ? { q, limit: requested, sort } : { limit: requested, sort } }),
        [requested, sort],
    );
    const { items, total, rest, data, loading, search, query, setSearch } = useWidgetList<UserItem, UsersResponse>(url, showSearch);
    const canImpersonate = data?.can_impersonate ?? false;

    const lastLogin = (user: UserItem) => (
        <span
            className="shrink-0 text-xs whitespace-nowrap text-muted-foreground"
            title={user.last_login_at ? `${t('Last login')} : ${new Date(user.last_login_at).toLocaleString(locale)}` : t('Last login')}
        >
            {user.last_login_at ? formatRelative(user.last_login_at, locale) : '—'}
        </span>
    );

    const createdAt = (user: UserItem) => (user.created_at ? new Date(user.created_at).toLocaleDateString(locale) : '—');

    const actions = (user: UserItem) => {
        const impersonate = canImpersonate && user.abilities?.impersonate;
        if (!impersonate && !user.abilities?.update) return null;
        return (
            <RowActions edit={user.abilities?.update ? usersRoutes.edit({ user: user.id }).url : undefined} name={user.name}>
                {impersonate ? (
                    <Button
                        type="button"
                        size="icon"
                        variant="secondary"
                        title={t('Impersonate')}
                        aria-label={t('Impersonate')}
                        // Changement de session : rechargement complet, comme sur la page Utilisateurs.
                        onClick={() => (window.location.href = impersonateTake({ id: user.id }).url)}
                    >
                        <UserCheck className="size-4" />
                    </Button>
                ) : null}
            </RowActions>
        );
    };

    const name = (user: UserItem) => (
        <Link href={usersRoutes.show({ user: user.id }).url} className="block truncate text-sm font-medium hover:underline">
            {user.name}
        </Link>
    );

    const renderList = () => (
        <ul className="flex flex-col gap-1">
            {items.map((user) => (
                <li key={user.id} className="group/item">
                    <div className="flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-muted/60">
                        <Avatar user={user} />
                        <div className="min-w-0 flex-1">
                            {name(user)}
                            {showEmail && user.email ? (
                                <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
                            ) : null}
                        </div>
                        {showRoles ? <RoleBadges roles={user.roles} className="hidden shrink-0 sm:flex" /> : null}
                        {showLastLogin ? lastLogin(user) : null}
                        {showCreatedAt ? (
                            <span className="shrink-0 text-xs text-muted-foreground" title={t('Created at')}>
                                {createdAt(user)}
                            </span>
                        ) : null}
                        <div className="hidden shrink-0 group-hover/item:block">{actions(user)}</div>
                    </div>
                </li>
            ))}
        </ul>
    );

    const renderTable = () => (
        <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-card text-muted-foreground">
                <tr>
                    <th className="px-2 py-1.5 font-medium">{t('Name')}</th>
                    {showEmail && <th className="px-2 py-1.5 font-medium">{t('Email')}</th>}
                    {showRoles && <th className="px-2 py-1.5 font-medium">{t('Current roles')}</th>}
                    {showLastLogin && <th className="px-2 py-1.5 font-medium">{t('Last login')}</th>}
                    {showCreatedAt && <th className="px-2 py-1.5 font-medium">{t('Created at')}</th>}
                    <th className="w-0 px-2 py-1.5" />
                </tr>
            </thead>
            <tbody className="divide-y">
                {items.map((user) => (
                    <tr key={user.id} className="group/item hover:bg-muted/40">
                        <td className="max-w-48 px-2 py-1.5">
                            <span className="flex items-center gap-2">
                                <Avatar user={user} />
                                <span className="min-w-0">{name(user)}</span>
                            </span>
                        </td>
                        {showEmail && <td className="max-w-48 truncate px-2 py-1.5">{user.email || '—'}</td>}
                        {showRoles && (
                            <td className="px-2 py-1.5">
                                <RoleBadges roles={user.roles} />
                            </td>
                        )}
                        {showLastLogin && <td className="px-2 py-1.5">{lastLogin(user)}</td>}
                        {showCreatedAt && <td className="px-2 py-1.5 whitespace-nowrap">{createdAt(user)}</td>}
                        <td className="px-2 py-1">
                            <div className="invisible group-hover/item:visible">{actions(user)}</div>
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );

    return (
        <div className="flex h-full min-h-0 flex-col">
            <WidgetSearchBar showSearch={showSearch} search={search} onSearch={setSearch} loading={loading} total={total} />
            <WidgetBody empty={items.length === 0} loading={loading} more={rest > 0}>
                {view === 'table' ? renderTable() : renderList()}
            </WidgetBody>
            <WidgetMore rest={rest} expandable={expandable} onExpand={expand} href={usersRoutes.index.url({ query: query ? { q: query } : {} })} />
        </div>
    );
}
