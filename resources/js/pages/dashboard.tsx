import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WidgetGrid, type WidgetDefinition, type WidgetType } from '@/components/dashboard/widget-grid';
import { CartsList, cartsWidgetSettings } from '@/components/cart/carts-list';
import { CarriersWidget, carriersWidgetSettings } from '@/components/dashboard/carriers-widget';
import { CommercialBalance, commercialBalanceSettings } from '@/components/dashboard/commercial-balance';
import { DbProductsWidget, dbProductsWidgetSettings } from '@/components/dashboard/db-products-widget';
import { PromotionsWidget, promotionsWidgetSettings } from '@/components/dashboard/promotions-widget';
import { RecentLoginsWidget, recentLoginsWidgetSettings } from '@/components/dashboard/recent-logins-widget';
import { UsersWidget, usersWidgetSettings } from '@/components/dashboard/users-widget';
import type { WidgetSettingsDraft } from '@/components/dashboard/widget-settings-dialog';
import { resolveSettings, type WidgetSettings, type WidgetSettingsSchema } from '@/components/dashboard/widget-settings';
import AppLayout from '@/layouts/app-layout';
import { useI18n } from '@/lib/i18n';
import { DashboardPresetsMenu } from '@/components/dashboard/dashboard-presets-menu';
import {
    normalizeDashboardLayout,
    saveDashboardLayout,
    saveWidgetMinRole,
    widgetAllowed,
    type DashboardAccess,
    type DashboardWidgetConfig,
} from '@/lib/dashboard-preferences';
import { dashboard } from '@/routes';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, usePage } from '@inertiajs/react';
import type { LayoutItem } from 'react-grid-layout';
import { toast } from 'sonner';

type WidgetInstance = {
    id: string;
    type: string;
    title: string;
    /** Valeurs enregistrées (sans les défauts du schéma). */
    settings?: WidgetSettings;
};

type CatalogEntry = {
    label: string;
    /** Anciens libellés : un titre égal à l'un d'eux est traité comme non renommé (traduit). */
    aliases?: string[];
    defaults: Partial<LayoutItem>;
    settings?: WidgetSettingsSchema;
    render: (settings: WidgetSettings) => React.ReactNode;
};

