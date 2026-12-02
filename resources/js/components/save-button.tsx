import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { LoadingIcon } from '@/lib/icons';
import type { ComponentProps } from 'react';

/**
 * Classe du surlignage « sauvegarde à faire » : halo pulsant (voir app.css),
 * dans la couleur du texte du bouton. Pour un bouton plein, préférer
 * `unsavedPulseClass(variant)` qui prend la couleur de fond.
 */
export const unsavedHighlightClass = 'unsaved-pulse';

type ButtonVariant = ComponentProps<typeof Button>['variant'];

/** Couleur du halo selon la variante : fond des boutons pleins, texte sinon. */
const pulseColorByVariant: Partial<Record<NonNullable<ButtonVariant>, string>> = {
    default: '[--unsaved-pulse-color:var(--primary)]',
    destructive: '[--unsaved-pulse-color:var(--destructive)]',
    secondary: '[--unsaved-pulse-color:var(--secondary-foreground)]',
};

export function unsavedPulseClass(variant: ButtonVariant = 'default') {
    return cn(unsavedHighlightClass, variant && pulseColorByVariant[variant]);
}

type SaveButtonProps = ComponentProps<typeof Button> & {
    /**
     * Des changements sont en attente. `false` désactive le bouton,
     * `true` le surligne. Laisser `undefined` pour un bouton toujours actif.
     */
    dirty?: boolean;
    /** Requête de sauvegarde en cours : désactive le bouton et affiche un loader. */
    saving?: boolean;
};

/**
 * Bouton de sauvegarde standard : désactivé tant qu'il n'y a rien à
 * enregistrer, surligné quand une sauvegarde est à faire.
 * Voir _docs/save-button.md.
 */
export function SaveButton({
    dirty,
    saving = false,
    disabled,
    className,
    children,
    ...props
}: SaveButtonProps) {
    const pending = dirty === true && !saving;

    return (
        <Button
            data-dirty={pending || undefined}
            disabled={disabled || saving || dirty === false}
            className={cn(className, pending && unsavedPulseClass(props.variant ?? 'default'))}
            {...props}
        >
            {saving && props.size === 'icon' ? (
                <LoadingIcon className="animate-spin" />
            ) : (
                <>
                    {saving ? <LoadingIcon className="animate-spin" /> : null}
                    {children}
                </>
            )}
        </Button>
    );
}
