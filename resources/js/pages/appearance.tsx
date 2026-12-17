import HeadingSmall from '@/components/heading-small';
import { SaveIcon } from '@/lib/icons';
import {
    AppearanceConfirmationSettings,
    AppearanceGeneralSettings,
    AppearancePageSettings,
} from '@/components/settings/appearance-options';
import {
    AppearanceTemplateSettings,
    type TemplateSelection,
} from '@/components/settings/appearance-templates';
import { SaveButton } from '@/components/save-button';
import { Button } from '@/components/ui/button';
import AppLayout from '@/layouts/app-layout';
import {
    applyDisplayPreferences,
    defaultDisplayPreferences,
    getAccessiblePreferencePages,
    getStoredDisplayPreferences,
    storeDisplayPreferences,
    type ConfirmationKey,
    type DisplayPreferences,
    type PreferencePage,
} from '@/lib/display-preferences';
import type { BreadcrumbItem, SharedData } from '@/types';
import { Head, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Apparence', href: '/appearance' },
];

export default function GuestAppearance() {
    const { auth } = usePage<SharedData>().props;
    const visiblePages = getAccessiblePreferencePages(auth.user);
    const [preferences, setPreferences] = useState<DisplayPreferences>(() =>
        getStoredDisplayPreferences('local'),
    );
    const [savedPreferences, setSavedPreferences] =
        useState<DisplayPreferences>(() =>
            getStoredDisplayPreferences('local'),
        );
    const [saving, setSaving] = useState(false);
    const dirty =
        JSON.stringify(preferences) !== JSON.stringify(savedPreferences);

    useEffect(() => {
        applyDisplayPreferences(preferences);
    }, [preferences]);

    const updateGeneral = <K extends keyof DisplayPreferences['general']>(
        key: K,
        value: DisplayPreferences['general'][K],
    ) => {
        setPreferences((prev) => ({
            ...prev,
            general: { ...prev.general, [key]: value },
        }));
    };

    const updatePage = (
        page: PreferencePage,
        patch: Partial<DisplayPreferences['pages'][PreferencePage]>,
    ) => {
        setPreferences((prev) => ({
            ...prev,
            pages: { ...prev.pages, [page]: { ...prev.pages[page], ...patch } },
        }));
    };

    const updateTemplates = ({ template, templates }: TemplateSelection) => {
        setPreferences((prev) => ({
            ...prev,
            general: { ...prev.general, template },
            templates,
        }));
    };

    const updateConfirmation = (key: ConfirmationKey, value: boolean) => {
        setPreferences((prev) => ({
            ...prev,
            confirmations: { ...prev.confirmations, [key]: value },
        }));
    };

    const save = () => {
        setSaving(true);
        storeDisplayPreferences(preferences, 'local');
        applyDisplayPreferences(preferences);
        setSavedPreferences(structuredClone(preferences));
        toast.success('Préférences enregistrées sur cet appareil');
        setSaving(false);
    };

    // Les modèles personnels sont conservés : seule leur sélection est réinitialisée.
    const reset = () =>
        setPreferences((prev) => ({
            ...structuredClone(defaultDisplayPreferences),
            templates: prev.templates,
        }));

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Apparence" />

            <div className="space-y-5 py-4">
                <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
                    <div className="flex items-end justify-between px-1">
                        <HeadingSmall
                            title="Paramètres d'apparence"
                            description="Personnalisez l'interface. Les préférences sont enregistrées sur cet appareil."
                        />
                        <div className="flex shrink-0 gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={reset}
                                disabled={saving}
                            >
                                Réinitialiser
                            </Button>
                            <SaveButton
                                size="sm"
                                onClick={save}
                                dirty={dirty}
                                saving={saving}
                            >
                                <SaveIcon />
                                Enregistrer
                            </SaveButton>
                        </div>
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
        </AppLayout>
    );
}
