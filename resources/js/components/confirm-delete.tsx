import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { useI18n } from '@/lib/i18n';
import { useEffect, useState } from 'react';

/**
 * Dialog de suppression unique du front (voir _docs/front.md).
 *
 *   if (await confirmDelete({ name: product.name })) router.delete(url);
 *
 * Le rendu est assuré par <ConfirmDeleteHost />, monté une fois dans AppLayout.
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

type Request = ConfirmDeleteOptions & { resolve: (ok: boolean) => void };

let current: Request | null = null;
const listeners = new Set<(request: Request | null) => void>();

const publish = (request: Request | null) => {
    current = request;
    listeners.forEach((listener) => listener(request));
};

export function confirmDelete(
    options: ConfirmDeleteOptions = {},
): Promise<boolean> {
    // Sans hôte monté (page hors AppLayout), on retombe sur la confirmation native.
    if (listeners.size === 0) {
        return Promise.resolve(
            window.confirm(options.title ?? options.description ?? 'Supprimer ?'),
        );
    }
    current?.resolve(false);
    return new Promise((resolve) => publish({ ...options, resolve }));
}

export function ConfirmDeleteHost() {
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

    const description =
        request?.description ??
        [
            request?.name
                ? t('« :name » will be permanently deleted.').replace(
                      ':name',
                      request.name,
                  )
                : null,
            t('This action cannot be undone.'),
        ]
            .filter(Boolean)
            .join(' ');

    return (
        <ConfirmationDialog
            open={request !== null}
            title={request?.title ?? t('Delete this item?')}
            description={description}
            confirmLabel={request?.confirmLabel ?? t('Delete')}
            confirmationEnabled
            showConfirmationPreference={false}
            onConfirmationEnabledChange={() => undefined}
            onCancel={() => close(false)}
            onConfirm={() => close(true)}
        />
    );
}
