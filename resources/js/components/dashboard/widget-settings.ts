/**
 * Paramètres d'un widget de dashboard : valeurs persistées avec le layout
 * (users_meta.dashboard_layout) et schéma décrivant le formulaire d'édition.
 */

export type WidgetSettingValue = string | number | boolean;

export type WidgetSettings = Record<string, WidgetSettingValue>;

type FieldBase = {
    key: string;
    /** Clé i18n. */
    label: string;
    /** Aide sous le champ (clé i18n). */
    hint?: string;
    /** N'afficher le champ que si cette condition est vraie (ex. colonnes en vue tableau). */
    visibleWhen?: (settings: WidgetSettings) => boolean;
};

export type WidgetSettingField =
    | (FieldBase & { type: 'select'; options: Array<{ value: string; label: string }> })
    | (FieldBase & { type: 'number'; min: number; max: number; step?: number })
    | (FieldBase & { type: 'boolean' });

export type WidgetSettingsSchema = {
    fields: WidgetSettingField[];
    defaults: WidgetSettings;
};

/** Champ « Affichage » commun : l'option par défaut est la première. */
export function viewField(options: Array<{ value: string; label: string }>): WidgetSettingField {
    return { key: 'view', label: 'Display', type: 'select', options };
}

/** Nombre affiché d'abord quand le nombre à afficher vaut 0 (« tout »). */
export const WIDGET_PREVIEW_COUNT = 10;

/**
 * Champ « Nombre à afficher » commun (clé `limit`) : 0 = tout, c.-à-d. les
 * WIDGET_PREVIEW_COUNT premiers puis un bouton « Afficher tout » dans le widget.
 */
export function limitField(label: string, max = 50): WidgetSettingField {
    return { key: 'limit', label, type: 'number', min: 0, max, hint: '0 = all: the first 10, then « Show all »' };
}

export const VIEW_OPTIONS = {
    list: { value: 'list', label: 'List' },
    cards: { value: 'cards', label: 'Cards' },
    table: { value: 'table', label: 'Table' },
} as const;

/** Complète les valeurs enregistrées avec les défauts, en ignorant les valeurs hors schéma. */
export function resolveSettings(schema: WidgetSettingsSchema | undefined, stored?: WidgetSettings): WidgetSettings {
    if (!schema) return {};
    const result: WidgetSettings = { ...schema.defaults };
    for (const field of schema.fields) {
        const value = stored?.[field.key];
        if (value === undefined) continue;
        if (field.type === 'boolean' && typeof value === 'boolean') {
            result[field.key] = value;
        } else if (field.type === 'number' && typeof value === 'number' && Number.isFinite(value)) {
            result[field.key] = Math.min(field.max, Math.max(field.min, Math.round(value)));
        } else if (field.type === 'select' && field.options.some((o) => o.value === value)) {
            result[field.key] = value;
        }
    }
    return result;
}

export function settingString(settings: WidgetSettings, key: string, fallback: string): string {
    const value = settings[key];
    return typeof value === 'string' ? value : fallback;
}

export function settingNumber(settings: WidgetSettings, key: string, fallback: number): number {
    const value = settings[key];
    return typeof value === 'number' ? value : fallback;
}

export function settingBool(settings: WidgetSettings, key: string, fallback: boolean): boolean {
    const value = settings[key];
    return typeof value === 'boolean' ? value : fallback;
}
