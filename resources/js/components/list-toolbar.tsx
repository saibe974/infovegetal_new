import { StickyBar } from '@/components/ui/sticky-bar';
import { cn } from '@/lib/utils';
import type { ComponentProps, ReactNode } from 'react';

type Props = Omit<ComponentProps<typeof StickyBar>, 'children'> & {
    /** Champ de recherche (SearchSelect), à gauche, prend la place disponible. */
    search: ReactNode;
    /** Options de la liste, à droite : affichage, colonnes, puis actions. */
    children?: ReactNode;
};

/**
 * Barre d'outils standard des pages liste (modèle : Commandes).
 * Ordre à droite : ViewModeToggle → ColumnsMenu → ButtonsActions.
 */
export function ListToolbar({ search, children, className, ...props }: Props) {
    return (
        <StickyBar className={cn('mb-4', className)} {...props}>
            <div className="min-w-0 flex-1">{search}</div>
            {children ? (
                <div className="ml-auto flex shrink-0 items-center gap-2">
                    {children}
                </div>
            ) : null}
        </StickyBar>
    );
}
