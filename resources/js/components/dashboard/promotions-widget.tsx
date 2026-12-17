import { useCallback } from 'react';
import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import api from '@/routes/api';
import { index as offersIndex } from '@/routes/offers';
import { index as promotionsIndex } from '@/routes/promotions';
import { Link } from '@inertiajs/react';
import { TagIcon } from 'lucide-react';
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

type WidgetResponse = WidgetListResponse<WidgetItem> & { mode: 'manage' | 'offers' };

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
        limitField('Number of promotions'),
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
    const { requested, expandable, expand } = useWidgetLimit(settingNumber(settings, 'limit', 8));
    const showBanner = settingBool(settings, 'showBanner', true);
    const showResponsible = settingBool(settings, 'showResponsible', true);

    const url = useCallback(
        () => api.promotionsWidget.index.url({ query: { limit: requested, ...(status !== 'all' ? { status } : {}) } }),
        [requested, status],
    );
    const { items, total, rest, data, loading } = useWidgetList<WidgetItem, WidgetResponse>(url, false);
    const mode = data?.mode ?? 'offers';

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
            <WidgetSearchBar
                showSearch={false}
                search=""
                onSearch={() => undefined}
                loading={loading}
                total={total}
                label={t('Promotions')}
            />
            <WidgetBody
                empty={items.length === 0}
                loading={loading}
                more={rest > 0}
                emptyText={t('No current or upcoming promotions')}
            >
                {view === 'cards' ? renderCards() : renderList()}
            </WidgetBody>
            <WidgetMore
                rest={rest}
                expandable={expandable}
                onExpand={expand}
                href={mode === 'manage' ? promotionsIndex().url : offersIndex().url}
            />
        </div>
    );
}
