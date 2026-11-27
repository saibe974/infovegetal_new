import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WidgetGrid, type WidgetDefinition, type WidgetType } from '@/components/dashboard/widget-grid';
import { CartsList, cartsWidgetSettings } from '@/components/cart/carts-list';
import { CommercialBalance, commercialBalanceSettings } from '@/components/dashboard/commercial-balance';
import { DbProductsWidget, dbProductsWidgetSettings } from '@/components/dashboard/db-products-widget';
import { PromotionsWidget, promotionsWidgetSettings } from '@/components/dashboard/promotions-widget';
import { RecentLoginsWidget, recentLoginsWidgetSettings } from '@/components/dashboard/recent-logins-widget';
import type { WidgetSettingsDraft } from '@/components/dashboard/widget-settings-dialog';
import { resolveSettings, type WidgetSettings, type WidgetSettingsSchema } from '@/components/dashboard/widget-settings';
import AppLayout from '@/layouts/app-layout';
import { useI18n } from '@/lib/i18n';
import { normalizeDashboardLayout, saveDashboardLayout, type DashboardWidgetConfig } from '@/lib/dashboard-preferences';
import { dashboard } from '@/routes';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, usePage } from '@inertiajs/react';
import type { LayoutItem } from 'react-grid-layout';

type WidgetInstance = {
    id: string;
    type: string;
    title: string;
    /** Valeurs enregistrées (sans les défauts du schéma). */
    settings?: WidgetSettings;
};

type CatalogEntry = {
    label: string;
    defaults: Partial<LayoutItem>;
    settings?: WidgetSettingsSchema;
    render: (settings: WidgetSettings) => React.ReactNode;
};

const WIDGET_CATALOG: Record<string, CatalogEntry> = {
    carts: {
        label: 'Carts',
        defaults: { w: 12, h: 6 },
        settings: cartsWidgetSettings,
        render: (settings) => <CartsList settings={settings} showAllLink />,
    },
    'commercial-balance': {
        label: 'Commercial balance',
        defaults: { w: 12, h: 4 },
        settings: commercialBalanceSettings,
        render: (settings) => <CommercialBalance settings={settings} />,
    },
    'db-products': {
        label: 'Product databases',
        defaults: { w: 4, h: 5, minW: 3, minH: 4 },
        settings: dbProductsWidgetSettings,
        render: (settings) => <DbProductsWidget settings={settings} />,
    },
    'recent-logins': {
        label: 'Recent logins',
        defaults: { w: 4, h: 5, minW: 3, minH: 4 },
        settings: recentLoginsWidgetSettings,
        render: (settings) => <RecentLoginsWidget settings={settings} />,
    },
    promotions: {
        label: 'Promotions',
        defaults: { w: 4, h: 5, minW: 3, minH: 4 },
        settings: promotionsWidgetSettings,
        render: (settings) => <PromotionsWidget settings={settings} />,
    },
};

const FALLBACK_TYPE = 'carts';

const WIDGET_TYPES: WidgetType[] = Object.entries(WIDGET_CATALOG).map(([type, { label, defaults }]) => ({
    type,
    label,
    defaults,
}));

let widgetCounter = 0;

function catalogEntry(type: string): CatalogEntry {
    return WIDGET_CATALOG[type] ?? WIDGET_CATALOG[FALLBACK_TYPE];
}

