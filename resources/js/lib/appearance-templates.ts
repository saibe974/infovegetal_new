/**
 * Modèles d'apparence : prédéfinis (lecture seule) ou fabriqués par
 * l'utilisateur. Un modèle ne contient que des valeurs contrôlées (couleurs
 * hexadécimales, nombres, énumérations) : la feuille de style générée ne
 * reçoit jamais de texte libre.
 */

export type TemplateButtons = 'accent' | 'neutral';
export type TemplateSurface = 'neutral' | 'tinted';
export type TemplateFont = 'system' | 'instrument' | 'serif';

export type AppearanceTemplate = {
    id: string;
    name: string;
    /** Couleur d'accent en mode clair. */
    accent: string;
    /** Couleur d'accent en mode sombre. */
    accentDark: string;
    /** Boutons principaux dans la couleur d'accent ou neutres (noir / blanc). */
    buttons: TemplateButtons;
    /** Fonds neutres, ou légèrement teintés par l'accent. */
    surface: TemplateSurface;
    /** Arrondi des angles, en rem. */
    radius: number;
    font: TemplateFont;
};

export const MAX_CUSTOM_TEMPLATES = 12;
export const TEMPLATE_RADIUS_MIN = 0;
export const TEMPLATE_RADIUS_MAX = 1.5;
export const DEFAULT_TEMPLATE_ID = 'brand';

/** Garder en phase avec AppearanceController::PRESET_TEMPLATES. */
export const PRESET_TEMPLATES: AppearanceTemplate[] = [
    {
        id: 'brand',
        name: 'InfoVegetal',
        accent: '#9c0060',
        accentDark: '#c6e300',
        buttons: 'neutral',
        surface: 'neutral',
        radius: 0.625,
        font: 'system',
    },
    {
        id: 'green',
        name: 'Forêt',
        accent: '#16835d',
        accentDark: '#3fbf8a',
        buttons: 'accent',
        surface: 'neutral',
        radius: 0.625,
        font: 'system',
    },
    {
        id: 'blue',
        name: 'Océan',
        accent: '#2563eb',
        accentDark: '#60a5fa',
        buttons: 'accent',
        surface: 'neutral',
        radius: 0.625,
        font: 'system',
    },
    {
        id: 'neutral',
        name: 'Graphite',
        accent: '#52525b',
        accentDark: '#d4d4d8',
        buttons: 'accent',
        surface: 'neutral',
        radius: 0.625,
        font: 'system',
    },
    {
        id: 'terracotta',
        name: 'Terre cuite',
        accent: '#c2410c',
        accentDark: '#fb923c',
        buttons: 'accent',
        surface: 'tinted',
        radius: 0.75,
        font: 'instrument',
    },
    {
        id: 'lavender',
        name: 'Lavande',
        accent: '#7c3aed',
        accentDark: '#a78bfa',
        buttons: 'accent',
        surface: 'tinted',
        radius: 1,
        font: 'instrument',
    },
    {
        id: 'workshop',
        name: 'Atelier',
        accent: '#0f766e',
        accentDark: '#2dd4bf',
        buttons: 'accent',
        surface: 'neutral',
        radius: 0.25,
        font: 'instrument',
    },
];

export const PRESET_TEMPLATE_IDS = PRESET_TEMPLATES.map(({ id }) => id);

export const templateFontLabels: Record<TemplateFont, string> = {
    system: 'Système',
    instrument: 'Instrument Sans',
    serif: 'Serif',
};

const fontStacks: Record<TemplateFont, string> = {
    system: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'",
    instrument:
        "'Instrument Sans', ui-sans-serif, system-ui, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'",
    serif: "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif",
};

const HEX = /^#[0-9a-f]{6}$/i;
const CUSTOM_ID = /^custom-[a-z0-9]{4,32}$/;

export const isHexColor = (value: unknown): value is string =>
    typeof value === 'string' && HEX.test(value);

export const isCustomTemplateId = (value: unknown): value is string =>
    typeof value === 'string' && CUSTOM_ID.test(value);

