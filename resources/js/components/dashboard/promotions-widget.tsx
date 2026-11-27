import { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import api from '@/routes/api';
import { index as offersIndex } from '@/routes/offers';
import { index as promotionsIndex } from '@/routes/promotions';
import { Link } from '@inertiajs/react';
import { TagIcon } from 'lucide-react';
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
    title: string;
    status: 'active' | 'scheduled';
    starts_at: string | null;
    ends_at: string | null;
    banner_url: string | null;
    responsible: string | null;
    url: string | null;
};

type WidgetResponse = {
    mode: 'manage' | 'offers';
    items: WidgetItem[];
    total: number;
};

export const promotionsWidgetSettings: WidgetSettingsSchema = {
    fields: [
        viewField([VIEW_OPTIONS.list, VIEW_OPTIONS.cards]),
        {
            key: 'status',
            label: 'Promotions shown',
            type: 'select',
            options: [
                { value: 'all', label: 'Ongoing and upcoming' },
                { value: 'active', label: 'Ongoing only' },
                { value: 'scheduled', label: 'Upcoming only' },
            ],
        },
        { key: 'limit', label: 'Number of promotions', type: 'number', min: 1, max: 30 },
        { key: 'showBanner', label: 'Show the banner image', type: 'boolean' },
        { key: 'showResponsible', label: 'Show the person in charge', type: 'boolean' },
    ],
    defaults: { view: 'list', status: 'all', limit: 8, showBanner: true, showResponsible: true },
};

function formatDate(value: string, locale: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
}

export function PromotionsWidget({ settings = promotionsWidgetSettings.defaults }: { settings?: WidgetSettings }) {
    const { t, locale } = useI18n();
    const view = settingString(settings, 'view', 'list');
    const status = settingString(settings, 'status', 'all');
    const limit = settingNumber(settings, 'limit', 8);
    const showBanner = settingBool(settings, 'showBanner', true);
    const showResponsible = settingBool(settings, 'showResponsible', true);

    const [items, setItems] = useState<WidgetItem[]>([]);
    const [mode, setMode] = useState<WidgetResponse['mode']>('offers');
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);

    const fetchItems = useCallback(async () => {
        setLoading(true);
        try {
            const query: Record<string, string | number> = { limit };
            if (status !== 'all') query.status = status;
            const response = await fetch(api.promotionsWidget.index.url({ query }), {
                credentials: 'same-origin',
                headers: { Accept: 'application/json' },
            });
            if (!response.ok) throw new Error('Request failed');
            const data = (await response.json()) as WidgetResponse;
            setItems(data.items ?? []);
            setMode(data.mode ?? 'offers');
            setTotal(data.total ?? 0);
        } catch {
            setItems([]);
            setTotal(0);
        } finally {
            setLoading(false);
        }
    }, [limit, status]);

    useEffect(() => {
        void fetchItems();
    }, [fetchItems]);

    const periodLabel = (item: WidgetItem): string => {
        if (item.status === 'scheduled' && item.starts_at) {
            return t('Starts on :date').replace(':date', formatDate(item.starts_at, locale));
        }
        if (item.ends_at) {
            return t('Until :date').replace(':date', formatDate(item.ends_at, locale));
        }
        return t('No end date');
    };

    const statusBadge = (item: WidgetItem) => (
        <Badge variant={item.status === 'active' ? 'default' : 'outline'} className="shrink-0 text-[10px]">
            {item.status === 'active' ? t('Ongoing') : t('Upcoming')}
        </Badge>
    );

    const subtitle = (item: WidgetItem) =>
        [periodLabel(item), showResponsible ? item.responsible : null].filter(Boolean).join(' · ');

    const withLink = (item: WidgetItem, node: React.ReactNode) =>
        item.url ? (
            <Link href={item.url} className="block h-full">
                {node}
            </Link>
        ) : (
            node
        );

    const renderList = () => (
        <ul className="flex flex-col gap-1">
            {items.map((item) => (
                <li key={item.id}>
                    {withLink(
                        item,
                        <div
                            className={cn(
                                'flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors',
                                item.url && 'hover:bg-muted/60',
                            )}
                        >
                            {showBanner &&
                                (item.banner_url ? (
                                    <img src={item.banner_url} alt="" className="size-8 shrink-0 rounded object-cover" />
                                ) : (
                                    <span className="flex size-8 shrink-0 items-center justify-center rounded bg-muted">
                                        <TagIcon className="size-4 text-muted-foreground" />
                                    </span>
                                ))}
                            <div className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{item.title}</span>
                                <span className="block truncate text-xs text-muted-foreground">{subtitle(item)}</span>
                            </div>
                            {statusBadge(item)}
                        </div>,
                    )}
                </li>
            ))}
        </ul>
    );

    const renderCards = () => (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2 pt-1">
            {items.map((item) => (
                <li key={item.id}>
                    {withLink(
                        item,
                        <div
                            className={cn(
                                'flex h-full flex-col overflow-hidden rounded-lg border bg-background transition-colors',
                                item.url && 'hover:border-primary/40 hover:bg-muted/40',
                            )}
                        >
                            {showBanner && (
                                <div className="relative aspect-[16/7] bg-muted">
                                    {item.banner_url ? (
                                        <img src={item.banner_url} alt="" className="size-full object-cover" />
                                    ) : (
                                        <TagIcon className="absolute top-1/2 left-1/2 size-5 -translate-1/2 text-muted-foreground" />
                                    )}
                                </div>
                            )}
                            <div className="flex flex-1 flex-col gap-1 p-2">
                                <div className="flex items-start justify-between gap-2">
                                    <span className="line-clamp-2 text-sm font-medium">{item.title}</span>
                                    {statusBadge(item)}
                                </div>
                                <span className="mt-auto truncate text-xs text-muted-foreground">{subtitle(item)}</span>
                            </div>
                        </div>,
                    )}
                </li>
            ))}
        </ul>
    );

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="flex items-center justify-between px-3 py-2 text-xs text-muted-foreground">
                <span>{loading ? '' : t(':count promotion(s)').replace(':count', String(total))}</span>
                {loading && <LoadingIcon className="size-4 animate-spin" />}
            </div>
            <div className="min-h-0 flex-1 overflow-auto px-3 pb-2">
                {!loading && items.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                        {t('No current or upcoming promotions')}
                    </p>
                ) : view === 'cards' ? (
                    renderCards()
                ) : (
                    renderList()
                )}
            </div>
            <div className="border-t px-3 py-1.5">
                <Button asChild variant="ghost" size="sm" className="w-full text-xs text-muted-foreground">
                    <Link href={mode === 'manage' ? promotionsIndex().url : offersIndex().url}>{t('View all')}</Link>
                </Button>
            </div>
        </div>
    );
}
