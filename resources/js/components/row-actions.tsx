import {
    confirmDelete,
    type ConfirmDeleteOptions,
} from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { DeleteIcon, EditIcon } from '@/lib/icons';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Link, router } from '@inertiajs/react';
import type { ReactNode } from 'react';

type Props = {
    /** Lien de modification (page) ou action. */
    edit?: string | (() => void);
    /**
     * Suppression : URL appelée en DELETE (Inertia) ou action personnalisée,
     * toujours après la dialog de confirmation standard.
     */
    delete?: string | (() => void);
    /** Nom affiché dans la dialog de confirmation. */
    name?: string | null;
    /** Textes de la dialog, si le défaut ne convient pas. */
    confirm?: Omit<ConfirmDeleteOptions, 'name'>;
    disabled?: boolean;
    /** Boutons supplémentaires, affichés avant Modifier / Supprimer. */
    children?: ReactNode;
    className?: string;
};

/** Actions standard d'une ligne de liste : Modifier puis Supprimer (voir _docs/front.md). */
export function RowActions({
    edit,
    delete: onDelete,
    name,
    confirm,
    disabled,
    children,
    className,
}: Props) {
    const { t } = useI18n();

    const remove = async (event: React.MouseEvent) => {
        event.stopPropagation();
        if (!onDelete || !(await confirmDelete({ ...confirm, name }))) return;
        if (typeof onDelete === 'string') {
            router.delete(onDelete, { preserveScroll: true });
        } else {
            onDelete();
        }
    };

    return (
        <div
            className={cn('flex justify-end gap-2', className)}
            onClick={(event) => event.stopPropagation()}
        >
            {children}
            {typeof edit === 'string' && (
                <Button
                    asChild
                    size="icon"
                    variant="outline"
                    title={t('Edit')}
                    disabled={disabled}
                >
                    <Link href={edit} aria-label={t('Edit')}>
                        <EditIcon />
                    </Link>
                </Button>
            )}
            {typeof edit === 'function' && (
                <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    title={t('Edit')}
                    aria-label={t('Edit')}
                    disabled={disabled}
                    onClick={edit}
                >
                    <EditIcon />
                </Button>
            )}
            {onDelete && (
                <Button
                    type="button"
                    size="icon"
                    variant="destructive-outline"
                    title={t('Delete')}
                    aria-label={t('Delete')}
                    disabled={disabled}
                    onClick={remove}
                >
                    <DeleteIcon />
                </Button>
            )}
        </div>
    );
}
