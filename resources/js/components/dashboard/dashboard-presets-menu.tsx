import { useEffect, useState } from 'react';
import { confirmAction, confirmDelete } from '@/components/confirm-dialog';
import { SaveButton } from '@/components/save-button';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
    deleteDashboardPreset,
    roleRank,
    saveDashboardPreset,
    type DashboardAccess,
    type DashboardPreset,
    type DashboardWidgetConfig,
} from '@/lib/dashboard-preferences';
import { useI18n } from '@/lib/i18n';
import { AddIcon, DeleteIcon, EditIcon, SaveIcon } from '@/lib/icons';
import { LayoutDashboard } from 'lucide-react';
import { toast } from 'sonner';

type Props = {
    access: DashboardAccess;
    presets: DashboardPreset[];
    onPresetsChange: (presets: DashboardPreset[]) => void;
    /** Agencement courant de l'utilisateur, au format enregistré. */
    current: () => DashboardWidgetConfig[];
    /** Remplace l'agencement de l'utilisateur. */
    onApply: (widgets: DashboardWidgetConfig[]) => void;
};

/** Agencements du dashboard : gestion complète pour les dev, simple choix pour les autres. */
export function DashboardPresetsMenu(props: Props) {
    return props.access.canManage ? <ManagePresetsMenu {...props} /> : <ChoosePresetMenu {...props} />;
}

function useApply(onApply: Props['onApply']) {
    const { t } = useI18n();

    return async (preset: DashboardPreset) => {
        const ok = await confirmAction({
            title: t('Apply this layout?'),
            description: t('Your widgets will be replaced by the layout « :role ».').replace(':role', preset.name),
            confirmLabel: t('Apply'),
        });
        if (ok) onApply(preset.widgets);
    };
}

