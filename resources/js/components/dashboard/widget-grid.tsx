import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ResponsiveGridLayout, useContainerWidth, type Layout, type LayoutItem, type ResponsiveLayouts } from 'react-grid-layout';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { useI18n } from '@/lib/i18n';
import { Settings2 } from 'lucide-react';
import { AddIcon, DeleteIcon } from '@/lib/icons';
import { WidgetSettingsDialog, type WidgetSettingsDraft } from './widget-settings-dialog';
import type { WidgetSettings, WidgetSettingsSchema } from './widget-settings';
import type { ResizeHandleAxis } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';

const RESIZE_HANDLES: ResizeHandleAxis[] = ['n', 's', 'e', 'w'];

const RESIZE_ICONS: Record<ResizeHandleAxis, React.ReactNode> = {
    n: <span className="h-1 w-5 rounded-full bg-border transition-colors group-hover/resize:bg-primary/60" />,
    s: <span className="h-1 w-5 rounded-full bg-border transition-colors group-hover/resize:bg-primary/60" />,
    e: <span className="h-5 w-1 rounded-full bg-border transition-colors group-hover/resize:bg-primary/60" />,
    w: <span className="h-5 w-1 rounded-full bg-border transition-colors group-hover/resize:bg-primary/60" />,
    ne: null,
    nw: null,
    se: null,
    sw: null,
};

function ResizeHandleComponent(axis: ResizeHandleAxis, ref: React.Ref<HTMLElement>) {
    return (
        <span ref={ref} className={cnResizeClass(axis)}>
            {RESIZE_ICONS[axis]}
        </span>
    );
}

function cnResizeClass(axis: ResizeHandleAxis) {
    const base = 'react-resizable-handle react-resizable-handle-' + axis;
    switch (axis) {
        case 'n':
        case 's':
            return base + ' group/resize flex items-center justify-center';
        case 'e':
        case 'w':
            return base + ' group/resize flex items-center justify-center';
        default:
            return base;
    }
}

export type WidgetType = {
    type: string;
    label: string;
    /** Taille initiale (w/h) et bornes de redimensionnement (minW/minH/maxW/maxH) du type. */
    defaults?: Partial<LayoutItem>;
};

const CONSTRAINT_KEYS = ['minW', 'minH', 'maxW', 'maxH'] as const;

/**
 * Applique les bornes du type à un élément : elles ne sont pas enregistrées avec le
 * layout, il faut donc les remettre à chaque rendu, et ramener une taille hors bornes.
 */
function withConstraints(item: LayoutItem, defaults: Partial<LayoutItem> | undefined, maxCols: number): LayoutItem {
    const next: LayoutItem = { ...item };
    for (const key of CONSTRAINT_KEYS) {
        if (defaults?.[key] !== undefined) next[key] = defaults[key];
    }
    if (next.minW !== undefined) next.minW = Math.min(next.minW, maxCols);
    if (next.maxW !== undefined) next.maxW = Math.min(next.maxW, maxCols);
    next.w = Math.min(maxCols, Math.max(next.minW ?? 1, Math.min(next.maxW ?? maxCols, next.w)));
    next.h = Math.max(next.minH ?? 1, Math.min(next.maxH ?? Infinity, next.h));
    return next;
}

export type WidgetDefinition = {
    id: string;
    type: string;
    title: string;
    content: React.ReactNode;
    /** Valeurs courantes des paramètres (défauts compris). */
    settings?: WidgetSettings;
    /** Formulaire de paramètres propre au type de widget. */
    settingsSchema?: WidgetSettingsSchema;
    /** Rôle minimum du type (modifiable dans les paramètres quand `roleOptions` est fourni). */
    minRole?: string | null;
};

type Breakpoints = 'lg' | 'md' | 'sm';

