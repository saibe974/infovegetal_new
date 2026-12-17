import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import type { ViewMode } from '@/components/ui/view-mode-toggle';
import { Button } from '@/components/ui/button';
import {
    CONFIRMATION_KEYS,
    CONFIRMATION_KINDS,
    confirmationPage,
    type ConfirmationKey,
    type DisplayDensity,
    type DisplayPreferences,
    type PreferencePage,
} from '@/lib/display-preferences';
import {
    LayoutGrid,
    ListCollapse,
    Monitor,
    Moon,
    PanelRight,
    Pin,
    SlidersHorizontal,
    Sun,
    Table2,
    type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';

const pageLabels: Record<PreferencePage, string> = {
    dashboard: 'Tableau de bord',
    products: 'Produits',
    offers: 'Offres et sélections',
    categories: 'Catégories',
    tags: 'Tags',
    'db-products': 'Base de données',
    'missing-images': 'Images manquantes',
    users: 'Utilisateurs',
    promotions: 'Promotions',
    carriers: 'Transporteurs',
    media: 'Médiathèque',
};

const pageViews: Partial<
    Record<
        PreferencePage,
        Array<{ value: ViewMode; label: string; icon: LucideIcon }>
    >
> = {
    products: [
        { value: 'table', label: 'Tableau', icon: Table2 },
        { value: 'list', label: 'Petites cartes', icon: ListCollapse },
        { value: 'grid', label: 'Grille', icon: LayoutGrid },
    ],
    users: [
        { value: 'accordion', label: 'Accordéon', icon: ListCollapse },
        { value: 'grid', label: 'Cartes', icon: LayoutGrid },
    ],
};

function ChoiceButton({
    active,
    children,
    onClick,
}: {
    active: boolean;
    children: ReactNode;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            className="appearance-choice"
            aria-pressed={active}
            onClick={onClick}
        >
            {children}
        </button>
    );
}

type GeneralProps = {
    preferences: DisplayPreferences['general'];
    onChange: <K extends keyof DisplayPreferences['general']>(
        key: K,
        value: DisplayPreferences['general'][K],
    ) => void;
};

export function AppearanceGeneralSettings({
    preferences,
    onChange,
}: GeneralProps) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>Mode et densité</CardTitle>
                <CardDescription>
                    Clair ou sombre, et l’espacement de l’interface.
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6 sm:grid-cols-2">
                <fieldset className="grid gap-2">
                    <legend className="mb-2 text-sm font-medium">Thème</legend>
                    <div className="grid grid-cols-3 gap-2">
                        <ChoiceButton
                            active={preferences.theme === 'light'}
                            onClick={() => onChange('theme', 'light')}
                        >
                            <Sun /> Clair
                        </ChoiceButton>
                        <ChoiceButton
                            active={preferences.theme === 'dark'}
                            onClick={() => onChange('theme', 'dark')}
                        >
                            <Moon /> Sombre
                        </ChoiceButton>
                        <ChoiceButton
                            active={preferences.theme === 'system'}
                            onClick={() => onChange('theme', 'system')}
                        >
                            <Monitor /> Système
                        </ChoiceButton>
                    </div>
                </fieldset>

                <fieldset className="grid gap-2">
                    <legend className="mb-2 text-sm font-medium">
                        Densité
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                        {(['comfortable', 'compact'] as DisplayDensity[]).map(
                            (density) => (
                                <ChoiceButton
                                    key={density}
                                    active={preferences.density === density}
                                    onClick={() => onChange('density', density)}
                                >
                                    {density === 'comfortable'
                                        ? 'Confortable'
                                        : 'Compacte'}
                                </ChoiceButton>
                            ),
                        )}
                    </div>
                </fieldset>
            </CardContent>
        </Card>
    );
}

type ConfirmationsProps = {
    confirmations: DisplayPreferences['confirmations'];
    visiblePages: PreferencePage[];
    onChange: (key: ConfirmationKey, value: boolean) => void;
};

