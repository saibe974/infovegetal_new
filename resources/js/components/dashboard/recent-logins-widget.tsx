import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import api from '@/routes/api';
import { index as usersIndex, show as usersShow } from '@/routes/users';
import { Link } from '@inertiajs/react';
import { LogInIcon } from 'lucide-react';
import { LoadingIcon } from '@/lib/icons';
import {
    VIEW_OPTIONS,
    settingBool,
    settingNumber,
    settingString,
    viewField,
    type WidgetSettings,
    type WidgetSettingsSchema,
} from './widget-settings';

type WidgetItem = {
    id: number;
    login_at: string | null;
    ip_address: string | null;
    user_agent: string | null;
    user: { id: number; name: string; email: string } | null;
};

type WidgetResponse = { items: WidgetItem[]; total: number };

const BROWSER_PATTERNS: Array<[RegExp, string]> = [
    [/Edg(?:e|A|iOS)?\//, 'Edge'],
    [/OPR\/|Opera/, 'Opera'],
    [/SamsungBrowser\//, 'Samsung Internet'],
    [/FxiOS\//, 'Firefox'],
    [/Firefox\//, 'Firefox'],
    [/CriOS\//, 'Chrome'],
    [/Chrome\//, 'Chrome'],
    [/Safari\//, 'Safari'],
    [/Trident\/|MSIE/, 'Internet Explorer'],
];

function browserLabel(userAgent?: string | null): string | null {
    if (!userAgent) return null;
    for (const [pattern, label] of BROWSER_PATTERNS) {
        if (pattern.test(userAgent)) return label;
    }
    return null;
}

export function formatRelative(dateString: string, locale: string): string {
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return '—';
    const diffMinutes = Math.round((date.getTime() - Date.now()) / 60000);
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    if (Math.abs(diffMinutes) < 60) return rtf.format(diffMinutes, 'minute');
    const diffHours = Math.round(diffMinutes / 60);
    if (Math.abs(diffHours) < 24) return rtf.format(diffHours, 'hour');
    return rtf.format(Math.round(diffHours / 24), 'day');
}

export const recentLoginsWidgetSettings: WidgetSettingsSchema = {
    fields: [
        viewField([VIEW_OPTIONS.list, VIEW_OPTIONS.table]),
        { key: 'limit', label: 'Number of logins', type: 'number', min: 1, max: 50 },
        { key: 'showIp', label: 'Show the IP address', type: 'boolean' },
        { key: 'showBrowser', label: 'Show the browser', type: 'boolean' },
        { key: 'showEmail', label: 'Show the email address', type: 'boolean' },
    ],
    defaults: { view: 'list', limit: 10, showIp: true, showBrowser: true, showEmail: false },
};

export function RecentLoginsWidget({ settings = recentLoginsWidgetSettings.defaults }: { settings?: WidgetSettings }) {
    const { t, locale } = useI18n();
    const view = settingString(settings, 'view', 'list');
    const limit = settingNumber(settings, 'limit', 10);
    const showIp = settingBool(settings, 'showIp', true);
    const showBrowser = settingBool(settings, 'showBrowser', true);
    const showEmail = settingBool(settings, 'showEmail', false);
    const [items, setItems] = useState<WidgetItem[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchItems = useCallback(async () => {
        setLoading(true);
        try {
            const response = await fetch(api.recentLoginsWidget.index.url({ query: { limit } }), {
                credentials: 'same-origin',
                headers: { Accept: 'application/json' },
            });
            if (!response.ok) throw new Error('Request failed');
            const data = (await response.json()) as WidgetResponse;
            setItems(data.items ?? []);
        } catch {
            setItems([]);
        } finally {
            setLoading(false);
        }
    }, [limit]);

    useEffect(() => {
        void fetchItems();
    }, [fetchItems]);

    const when = (item: WidgetItem) => (
        <span
            className="shrink-0 text-xs text-muted-foreground"
            title={item.login_at ? new Date(item.login_at).toLocaleString(locale) : undefined}
        >
            {item.login_at ? formatRelative(item.login_at, locale) : '—'}
        </span>
    );

    const userName = (item: WidgetItem) =>
        item.user ? (
            <Link href={usersShow({ user: item.user.id }).url} className="block truncate text-sm font-medium hover:underline">
                {item.user.name}
            </Link>
        ) : (
            <span className="block truncate text-sm font-medium">—</span>
        );

    const renderList = () => (
        <ul className="flex flex-col gap-1">
            {items.map((item) => {
                const details = [
                    showEmail ? item.user?.email : null,
                    showIp ? item.ip_address : null,
                    showBrowser ? browserLabel(item.user_agent) : null,
                ].filter(Boolean);
                return (
                    <li key={item.id}>
                        <div className="flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-muted/60">
                            <LogInIcon className="size-4 shrink-0 text-muted-foreground" />
                            <div className="min-w-0 flex-1">
                                {userName(item)}
                                {details.length > 0 && (
                                    <span className="block truncate text-xs text-muted-foreground">{details.join(' · ')}</span>
                                )}
                            </div>
                            {when(item)}
                        </div>
                    </li>
                );
            })}
        </ul>
    );

    const renderTable = () => (
        <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-card text-muted-foreground">
                <tr>
                    <th className="px-2 py-1.5 font-medium">{t('User')}</th>
                    {showEmail && <th className="px-2 py-1.5 font-medium">{t('Email')}</th>}
                    {showIp && <th className="px-2 py-1.5 font-medium">{t('IP address')}</th>}
                    {showBrowser && <th className="px-2 py-1.5 font-medium">{t('Browser')}</th>}
                    <th className="px-2 py-1.5 text-right font-medium">{t('Login')}</th>
                </tr>
            </thead>
            <tbody className="divide-y">
                {items.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/40">
                        <td className="max-w-40 px-2 py-1.5">{userName(item)}</td>
                        {showEmail && <td className="max-w-48 truncate px-2 py-1.5">{item.user?.email ?? '—'}</td>}
                        {showIp && <td className="px-2 py-1.5 whitespace-nowrap">{item.ip_address ?? '—'}</td>}
                        {showBrowser && <td className="px-2 py-1.5 whitespace-nowrap">{browserLabel(item.user_agent) ?? '—'}</td>}
                        <td className="px-2 py-1.5 text-right">{when(item)}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );

    return (
        <div className="flex h-full min-h-0 flex-col">
            {loading && (
                <div className="flex items-center justify-end px-3 py-2">
                    <LoadingIcon className="size-4 animate-spin text-muted-foreground" />
                </div>
            )}
            <div className="min-h-0 flex-1 overflow-auto px-3 pb-2">
                {!loading && items.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">{t('No logins recorded yet')}</p>
                ) : view === 'table' ? (
                    renderTable()
                ) : (
                    renderList()
                )}
            </div>
            <div className="border-t px-3 py-1.5">
                <Button asChild variant="ghost" size="sm" className="w-full text-xs text-muted-foreground">
                    <Link href={usersIndex().url}>{t('View all')}</Link>
                </Button>
            </div>
        </div>
    );
}
