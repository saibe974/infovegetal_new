import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { useI18n } from '@/lib/i18n';
import { useEffect, useState } from 'react';

/**
 * Dialogs de confirmation uniques du front (voir _docs/front.md).
 *
 *   if (await confirmDelete({ name: product.name })) router.delete(url);
 *   if (await confirmAction({ title: 'Figer le mailing ?', confirmLabel: 'Figer' })) …
 *
 * Le rendu est assuré par <ConfirmDialogHost />, monté une fois dans AppLayout.
 */
export type ConfirmDeleteOptions = {
    /** Nom de l'élément supprimé, affiché entre guillemets. */
    name?: string | null;
    /** Titre ; par défaut « Supprimer cet élément ? ». */
    title?: string;
    /** Texte ; par défaut « « nom » sera supprimé définitivement. Cette action est irréversible. » */
    description?: string;
    /** Libellé du bouton ; par défaut « Supprimer ». */
    confirmLabel?: string;
};

export type ConfirmActionOptions = {
    title: string;
    description?: string;
    /** Libellé du bouton ; par défaut « Confirmer ». */
    confirmLabel?: string;
};

type Request =
    | (ConfirmDeleteOptions & { kind: 'delete'; resolve: (ok: boolean) => void })
    | (ConfirmActionOptions & { kind: 'action'; resolve: (ok: boolean) => void });

let current: Request | null = null;
const listeners = new Set<(request: Request | null) => void>();

const publish = (request: Request | null) => {
    current = request;
    listeners.forEach((listener) => listener(request));
};

const ask = (request: Omit<Request, 'resolve'>, fallback: string) => {
    // Sans hôte monté (page hors AppLayout), on retombe sur la confirmation native.
    if (listeners.size === 0) return Promise.resolve(window.confirm(fallback));
    current?.resolve(false);
    return new Promise<boolean>((resolve) =>
        publish({ ...request, resolve } as Request),
    );
};

/** Confirmation de toute suppression. */
export function confirmDelete(options: ConfirmDeleteOptions = {}) {
    return ask(
        { ...options, kind: 'delete' },
        options.title ?? options.description ?? 'Supprimer ?',
    );
}

/** Confirmation d'une action importante qui n'est pas une suppression. */
export function confirmAction(options: ConfirmActionOptions) {
    return ask(
        { ...options, kind: 'action' },
        [options.title, options.description].filter(Boolean).join('\n\n'),
    );
}

export function ConfirmDialogHost() {
    const { t } = useI18n();
    const [request, setRequest] = useState<Request | null>(current);

    useEffect(() => {
        listeners.add(setRequest);
        return () => {
            listeners.delete(setRequest);
        };
    }, []);

    const close = (ok: boolean) => {
        request?.resolve(ok);
        publish(null);
    };

    const isDelete = request?.kind !== 'action';
    const name = request?.kind === 'delete' ? request.name : null;
    const description =
        request?.description ??
        (isDelete
            ? [
                  name
                      ? t('« :name » will be permanently deleted.').replace(
                            ':name',
                            name,
                        )
                      : null,
                  t('This action cannot be undone.'),
              ]
                  .filter(Boolean)
                  .join(' ')
            : '');

    return (
        <ConfirmationDialog
            open={request !== null}
            variant={isDelete ? 'delete' : 'action'}
            title={request?.title ?? t('Delete this item?')}
            description={description}
            confirmLabel={
                request?.confirmLabel ?? (isDelete ? t('Delete') : t('Confirm'))
            }
            confirmationEnabled
            showConfirmationPreference={false}
            onConfirmationEnabledChange={() => undefined}
            onCancel={() => close(false)}
            onConfirm={() => close(true)}
        />
    );
}
