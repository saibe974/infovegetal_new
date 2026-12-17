import { useCallback } from 'react';
import { CarrierBases, TaxgoInput, formatDays } from '@/components/carriers/carrier-parts';
import { RowActions } from '@/components/row-actions';
import { useI18n } from '@/lib/i18n';
import api from '@/routes/api';
import carriers from '@/routes/carriers';
import { type Carrier } from '@/types';
import { Link } from '@inertiajs/react';
import { TruckIcon } from 'lucide-react';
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

type CarrierItem = Carrier & { id: number };

export const carriersWidgetSettings: WidgetSettingsSchema = {
    fields: [
        viewField([VIEW_OPTIONS.list, VIEW_OPTIONS.table]),
        limitField('Number of carriers'),
        {
            key: 'sort',
            label: 'Sort',
            type: 'select',
            options: [
                { value: 'name', label: 'Name' },
                { value: 'recent', label: 'Recently updated' },
            ],
        },
        { key: 'showSearch', label: 'Show the search field', type: 'boolean' },
        { key: 'showBases', label: 'Show the bases', type: 'boolean' },
        { key: 'showDays', label: 'Show the days', type: 'boolean' },
        { key: 'showZones', label: 'Show the zones', type: 'boolean' },
        { key: 'showTaxgo', label: 'Show the Taxgo', type: 'boolean' },
    ],
    defaults: {
        view: 'list',
        limit: 8,
        sort: 'name',
        showSearch: true,
        showBases: true,
        showDays: true,
        showZones: true,
        showTaxgo: false,
    },
};

export function CarriersWidget({ settings = carriersWidgetSettings.defaults }: { settings?: WidgetSettings }) {
    const { t } = useI18n();
    const view = settingString(settings, 'view', 'list');
    const { requested, expandable, expand } = useWidgetLimit(settingNumber(settings, 'limit', 8));
    const sort = settingString(settings, 'sort', 'name');
    const showSearch = settingBool(settings, 'showSearch', true);
    const showBases = settingBool(settings, 'showBases', true);
    const showDays = settingBool(settings, 'showDays', true);
    const showZones = settingBool(settings, 'showZones', true);
    const showTaxgo = settingBool(settings, 'showTaxgo', false);

    const url = useCallback(
        (q: string) => api.carriersWidget.index.url({ query: q ? { q, limit: requested, sort } : { limit: requested, sort } }),
        [requested, sort],
    );
    const { items, total, rest, loading, search, query, setSearch } = useWidgetList<CarrierItem>(url, showSearch);

    // Pas de suppression ici : le destroy redirige vers la page Transporteurs.
    const actions = (carrier: CarrierItem) => <RowActions edit={carriers.edit(carrier.id).url} name={carrier.name} />;

    const name = (carrier: CarrierItem) => (
        <Link href={carriers.edit(carrier.id).url} className="block truncate text-sm font-medium hover:underline">
            {carrier.name}
        </Link>
    );

    const zones = (carrier: CarrierItem) => `${carrier.zones_count ?? 0} ${t('Zones').toLowerCase()}`;

    const renderList = () => (
        <ul className="flex flex-col gap-1">
            {items.map((carrier) => {
                const details = [showDays ? formatDays(carrier.days, t) : null, showZones ? zones(carrier) : null].filter(Boolean);
                return (
                    <li key={carrier.id} className="group/item">
                        <div className="flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-muted/60">
                            <TruckIcon className="size-4 shrink-0 text-muted-foreground" />
                            <div className="min-w-0 flex-1">
                                {name(carrier)}
                                {details.length > 0 && (
                                    <span className="block truncate text-xs text-muted-foreground">{details.join(' · ')}</span>
                                )}
                                {showBases && (carrier.db_products?.length ?? 0) > 0 ? (
                                    <CarrierBases carrier={carrier} className="mt-1" />
                                ) : null}
                            </div>
                            {showTaxgo ? <TaxgoInput carrier={carrier} className="h-7 w-20 shrink-0 text-xs" /> : null}
                            <div className="hidden shrink-0 group-hover/item:block">{actions(carrier)}</div>
                        </div>
                    </li>
                );
            })}
        </ul>
    );

    const renderTable = () => (
        <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-card text-muted-foreground">
                <tr>
                    <th className="px-2 py-1.5 font-medium">{t('Name')}</th>
                    {showBases && <th className="px-2 py-1.5 font-medium">{t('Deliverable bases')}</th>}
                    {showDays && <th className="px-2 py-1.5 font-medium">{t('Days')}</th>}
                    {showZones && <th className="px-2 py-1.5 text-right font-medium">{t('Zones')}</th>}
                    {showTaxgo && <th className="px-2 py-1.5 text-right font-medium">{t('Taxgo')}</th>}
                    <th className="w-0 px-2 py-1.5" />
                </tr>
            </thead>
            <tbody className="divide-y">
                {items.map((carrier) => (
                    <tr key={carrier.id} className="group/item hover:bg-muted/40">
                        <td className="max-w-48 px-2 py-1.5">{name(carrier)}</td>
                        {showBases && (
                            <td className="px-2 py-1.5">
                                <CarrierBases carrier={carrier} />
                            </td>
                        )}
                        {showDays && <td className="px-2 py-1.5">{formatDays(carrier.days, t)}</td>}
                        {showZones && <td className="px-2 py-1.5 text-right">{carrier.zones_count ?? 0}</td>}
                        {showTaxgo && (
                            <td className="px-2 py-1">
                                <TaxgoInput carrier={carrier} className="ml-auto h-7 w-20 text-xs" />
                            </td>
                        )}
                        <td className="px-2 py-1">
                            <div className="invisible group-hover/item:visible">{actions(carrier)}</div>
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
            <WidgetMore rest={rest} expandable={expandable} onExpand={expand} href={carriers.index.url({ query: query ? { q: query } : {} })} />
        </div>
    );
}