const WIDGET_CATALOG: Record<string, CatalogEntry> = {
    carts: {
        label: 'Orders',
        aliases: ['Carts'],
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
    users: {
        label: 'Users',
        defaults: { w: 6, h: 6, minW: 3, minH: 4 },
        settings: usersWidgetSettings,
        render: (settings) => <UsersWidget settings={settings} />,
    },
    carriers: {
        label: 'Carriers',
        defaults: { w: 6, h: 6, minW: 3, minH: 4 },
        settings: carriersWidgetSettings,
        render: (settings) => <CarriersWidget settings={settings} />,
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

/** Agencement du code quand ni l'utilisateur ni son rôle n'en ont. */
const DEFAULT_CONFIG: DashboardWidgetConfig[] = [{ id: 'default-carts', type: 'carts', title: 'Orders', x: 0, y: 0, w: 12, h: 6 }];

const NO_ACCESS: DashboardAccess = { role: null, roles: [], minRoles: {}, canManage: false, presets: [], defaultLayout: null };

type DashboardPageProps = SharedData & {
    dashboardLayout?: DashboardWidgetConfig[] | null;
    dashboardAccess?: DashboardAccess;
};

export default function Dashboard() {
    const { t } = useI18n();
    const { dashboardLayout, dashboardAccess } = usePage<DashboardPageProps>().props;
    const [minRoles, setMinRoles] = useState(() => (dashboardAccess ?? NO_ACCESS).minRoles);
    const access = useMemo<DashboardAccess>(() => ({ ...(dashboardAccess ?? NO_ACCESS), minRoles }), [dashboardAccess, minRoles]);
    const [presets, setPresets] = useState(() => access.presets);

    /**
     * Un titre égal au libellé du catalogue (clé i18n, cas des agencements prédéfinis)
     * est traduit ; un titre choisi par l'utilisateur est gardé tel quel.
     */
    const fromConfig = useCallback(
        (config: DashboardWidgetConfig[] | null | undefined) => {
            const list = config && config.length > 0 ? config : DEFAULT_CONFIG;
            return {
                widgets: list.map<WidgetInstance>((w) => {
                    const entry = WIDGET_CATALOG[w.type];
                    const label = entry?.label;
                    const isDefault = !w.title || w.title === label || !!entry?.aliases?.includes(w.title);
                    return { id: w.id, type: w.type, title: isDefault ? t(label ?? w.type) : w.title, settings: w.settings };
                }),
                layout: list.map<LayoutItem>((w) => ({ i: w.id, x: w.x, y: w.y, w: w.w, h: w.h })),
            };
        },
        [t],
    );

    const [initial] = useState(() => fromConfig(normalizeDashboardLayout(dashboardLayout)));
    const [initialLayout, setInitialLayout] = useState<LayoutItem[]>(initial.layout);
    const [widgets, setWidgets] = useState<WidgetInstance[]>(initial.widgets);
    /** Change à chaque agencement appliqué : la grille repart de `initialLayout`. */
    const [gridKey, setGridKey] = useState(0);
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
        setWidgets(fromConfig(next).widgets);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dashboardLayout]);

    // Un seul widget par type : un type déjà sur le dashboard n'est plus proposé.
    const widgetTypes = useMemo(() => {
        const shown = new Set(widgets.map((w) => w.type));
        return WIDGET_TYPES.filter((wt) => widgetAllowed(access, wt.type) && !shown.has(wt.type));
    }, [access, widgets]);

    const definitions = useMemo<WidgetDefinition[]>(
        () =>
            widgets
                .filter((widget) => widgetAllowed(access, widget.type))
                .map((widget) => {
                    const entry = catalogEntry(widget.type);
                    const settings = resolveSettings(entry.settings, widget.settings);
                    return {
                        id: widget.id,
                        type: widget.type,
                        title: widget.title,
                        settings,
                        settingsSchema: entry.settings,
                        minRole: access.minRoles[widget.type] ?? null,
                        content: entry.render(settings),
                    };
                }),
        [widgets, access],
    );

    /** Agencement courant au format enregistré. */
    const currentConfig = useCallback(
        (): DashboardWidgetConfig[] =>
            layoutRef.current.map((item) => {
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
            }),
        [],
    );

    /** Pour un agencement prédéfini : un titre non renommé est enregistré comme clé i18n. */
    const presetConfig = useCallback(
        (): DashboardWidgetConfig[] =>
            currentConfig().map((w) => {
                const label = WIDGET_CATALOG[w.type]?.label;
                return label && w.title === t(label) ? { ...w, title: label } : w;
            }),
        [currentConfig, t],
    );

    const persist = useCallback(
        (layout: LayoutItem[], delay: number) => {
            layoutRef.current = layout;
            if (saveTimer.current) clearTimeout(saveTimer.current);
            saveTimer.current = setTimeout(() => {
                void saveDashboardLayout(currentConfig()).catch(() => undefined);
            }, delay);
        },
        [currentConfig],
    );

    const applyLayout = useCallback(
        (config: DashboardWidgetConfig[] | null) => {
            const next = fromConfig(config);
            widgetsRef.current = next.widgets;
            setWidgets(next.widgets);
            setInitialLayout(next.layout);
            setGridKey((key) => key + 1);
            persist(next.layout, 0);
        },
        [fromConfig, persist],
    );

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
            const type = widgetsRef.current.find((w) => w.id === id)?.type;
            if (access.canManage && type && draft.minRole !== undefined && draft.minRole !== (access.minRoles[type] ?? null)) {
                const minRole = draft.minRole;
                saveWidgetMinRole(type, minRole)
                    .then(() => setMinRoles((current) => ({ ...current, [type]: minRole })))
                    .catch(() => toast.error(t('Unable to save the minimum role.')));
            }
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
        [persist, access, t],
    );

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={t('Dashboard')} />
            <div className="flex h-full min-h-screen flex-1 flex-col gap-4 overflow-x-auto rounded-xl p-4">
                <WidgetGrid
                    key={gridKey}
                    widgets={definitions}
                    initialLayout={initialLayout}
                    widgetTypes={widgetTypes}
                    roleOptions={access.canManage ? access.roles : undefined}
                    toolbar={
                        <DashboardPresetsMenu
                            access={access}
                            presets={presets}
                            onPresetsChange={setPresets}
                            current={presetConfig}
                            onApply={applyLayout}
                        />
                    }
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
