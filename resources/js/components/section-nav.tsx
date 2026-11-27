import { cn } from '@/lib/utils';
import { Link } from '@inertiajs/react';
import type { ComponentType } from 'react';

export type SectionNavItem<K extends string> = {
    id: K;
    label: string;
    icon?: ComponentType<{ className?: string }> | null;
    /** Lien de la section, ou action (sections dans la même page). */
    href?: string | null;
    onSelect?: () => void;
    /** Infobulle quand la section n'est pas accessible (ni href ni onSelect). */
    unavailableTitle?: string;
};

type Props<K extends string> = {
    items: SectionNavItem<K>[];
    active: K;
    label: string;
};

const tabClass =
    'flex shrink-0 items-center gap-2 border-b-2 px-3 py-1.5 text-sm whitespace-nowrap';
const idleClass =
    'border-transparent text-muted-foreground hover:border-muted-foreground/30 hover:text-foreground';

/** Onglets de sections d'une fiche, placés dans le `nav` du PageHeader (voir _docs/front.md). */
export function SectionNav<K extends string>({ items, active, label }: Props<K>) {
    return (
        <nav
            className="flex items-center gap-1 overflow-x-auto lg:justify-center"
            aria-label={label}
        >
            {items.map(({ id, label: itemLabel, icon: Icon, href, onSelect, unavailableTitle }) => {
                const isActive = id === active;
                const content = (
                    <>
                        {Icon ? <Icon className="size-4" /> : null}
                        <span>{itemLabel}</span>
                    </>
                );

                if (!isActive && href) {
                    return (
                        <Link key={id} href={href} className={cn(tabClass, idleClass)}>
                            {content}
                        </Link>
                    );
                }

                if (!isActive && onSelect) {
                    return (
                        <button
                            key={id}
                            type="button"
                            onClick={onSelect}
                            className={cn(tabClass, idleClass)}
                        >
                            {content}
                        </button>
                    );
                }

                return (
                    <span
                        key={id}
                        className={cn(
                            tabClass,
                            isActive
                                ? 'border-primary font-medium text-foreground'
                                : 'cursor-not-allowed border-transparent text-muted-foreground/50',
                        )}
                        aria-current={isActive ? 'page' : undefined}
                        title={!isActive ? unavailableTitle : undefined}
                    >
                        {content}
                    </span>
                );
            })}
        </nav>
    );
}