/** Autres rôles : les agencements de leur rôle et des rôles inférieurs, par nom. */
function ChoosePresetMenu({ presets, onApply }: Props) {
    const { t } = useI18n();
    const apply = useApply(onApply);

    if (presets.length === 0) return null;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                    <LayoutDashboard data-slot="icon" />
                    {t('Layouts')}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-56">
                {presets.map((preset, index) => (
                    <DropdownMenuItem key={preset.id} onSelect={() => void apply(preset)}>
                        <span className="flex-1">{preset.name}</span>
                        {index === 0 && <span className="text-xs text-muted-foreground">{t('Default')}</span>}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

type Editing = { id: number | null; role: string; name: string; withWidgets: boolean };

/** Widgets écartés d'un agencement : ceux dont le rôle minimum est au-dessus du rôle de l'agencement. */
type Dropped = Array<{ title: string; minRole: string }>;

/** « Transporteurs (admin), Utilisateurs (commercial) ». */
function droppedLabel(dropped: Dropped, t: (key: string) => string) {
    return dropped.map((w) => `${t(w.title)} (${t(w.minRole)})`).join(', ');
}

/** Dev : créer, appliquer, remplacer, renommer et supprimer les agencements de chaque rôle. */
function ManagePresetsMenu({ access, presets, onPresetsChange, current, onApply }: Props) {
    const { t } = useI18n();
    const apply = useApply(onApply);
    const [editing, setEditing] = useState<Editing | null>(null);

    // Même règle que le serveur (DashboardAccessService::filter) : prévenir avant qu'il n'écarte.
    const droppedFor = (values: Editing): Dropped => {
        const widgets = values.withWidgets ? current() : (presets.find((p) => p.id === values.id)?.widgets ?? []);
        const rank = roleRank(access.roles, values.role);
        return widgets.flatMap((w) => {
            const minRole = access.minRoles[w.type];
            return minRole && rank < roleRank(access.roles, minRole) ? [{ title: w.title, minRole }] : [];
        });
    };

    const store = (preset: DashboardPreset) => {
        const exists = presets.some((p) => p.id === preset.id);
        onPresetsChange(exists ? presets.map((p) => (p.id === preset.id ? preset : p)) : [...presets, preset]);
    };

    const submit = async (values: Editing) => {
        try {
            store(
                await saveDashboardPreset(values.id, {
                    role: values.role,
                    name: values.name,
                    ...(values.withWidgets ? { widgets: current() } : {}),
                }),
            );
            setEditing(null);
            toast.success(t('Layout « :role » saved.').replace(':role', values.name));
            const dropped = droppedFor(values);
            if (dropped.length > 0) {
                toast.warning(t('Left out of « :name », reserved to a higher role: :widgets').replace(':name', values.name).replace(':widgets', droppedLabel(dropped, t)), {
                    duration: 10000,
                });
            }
        } catch {
            toast.error(t('Unable to save the layout.'));
        }
    };

    const replace = async (preset: DashboardPreset) => {
        const ok = await confirmAction({
            title: t('Replace the layout « :role »?').replace(':role', preset.name),
            description: t('Its widgets will be replaced by yours. Widgets above its role are left out.'),
            confirmLabel: t('Replace'),
        });
        if (ok) await submit({ id: preset.id, role: preset.role, name: preset.name, withWidgets: true });
    };

    const remove = async (preset: DashboardPreset) => {
        if (!(await confirmDelete({ name: preset.name, preference: 'deleteDashboardPreset' }))) return;
        try {
            await deleteDashboardPreset(preset.id);
            onPresetsChange(presets.filter((p) => p.id !== preset.id));
        } catch {
            toast.error(t('Unable to delete the layout.'));
        }
    };

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm">
                        <LayoutDashboard data-slot="icon" />
                        {t('Layouts')}
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-64">
                    <DropdownMenuItem
                        onSelect={() => setEditing({ id: null, role: access.role ?? access.roles[0] ?? '', name: '', withWidgets: true })}
                    >
                        <AddIcon />
                        {t('Save my layout as a new layout')}
                    </DropdownMenuItem>

                    {[...access.roles].reverse().map((role) => {
                        const ofRole = presets.filter((p) => p.role === role);
                        return (
                            <div key={role}>
                                <DropdownMenuSeparator />
                                <DropdownMenuLabel className="text-xs text-muted-foreground">{t(role)}</DropdownMenuLabel>
                                {ofRole.length === 0 && (
                                    <DropdownMenuItem disabled className="text-xs">
                                        {t('None')}
                                    </DropdownMenuItem>
                                )}
                                {ofRole.map((preset, index) => (
                                    <DropdownMenuSub key={preset.id}>
                                        <DropdownMenuSubTrigger>
                                            <span className="flex-1">{preset.name}</span>
                                            <span className="text-xs text-muted-foreground">
                                                {index === 0 ? t('Default') : t(':count widgets').replace(':count', String(preset.widgets.length))}
                                            </span>
                                        </DropdownMenuSubTrigger>
                                        <DropdownMenuSubContent>
                                            <DropdownMenuItem onSelect={() => void apply(preset)}>
                                                <LayoutDashboard />
                                                {t('Apply to my dashboard')}
                                            </DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => void replace(preset)}>
                                                <SaveIcon />
                                                {t('Replace with my layout')}
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                                onSelect={() => setEditing({ id: preset.id, role: preset.role, name: preset.name, withWidgets: false })}
                                            >
                                                <EditIcon />
                                                {t('Rename')}
                                            </DropdownMenuItem>
                                            <DropdownMenuItem variant="destructive" onSelect={() => void remove(preset)}>
                                                <DeleteIcon />
                                                {t('Delete')}
                                            </DropdownMenuItem>
                                        </DropdownMenuSubContent>
                                    </DropdownMenuSub>
                                ))}
                            </div>
                        );
                    })}
                </DropdownMenuContent>
            </DropdownMenu>

            <PresetDialog
                editing={editing}
                droppedFor={droppedFor}
                roles={access.roles}
                presets={presets}
                onClose={() => setEditing(null)}
                onSubmit={submit}
            />
        </>
    );
}

/** Nom et rôle d'un agencement (création ou renommage). */
function PresetDialog({
    editing,
    roles,
    presets,
    droppedFor,
    onClose,
    onSubmit,
}: {
    editing: Editing | null;
    droppedFor: (values: Editing) => Dropped;
    roles: string[];
    presets: DashboardPreset[];
    onClose: () => void;
    onSubmit: (values: Editing) => Promise<void>;
}) {
    const { t } = useI18n();
    const [draft, setDraft] = useState<Editing | null>(editing);
    const [saving, setSaving] = useState(false);

    useEffect(() => setDraft(editing), [editing]);

    const name = draft?.name.trim() ?? '';
    const taken = !!draft && presets.some((p) => p.id !== draft.id && p.role === draft.role && p.name === name);
    const changed = !!draft && !!editing && (editing.id === null || name !== editing.name || draft.role !== editing.role);
    const canSave = changed && name.length > 0 && !taken && !saving;

    const save = async () => {
        if (!draft || !canSave) return;
        setSaving(true);
        await onSubmit({ ...draft, name });
        setSaving(false);
    };

    return (
        <Dialog open={!!editing} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{editing?.id === null ? t('New layout') : t('Rename the layout')}</DialogTitle>
                    <DialogDescription>
                        {t('Users see the layouts of their role and of lower roles. The first layout of a role is its default.')}
                    </DialogDescription>
                </DialogHeader>
                {draft && (
                    <form
                        className="flex flex-col gap-4"
                        onSubmit={(event) => {
                            event.preventDefault();
                            void save();
                        }}
                    >
                        <div className="grid gap-1.5">
                            <Label htmlFor="dashboard-preset-name">{t('Name')}</Label>
                            <Input
                                id="dashboard-preset-name"
                                value={draft.name}
                                maxLength={100}
                                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                                autoFocus
                            />
                            {taken && <span className="text-xs text-destructive">{t('A layout of this role already has this name.')}</span>}
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="dashboard-preset-role">{t('Role')}</Label>
                            <Select value={draft.role} onValueChange={(role) => setDraft({ ...draft, role })}>
                                <SelectTrigger id="dashboard-preset-role">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {[...roles].reverse().map((role) => (
                                        <SelectItem key={role} value={role}>
                                            {t(role)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {(() => {
                                const dropped = droppedFor(draft);
                                return dropped.length > 0 ? (
                                    <span className="text-xs text-amber-600 dark:text-amber-400">
                                        {t('Will be left out, reserved to a higher role: :widgets').replace(':widgets', droppedLabel(dropped, t))}
                                    </span>
                                ) : null;
                            })()}
                        </div>
                        <DialogFooter className="gap-2">
                            <Button type="button" variant="outline" size="sm" onClick={onClose}>
                                {t('Cancel')}
                            </Button>
                            <SaveButton type="submit" size="sm" dirty={canSave}>
                                <SaveIcon />
                                {t('Save')}
                            </SaveButton>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
