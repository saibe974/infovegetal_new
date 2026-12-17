/**
 * Briques communes des widgets « liste » du dashboard : chargement JSON avec recherche
 * debouncée, nombre affiché (0 = tout), barre de recherche + compteur, pied « Voir plus ».
 * Voir _docs/dashboard-widgets.md.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { LoadingIcon } from '@/lib/icons';
import { useI18n } from '@/lib/i18n';
import { Link } from '@inertiajs/react';
import { ArrowRightIcon, ChevronsDownIcon, SearchIcon } from 'lucide-react';
import { WIDGET_PREVIEW_COUNT } from './widget-settings';

/** Réponse standard d'un endpoint de widget ; les champs en plus restent lisibles via `data`. */
export type WidgetListResponse<T> = { items: T[]; total: number };

const SEARCH_MIN_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Nombre à demander à l'endpoint selon le réglage `limit` :
 * - `limit` > 0 : ce nombre ; au-delà, le pied propose « Voir plus » vers la page ;
 * - `limit` = 0 (tout) : les WIDGET_PREVIEW_COUNT premiers, puis tout après « Afficher tout ».
 * `requested` vaut 0 pour « tout » : l'endpoint renvoie alors tout (plafonné côté serveur).
 */
export function useWidgetLimit(limit: number) {
    const [expanded, setExpanded] = useState(false);
    const [previous, setPrevious] = useState(limit);
    if (previous !== limit) {
        setPrevious(limit);
        setExpanded(false);
    }

    return {
        requested: limit > 0 ? limit : expanded ? 0 : WIDGET_PREVIEW_COUNT,
        /** « Afficher tout » possible (réglage à 0, pas encore déplié). */
        expandable: limit <= 0 && !expanded,
        expand: () => setExpanded(true),
    };
}

/**
 * Charge la liste d'un widget et gère sa recherche.
 *
 * `url(q)` construit l'URL de l'endpoint (q vide = pas de recherche). La garder stable avec
 * `useCallback` : la liste est rechargée quand elle change (limite, tri… passés en query).
 * `searchEnabled` à false (recherche masquée par les paramètres) recharge la liste complète.
 */
export function useWidgetList<T, R extends WidgetListResponse<T> = WidgetListResponse<T>>(
    url: (q: string) => string,
    searchEnabled = true,
) {
    const [data, setData] = useState<R | null>(null);
    const [loading, setLoading] = useState(true);
    const [search, setSearchValue] = useState('');
    const searchRef = useRef('');
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const abortRef = useRef<AbortController | null>(null);

    const load = useCallback(
        async (q: string) => {
            abortRef.current?.abort();
            const controller = new AbortController();
            abortRef.current = controller;
            setLoading(true);
            try {
                const response = await fetch(url(q), {
                    credentials: 'same-origin',
                    headers: { Accept: 'application/json' },
                    signal: controller.signal,
                });
                if (!response.ok) throw new Error('Request failed');
                setData((await response.json()) as R);
            } catch (error) {
                if ((error as Error)?.name === 'AbortError') return;
                setData(null);
            }
            if (!controller.signal.aborted) setLoading(false);
        },
        [url],
    );

    const effectiveQuery = () => {
        const q = searchEnabled ? searchRef.current.trim() : '';
        return q.length >= SEARCH_MIN_LENGTH ? q : '';
    };

    useEffect(() => {
        void load(effectiveQuery());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, searchEnabled]);

    useEffect(
        () => () => {
            if (timerRef.current) clearTimeout(timerRef.current);
            abortRef.current?.abort();
        },
        [],
    );

    const setSearch = (value: string) => {
        setSearchValue(value);
        searchRef.current = value;
        if (timerRef.current) clearTimeout(timerRef.current);
        const q = value.trim();
        // 1 caractère : on garde la liste affichée.
        if (q.length > 0 && q.length < SEARCH_MIN_LENGTH) return;
        timerRef.current = setTimeout(() => void load(q), SEARCH_DEBOUNCE_MS);
    };

    const items = data?.items ?? [];

    return {
        items,
        total: data?.total ?? 0,
        /** Éléments non affichés. */
        rest: Math.max(0, (data?.total ?? 0) - items.length),
        /** Réponse complète (champs propres à l'endpoint). */
        data,
        loading,
        search,
        /** Recherche réellement appliquée (vide sous 2 caractères), à reporter sur le lien « Voir plus ». */
        query: effectiveQuery(),
        setSearch,
        reload: () => load(effectiveQuery()),
    };
}

