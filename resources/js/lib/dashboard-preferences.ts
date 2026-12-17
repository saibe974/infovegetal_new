import type { LayoutItem } from 'react-grid-layout';
import type { WidgetSettings } from '@/components/dashboard/widget-settings';

export type DashboardWidgetConfig = {
    id: string;
    type: string;
    title: string;
    x: number;
    y: number;
    w: number;
    h: number;
    settings?: WidgetSettings;
};

export type DashboardLayoutPayload = DashboardWidgetConfig[];

const ENDPOINT = '/settings/dashboard-layout';

const MAX_SETTINGS = 30;

function normalizeSettings(value: unknown): WidgetSettings | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
    const entries = Object.entries(value as Record<string, unknown>)
        .filter(
            (entry): entry is [string, string | number | boolean] =>
                typeof entry[1] === 'boolean' ||
                (typeof entry[1] === 'number' && Number.isFinite(entry[1])) ||
                (typeof entry[1] === 'string' && entry[1].length <= 255),
        )
        .slice(0, MAX_SETTINGS);
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

export function normalizeDashboardLayout(value: unknown): DashboardLayoutPayload {
    if (!Array.isArray(value)) return [];
    return value
        .filter(
            (item): item is DashboardWidgetConfig =>
                !!item &&
                typeof item === 'object' &&
                typeof (item as DashboardWidgetConfig).id === 'string' &&
                typeof (item as DashboardWidgetConfig).type === 'string',
        )
        .map((item) => {
            const settings = normalizeSettings(item.settings);
            return {
                id: item.id,
                type: item.type,
                title: typeof item.title === 'string' ? item.title : item.type,
                x: Number(item.x) || 0,
                y: Number(item.y) || 0,
                w: Math.min(12, Math.max(1, Number(item.w) || 6)),
                h: Math.max(1, Number(item.h) || 4),
                ...(settings ? { settings } : {}),
            };
        });
}

/** Agencement nommé d'un rôle ; le premier d'un rôle est son agencement par défaut. */
export type DashboardPreset = {
    id: number;
    role: string;
    name: string;
    widgets: DashboardWidgetConfig[];
};

/** Rôles du plus bas au plus haut, et réglages d'accès de la page dashboard. */
export type DashboardAccess = {
    role: string | null;
    roles: string[];
    /** type de widget => rôle minimum (null ou absent : tout le monde). */
    minRoles: Record<string, string | null>;
    /** Réglages globaux (agencements, rôles minimum) : dev uniquement. */
    canManage: boolean;
    /** Dev : tous les agencements ; autres : ceux de leur rôle et des rôles inférieurs. */
    presets: DashboardPreset[];
    /** Agencement du rôle de l'utilisateur (ou du premier rôle inférieur qui en a un). */
    defaultLayout: DashboardWidgetConfig[] | null;
};

export function roleRank(roles: string[], role: string | null | undefined): number {
    return role ? roles.indexOf(role) : -1;
}

export function widgetAllowed(access: DashboardAccess, type: string): boolean {
    const min = access.minRoles[type];
    return !min || roleRank(access.roles, access.role) >= roleRank(access.roles, min);
}

async function send(method: 'POST' | 'PUT' | 'DELETE', url: string, body?: unknown): Promise<unknown> {
    const csrf = document.head.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content;
    const response = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            ...(csrf ? { 'X-CSRF-TOKEN': csrf } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    if (!response.ok) throw new Error(`Request failed: ${method} ${url}`);
    return response.json();
}

export async function saveDashboardLayout(widgets: DashboardLayoutPayload): Promise<void> {
    await send('PUT', ENDPOINT, { widgets: normalizeDashboardLayout(widgets) });
}

function normalizePreset(value: unknown): DashboardPreset {
    const preset = value as DashboardPreset;
    return { id: Number(preset.id), role: String(preset.role), name: String(preset.name), widgets: normalizeDashboardLayout(preset.widgets) };
}

/**
 * Crée (id null) ou modifie un agencement ; sans `widgets`, ses widgets ne changent pas.
 * Le serveur retire les widgets au-dessus du rôle. Erreur 422 si le nom existe déjà pour ce rôle.
 */
export async function saveDashboardPreset(
    id: number | null,
    values: { role: string; name: string; widgets?: DashboardLayoutPayload },
): Promise<DashboardPreset> {
    const body = { role: values.role, name: values.name, ...(values.widgets ? { widgets: normalizeDashboardLayout(values.widgets) } : {}) };
    const data = (await (id === null
        ? send('POST', '/settings/dashboard-presets', body)
        : send('PUT', `/settings/dashboard-presets/${id}`, body))) as { preset: unknown };
    return normalizePreset(data.preset);
}

export async function deleteDashboardPreset(id: number): Promise<void> {
    await send('DELETE', `/settings/dashboard-presets/${id}`);
}

export async function saveWidgetMinRole(type: string, minRole: string | null): Promise<void> {
    await send('PUT', `/settings/dashboard-widget-roles/${encodeURIComponent(type)}`, { min_role: minRole });
}

export type { LayoutItem };