type WidgetGridProps = {
    widgets: WidgetDefinition[];
    initialLayout?: LayoutItem[];
    onAdd?: (type: string) => string | void;
    onRemove?: (id: string) => void;
    onSettingsChange?: (id: string, draft: WidgetSettingsDraft) => void;
    onLayoutChange?: (layout: LayoutItem[]) => void;
    widgetTypes?: WidgetType[];
    /** Rôles proposés pour le rôle minimum dans les paramètres ; absent : champ masqué. */
    roleOptions?: string[];
    /** Boutons supplémentaires de la barre, après « Ajouter un widget ». */
    toolbar?: React.ReactNode;
    defaultItem?: Partial<LayoutItem>;
    cols?: Record<Breakpoints, number>;
    breakpoints?: Record<Breakpoints, number>;
    rowHeight?: number;
};

const DEFAULT_COLS: Record<Breakpoints, number> = { lg: 12, md: 12, sm: 6 };
const DEFAULT_BREAKPOINTS: Record<Breakpoints, number> = { lg: 1024, md: 640, sm: 0 };

export function WidgetGrid({
    widgets,
    initialLayout,
    onAdd,
    onRemove,
    onSettingsChange,
    onLayoutChange,
    widgetTypes = [],
    roleOptions,
    toolbar,
    defaultItem,
    cols = DEFAULT_COLS,
    breakpoints = DEFAULT_BREAKPOINTS,
    rowHeight = 60,
}: WidgetGridProps) {
    const { width, containerRef } = useContainerWidth();
    const [currentLayout, setCurrentLayout] = useState<LayoutItem[]>(initialLayout ?? []);
    const { t } = useI18n();
    const [editingId, setEditingId] = useState<string | null>(null);
    const [removingId, setRemovingId] = useState<string | null>(null);
    const [hydrated, setHydrated] = useState(false);
    const persisted = useRef<LayoutItem[]>(initialLayout ?? []);

    useEffect(() => {
        if (!hydrated && initialLayout) {
            setCurrentLayout(initialLayout);
            persisted.current = initialLayout;
            setHydrated(true);
        }
    }, [initialLayout, hydrated]);

    const handleChange = useCallback(
        (next: Layout) => {
            const items = next.map((item) => ({ ...item }));
            setCurrentLayout(items);
            persisted.current = items;
            onLayoutChange?.(items);
        },
        [onLayoutChange],
    );

    const typeDefaults = useMemo(
        () => new Map(widgetTypes.map((wt) => [wt.type, wt.defaults])),
        [widgetTypes],
    );
    const maxCols = cols.lg ?? DEFAULT_COLS.lg;

    const addWidget = useCallback(
        (type: string) => {
            const id = onAdd?.(type);
            if (typeof id !== 'string') return;
            const defaults = typeDefaults.get(type);
            const maxY = persisted.current.reduce((acc, l) => Math.max(acc, l.y + l.h), 0);
            const item = withConstraints(
                { i: id, x: 0, y: maxY, w: 6, h: 4, ...defaultItem, ...defaults },
                defaults,
                maxCols,
            );
            const updated = [...persisted.current, item];
            persisted.current = updated;
            setCurrentLayout(updated);
            onLayoutChange?.(updated);
        },
        [defaultItem, typeDefaults, maxCols, onAdd, onLayoutChange],
    );

    const removeWidget = useCallback(
        (id: string) => {
            const updated = persisted.current.filter((l) => l.i !== id);
            persisted.current = updated;
            setCurrentLayout(updated);
            onLayoutChange?.(updated);
            onRemove?.(id);
        },
        [onRemove, onLayoutChange],
    );

    const saveSettings = useCallback(
        (id: string, draft: WidgetSettingsDraft) => {
            onSettingsChange?.(id, draft);
            setEditingId(null);
        },
        [onSettingsChange],
    );

    const editing = useMemo(() => {
        const widget = widgets.find((w) => w.id === editingId);
        return widget
            ? {
                  id: widget.id,
                  title: widget.title,
                  settings: widget.settings ?? {},
                  schema: widget.settingsSchema,
                  minRole: widget.minRole ?? null,
              }
            : null;
    }, [widgets, editingId]);
    const removing = widgets.find((w) => w.id === removingId) ?? null;

    const layouts = useMemo<ResponsiveLayouts<Breakpoints>>(() => {
        const byId = new Map(currentLayout.map((l) => [l.i, l]));
        const smCols = cols.sm ?? DEFAULT_COLS.sm;
        const placed = widgets.map(({ id, type }) => {
            const defaults = typeDefaults.get(type);
            const item = byId.get(id) ?? { i: id, x: 0, y: 0, w: 6, h: 4, ...defaultItem, ...defaults };
            return { item, defaults };
        });
        const current = placed.map(({ item, defaults }) => withConstraints(item, defaults, maxCols));
        const sm = placed.map(({ item, defaults }) => withConstraints({ ...item, x: 0 }, defaults, smCols));
        return { lg: current, md: current, sm };
    }, [currentLayout, widgets, defaultItem, typeDefaults, maxCols, cols.sm]);

    return (
        <div className="flex flex-col gap-4">
            {(widgetTypes.length > 0 || toolbar) && (
                <div className="flex items-center gap-2">
                    {widgetTypes.length > 0 && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="sm">
                                    <AddIcon data-slot="icon" />
                                    {t('Add a widget')}
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start">
                                {widgetTypes.map((wt) => (
                                    <DropdownMenuItem key={wt.type} onSelect={() => addWidget(wt.type)}>
                                        {t(wt.label)}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                    {toolbar}
                </div>
            )}
            <div ref={containerRef}>
                <ResponsiveGridLayout
                    className="widget-grid"
                    width={width}
                    layouts={layouts}
                    cols={cols}
                    breakpoints={breakpoints}
                    rowHeight={rowHeight}
                    dragConfig={{ handle: '.widget-drag-handle', cancel: '.widget-no-drag' }}
                    resizeConfig={{ handles: RESIZE_HANDLES, handleComponent: ResizeHandleComponent }}
                    onLayoutChange={handleChange}
                >
                    {widgets.map((widget) => (
                        <div key={widget.id} className="flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm">
                            <WidgetHandle
                                title={widget.title}
                                onEdit={() => setEditingId(widget.id)}
                                onRemove={() => setRemovingId(widget.id)}
                            />
                            <div className="min-h-0 flex-1 overflow-auto p-1">{widget.content}</div>
                        </div>
                    ))}
                </ResponsiveGridLayout>
            </div>

            <WidgetSettingsDialog widget={editing} roleOptions={roleOptions} onClose={() => setEditingId(null)} onSave={saveSettings} />

            <ConfirmationDialog
                open={removing !== null}
                title={t('Remove this widget?')}
                description={removing ? t('The widget « :title » will be removed from your dashboard.').replace(':title', removing.title) : ''}
                confirmLabel={t('Remove')}
                confirmationEnabled
                showConfirmationPreference={false}
                onConfirmationEnabledChange={() => undefined}
                onCancel={() => setRemovingId(null)}
                onConfirm={() => {
                    if (removingId) removeWidget(removingId);
                    setRemovingId(null);
                }}
            />
        </div>
    );
}

type WidgetHandleProps = {
    title: string;
    onEdit?: () => void;
    onRemove?: () => void;
};

/**
 * En-tête d'un widget : toute la barre sert à déplacer le widget ; à gauche les
 * paramètres (nom, affichage, options), à droite la suppression.
 */
export function WidgetHandle({ title, onEdit, onRemove }: WidgetHandleProps) {
    const { t } = useI18n();

    return (
        <div className="widget-drag-handle flex cursor-grab items-center justify-between gap-1 border-b bg-muted/40 py-1 pr-1 pl-1 active:cursor-grabbing">
            <div className="flex min-w-0 items-center gap-1">
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="widget-no-drag size-7 shrink-0 text-muted-foreground hover:text-foreground"
                    title={t('Widget settings')}
                    aria-label={t('Widget settings')}
                    onClick={onEdit}
                >
                    <Settings2 className="size-4" />
                </Button>
                <span className="truncate text-sm font-medium">{title}</span>
            </div>
            <Button
                type="button"
                variant="ghost"
                size="icon"
                className="widget-no-drag size-7 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                title={t('Remove the widget')}
                aria-label={t('Remove the widget')}
                onClick={onRemove}
            >
                <DeleteIcon className="size-3.5" />
            </Button>
        </div>
    );
}
