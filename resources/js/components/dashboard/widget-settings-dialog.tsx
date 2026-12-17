import { useEffect, useMemo, useState } from 'react';
import { SaveIcon } from '@/lib/icons';
import { SaveButton } from '@/components/save-button';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useI18n } from '@/lib/i18n';
import type { WidgetSettingField, WidgetSettings, WidgetSettingsSchema } from './widget-settings';

export type WidgetSettingsDraft = {
    title: string;
    settings: WidgetSettings;
    /** Rôle minimum du type de widget (réglage global), seulement si `roleOptions` est fourni. */
    minRole?: string | null;
};

type Props = {
    /** Widget en cours d'édition (null = fenêtre fermée). */
    widget: { id: string; title: string; settings: WidgetSettings; schema?: WidgetSettingsSchema; minRole?: string | null } | null;
    /** Rôles proposés pour le rôle minimum (du plus bas au plus haut) ; absent : champ masqué. */
    roleOptions?: string[];
    onClose: () => void;
    onSave: (id: string, draft: WidgetSettingsDraft) => void;
};

/** Valeur du Select pour « tout le monde » (Radix refuse une valeur vide). */
const EVERYONE = '__everyone';

function sameDraft(a: WidgetSettingsDraft, b: WidgetSettingsDraft): boolean {
    if (a.title !== b.title) return false;
    if ((a.minRole ?? null) !== (b.minRole ?? null)) return false;
    const keys = new Set([...Object.keys(a.settings), ...Object.keys(b.settings)]);
    for (const key of keys) {
        if (a.settings[key] !== b.settings[key]) return false;
    }
    return true;
}

