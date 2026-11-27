import {
    AddIcon,
    CancelIcon,
    DeleteIcon,
    EditIcon,
    ExportIcon,
    LoadingIcon,
    RefreshIcon,
    SaveIcon,
    ViewIcon,
} from '@/lib/icons';
import { useI18n } from '@/lib/i18n';
import { Link } from '@inertiajs/react';
import { UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { SaveButton } from './save-button';
import { Button } from './ui/button';

type Props = {
    import?: ReactNode;
    /** URL de téléchargement (lien) ou action (ex. ouvrir un panneau d'export). */
    export?: string | (() => void);
    exportLabel?: string;
    preview?: () => void;
    refresh?: () => void;
    /** Action, ou `'submit'` pour soumettre le formulaire englobant (ou `saveForm`). */
    save?: (() => void) | 'submit';
    /** Id du formulaire soumis quand le bouton est hors du `<form>`. */
    saveForm?: string;
    /** Infobulle du bouton Enregistrer (défaut « Enregistrer »). */
    saveLabel?: string;
    cancel?: () => void;
    reset?: () => void;
    /** Lien (page de modification) ou action. */
    edit?: string | (() => void);
    add?: () => void;
    addLabel?: string;
    delete?: () => void;
    impersonate?: () => void;
    saving?: boolean;
    refreshing?: boolean;
    saveDisabled?: boolean;
    /** Modifications en attente : désactive Save si false, le surligne si true. */
    dirty?: boolean;
    className?: string;
};

/**
 * Boutons d'action standard des barres d'outils : icône seule + infobulle,
 * toujours dans le même ordre et avec les mêmes icônes (voir lib/icons et _docs/front.md).
 */
export function ButtonsActions({
    import: onImport,
    export: onExport,
    exportLabel,
    preview: onPreview,
    refresh: onRefresh,
    save: onSave,
    saveForm,
    saveLabel,
    cancel: onCancel,
    reset: onReset,
    edit: onEdit,
    add: onAdd,
    addLabel,
    delete: onDelete,
    impersonate: onImpersonate,
    saving,
    refreshing,
    saveDisabled = false,
    dirty,
    className,
}: Props) {
    const { t } = useI18n();
    const exportText = exportLabel ?? t('Export CSV');
    const addText = addLabel ?? t('Add');
    const saveText = saveLabel ?? t('Save');

    return (
        <div
            className={`ml-auto flex items-center justify-between gap-2 ${className ?? ''}`}
        >
            {onCancel && (
                <Button
                    type="button"
                    onClick={onCancel}
                    variant={'destructive-outline'}
                    title={t('Cancel')}
                    aria-label={t('Cancel')}
                    disabled={saving}
                    size={'icon'}
                >
                    <CancelIcon />
                </Button>
            )}

            {onReset && (
                <Button
                    type="button"
                    onClick={onReset}
                    variant={'destructive-outline'}
                    title={t('Reset to defaults')}
                    aria-label={t('Reset to defaults')}
                    disabled={saving}
                    size={'icon'}
                >
                    <CancelIcon />
                </Button>
            )}

            {onImport && onImport}

            {typeof onExport === 'string' && (
                <Button
                    asChild
                    variant={'outline'}
                    title={exportText}
                    size={'icon'}
                >
                    <a
                        href={onExport}
                        aria-label={exportText}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <ExportIcon />
                    </a>
                </Button>
            )}

            {typeof onExport === 'function' && (
                <Button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onExport();
                    }}
                    variant={'outline'}
                    title={exportText}
                    aria-label={exportText}
                    disabled={saving}
                    size={'icon'}
                >
                    <ExportIcon />
                </Button>
            )}

            {onPreview && (
                <Button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onPreview();
                    }}
                    variant={'outline'}
                    title={t('Preview')}
                    aria-label={t('Preview')}
                    disabled={saving}
                    size={'icon'}
                >
                    <ViewIcon />
                </Button>
            )}

            {onRefresh && (
                <Button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onRefresh();
                    }}
                    variant={'outline'}
                    title={t('Refresh')}
                    aria-label={t('Refresh')}
                    disabled={saving || refreshing}
                    size={'icon'}
                >
                    {refreshing ? (
                        <LoadingIcon className="animate-spin" />
                    ) : (
                        <RefreshIcon />
                    )}
                </Button>
            )}

            {typeof onEdit === 'string' && (
                <Button
                    asChild
                    variant={'outline'}
                    title={t('Edit')}
                    size={'icon'}
                >
                    <Link href={onEdit} aria-label={t('Edit')}>
                        <EditIcon />
                    </Link>
                </Button>
            )}

            {typeof onEdit === 'function' && (
                <Button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onEdit();
                    }}
                    variant={'outline'}
                    title={t('Edit')}
                    aria-label={t('Edit')}
                    disabled={saving}
                    size={'icon'}
                >
                    <EditIcon />
                </Button>
            )}

            {onSave && (
                <SaveButton
                    type={onSave === 'submit' ? 'submit' : 'button'}
                    form={saveForm}
                    onClick={
                        typeof onSave === 'function'
                            ? (e) => {
                                  e.stopPropagation();
                                  onSave();
                              }
                            : undefined
                    }
                    title={saveText}
                    aria-label={saveText}
                    dirty={dirty}
                    saving={saving}
                    disabled={saveDisabled}
                    size={'icon'}
                    className={saveButtonClass}
                >
                    <SaveIcon />
                </SaveButton>
            )}

            {onAdd && (
                <Button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onAdd();
                    }}
                    title={addText}
                    aria-label={addText}
                    disabled={saving}
                    size={'icon'}
                    variant={'outline'}
                    className={addButtonClass}
                >
                    <AddIcon />
                </Button>
            )}

            {onDelete && (
                <Button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onDelete();
                    }}
                    variant={'destructive-outline'}
                    title={t('Delete')}
                    aria-label={t('Delete')}
                    disabled={saving}
                    size={'icon'}
                >
                    <DeleteIcon />
                </Button>
            )}

            {onImpersonate && (
                <Button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onImpersonate();
                    }}
                    variant={'outline'}
                    title={t('Impersonate')}
                    aria-label={t('Impersonate')}
                    disabled={saving}
                    size={'icon'}
                >
                    <UserRound />
                </Button>
            )}
        </div>
    );
}

/** Style du bouton « Ajouter » (réutilisable sur un lien `Button asChild`). */
export const addButtonClass =
    'border-green-500 text-green-500 hover:bg-green-500/30 hover:text-green-500';

/** Style du bouton « Enregistrer » icône. */
export const saveButtonClass = 'bg-green-700 text-white hover:bg-green-800';
