import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { LoadingIcon } from '@/lib/icons';
import { useLayoutEffect, useRef, type ComponentProps } from 'react';

/**
 * Classe du surlignage « sauvegarde à faire » : halo pulsant (voir app.css).
 * Sa couleur est lue dans --unsaved-pulse-color, à défaut la couleur du texte.
 * Pour un bouton atypique, poser cette classe et `useUnsavedPulseColor`.
 */
export const unsavedHighlightClass = 'unsaved-pulse';

/**
 * Couleur affichée par un bouton : son fond s'il est coloré, sinon son texte
 * (`useText` pour les variantes au fond neutre : outline, ghost, link).
 */
function buttonColor(el: HTMLElement, useText: boolean): string {
    const style = getComputedStyle(el);
    if (useText) return style.color;
    const bg = style.backgroundColor;
    const transparent = bg === 'transparent' || /^rgba\(.*,\s*0\)$/.test(bg) || /\/\s*0\)$/.test(bg);

    return transparent ? style.color : bg;
}

/**
 * Pose sur le bouton --unsaved-pulse-color = la couleur qu'il affiche
 * réellement (variante, thème, classes du parent), quand `active` passe à vrai.
 */
export function useUnsavedPulseColor<T extends HTMLElement>(active: boolean, useText = false) {
    const ref = useRef<T>(null);

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        if (active) {
            el.style.setProperty('--unsaved-pulse-color', buttonColor(el, useText));
        } else {
            el.style.removeProperty('--unsaved-pulse-color');
        }
    }, [active, useText]);

    return ref;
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
    const ref = useUnsavedPulseColor<HTMLButtonElement>(
        pending,
        props.variant === 'outline' || props.variant === 'ghost' || props.variant === 'link',
    );

    return (
        <Button
            ref={ref}
            data-dirty={pending || undefined}
            disabled={disabled || saving || dirty === false}
            className={cn(className, pending && unsavedHighlightClass)}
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
