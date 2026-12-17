import HeadingSmall from '@/components/heading-small';
import { confirmAction } from '@/components/confirm-dialog';
import {
    AppearanceConfirmationSettings,
    AppearanceGeneralSettings,
    AppearancePageSettings,
} from '@/components/settings/appearance-options';
import {
    AppearanceTemplateSettings,
    type TemplateSelection,
} from '@/components/settings/appearance-templates';
import { AppearanceToolbar } from '@/components/settings/appearance-toolbar';
import AppLayout from '@/layouts/app-layout';
import SettingsLayout from '@/layouts/settings/layout';
import {
    applyDisplayPreferences,
    defaultDisplayPreferences,
    getAccessiblePreferencePages,
    getPreferenceScope,
    getStoredDisplayPreferences,
    normalizeDisplayPreferences,
    previewDisplayPreferences,
    saveAccountDisplayPreferences,
    setPreferenceScope,
    storeDisplayPreferences,
    type ConfirmationKey,
    type DisplayPreferences,
    type PreferencePage,
    type PreferenceScope,
} from '@/lib/display-preferences';
import { useI18n } from '@/lib/i18n';
import { edit as editAdminAppearance } from '@/routes/appearance';
import { edit as editSettingsAppearance } from '@/routes/settings/appearance';
import { type BreadcrumbItem, type SharedData, type User } from '@/types';
import { Head, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

type AppearancePageProps = SharedData & {
    editingUser?: User;
    appearancePreferences?: DisplayPreferences | null;
    userAbilities?: {
        manage_db?: boolean;
        can_access_contracts?: boolean;
        can_manage_promotions?: boolean;
    };
};

const copyPreferences = (preferences: DisplayPreferences): DisplayPreferences =>
    structuredClone(preferences);

export default function Appearance() {
    const { t } = useI18n();
    const { auth, editingUser, appearancePreferences, userAbilities } =
        usePage<AppearancePageProps>().props;
    const userId = editingUser?.id ?? auth.user?.id;
    const isSelf = !editingUser || editingUser.id === auth.user?.id;
    const visiblePages = getAccessiblePreferencePages(
        isSelf ? auth.user : editingUser,
        isSelf
            ? auth.can_manage_promotions
            : (userAbilities?.can_manage_promotions ?? false),
    );
    const [scope, setScope] = useState<PreferenceScope>(() =>
        isSelf ? getPreferenceScope(Boolean(appearancePreferences)) : 'account',
    );
    const initialPreferences = () =>
        isSelf
            ? getStoredDisplayPreferences(scope)
            : normalizeDisplayPreferences(appearancePreferences);
    const [preferences, setPreferences] =
        useState<DisplayPreferences>(initialPreferences);
    const [savedPreferences, setSavedPreferences] =
        useState<DisplayPreferences>(initialPreferences);
    const [saving, setSaving] = useState(false);
    const dirty =
        JSON.stringify(preferences) !== JSON.stringify(savedPreferences);

    useEffect(() => {
        if (isSelf) previewDisplayPreferences(preferences);
    }, [isSelf, preferences]);

    if (!userId) return null;

    const breadcrumbs: BreadcrumbItem[] = [
        {
            title: t('Appearance settings'),
            href: (isSelf
                ? editSettingsAppearance()
                : editAdminAppearance(userId)
            ).url,
        },
    ];

    const updateGeneral = <K extends keyof DisplayPreferences['general']>(
        key: K,
        value: DisplayPreferences['general'][K],
    ) => {
        setPreferences((current) => ({
            ...current,
            general: { ...current.general, [key]: value },
        }));
    };

    const updatePage = (
        page: PreferencePage,
        patch: Partial<DisplayPreferences['pages'][PreferencePage]>,
    ) => {
        setPreferences((current) => ({
            ...current,
            pages: {
                ...current.pages,
                [page]: { ...current.pages[page], ...patch },
            },
        }));
    };

    const updateTemplates = ({ template, templates }: TemplateSelection) => {
        setPreferences((current) => ({
            ...current,
            general: { ...current.general, template },
            templates,
        }));
    };

    const updateConfirmation = (key: ConfirmationKey, value: boolean) => {
        setPreferences((current) => ({
            ...current,
            confirmations: { ...current.confirmations, [key]: value },
        }));
    };

    const selectScope = async (nextScope: PreferenceScope) => {
        if (nextScope === scope) return;
        if (
            dirty &&
            !(await confirmAction({
                title: 'Abandonner les modifications non enregistrées ?',
                confirmLabel: 'Abandonner',
            }))
        ) {
            return;
        }

        const nextPreferences = getStoredDisplayPreferences(nextScope);
        setScope(nextScope);
        setPreferenceScope(nextScope);
        setPreferences(copyPreferences(nextPreferences));
        setSavedPreferences(copyPreferences(nextPreferences));
        applyDisplayPreferences(nextPreferences);
    };

    const save = async () => {
        setSaving(true);
        try {
            if (scope === 'account') {
                await saveAccountDisplayPreferences(
                    preferences,
                    isSelf
                        ? '/settings/appearance'
                        : `/admin/users/${userId}/appearance`,
                );
            } else {
                storeDisplayPreferences(preferences, 'local');
            }

            if (isSelf) {
                setPreferenceScope(scope);
                applyDisplayPreferences(preferences);
            }
            setSavedPreferences(copyPreferences(preferences));
            toast.success(
                scope === 'account'
                    ? 'Préférences enregistrées sur le compte'
                    : 'Préférences enregistrées sur cet appareil',
            );
        } catch {
            toast.error("Les préférences n'ont pas pu être enregistrées");
        } finally {
            setSaving(false);
        }
    };

    // Les modèles personnels sont conservés : seule leur sélection est réinitialisée.
    const reset = () =>
        setPreferences((current) => ({
            ...copyPreferences(defaultDisplayPreferences),
            templates: current.templates,
        }));

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={t('Appearance settings')} />

            <SettingsLayout>
                <div className="space-y-5 py-4">
                    <AppearanceToolbar
                        scope={scope}
                        isSelf={isSelf}
                        userName={editingUser?.name}
                        dirty={dirty}
                        saving={saving}
                        onScopeChange={selectScope}
                        onReset={reset}
                        onSave={save}
                    />

                    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
                        <div className="px-1">
                            <HeadingSmall
                                title={t('Appearance settings')}
                                description="Personnalisez l’interface et choisissez où conserver vos préférences. Les changements s’affichent tout de suite ; enregistrez pour les garder."
                            />
                        </div>

                        <AppearanceTemplateSettings
                            template={preferences.general.template}
                            templates={preferences.templates}
                            theme={preferences.general.theme}
                            onChange={updateTemplates}
                            onConfirmationChange={updateConfirmation}
                        />
                        <AppearanceGeneralSettings
                            preferences={preferences.general}
                            onChange={updateGeneral}
                        />
                        <AppearanceConfirmationSettings
                            confirmations={preferences.confirmations}
                            visiblePages={visiblePages}
                            onChange={updateConfirmation}
                        />
                        <AppearancePageSettings
                            pages={preferences.pages}
                            visiblePages={visiblePages}
                            onChange={updatePage}
                        />
                    </div>
                </div>
            </SettingsLayout>
        </AppLayout>
    );
}
