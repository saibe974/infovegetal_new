import { StickyBar } from '@/components/ui/sticky-bar';
import { useI18n } from '@/lib/i18n';
import { BackIcon } from '@/lib/icons';
import { cn } from '@/lib/utils';
import { Link } from '@inertiajs/react';
import type { ComponentProps, ReactNode } from 'react';

type Props = Omit<ComponentProps<typeof StickyBar>, 'children'> & {
    title: ReactNode;
    /** Ligne sous le titre (client, référence…). */
    description?: ReactNode;
    /** Badge(s) à côté du titre (statut…). */
    badge?: ReactNode;
    /** Élément devant le titre (drapeau, avatar…). */
    leading?: ReactNode;
    /**
     * Retour : URL de la liste parente, `'history'` (page précédente) ou `false`.
     * Défaut : `'history'`.
     */
    back?: string | 'history' | false;
    /** Navigation entre sections (onglets), entre le titre et les actions. */
    nav?: ReactNode;
    /** Actions de la page, à droite (ButtonsActions…). */
    children?: ReactNode;
    /** Barre fixée en haut au défilement (défaut : oui). */
    sticky?: boolean;
};

/**
 * En-tête standard des formulaires et fiches : retour, titre, actions à droite.
 * Voir _docs/front.md#en-tête-de-page.
 */
export function PageHeader({
    title,
    description,
    badge,
    leading,
    back = 'history',
    nav,
    children,
    sticky = true,
    className,
    ...props
}: Props) {
    const { t } = useI18n();

    const backClass =
        'shrink-0 rounded-full text-muted-foreground transition-colors hover:text-foreground';
    const backLink =
        back === false ? null : back === 'history' ? (
            <Link
                href="#"
                onClick={(event) => {
                    event.preventDefault();
                    window.history.back();
                }}
                className={backClass}
                title={t('Back')}
                aria-label={t('Back')}
            >
                <BackIcon className="size-8" />
            </Link>
        ) : (
            <Link
                href={back}
                className={backClass}
                title={t('Back')}
                aria-label={t('Back')}
            >
                <BackIcon className="size-8" />
            </Link>
        );

    const content = (
        <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2">
            {backLink}
            {leading}
            <div className="min-w-0 shrink">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <h1 className="truncate text-xl leading-tight font-semibold">
                        {title}
                    </h1>
                    {badge}
                </div>
                {description ? (
                    <div className="text-sm text-muted-foreground">
                        {description}
                    </div>
                ) : null}
            </div>
            {nav ? (
                <div className="order-last w-full min-w-0 lg:order-none lg:w-auto lg:flex-1">
                    {nav}
                </div>
            ) : null}
            {children ? (
                <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
                    {children}
                </div>
            ) : null}
        </div>
    );

    if (!sticky) {
        return <div className={cn('mb-4 py-2', className)}>{content}</div>;
    }

    return (
        <StickyBar className={cn('mb-4', className)} {...props}>
            {content}
        </StickyBar>
    );
}