export function WidgetSettingsDialog({ widget, roleOptions, onClose, onSave }: Props) {
    const { t } = useI18n();
    const [draft, setDraft] = useState<WidgetSettingsDraft>({ title: '', settings: {} });

    useEffect(() => {
        if (widget) setDraft({ title: widget.title, settings: { ...widget.settings }, minRole: widget.minRole ?? null });
    }, [widget]);

    const initial = useMemo<WidgetSettingsDraft>(
        () => ({ title: widget?.title ?? '', settings: widget?.settings ?? {}, minRole: widget?.minRole ?? null }),
        [widget],
    );
    const dirty = !!widget && !sameDraft(draft, initial);
    const canSave = dirty && draft.title.trim().length > 0;

    const setValue = (key: string, value: WidgetSettings[string]) =>
        setDraft((current) => ({ ...current, settings: { ...current.settings, [key]: value } }));

    const save = () => {
        if (!widget || !canSave) return;
        onSave(widget.id, { title: draft.title.trim(), settings: draft.settings, minRole: draft.minRole ?? null });
    };

    const resetDefaults = () => {
        if (!widget?.schema) return;
        setDraft((current) => ({ ...current, settings: { ...widget.schema!.defaults } }));
    };

    const fields = (widget?.schema?.fields ?? []).filter((field) => !field.visibleWhen || field.visibleWhen(draft.settings));

    return (
        <Dialog open={!!widget} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{t('Widget settings')}</DialogTitle>
                    <DialogDescription>{t('Name, display and options of this widget.')}</DialogDescription>
                </DialogHeader>

                <form
                    className="flex flex-col gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        save();
                    }}
                >
                    <div className="grid gap-1.5">
                        <Label htmlFor="widget-settings-title">{t('Name')}</Label>
                        <Input
                            id="widget-settings-title"
                            value={draft.title}
                            maxLength={255}
                            onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
                            autoFocus
                        />
                    </div>

                    {fields.map((field) => (
                        <SettingField
                            key={field.key}
                            field={field}
                            value={draft.settings[field.key]}
                            onChange={(value) => setValue(field.key, value)}
                        />
                    ))}

                    {roleOptions && roleOptions.length > 0 && (
                        <div className="grid gap-1.5 border-t pt-4">
                            <Label htmlFor="widget-settings-min-role">{t('Minimum role')}</Label>
                            <Select
                                value={draft.minRole ?? EVERYONE}
                                onValueChange={(value) =>
                                    setDraft((current) => ({ ...current, minRole: value === EVERYONE ? null : value }))
                                }
                            >
                                <SelectTrigger id="widget-settings-min-role">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={EVERYONE}>{t('Everyone')}</SelectItem>
                                    {roleOptions.map((role) => (
                                        <SelectItem key={role} value={role}>
                                            {t(role)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <span className="text-xs text-muted-foreground">
                                {t('Applies to every widget of this type, for all users. Lower roles no longer see it.')}
                            </span>
                        </div>
                    )}

                    <DialogFooter className="gap-2 sm:justify-between">
                        {widget?.schema && widget.schema.fields.length > 0 ? (
                            <Button type="button" variant="ghost" size="sm" onClick={resetDefaults}>
                                {t('Restore defaults')}
                            </Button>
                        ) : (
                            <span />
                        )}
                        <div className="flex gap-2">
                            <Button type="button" variant="outline" size="sm" onClick={onClose}>
                                {t('Cancel')}
                            </Button>
                            <SaveButton type="submit" size="sm" dirty={canSave}>
                                <SaveIcon />
                                {t('Save')}
                            </SaveButton>
                        </div>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function SettingField({
    field,
    value,
    onChange,
}: {
    field: WidgetSettingField;
    value: WidgetSettings[string] | undefined;
    onChange: (value: WidgetSettings[string]) => void;
}) {
    const { t } = useI18n();
    const id = `widget-setting-${field.key}`;

    if (field.type === 'boolean') {
        return (
            <label htmlFor={id} className="flex cursor-pointer items-center gap-3 text-sm">
                <Checkbox id={id} checked={value === true} onCheckedChange={(checked) => onChange(checked === true)} />
                {t(field.label)}
            </label>
        );
    }

    if (field.type === 'number') {
        return <NumberSettingField id={id} field={field} value={value} onChange={onChange} />;
    }

    return (
        <div className="grid gap-1.5">
            <Label htmlFor={id}>{t(field.label)}</Label>
            <Select value={typeof value === 'string' ? value : undefined} onValueChange={onChange}>
                <SelectTrigger id={id}>
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    {field.options.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                            {t(option.label)}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );
}

function NumberSettingField({
    id,
    field,
    value,
    onChange,
}: {
    id: string;
    field: Extract<WidgetSettingField, { type: 'number' }>;
    value: WidgetSettings[string] | undefined;
    onChange: (value: number) => void;
}) {
    const { t } = useI18n();
    // Saisie libre, bornée à la sortie du champ : taper « 12 » ne doit pas être corrigé dès le « 1 ».
    const [text, setText] = useState(typeof value === 'number' ? String(value) : '');

    useEffect(() => {
        setText(typeof value === 'number' ? String(value) : '');
    }, [value]);

    const clamp = (raw: string): number | null => {
        const next = Number(raw);
        if (raw.trim() === '' || !Number.isFinite(next)) return null;
        return Math.min(field.max, Math.max(field.min, Math.round(next)));
    };

    return (
        <div className="grid gap-1.5">
            <Label htmlFor={id}>{t(field.label)}</Label>
            <Input
                id={id}
                type="number"
                min={field.min}
                max={field.max}
                step={field.step ?? 1}
                value={text}
                onChange={(event) => {
                    setText(event.target.value);
                    const next = Number(event.target.value);
                    if (event.target.value !== '' && next >= field.min && next <= field.max) onChange(Math.round(next));
                }}
                onBlur={() => {
                    const next = clamp(text);
                    if (next === null) {
                        setText(typeof value === 'number' ? String(value) : '');
                        return;
                    }
                    setText(String(next));
                    onChange(next);
                }}
                className="w-32"
            />
            <span className="text-xs text-muted-foreground">
                {t('Between :min and :max').replace(':min', String(field.min)).replace(':max', String(field.max))}
                {field.hint ? ` · ${t(field.hint)}` : ''}
            </span>
        </div>
    );
}
