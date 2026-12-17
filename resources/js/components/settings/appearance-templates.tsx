import { addButtonClass } from '@/components/buttons-actions';
import { confirmDelete } from '@/components/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Appearance } from '@/hooks/use-appearance';
import {
    findTemplate,
    isHexColor,
    MAX_CUSTOM_TEMPLATES,
    newCustomTemplateId,
    PRESET_TEMPLATES,
    readableOn,
    TEMPLATE_RADIUS_MAX,
    TEMPLATE_RADIUS_MIN,
    templateFontLabels,
    type AppearanceTemplate,
    type TemplateFont,
} from '@/lib/appearance-templates';
import {
    shouldConfirm,
    type ConfirmationKey,
} from '@/lib/display-preferences';
import { AddIcon, DeleteIcon } from '@/lib/icons';
import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

export type TemplateSelection = {
    template: string;
    templates: AppearanceTemplate[];
};

type Props = TemplateSelection & {
    theme: Appearance;
    onChange: (next: TemplateSelection) => void;
    /** La dialog de suppression peut désactiver sa propre confirmation. */
    onConfirmationChange?: (key: ConfirmationKey, value: boolean) => void;
};

function useDarkPreview(theme: Appearance): boolean {
    const [systemDark, setSystemDark] = useState(
        () =>
            typeof window !== 'undefined' &&
            window.matchMedia('(prefers-color-scheme: dark)').matches,
    );

    useEffect(() => {
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const update = () => setSystemDark(media.matches);
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);

    return theme === 'dark' || (theme === 'system' && systemDark);
}

const fontFamilies: Record<TemplateFont, string> = {
    system: 'ui-sans-serif, system-ui, sans-serif',
    instrument: "'Instrument Sans', ui-sans-serif, system-ui, sans-serif",
    serif: "ui-serif, Georgia, Cambria, 'Times New Roman', serif",
};

/** Maquette miniature d'un écran, dessinée avec les valeurs du modèle. */
function TemplateThumbnail({
    template,
    dark,
}: {
    template: AppearanceTemplate;
    dark: boolean;
}) {
    const accent = dark ? template.accentDark : template.accent;
    const tint = (percent: number, base: string) =>
        template.surface === 'tinted'
            ? `color-mix(in oklab, ${accent} ${percent}%, ${base})`
            : base;
    const palette = dark
        ? {
              background: tint(5, '#0a0a0a'),
              sidebar: tint(7, '#171717'),
              card: tint(6, '#171717'),
              border: tint(10, '#2e2e2e'),
              line: '#525252',
              text: '#fafafa',
              neutralButton: '#e5e5e5',
          }
        : {
              background: tint(2, '#ffffff'),
              sidebar: tint(5, '#fafafa'),
              card: '#ffffff',
              border: tint(10, '#e5e5e5'),
              line: '#d4d4d4',
              text: '#171717',
              neutralButton: '#262626',
          };
    const button =
        template.buttons === 'accent' ? accent : palette.neutralButton;
    const radius = `${Math.max(template.radius * 6, 1)}px`;
    const style = {
        background: palette.background,
        borderColor: palette.border,
        color: palette.text,
        fontFamily: fontFamilies[template.font],
    } satisfies CSSProperties;

    return (
        <div
            aria-hidden
            className="flex h-28 overflow-hidden rounded-md border text-[9px] leading-none"
            style={style}
        >
            <div
                className="flex w-10 shrink-0 flex-col gap-1.5 border-r p-1.5"
                style={{ background: palette.sidebar, borderColor: palette.border }}
            >
                <span
                    className="mb-1 block h-2.5 w-6"
                    style={{ background: accent, borderRadius: radius }}
                />
                {[0, 1, 2].map((line) => (
                    <span
                        key={line}
                        className="block h-1.5"
                        style={{
                            background: line === 0 ? accent : palette.line,
                            opacity: line === 0 ? 0.35 : 1,
                            borderRadius: radius,
                        }}
                    />
                ))}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2 p-2">
                <div className="flex items-center justify-between gap-1">
                    <span className="truncate font-semibold">Aa</span>
                    <span
                        className="px-1.5 py-1"
                        style={{
                            background: button,
                            color: readableOn(button),
                            borderRadius: radius,
                        }}
                    >
                        OK
                    </span>
                </div>
                <div
                    className="flex flex-1 flex-col gap-1 border p-1.5"
                    style={{
                        background: palette.card,
                        borderColor: palette.border,
                        borderRadius: radius,
                    }}
                >
                    <span
                        className="block h-1.5 w-3/4"
                        style={{ background: palette.line, borderRadius: radius }}
                    />
                    <span
                        className="block h-1.5 w-1/2"
                        style={{ background: palette.line, borderRadius: radius }}
                    />
                    <span
                        className="mt-auto block h-1.5 w-1/3"
                        style={{ background: accent, borderRadius: radius }}
                    />
                </div>
            </div>
        </div>
    );
}

function TemplateCard({
    template,
    dark,
    active,
    onSelect,
    actions,
}: {
    template: AppearanceTemplate;
    dark: boolean;
    active: boolean;
    onSelect: () => void;
    actions?: ReactNode;
}) {
    return (
        <div
            className={cn(
                'group relative rounded-xl border p-2 transition-colors',
                active
                    ? 'border-primary ring-2 ring-primary/20'
                    : 'hover:bg-accent/50',
            )}
        >
            <button
                type="button"
                className="block w-full text-left"
                aria-pressed={active}
                onClick={onSelect}
            >
                <TemplateThumbnail template={template} dark={dark} />
                <span className="mt-2 flex items-center gap-2 px-1 text-sm">
                    <span
                        className="size-3 shrink-0 rounded-full border border-black/10"
                        style={{
                            background: dark
                                ? template.accentDark
                                : template.accent,
                        }}
                    />
                    <span className="min-w-0 flex-1 truncate font-medium">
                        {template.name}
                    </span>
                    {active && <Check className="size-4 text-primary" />}
                </span>
            </button>
            {actions && (
                <div className="absolute top-3 right-3 flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                    {actions}
                </div>
            )}
        </div>
    );
}

function ColorField({
    id,
    label,
    value,
    onChange,
}: {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
}) {
    const [draft, setDraft] = useState(value);
    useEffect(() => setDraft(value), [value]);

    const commit = (next: string) => {
        const normalized = next.startsWith('#') ? next : `#${next}`;
        setDraft(normalized);
        if (isHexColor(normalized)) onChange(normalized.toLowerCase());
    };

    return (
        <div className="grid gap-2">
            <Label htmlFor={id}>{label}</Label>
            <div className="flex items-center gap-2">
                <input
                    type="color"
                    aria-label={label}
                    value={value}
                    onChange={(event) => commit(event.target.value)}
                    className="h-9 w-12 shrink-0 cursor-pointer rounded-md border bg-background p-1"
                />
                <Input
                    id={id}
                    value={draft}
                    maxLength={7}
                    spellCheck={false}
                    className="font-mono uppercase"
                    aria-invalid={!isHexColor(draft)}
                    onChange={(event) => commit(event.target.value.trim())}
                    onBlur={() => setDraft(value)}
                />
            </div>
        </div>
    );
}

function Choice({
    active,
    onClick,
    children,
    style,
}: {
    active: boolean;
    onClick: () => void;
    children: ReactNode;
    style?: CSSProperties;
}) {
    return (
        <button
            type="button"
            className="appearance-choice"
            aria-pressed={active}
            onClick={onClick}
            style={style}
        >
            {children}
        </button>
    );
}

/** Aperçu avec les vrais composants : il suit le modèle appliqué à la page. */
function LivePreview() {
    return (
        <div className="grid content-start gap-3 rounded-xl border bg-background p-4">
            <div className="text-xs font-medium text-muted-foreground uppercase">
                Aperçu
            </div>
            <div className="rounded-lg border bg-card p-3 text-card-foreground shadow-xs">
                <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">Commande 2026-0142</span>
                    <Badge>Validée</Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                    12 produits, livraison mardi.
                </p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full w-2/3 rounded-full bg-brand-main" />
                </div>
            </div>
            <Input placeholder="Rechercher un produit…" />
            <label className="flex items-center gap-2 text-sm">
                <Checkbox defaultChecked /> Afficher les promotions
            </label>
            <div className="flex flex-wrap gap-2">
                <Button size="sm">Valider</Button>
                <Button size="sm" variant="outline">
                    Annuler
                </Button>
                <Button size="sm" variant="secondary">
                    Brouillon
                </Button>
            </div>
        </div>
    );
}

function TemplateEditor({
    template,
    onChange,
}: {
    template: AppearanceTemplate;
    onChange: (patch: Partial<AppearanceTemplate>) => void;
}) {
    return (
        <div className="grid gap-5 rounded-xl border bg-muted/30 p-4 lg:grid-cols-[1fr_18rem]">
            <div className="grid content-start gap-5">
                <div className="grid gap-2">
                    <Label htmlFor="template-name">Nom du modèle</Label>
                    <Input
                        id="template-name"
                        value={template.name}
                        maxLength={40}
                        onChange={(event) =>
                            onChange({ name: event.target.value })
                        }
                    />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                    <ColorField
                        id="template-accent"
                        label="Accent en mode clair"
                        value={template.accent}
                        onChange={(accent) => onChange({ accent })}
                    />
                    <ColorField
                        id="template-accent-dark"
                        label="Accent en mode sombre"
                        value={template.accentDark}
                        onChange={(accentDark) => onChange({ accentDark })}
                    />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                    <fieldset className="grid gap-2">
                        <legend className="mb-2 text-sm font-medium">
                            Boutons principaux
                        </legend>
                        <div className="grid grid-cols-2 gap-2">
                            <Choice
                                active={template.buttons === 'accent'}
                                onClick={() => onChange({ buttons: 'accent' })}
                            >
                                Couleur d’accent
                            </Choice>
                            <Choice
                                active={template.buttons === 'neutral'}
                                onClick={() => onChange({ buttons: 'neutral' })}
                            >
                                Neutres
                            </Choice>
                        </div>
                    </fieldset>
                    <fieldset className="grid gap-2">
                        <legend className="mb-2 text-sm font-medium">
                            Fonds
                        </legend>
                        <div className="grid grid-cols-2 gap-2">
                            <Choice
                                active={template.surface === 'neutral'}
                                onClick={() => onChange({ surface: 'neutral' })}
                            >
                                Neutres
                            </Choice>
                            <Choice
                                active={template.surface === 'tinted'}
                                onClick={() => onChange({ surface: 'tinted' })}
                            >
                                Teintés
                            </Choice>
                        </div>
                    </fieldset>
                </div>

                <div className="grid gap-2">
                    <div className="flex items-center justify-between">
                        <Label htmlFor="template-radius">Arrondi des angles</Label>
                        <span className="text-sm text-muted-foreground tabular-nums">
                            {Math.round(template.radius * 16)} px
                        </span>
                    </div>
                    <input
                        id="template-radius"
                        type="range"
                        min={TEMPLATE_RADIUS_MIN}
                        max={TEMPLATE_RADIUS_MAX}
                        step={0.125}
                        value={template.radius}
                        onChange={(event) =>
                            onChange({ radius: Number(event.target.value) })
                        }
                        className="w-full accent-primary"
                    />
                </div>

                <fieldset className="grid gap-2">
                    <legend className="mb-2 text-sm font-medium">Police</legend>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {(Object.keys(templateFontLabels) as TemplateFont[]).map(
                            (font) => (
                                <Choice
                                    key={font}
                                    active={template.font === font}
                                    onClick={() => onChange({ font })}
                                    style={{ fontFamily: fontFamilies[font] }}
                                >
                                    {templateFontLabels[font]}
                                </Choice>
                            ),
                        )}
                    </div>
                </fieldset>
            </div>

            <LivePreview />
        </div>
    );
}

export function AppearanceTemplateSettings({
    template: selectedId,
    templates,
    theme,
    onChange,
    onConfirmationChange,
}: Props) {
    const dark = useDarkPreview(theme);
    const selected = findTemplate(selectedId, templates);
    const editing = templates.find(({ id }) => id === selectedId);
    const canCreate = templates.length < MAX_CUSTOM_TEMPLATES;

    const select = (id: string) => onChange({ template: id, templates });

    const create = () => {
        if (!canCreate) return;
        const copy: AppearanceTemplate = {
            ...selected,
            id: newCustomTemplateId(),
            name: editing ? `${selected.name} (copie)` : `Mon ${selected.name}`,
        };
        onChange({ template: copy.id, templates: [...templates, copy] });
    };

    const update = (patch: Partial<AppearanceTemplate>) => {
        if (!editing) return;
        onChange({
            template: selectedId,
            templates: templates.map((template) =>
                template.id === editing.id ? { ...template, ...patch } : template,
            ),
        });
    };

    const remove = async (template: AppearanceTemplate) => {
        const confirmed = await confirmDelete({
            name: template.name,
            title: 'Supprimer ce modèle ?',
            preference: 'deleteAppearanceTemplate',
        });
        if (!confirmed) return;
        onConfirmationChange?.(
            'deleteAppearanceTemplate',
            shouldConfirm('deleteAppearanceTemplate'),
        );
        onChange({
            template:
                selectedId === template.id ? PRESET_TEMPLATES[0].id : selectedId,
            templates: templates.filter(({ id }) => id !== template.id),
        });
    };

    return (
        <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                <div className="grid gap-1.5">
                    <CardTitle>Modèle</CardTitle>
                    <CardDescription>
                        Couleurs, arrondis et police de toute l’application.
                        Partez d’un modèle prédéfini ou fabriquez le vôtre.
                    </CardDescription>
                </div>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={addButtonClass}
                    disabled={!canCreate}
                    title={
                        canCreate
                            ? `Créer un modèle à partir de « ${selected.name} »`
                            : `${MAX_CUSTOM_TEMPLATES} modèles personnels au maximum`
                    }
                    onClick={create}
                >
                    <AddIcon />
                    Nouveau modèle
                </Button>
            </CardHeader>
            <CardContent className="grid gap-6">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {PRESET_TEMPLATES.map((template) => (
                        <TemplateCard
                            key={template.id}
                            template={template}
                            dark={dark}
                            active={template.id === selectedId}
                            onSelect={() => select(template.id)}
                        />
                    ))}
                </div>

                <div className="grid gap-3">
                    <div className="text-sm font-medium">Mes modèles</div>
                    {templates.length === 0 ? (
                        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                            Aucun modèle personnel. « Nouveau modèle » copie le
                            modèle sélectionné pour que vous l’ajustiez.
                        </p>
                    ) : (
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                            {templates.map((template) => (
                                <TemplateCard
                                    key={template.id}
                                    template={template}
                                    dark={dark}
                                    active={template.id === selectedId}
                                    onSelect={() => select(template.id)}
                                    actions={
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="destructive-outline"
                                            className="size-7 bg-background"
                                            title="Supprimer"
                                            aria-label={`Supprimer le modèle ${template.name}`}
                                            onClick={() => void remove(template)}
                                        >
                                            <DeleteIcon className="size-3.5" />
                                        </Button>
                                    }
                                />
                            ))}
                        </div>
                    )}
                </div>

                {editing ? (
                    <TemplateEditor template={editing} onChange={update} />
                ) : (
                    <p className="text-sm text-muted-foreground">
                        Les modèles prédéfinis ne se modifient pas : créez un
                        nouveau modèle pour l’ajuster.
                    </p>
                )}
            </CardContent>
        </Card>
    );
}
