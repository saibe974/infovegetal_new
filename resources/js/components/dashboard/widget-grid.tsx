import { useCallback, useMemo, useRef, useState } from 'react';
import GridLayout, { useContainerWidth, type Layout, type LayoutItem } from 'react-grid-layout';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { useI18n } from '@/lib/i18n';
import { Settings2 } from 'lucide-react';
import { AddIcon, DeleteIcon } from '@/lib/icons';
import { WidgetSettingsDialog, type WidgetSettingsDraft } from './widget-settings-dialog';
import type { WidgetSettings, WidgetSettingsSchema } from './widget-settings';
import 'react-grid-layout/css/styles.css';

const COLS = 12;
/** En dessous, les widgets sont simplement empilés (pas de déplacement). */
const GRID_MIN_WIDTH = 640;
const GAP = 16;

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

type WidgetGridProps = {
    widgets: WidgetDefinition[];
    initialLayout?: LayoutItem[];
    onAdd?: (type: string) => string | void;
    onRemove?: (id: string) => void;
    onSettingsChange?: (id: string, draft: WidgetSettingsDraft) => void;
    /** Appelé à la fin d'un geste (déplacement, redimensionnement), à l'ajout et à la suppression. */
    onLayoutChange?: (layout: LayoutItem[]) => void;
    widgetTypes?: WidgetType[];
    /** Rôles proposés pour le rôle minimum dans les paramètres ; absent : champ masqué. */
    roleOptions?: string[];
    /** Boutons supplémentaires de la barre, après « Ajouter un widget ». */
    toolbar?: React.ReactNode;
    defaultItem?: Partial<LayoutItem>;
    rowHeight?: number;
};

/** Ne garde que la position et la taille : les bornes viennent du type à chaque rendu. */
const toStored = (item: LayoutItem): LayoutItem => ({ i: item.i, x: item.x, y: item.y, w: item.w, h: item.h });

/**
 * Grille de widgets (react-grid-layout), sur le modèle des cartes de l'appli comptes :
 * la grille gère seule le geste en cours ; l'état et la sauvegarde ne changent qu'à la
 * fin du geste, ce qui évite de re-rendre tous les widgets à chaque pixel.
 */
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
    rowHeight = 60,
}: WidgetGridProps) {
    const { t } = useI18n();
    const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
    const [layout, setLayout] = useState<LayoutItem[]>(() => (initialLayout ?? []).map(toStored));
    // Agencement appliqué (nouvel `initialLayout`) : on repart de lui sans recréer la grille.
    // La recréer démontait aussi le menu Agencements en pleine fermeture et bloquait la page (Radix).
    const [source, setSource] = useState(initialLayout);
    if (initialLayout !== source) {
        setSource(initialLayout);
        setLayout((initialLayout ?? []).map(toStored));
    }
    const layoutRef = useRef(layout);
    layoutRef.current = layout;
    const [editingId, setEditingId] = useState<string | null>(null);
    const [removingId, setRemovingId] = useState<string | null>(null);

    const typeDefaults = useMemo(() => new Map(widgetTypes.map((wt) => [wt.type, wt.defaults])), [widgetTypes]);

    const commit = useCallback(
        (next: LayoutItem[]) => {
            const stored = next.map(toStored);
            setLayout(stored);
            onLayoutChange?.(stored);
        },
        [onLayoutChange],
    );

    const addWidget = useCallback(
        (type: string) => {
            const id = onAdd?.(type);
            if (typeof id !== 'string') return;
            const defaults = typeDefaults.get(type);
            const bottom = layoutRef.current.reduce((acc, l) => Math.max(acc, l.y + l.h), 0);
            const item = withConstraints({ i: id, x: 0, y: bottom, w: 6, h: 4, ...defaultItem, ...defaults }, defaults, COLS);
            commit([...layoutRef.current, item]);
        },
        [defaultItem, typeDefaults, onAdd, commit],
    );

    const removeWidget = useCallback(
        (id: string) => {
            commit(layoutRef.current.filter((l) => l.i !== id));
            onRemove?.(id);
        },
        [onRemove, commit],
    );

    const saveSettings = useCallback(
        (id: string, draft: WidgetSettingsDraft) => {
            onSettingsChange?.(id, draft);
            setEditingId(null);
        },
        [onSettingsChange],
    );

    // Fin d'un geste : seules les positions des widgets affichés changent.
    const handleStop = useCallback(
        (next: Layout) => {
            const moved = new Map(next.map((item) => [item.i, item]));
            const known = new Set(layoutRef.current.map((l) => l.i));
            commit([...layoutRef.current.map((item) => moved.get(item.i) ?? item), ...next.filter((item) => !known.has(item.i))]);
        },
        [commit],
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

    const gridLayout = useMemo<LayoutItem[]>(() => {
        const byId = new Map(layout.map((l) => [l.i, l]));
        return widgets.map(({ id, type }) => {
            const defaults = typeDefaults.get(type);
            const item = byId.get(id) ?? { i: id, x: 0, y: Infinity, w: 6, h: 4, ...defaultItem, ...defaults };
            return withConstraints(item, defaults, COLS);
        });
    }, [layout, widgets, defaultItem, typeDefaults]);

    // Le contenu ne dépend pas de la position : un widget ne se re-rend pas pendant un geste.
    const cards = useMemo(
        () =>
            new Map(
                widgets.map((widget) => [
                    widget.id,
                    <div key={widget.id} className="flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm">
                        <WidgetHandle title={widget.title} onEdit={() => setEditingId(widget.id)} onRemove={() => setRemovingId(widget.id)} />
                        <div className="min-h-0 flex-1 overflow-auto p-1">{widget.content}</div>
                    </div>,
                ]),
            ),
        [widgets],
    );

    const useGrid = width >= GRID_MIN_WIDTH;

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
            <div ref={containerRef as React.RefObject<HTMLDivElement>}>
                {mounted &&
                    (useGrid ? (
                        <GridLayout
                            className="widget-grid"
                            width={width}
                            layout={gridLayout}
                            gridConfig={{ cols: COLS, rowHeight, margin: [GAP, GAP], containerPadding: [0, 0] }}
                            dragConfig={{ handle: '.widget-drag-handle', cancel: '.widget-no-drag' }}
                            resizeConfig={{ handles: ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] }}
                            onDragStop={handleStop}
                            onResizeStop={handleStop}
                        >
                            {gridLayout.map((item) => cards.get(item.i))}
                        </GridLayout>
                    ) : (
                        <div className="flex flex-col gap-4">
                            {[...gridLayout]
                                .sort((a, b) => a.y - b.y || a.x - b.x)
                                .map((item) => (
                                    <div key={item.i} style={{ height: item.h * rowHeight }}>
                                        {cards.get(item.i)}
                                    </div>
                                ))}
                        </div>
                    ))}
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
