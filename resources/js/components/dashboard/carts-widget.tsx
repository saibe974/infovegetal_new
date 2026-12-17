import { useCallback } from 'react';
import { CartsList, cartsWidgetSettings, type CartSummary } from '@/components/cart/carts-list';
import api from '@/routes/api';
import orders from '@/routes/orders';
import { useI18n } from '@/lib/i18n';
import { useWidgetLimit, useWidgetList, WidgetBody, WidgetMore, WidgetSearchBar } from './widget-list';
import { settingBool, settingNumber, settingString, type WidgetSettings } from './widget-settings';

export { cartsWidgetSettings };

/** Widget « Commandes » : la liste de la page Commandes (CartsList), chargée par le widget. */
export function CartsWidget({ settings = cartsWidgetSettings.defaults }: { settings?: WidgetSettings }) {
    const { t } = useI18n();
    const status = settingString(settings, 'status', 'all');
    const showSearch = settingBool(settings, 'showSearch', true);
    const { requested, expandable, expand } = useWidgetLimit(settingNumber(settings, 'limit', 0));

    const url = useCallback(
        (q: string) =>
            api.cartsWidget.index.url({
                query: { limit: requested, ...(q ? { q } : {}), ...(status !== 'all' ? { status } : {}) },
            }),
        [requested, status],
    );
    const { items, total, rest, loading, search, query, setSearch, reload } = useWidgetList<CartSummary>(url, showSearch);

    // La page Commandes reprend la recherche et le statut du widget.
    const href = orders.index.url({
        query: { ...(query ? { q: query } : {}), ...(status !== 'all' ? { 'status[]': status } : {}) },
    });

    return (
        <div className="flex h-full min-h-0 flex-col">
            <WidgetSearchBar
                showSearch={showSearch}
                search={search}
                onSearch={setSearch}
                loading={loading}
                total={total}
                label={t('Orders')}
            />
            <WidgetBody empty={items.length === 0} loading={loading} more={rest > 0} emptyText={t('Aucune commande')}>
                {/* Pas de limite ni de filtre côté liste : l'endpoint les applique déjà. */}
                <CartsList settings={{ ...settings, limit: 0, status: 'all' }} carts={items} embedded onDeleted={reload} />
            </WidgetBody>
            <WidgetMore rest={rest} expandable={expandable} onExpand={expand} href={href} />
        </div>
    );
}