/** Ne garde que les valeurs qui diffèrent des défauts : un défaut modifié plus tard s'applique. */
function storedSettings(schema: WidgetSettingsSchema | undefined, settings: WidgetSettings): WidgetSettings | undefined {
    if (!schema) return undefined;
    const entries = Object.entries(settings).filter(([key, value]) => schema.defaults[key] !== value);
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

const DEFAULT_LAYOUT: LayoutItem[] = [{ i: 'default-carts', x: 0, y: 0, w: 12, h: 6 }];

export default function Dashboard() {
    const { t } = useI18n();
    const { dashboardLayout } = usePage<SharedData>().props;
    const [stored] = useState(() => normalizeDashboardLayout(dashboardLayout));
    const [initialLayout] = useState<LayoutItem[]>(() =>
        stored.length > 0 ? stored.map((w) => ({ i: w.id, x: w.x, y: w.y, w: w.w, h: w.h })) : DEFAULT_LAYOUT,
    );
    const [widgets, setWidgets] = useState<WidgetInstance[]>(() =>
        stored.length > 0
            ? stored.map((w) => ({ id: w.id, type: w.type, title: w.title || w.type, settings: w.settings }))
            : [{ id: 'default-carts', type: 'carts', title: t('Carts') }],
    );
    const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const widgetsRef = useRef<WidgetInstance[]>([]);
    widgetsRef.current = widgets;
    const layoutRef = useRef<LayoutItem[]>(initialLayout);

    const breadcrumbs: BreadcrumbItem[] = [
        {
            title: t('Dashboard'),
            href: dashboard().url,
        },
    ];

    useEffect(() => {
        const next = normalizeDashboardLayout(dashboardLayout);
        if (next.length === 0) return;
        setWidgets(
            next.map((w) => ({
                id: w.id,
                type: w.type,
                title: w.title || t(WIDGET_CATALOG[w.type]?.label ?? w.type),
                settings: w.settings,
            })),
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dashboardLayout]);

    const definitions = useMemo<WidgetDefinition[]>(
        () =>
            widgets.map((widget) => {
                const entry = catalogEntry(widget.type);
                const settings = resolveSettings(entry.settings, widget.settings);
                return {
                    id: widget.id,
                    type: widget.type,
                    title: widget.title,
                    settings,
                    settingsSchema: entry.settings,
                    content: entry.render(settings),
                };
            }),
        [widgets],
    );

    const persist = useCallback((layout: LayoutItem[], delay: number) => {
        layoutRef.current = layout;
        if (saveTimer.current) clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(() => {
            const payload: DashboardWidgetConfig[] = layoutRef.current.map((item) => {
                const widget = widgetsRef.current.find((w) => w.id === item.i);
                return {
                    id: item.i,
                    type: widget?.type ?? 'unknown',
                    title: widget?.title ?? item.i,
                    x: item.x,
                    y: item.y,
                    w: item.w,
                    h: item.h,
                    ...(widget?.settings ? { settings: widget.settings } : {}),
                };
            });
            void saveDashboardLayout(payload).catch(() => undefined);
        }, delay);
    }, []);

    const scheduleSave = useCallback((layout: LayoutItem[]) => persist(layout, 600), [persist]);

    const handleAdd = useCallback(
        (type: string) => {
            const label = WIDGET_CATALOG[type]?.label ?? type;
            const id = `widget-${Date.now()}-${widgetCounter++}`;
            const next = [...widgetsRef.current, { id, type, title: t(label) }];
            widgetsRef.current = next;
            setWidgets(next);
            return id;
        },
        [t],
    );

    const handleRemove = useCallback((id: string) => {
        const next = widgetsRef.current.filter((w) => w.id !== id);
        widgetsRef.current = next;
        setWidgets(next);
    }, []);

    const handleSettingsChange = useCallback(
        (id: string, draft: WidgetSettingsDraft) => {
            const next = widgetsRef.current.map((w) =>
                w.id === id
                    ? {
                          ...w,
                          title: draft.title,
                          settings: storedSettings(catalogEntry(w.type).settings, draft.settings),
                      }
                    : w,
            );
            widgetsRef.current = next;
            setWidgets(next);
            // Le layout ne bouge pas : on enregistre tout de suite le nom et les paramètres.
            persist(layoutRef.current, 0);
        },
        [persist],
    );

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={t('Dashboard')} />
            <div className="flex h-full min-h-screen flex-1 flex-col gap-4 overflow-x-auto rounded-xl p-4">
                <WidgetGrid
                    widgets={definitions}
                    initialLayout={initialLayout}
                    widgetTypes={WIDGET_TYPES}
                    defaultItem={{ w: 6, h: 4 }}
                    onAdd={handleAdd}
                    onRemove={handleRemove}
                    onSettingsChange={handleSettingsChange}
                    onLayoutChange={scheduleSave}
                />
            </div>
        </AppLayout>
    );
}