export function newCustomTemplateId(): string {
    return `custom-${Math.random().toString(36).slice(2, 10).padEnd(6, '0')}`;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** Modèle personnalisé valide, ou null. */
export function normalizeTemplate(value: unknown): AppearanceTemplate | null {
    if (!isRecord(value) || !isCustomTemplateId(value.id)) return null;

    const base = PRESET_TEMPLATES[0];
    const radius = Number(value.radius);
    const name =
        typeof value.name === 'string' && value.name.trim() !== ''
            ? value.name.trim().slice(0, 40)
            : 'Mon modèle';

    return {
        id: value.id,
        name,
        accent: isHexColor(value.accent)
            ? value.accent.toLowerCase()
            : base.accent,
        accentDark: isHexColor(value.accentDark)
            ? value.accentDark.toLowerCase()
            : base.accentDark,
        buttons: value.buttons === 'neutral' ? 'neutral' : 'accent',
        surface: value.surface === 'tinted' ? 'tinted' : 'neutral',
        radius: Number.isFinite(radius)
            ? Math.min(
                  TEMPLATE_RADIUS_MAX,
                  Math.max(TEMPLATE_RADIUS_MIN, Math.round(radius * 100) / 100),
              )
            : base.radius,
        font:
            value.font === 'instrument' || value.font === 'serif'
                ? value.font
                : 'system',
    };
}

export function findTemplate(
    id: string,
    customTemplates: AppearanceTemplate[],
): AppearanceTemplate {
    return (
        PRESET_TEMPLATES.find((template) => template.id === id) ??
        customTemplates.find((template) => template.id === id) ??
        PRESET_TEMPLATES[0]
    );
}

/** Luminance relative (WCAG) d'une couleur hexadécimale. */
function luminance(hex: string): number {
    const channel = (offset: number) => {
        const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
        return value <= 0.03928
            ? value / 12.92
            : ((value + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** Texte lisible sur la couleur donnée. */
export function readableOn(hex: string): string {
    return luminance(hex) > 0.4 ? 'oklch(0.16 0 0)' : 'oklch(0.99 0 0)';
}

const mix = (color: string, percent: number, base: string) =>
    `color-mix(in oklab, ${color} ${percent}%, ${base})`;

function modeVariables(
    template: AppearanceTemplate,
    dark: boolean,
): Record<string, string> {
    const accent = dark ? template.accentDark : template.accent;
    const variables: Record<string, string> = {
        '--brand-main': accent,
        '--brand-main-hover': dark
            ? mix(accent, 80, 'white')
            : mix(accent, 82, 'black'),
    };

    if (template.buttons === 'accent') {
        Object.assign(variables, {
            '--primary': accent,
            '--primary-foreground': readableOn(accent),
            '--ring': mix(accent, 70, dark ? 'black' : 'white'),
            '--sidebar-primary': accent,
            '--sidebar-primary-foreground': readableOn(accent),
            '--sidebar-ring': mix(accent, 70, dark ? 'black' : 'white'),
        });
    }

    if (template.surface === 'tinted') {
        const surfaces: Array<[string, number, string]> = dark
            ? [
                  ['--background', 5, 'oklch(0.145 0 0)'],
                  ['--card', 6, 'oklch(0.205 0 0)'],
                  ['--popover', 6, 'oklch(0.269 0 0)'],
                  ['--secondary', 8, 'oklch(0.269 0 0)'],
                  ['--muted', 8, 'oklch(0.269 0 0)'],
                  ['--accent', 10, 'oklch(0.371 0 0)'],
                  ['--border', 10, 'oklch(0.275 0 0)'],
                  ['--input', 10, 'oklch(0.325 0 0)'],
                  ['--sidebar', 7, 'oklch(0.205 0 0)'],
                  ['--sidebar-accent', 10, 'oklch(0.269 0 0)'],
                  ['--sidebar-border', 10, 'oklch(0.275 0 0)'],
              ]
            : [
                  ['--background', 2, 'oklch(1 0 0)'],
                  ['--secondary', 6, 'oklch(0.97 0 0)'],
                  ['--muted', 6, 'oklch(0.97 0 0)'],
                  ['--accent', 8, 'oklch(0.97 0 0)'],
                  ['--border', 10, 'oklch(0.922 0 0)'],
                  ['--input', 10, 'oklch(0.922 0 0)'],
                  ['--sidebar', 5, 'oklch(0.985 0 0)'],
                  ['--sidebar-accent', 8, 'oklch(0.97 0 0)'],
                  ['--sidebar-border', 10, 'oklch(0.922 0 0)'],
              ];
        surfaces.forEach(([name, percent, base]) => {
            variables[name] = mix(accent, percent, base);
        });
    }

    return variables;
}

const block = (selector: string, variables: Record<string, string>) =>
    `${selector}{${Object.entries(variables)
        .map(([name, value]) => `${name}:${value};`)
        .join('')}}`;

/**
 * Feuille de style du modèle. Les sélecteurs `html[data-template]` passent
 * devant `:root` et `.dark` d'app.css. Le modèle InfoVegetal d'origine ne
 * surcharge rien : l'application garde exactement son rendu par défaut.
 */
export function templateStylesheet(template: AppearanceTemplate): string {
    if (template.id === DEFAULT_TEMPLATE_ID) return '';

    const shared = {
        '--radius': `${template.radius}rem`,
        '--font-sans': fontStacks[template.font],
    };

    return [
        block('html[data-template]', {
            ...shared,
            ...modeVariables(template, false),
        }),
        block('html.dark[data-template]', modeVariables(template, true)),
    ].join('\n');
}

const STYLE_ELEMENT_ID = 'appearance-template';

export function applyTemplate(template: AppearanceTemplate): void {
    if (typeof document === 'undefined') return;

    const root = document.documentElement;
    root.dataset.template = template.id;
    delete root.dataset.accent;

    let style = document.getElementById(STYLE_ELEMENT_ID);
    if (!style) {
        style = document.createElement('style');
        style.id = STYLE_ELEMENT_ID;
        document.head.appendChild(style);
    }
    const css = templateStylesheet(template);
    if (style.textContent !== css) style.textContent = css;
}
