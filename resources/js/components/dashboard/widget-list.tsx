/**
 * Briques communes des widgets « liste » du dashboard : chargement JSON avec recherche
 * debouncée, barre de recherche + compteur, pied « Voir tout ».
 * Voir _docs/dashboard-widgets.md.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LoadingIcon } from '@/lib/icons';
import { useI18n } from '@/lib/i18n';
import { Link } from '@inertiajs/react';
import { SearchIcon } from 'lucide-react';

/** Réponse standard d'un endpoint de widget ; les champs en plus restent lisibles via `data`. */
export type WidgetListResponse<T> = { items: T[]; total: number };

const SEARCH_MIN_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 300;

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

    return {
        items: data?.items ?? [],
        total: data?.total ?? 0,
        /** Réponse complète (champs propres à l'endpoint). */
        data,
        loading,
        search,
        setSearch,
        reload: () => load(effectiveQuery()),
    };
}

/** En-tête : recherche (ou libellé « Total ») + chargement + compteur. */
export function WidgetSearchBar({
    showSearch,
    search,
    onSearch,
    loading,
    total,
}: {
    showSearch: boolean;
    search: string;
    onSearch: (value: string) => void;
    loading: boolean;
    total: number;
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
                <span className="flex-1 text-xs text-muted-foreground">{t('Total')}</span>
            )}
            {loading && <LoadingIcon className="size-4 animate-spin text-muted-foreground" />}
            <span className="shrink-0 text-xs text-muted-foreground">{total}</span>
        </div>
    );
}

/** Zone de liste scrollable, avec message si vide. */
export function WidgetBody({ empty, loading, children }: { empty: boolean; loading: boolean; children: ReactNode }) {
    const { t } = useI18n();

    return (
        <div className="min-h-0 flex-1 overflow-auto px-3 pb-2">
            {empty && !loading ? <p className="py-6 text-center text-sm text-muted-foreground">{t('No results')}</p> : children}
        </div>
    );
}

/** Pied : lien vers la page source. */
export function WidgetViewAll({ href }: { href: string }) {
    const { t } = useI18n();

    return (
        <div className="border-t px-3 py-1.5">
            <Button asChild variant="ghost" size="sm" className="w-full text-xs text-muted-foreground">
                <Link href={href}>{t('View all')}</Link>
            </Button>
        </div>
    );
}