export function AppearanceConfirmationSettings({
    confirmations,
    visiblePages,
    onChange,
}: ConfirmationsProps) {
    const keys = CONFIRMATION_KEYS.filter((key) => {
        const page = confirmationPage(key);
        return !page || visiblePages.includes(page);
    });
    const groups = keys.reduce<Record<string, ConfirmationKey[]>>(
        (result, key) => {
            const group = CONFIRMATION_KINDS[key].group;
            (result[group] ??= []).push(key);
            return result;
        },
        {},
    );
    const disabled = keys.filter((key) => !confirmations[key]);

    return (
        <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                <div className="grid gap-1.5">
                    <CardTitle>Confirmations</CardTitle>
                    <CardDescription>
                        Cochez les actions pour lesquelles une confirmation est
                        toujours demandée. Décocher « Toujours demander une
                        confirmation » dans une dialog fait la même chose.
                    </CardDescription>
                </div>
                {disabled.length > 0 && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                            disabled.forEach((key) => onChange(key, true))
                        }
                    >
                        Tout réactiver ({disabled.length})
                    </Button>
                )}
            </CardHeader>
            <CardContent className="grid gap-5">
                {Object.entries(groups).map(([group, groupKeys]) => (
                    <fieldset key={group} className="grid gap-2">
                        <legend className="mb-2 text-sm font-medium">
                            {group}
                        </legend>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {groupKeys.map((key) => (
                                <label
                                    key={key}
                                    className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm"
                                >
                                    <Checkbox
                                        checked={confirmations[key]}
                                        onCheckedChange={(checked) =>
                                            onChange(key, checked === true)
                                        }
                                    />
                                    <span
                                        className={
                                            confirmations[key]
                                                ? undefined
                                                : 'text-muted-foreground'
                                        }
                                    >
                                        {CONFIRMATION_KINDS[key].label}
                                    </span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                ))}
            </CardContent>
        </Card>
    );
}

type PagesProps = {
    pages: DisplayPreferences['pages'];
    visiblePages: PreferencePage[];
    onChange: (
        page: PreferencePage,
        patch: Partial<DisplayPreferences['pages'][PreferencePage]>,
    ) => void;
};

export function AppearancePageSettings({
    pages,
    visiblePages,
    onChange,
}: PagesProps) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>Préférences par page</CardTitle>
                <CardDescription>
                    Choisissez, pour chaque page que vous pouvez consulter, si
                    le volet latéral droit doit être ouvert ou fermé.
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
                {visiblePages.map((page) => {
                    const setting = pages[page];
                    const views = pageViews[page];

                    return (
                        <div key={page} className="rounded-xl border p-4">
                            <div className="flex items-start gap-3">
                                <Checkbox
                                    id={`page-${page}`}
                                    checked={setting.enabled}
                                    onCheckedChange={(checked) =>
                                        onChange(page, {
                                            enabled: checked === true,
                                        })
                                    }
                                />
                                <label
                                    htmlFor={`page-${page}`}
                                    className="flex-1 cursor-pointer"
                                >
                                    <span className="block font-medium">
                                        {pageLabels[page]}
                                    </span>
                                    <span className="text-sm text-muted-foreground">
                                        {setting.enabled
                                            ? 'Utiliser les choix ci-dessous'
                                            : 'Utiliser les réglages par défaut'}
                                    </span>
                                </label>
                            </div>

                            {setting.enabled && (
                                <div className="mt-4 flex flex-wrap items-start justify-between gap-4 border-t pt-4">
                                    {views && (
                                        <div>
                                            <div className="mb-2 text-sm font-medium">
                                                Affichage par défaut
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                {views.map(
                                                    ({
                                                        value,
                                                        label,
                                                        icon: Icon,
                                                    }) => (
                                                        <ChoiceButton
                                                            key={value}
                                                            active={
                                                                setting.view ===
                                                                value
                                                            }
                                                            onClick={() =>
                                                                onChange(page, {
                                                                    view: value,
                                                                })
                                                            }
                                                        >
                                                            <Icon /> {label}
                                                        </ChoiceButton>
                                                    ),
                                                )}
                                            </div>
                                        </div>
                                    )}
                                    <div className="grid min-w-56 gap-2">
                                        <label className="flex items-center gap-3 rounded-lg bg-muted/50 p-3 text-sm">
                                            <Checkbox
                                                checked={
                                                    setting.rightSidebarOpen
                                                }
                                                onCheckedChange={(checked) =>
                                                    onChange(page, {
                                                        rightSidebarOpen:
                                                            checked === true,
                                                    })
                                                }
                                            />
                                            <PanelRight className="size-4" />
                                            Volet ouvert
                                        </label>
                                        {page === 'products' && (
                                            <label className="flex items-start gap-3 rounded-lg bg-muted/50 p-3 text-sm">
                                                <Checkbox
                                                    checked={
                                                        setting.autoOpenCartOnAdd
                                                    }
                                                    onCheckedChange={(
                                                        checked,
                                                    ) =>
                                                        onChange(page, {
                                                            autoOpenCartOnAdd:
                                                                checked ===
                                                                true,
                                                        })
                                                    }
                                                />
                                                <span className="grid gap-1">
                                                    <span>
                                                        Ouvrir le panier
                                                        après un ajout
                                                    </span>
                                                    <span className="text-xs text-muted-foreground">
                                                        Sur ordinateur
                                                        uniquement
                                                    </span>
                                                </span>
                                            </label>
                                        )}
                                    </div>

                                    {page === 'products' && (
                                        <div>
                                            <div className="text-sm font-medium">
                                                Emplacement des filtres
                                            </div>
                                            <div className="mt-2 flex flex-wrap gap-2">
                                                <ChoiceButton
                                                    active={
                                                        (setting.filtersLayout ??
                                                            'docked') ===
                                                        'popover'
                                                    }
                                                    onClick={() =>
                                                        onChange(page, {
                                                            filtersLayout:
                                                                'popover',
                                                        })
                                                    }
                                                >
                                                    <SlidersHorizontal />{' '}
                                                    Recherche
                                                </ChoiceButton>
                                                <ChoiceButton
                                                    active={
                                                        setting.filtersLayout ===
                                                        'docked'
                                                    }
                                                    onClick={() =>
                                                        onChange(page, {
                                                            filtersLayout:
                                                                'docked',
                                                        })
                                                    }
                                                >
                                                    <Pin /> Colonne épinglée
                                                </ChoiceButton>
                                            </div>
                                            <span className="text-xs text-muted-foreground">
                                                Sur ordinateur uniquement
                                            </span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </CardContent>
        </Card>
    );
}