/** En-tête : recherche (ou libellé) + chargement + compteur. */
export function WidgetSearchBar({
    showSearch,
    search,
    onSearch,
    loading,
    total,
    label,
}: {
    showSearch: boolean;
    search: string;
    onSearch: (value: string) => void;
    loading: boolean;
    total: number;
    /** Texte à la place de « Total » quand la recherche est masquée. */
    label?: string;
}) {
    const { t } = useI18n();

    return (
        <div className="flex items-center gap-2 px-3 py-2">
            {showSearch ? (
                <div className="relative flex-1">
                    <SearchIcon className="absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        value={search}
                        onChange={(e) => onSearch(e.target.value)}
                        placeholder={t('Search')}
                        className="h-7 pl-7 text-sm"
                    />
                </div>
            ) : (
                <span className="flex-1 text-xs text-muted-foreground">{label ?? t('Total')}</span>
            )}
            {loading && <LoadingIcon className="size-4 animate-spin text-muted-foreground" />}
            <span className="shrink-0 text-xs text-muted-foreground">{total}</span>
        </div>
    );
}

/**
 * Zone de liste scrollable, avec message si vide. Quand des éléments ne sont pas affichés
 * (`more`), un fondu en bas indique que la liste continue (voir le pied « Voir plus »).
 */
export function WidgetBody({
    empty,
    loading,
    more = false,
    emptyText,
    children,
}: {
    empty: boolean;
    loading: boolean;
    more?: boolean;
    emptyText?: string;
    children: ReactNode;
}) {
    const { t } = useI18n();

    return (
        <div className="min-h-0 flex-1 overflow-auto px-3 pb-2">
            {empty && !loading ? (
                <p className="py-6 text-center text-sm text-muted-foreground">{emptyText ?? t('No results')}</p>
            ) : (
                <>
                    {children}
                    {more && (
                        <div className="pointer-events-none sticky bottom-0 -mt-10 h-10 bg-gradient-to-t from-card via-card/80 to-transparent" />
                    )}
                </>
            )}
        </div>
    );
}

const footerClass =
    'group/more flex w-full items-center justify-center gap-1.5 border-t bg-muted/30 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/10';

/**
 * Pied d'un widget liste, affiché seulement s'il reste des éléments :
 * - réglage « tout » non déplié : « Afficher tout (N) » charge le reste dans le widget ;
 * - sinon : « Voir les N autres » ouvre la page source (`href`) ; sans page, rien.
 */
export function WidgetMore({
    rest,
    expandable,
    onExpand,
    href,
}: {
    rest: number;
    expandable: boolean;
    onExpand: () => void;
    href?: string;
}) {
    const { t } = useI18n();

    if (rest <= 0) return null;

    if (expandable) {
        return (
            <button type="button" onClick={onExpand} className={footerClass}>
                <ChevronsDownIcon className="size-3.5 transition-transform group-hover/more:translate-y-0.5" />
                {t('Show all (:count more)').replace(':count', String(rest))}
            </button>
        );
    }

    if (!href) return null;

    return (
        <Link href={href} className={footerClass}>
            {t('See the :count others').replace(':count', String(rest))}
            <ArrowRightIcon className="size-3.5 transition-transform group-hover/more:translate-x-0.5" />
        </Link>
    );
}
