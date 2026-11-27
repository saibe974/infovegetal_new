import { useCallback, useEffect, useState } from 'react';

const EVENT = 'stored-columns-change';

const read = <K extends string>(
    storageKey: string,
    defaults: Record<K, boolean>,
): Record<K, boolean> => {
    if (typeof window === 'undefined') return defaults;
    try {
        const stored = JSON.parse(
            localStorage.getItem(storageKey) || '{}',
        ) as Partial<Record<K, boolean>>;
        return { ...defaults, ...stored };
    } catch {
        return defaults;
    }
};

/**
 * Colonnes visibles d'une liste, mémorisées dans le localStorage.
 * Plusieurs composants utilisant la même clé (ex. le menu de la barre d'outils
 * et le tableau) restent synchronisés.
 */
export function useStoredColumns<K extends string>(
    storageKey: string,
    defaults: Record<K, boolean>,
) {
    const [columns, setColumnsState] = useState<Record<K, boolean>>(() =>
        read(storageKey, defaults),
    );

    useEffect(() => {
        const sync = (event: Event) => {
            const key =
                event instanceof StorageEvent
                    ? event.key
                    : (event as CustomEvent<string>).detail;
            if (key === storageKey) setColumnsState(read(storageKey, defaults));
        };
        window.addEventListener(EVENT, sync);
        window.addEventListener('storage', sync);
        return () => {
            window.removeEventListener(EVENT, sync);
            window.removeEventListener('storage', sync);
        };
        // `defaults` est une constante de module chez les appelants.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [storageKey]);

    const setColumns = useCallback(
        (next: Record<K, boolean>) => {
            setColumnsState(next);
            try {
                localStorage.setItem(storageKey, JSON.stringify(next));
            } catch {
                // stockage bloqué : l'état reste en mémoire
            }
            window.dispatchEvent(
                new CustomEvent(EVENT, { detail: storageKey }),
            );
        },
        [storageKey],
    );

    const setColumn = useCallback(
        (key: K, visible: boolean) =>
            setColumns({ ...columns, [key]: visible }),
        [setColumns, columns],
    );

    const reset = useCallback(() => setColumns(defaults), [setColumns, defaults]);

    return { columns, setColumns, setColumn, reset };
}
