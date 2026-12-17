import { useCallback } from 'react';
import { CountryFlag } from '@/components/ui/country-flag';
import { DbProductActions } from '@/components/products/db-product-actions';
import { useI18n } from '@/lib/i18n';
import dbProducts from '@/routes/db-products';
import api from '@/routes/api';
import { Link } from '@inertiajs/react';
import { CalendarClockIcon, DatabaseIcon } from 'lucide-react';
import { useWidgetLimit, useWidgetList, WidgetBody, WidgetMore, WidgetSearchBar } from './widget-list';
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

type DbProductItem = {
    id: number;
    name: string;
    description?: string | null;
    country?: string | null;
    updated_at?: string | null;
    abilities?: {
        update?: boolean;
        manage?: boolean;
        delete?: boolean;
        billing?: boolean;
    } | null;
};

export const dbProductsWidgetSettings: WidgetSettingsSchema = {
    fields: [
        viewField([VIEW_OPTIONS.list, VIEW_OPTIONS.cards]),
        limitField('Number of databases'),
        { key: 'showSearch', label: 'Show the search field', type: 'boolean' },
        { key: 'showCountry', label: 'Show the country', type: 'boolean' },
        { key: 'showUpdatedAt', label: 'Show the update date', type: 'boolean' },
        {
            key: 'showDescription',
            label: 'Show the description',
            type: 'boolean',
            visibleWhen: (settings) => settings.view === 'cards',
        },
    ],
    defaults: { view: 'list', limit: 8, showSearch: true, showCountry: true, showUpdatedAt: true, showDescription: true },
};

const hasActions = (item: DbProductItem) =>
    !!(item.abilities?.manage || item.abilities?.update || item.abilities?.billing || item.abilities?.delete);

export function DbProductsWidget({ settings = dbProductsWidgetSettings.defaults }: { settings?: WidgetSettings }) {
    const { t } = useI18n();
    const view = settingString(settings, 'view', 'list');
    const { requested, expandable, expand } = useWidgetLimit(settingNumber(settings, 'limit', 8));
    const showSearch = settingBool(settings, 'showSearch', true);
    const showCountry = settingBool(settings, 'showCountry', true);
    const showUpdatedAt = settingBool(settings, 'showUpdatedAt', true);
    const showDescription = settingBool(settings, 'showDescription', true);

    const url = useCallback(
        (q: string) => api.dbProductsWidget.index.url({ query: q ? { q, limit: requested } : { limit: requested } }),
        [requested],
    );
    const { items, total, rest, loading, search, query, setSearch } = useWidgetList<DbProductItem>(url, showSearch);

    const updatedAt = (item: DbProductItem, className: string) => (
        <span className={className} title={t('Updated')}>
            <CalendarClockIcon className="size-3" />
            {item.updated_at ? new Date(item.updated_at).toLocaleDateString() : '-'}
        </span>
    );

    const renderList = () => (
        <ul className="flex flex-col gap-1">
            {items.map((item) => (
                <li key={item.id} className="group/item">
                    <div className="flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-muted/60">
                        <Link href={dbProducts.edit(item.id).url} className="flex min-w-0 flex-1 items-center gap-2">
                            <DatabaseIcon className="size-4 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.name}</span>
                            {showCountry && item.country ? (
                                <CountryFlag countryCode={item.country} title={item.country} className="w-4 shrink-0" />
                            ) : null}
                            {showUpdatedAt
                                ? updatedAt(item, 'hidden shrink-0 items-center gap-1 text-xs text-muted-foreground sm:flex')
                                : null}
                        </Link>
                        {hasActions(item) ? (
                            <div className="hidden shrink-0 group-hover/item:block">
                                <DbProductActions item={item} />
                            </div>
                        ) : null}
                    </div>
                </li>
            ))}
        </ul>
    );

    const renderCards = () => (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-2 pt-1">
            {items.map((item) => (
                <li key={item.id} className="group/item relative">
                    <Link
                        href={dbProducts.edit(item.id).url}
                        className="flex h-full flex-col gap-1 rounded-lg border bg-background p-2.5 transition-colors hover:border-primary/40 hover:bg-muted/40"
                    >
                        <span className="flex items-center gap-2 pr-7">
                            <DatabaseIcon className="size-4 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.name}</span>
                        </span>
                        {showDescription && item.description ? (
                            <span className="line-clamp-2 text-xs text-muted-foreground">{item.description}</span>
                        ) : null}
                        {(showCountry && item.country) || showUpdatedAt ? (
                            <span className="mt-auto flex items-center gap-2 pt-1 text-xs text-muted-foreground">
                                {showCountry && item.country ? (
                                    <CountryFlag countryCode={item.country} title={item.country} className="w-4 shrink-0" />
                                ) : null}
                                {showUpdatedAt ? updatedAt(item, 'flex items-center gap-1') : null}
                            </span>
                        ) : null}
                    </Link>
                    {hasActions(item) ? (
                        <div className="absolute top-1.5 right-1.5 hidden group-hover/item:block">
                            <DbProductActions item={item} />
                        </div>
                    ) : null}
                </li>
            ))}
        </ul>
    );

    return (
        <div className="flex h-full min-h-0 flex-col">
            <WidgetSearchBar showSearch={showSearch} search={search} onSearch={setSearch} loading={loading} total={total} />
            <WidgetBody empty={items.length === 0} loading={loading} more={rest > 0}>
                {view === 'cards' ? renderCards() : renderList()}
            </WidgetBody>
            <WidgetMore
                rest={rest}
                expandable={expandable}
                onExpand={expand}
                href={dbProducts.index.url({ query: query ? { q: query } : {} })}
            />
        </div>
    );
}
