import { ButtonsActions } from '@/components/buttons-actions';
import { getCartPricing } from '@/components/cart/cart-pricing';
import { OrderStatusBadge } from '@/components/cart/order-status-badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    VIEW_OPTIONS,
    settingBool,
    settingNumber,
    settingString,
    viewField,
    type WidgetSettings,
    type WidgetSettingsSchema,
} from '@/components/dashboard/widget-settings';
import { useI18n } from '@/lib/i18n';
import { hasPermission } from '@/lib/roles';
import { formatCurrency } from '@/lib/utils';
import { type Product, type SharedData } from '@/types';
import { Link, router, usePage } from '@inertiajs/react';
import {
    ArrowDownIcon,
    ArrowRightIcon,
    ArrowUpDownIcon,
    ArrowUpIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

export type CartStatus =
    | 'current'
    | 'processing'
    | 'delivering'
    | 'delivered'
    | 'closed'
    | 'processed';

export const statusLabels: Record<string, string> = {
    current: 'En cours',
    processing: 'En cours de traitement',
    delivering: 'En cours de livraison',
    delivered: 'Livrée',
    closed: 'Clôturée',
    processed: 'Traitée (ancienne commande)',
};

export type OptionalColumn =
    | 'client'
    | 'articles'
    | 'total'
    | 'date'
    | 'status'
    | 'actions';
export type ColumnVisibility = Record<OptionalColumn, boolean>;

export const COLUMN_KEYS: OptionalColumn[] = [
    'client',
    'articles',
    'total',
    'date',
    'status',
    'actions',
];

export const COLUMN_LABELS: Record<OptionalColumn, string> = {
    client: 'Show the client',
    articles: 'Show the number of items',
    total: 'Show the total',
    date: 'Show the date',
    status: 'Show the status',
    actions: 'Show the actions',
};

const columnSettingKey = (column: OptionalColumn) =>
    `show${column.charAt(0).toUpperCase()}${column.slice(1)}`;

export const cartsWidgetSettings: WidgetSettingsSchema = {
    fields: [
        viewField([VIEW_OPTIONS.table, VIEW_OPTIONS.list, VIEW_OPTIONS.cards]),
        {
            key: 'status',
            label: 'Orders shown',
            type: 'select',
            options: [
                { value: 'all', label: 'All orders' },
                { value: 'current', label: 'En cours' },
                { value: 'processing', label: 'En cours de traitement' },
                { value: 'delivering', label: 'En cours de livraison' },
                { value: 'delivered', label: 'Livrée' },
                { value: 'closed', label: 'Clôturée' },
            ],
        },
        {
            key: 'limit',
            label: 'Maximum number of orders (0 = all)',
            type: 'number',
            min: 0,
            max: 200,
        },
        ...COLUMN_KEYS.map((key) => ({
            key: columnSettingKey(key),
            label: COLUMN_LABELS[key],
            type: 'boolean' as const,
        })),
    ],
    defaults: {
        view: 'table',
        status: 'all',
        limit: 0,
        ...Object.fromEntries(
            COLUMN_KEYS.map((key) => [columnSettingKey(key), true]),
        ),
    },
};

type CartProduct = Product & { pivot?: { quantity: number; comment?: string } };

export type CartSummary = {
    id: number;
    status: CartStatus;
    comment?: string;
    computed_total?: number;
    items_total?: number;
    shipping_total?: number;
    pdf_filename?: string;
    created_at?: string;
    updated_at?: string;
    user?: { id?: number; name: string; email: string };
    products?: CartProduct[];
    is_invoiced?: boolean;
};

/** Champ de tri côté serveur associé à chaque colonne (page Commandes). */
const SORT_FIELDS: Partial<Record<OptionalColumn | 'id', string>> = {
    id: 'id',
    client: 'client',
    total: 'total',
    date: 'updated_at',
    status: 'status',
};

export function CartsList({
    settings = cartsWidgetSettings.defaults,
    carts: cartsOverride,
    sortable = false,
    showAllLink = false,
}: {
    settings?: WidgetSettings;
    /** Commandes à afficher ; par défaut celles de la page (dashboard). */
    carts?: CartSummary[];
    /** En-têtes de tableau triables via l'URL (sort / dir). */
    sortable?: boolean;
    /** Lien vers la page Commandes en pied de liste. */
    showAllLink?: boolean;
}) {
    const { t } = useI18n();
    const page = usePage<SharedData & { carts?: CartSummary[] }>().props;
    const { auth, cart } = page;
    const carts = cartsOverride ?? page.carts;
    const openedCartId = cart?.id ?? null;
    const canDeleteUninvoiced = hasPermission(
        auth.user,
        'orders.delete.uninvoiced',
    );
    const canDelete = (cart: CartSummary) =>
        cart.status === 'current'
            ? cart.user?.id === auth.user?.id ||
              canDeleteUninvoiced ||
              (auth.user?.roles?.some((role) => role.name === 'admin') ?? false)
            : canDeleteUninvoiced && !cart.is_invoiced;
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [deleteConfirmCart, setDeleteConfirmCart] =
        useState<CartSummary | null>(null);
    const [previewPdf, setPreviewPdf] = useState<{
        url: string;
        cartId: number;
    } | null>(null);
    const [previewLoadingCartId, setPreviewLoadingCartId] = useState<
        number | null
    >(null);

    const view = settingString(settings, 'view', 'table');
    const statusFilter = settingString(settings, 'status', 'all');
    const limit = settingNumber(settings, 'limit', 0);
    // Les colonnes servent aussi de champs affichés en vue liste / cartes.
    const visibleColumns = Object.fromEntries(
        COLUMN_KEYS.map((key) => [
            key,
            settingBool(settings, columnSettingKey(key), true),
        ]),
    ) as ColumnVisibility;

    const visibleColumnsCount = COLUMN_KEYS.filter(
        (key) => visibleColumns[key],
    ).length;

    const handleEdit = (cart: CartSummary) => {
        if (cart.status === 'current' && cart.user?.id === auth.user?.id) {
            localStorage.setItem(
                `cart:${auth.user?.id}`,
                JSON.stringify(
                    (cart.products ?? []).map((product) => ({
                        product,
                        quantity: product.pivot?.quantity ?? 1,
                        comment: product.pivot?.comment ?? '',
                    })),
                ),
            );
            localStorage.setItem(
                `cart:${auth.user?.id}:comment`,
                cart.comment ?? '',
            );
            window.location.assign('/cart/checkout');
        } else {
            router.visit('/orders/' + cart.id);
        }
    };

    const rows = useMemo(() => {
        return (carts ?? []).map((cart) => {
            const items = cart.products ?? [];
            const fallbackTotal = items.reduce((sum, product) => {
                const qty = product.pivot?.quantity ?? 0;
                const pricing = getCartPricing(product, qty);
                return sum + pricing.lineTotal;
            }, 0);
            const storedTotal =
                typeof cart.items_total === 'number' ||
                typeof cart.shipping_total === 'number'
                    ? Number(cart.items_total ?? 0) +
                      Number(cart.shipping_total ?? 0)
                    : null;
            const total =
                storedTotal !== null
                    ? storedTotal
                    : typeof cart.computed_total === 'number'
                      ? cart.computed_total
                      : fallbackTotal;
            const totalQty = items.reduce(
                (sum, product) => sum + (product.pivot?.quantity ?? 0),
                0,
            );

            return {
                ...cart,
                total,
                totalQty,
            };
        });
    }, [carts]);

    const shownRows = useMemo(() => {
        const filtered =
            statusFilter === 'all'
                ? rows
                : rows.filter((cart) => cart.status === statusFilter);
        return limit > 0 ? filtered.slice(0, limit) : filtered;
    }, [rows, statusFilter, limit]);

    const formatDate = (value?: string) =>
        value
            ? new Intl.DateTimeFormat('fr-FR', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
              }).format(new Date(value))
            : '-';

    const statusBadge = (cart: CartSummary) => (
        <OrderStatusBadge
            status={cart.status}
            label={t(statusLabels[cart.status] ?? cart.status)}
        />
    );

    const renderActions = (cart: CartSummary) => (
        <div className="flex items-center justify-end gap-2">
            {cart.status !== 'current' && (
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleEdit(cart)}
                >
                    Suivre
                </Button>
            )}
            <ButtonsActions
                className="justify-end"
                preview={() => void handlePreview(cart)}
                edit={
                    cart.status === 'current' &&
                    cart.user?.id === auth.user?.id
                        ? () => handleEdit(cart)
                        : undefined
                }
                delete={
                    canDelete(cart)
                        ? () => setDeleteConfirmCart(cart)
                        : undefined
                }
                saving={
                    deletingId === cart.id || previewLoadingCartId === cart.id
                }
            />
        </div>
    );

    const query = (page as { query?: { sort?: string; dir?: string } }).query;
    const headCell = (column: OptionalColumn | 'id', label: string) => {
        const field = sortable ? SORT_FIELDS[column] : undefined;
        if (!field) {
            return (
                <th key={column} className="px-4 py-3 font-medium">
                    {label}
                </th>
            );
        }

        const isActive = query?.sort === field;
        const direction = query?.dir === 'asc' ? 'asc' : 'desc';
        const Icon = !isActive
            ? ArrowUpDownIcon
            : direction === 'asc'
              ? ArrowUpIcon
              : ArrowDownIcon;

        // 1er clic : décroissant, 2e : croissant, 3e : tri par défaut.
        const handleSort = () => {
            const url = new URL(window.location.href);
            url.searchParams.delete('page');
            if (!isActive) {
                url.searchParams.set('sort', field);
                url.searchParams.set('dir', 'desc');
            } else if (direction === 'desc') {
                url.searchParams.set('dir', 'asc');
            } else {
                url.searchParams.delete('sort');
                url.searchParams.delete('dir');
            }
            router.visit(url.toString(), { preserveScroll: true });
        };

        return (
            <th
                key={column}
                className="px-4 py-3 font-medium"
                aria-sort={
                    isActive
                        ? direction === 'asc'
                            ? 'ascending'
                            : 'descending'
                        : undefined
                }
            >
                <button
                    type="button"
                    onClick={handleSort}
                    className={`inline-flex items-center gap-1.5 hover:text-foreground ${isActive ? 'text-foreground' : ''}`}
                >
                    {label}
                    <Icon
                        className={`size-3.5 ${isActive ? '' : 'opacity-50'}`}
                    />
                </button>
            </th>
        );
    };

    const emptyState = (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            {t('Aucune commande')}
        </p>
    );

    const renderList = () =>
        shownRows.length === 0 ? (
            emptyState
        ) : (
            <ul className="divide-y divide-sidebar-border/70 dark:divide-sidebar-border">
                {shownRows.map((cart) => (
                    <li
                        key={cart.id}
                        className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 ${
                            cart.id === openedCartId
                                ? 'bg-brand-main/15'
                                : 'hover:bg-muted/30'
                        }`}
                    >
                        <span
                            className={`shrink-0 text-sm ${cart.id === openedCartId ? 'font-semibold text-brand-main' : 'text-muted-foreground'}`}
                        >
                            #{cart.id}
                        </span>
                        <div className="min-w-0 flex-1">
                            {visibleColumns.client && (
                                <span className="block truncate text-sm font-medium">
                                    {cart.user?.name ?? t('Inconnu')}
                                </span>
                            )}
                            <span className="block truncate text-xs text-muted-foreground">
                                {[
                                    visibleColumns.articles
                                        ? `${cart.totalQty} ${t('Articles').toLowerCase()}`
                                        : null,
                                    visibleColumns.date
                                        ? formatDate(cart.updated_at)
                                        : null,
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </span>
                        </div>
                        {visibleColumns.total && (
                            <span className="shrink-0 text-sm font-medium">
                                {formatCurrency(cart.total)}
                            </span>
                        )}
                        {visibleColumns.status && statusBadge(cart)}
                        {visibleColumns.actions && renderActions(cart)}
                    </li>
                ))}
            </ul>
        );

    const renderCards = () =>
        shownRows.length === 0 ? (
            emptyState
        ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3 p-3">
                {shownRows.map((cart) => (
                    <li
                        key={cart.id}
                        className={`flex flex-col gap-2 rounded-lg border p-3 ${
                            cart.id === openedCartId
                                ? 'border-brand-main/50 bg-brand-main/10'
                                : 'bg-background'
                        }`}
                    >
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <span
                                    className={`text-xs ${cart.id === openedCartId ? 'font-semibold text-brand-main' : 'text-muted-foreground'}`}
                                >
                                    #{cart.id}
                                </span>
                                {visibleColumns.client && (
                                    <>
                                        <span className="block truncate text-sm font-medium">
                                            {cart.user?.name ?? t('Inconnu')}
                                        </span>
                                        <span className="block truncate text-xs text-muted-foreground">
                                            {cart.user?.email ?? ''}
                                        </span>
                                    </>
                                )}
                            </div>
                            {visibleColumns.status && statusBadge(cart)}
                        </div>
                        {(visibleColumns.total || visibleColumns.articles) && (
                            <div className="flex items-baseline justify-between gap-2">
                                {visibleColumns.total && (
                                    <span className="text-lg font-semibold">
                                        {formatCurrency(cart.total)}
                                    </span>
                                )}
                                {visibleColumns.articles && (
                                    <span className="text-xs text-muted-foreground">
                                        {cart.totalQty}{' '}
                                        {t('Articles').toLowerCase()}
                                    </span>
                                )}
                            </div>
                        )}
                        {visibleColumns.date && (
                            <span className="text-xs text-muted-foreground">
                                {formatDate(cart.updated_at)}
                            </span>
                        )}
                        {visibleColumns.actions && (
                            <div className="mt-auto border-t pt-2">
                                {renderActions(cart)}
                            </div>
                        )}
                    </li>
                ))}
            </ul>
        );

    const handleDelete = (cartId: number) => {
        setDeletingId(cartId);
        router.delete(`/cart/${cartId}`, {
            onSuccess: () => toast.success(t('Commande supprimee')),
            onError: () => toast.error(t('Erreur lors de la suppression')),
            onFinish: () => {
                setDeletingId(null);
                setDeleteConfirmCart(null);
            },
            preserveScroll: true,
        });
    };

    const handlePreview = async (cart: CartSummary) => {
        const candidateUrls = [`/order-files/cart/${cart.id}/pdf`];
        setPreviewLoadingCartId(cart.id);

        try {
            let foundUrl: string | null = null;
            for (const url of candidateUrls) {
                const response = await fetch(url, {
                    method: 'HEAD',
                    credentials: 'include',
                });
                if (response.ok) {
                    foundUrl = url;
                    break;
                }
            }

            if (!foundUrl) {
                toast.error(t('Aucun PDF genere pour cette commande'));
                return;
            }

            setPreviewPdf({ url: foundUrl, cartId: cart.id });
        } catch {
            toast.error(t("Erreur lors de l'ouverture de l'aperçu"));
        } finally {
            setPreviewLoadingCartId(null);
        }
    };

    return (
        <div className="rounded-xl border border-sidebar-border/70 dark:border-sidebar-border">
            {/* <div className="border-b border-sidebar-border/70 px-4 py-3 dark:border-sidebar-border">
                <h2 className="text-lg font-semibold">{t('Commandes')}</h2>
                <p className="text-sm text-muted-foreground">{t('Gestion des commandes par fournisseur')}</p>
            </div> */}
            {view === 'list' && renderList()}
            {view === 'cards' && renderCards()}
            {view === 'table' && (
            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead className="bg-muted/40">
                        <tr>
                            {headCell('id', t('ID'))}
                            {visibleColumns.client &&
                                headCell('client', t('Client'))}
                            {visibleColumns.articles &&
                                headCell('articles', t('Articles'))}
                            {visibleColumns.total &&
                                headCell('total', t('Total'))}
                            {visibleColumns.date && headCell('date', t('Date'))}
                            {visibleColumns.status &&
                                headCell('status', t('Statut'))}
                            {visibleColumns.actions &&
                                headCell('actions', t('Actions'))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-sidebar-border/70 dark:divide-sidebar-border">
                        {shownRows.length === 0 && (
                            <tr>
                                <td
                                    colSpan={1 + visibleColumnsCount}
                                    className="px-4 py-8 text-center text-muted-foreground"
                                >
                                    {t('Aucune commande')}
                                </td>
                            </tr>
                        )}
                        {shownRows.map((cart) => (
                            <tr
                                key={cart.id}
                                className={
                                    cart.id === openedCartId
                                        ? 'bg-brand-main/15 hover:bg-brand-main/20'
                                        : 'hover:bg-muted/30'
                                }
                            >
                                <td
                                    className={`px-4 py-3 ${cart.id === openedCartId ? 'font-semibold text-brand-main' : ''}`}
                                >
                                    #{cart.id}
                                </td>
                                {visibleColumns.client && (
                                    <td className="px-4 py-3">
                                        <div className="font-medium">
                                            {cart.user?.name ?? t('Inconnu')}
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            {cart.user?.email ?? ''}
                                        </div>
                                    </td>
                                )}
                                {visibleColumns.articles && (
                                    <td className="px-4 py-3">
                                        {cart.totalQty}
                                    </td>
                                )}
                                {visibleColumns.total && (
                                    <td className="px-4 py-3">
                                        {formatCurrency(cart.total)}
                                    </td>
                                )}
                                {visibleColumns.date && (
                                    <td className="px-4 py-3">
                                        {formatDate(cart.updated_at)}
                                    </td>
                                )}
                                {visibleColumns.status && (
                                    <td className="px-4 py-3">
                                        {statusBadge(cart)}
                                    </td>
                                )}
                                {visibleColumns.actions && (
                                    <td className="px-4 py-3">
                                        {renderActions(cart)}
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            )}

            {showAllLink && (
                <div className="border-t border-sidebar-border/70 px-4 py-2 text-right dark:border-sidebar-border">
                    <Link
                        href="/orders"
                        className="inline-flex items-center gap-1 text-sm font-medium text-brand-main hover:underline"
                    >
                        {t('See all orders')}
                        <ArrowRightIcon className="size-3.5" />
                    </Link>
                </div>
            )}

            <Dialog
                open={deleteConfirmCart !== null}
                onOpenChange={(open) => !open && setDeleteConfirmCart(null)}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {t('Confirmer la suppression')}
                        </DialogTitle>
                        <DialogDescription>
                            {t(
                                'Voulez-vous vraiment supprimer cette commande ? Cette action est irreversible.',
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="flex-col gap-2 sm:flex-row">
                        <Button
                            variant="outline"
                            onClick={() => setDeleteConfirmCart(null)}
                        >
                            {t('Annuler')}
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() =>
                                deleteConfirmCart &&
                                handleDelete(deleteConfirmCart.id)
                            }
                            disabled={
                                !!deleteConfirmCart &&
                                deletingId === deleteConfirmCart.id
                            }
                        >
                            {t('Supprimer')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={previewPdf !== null}
                onOpenChange={(open) => !open && setPreviewPdf(null)}
            >
                <DialogContent className="sm:max-w-5xl">
                    <DialogHeader>
                        <DialogTitle>{t('Apercu de la commande')}</DialogTitle>
                        <DialogDescription>
                            {previewPdf ? `Commande #${previewPdf.cartId}` : ''}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="h-[70vh] w-full overflow-hidden rounded-md border">
                        {previewPdf && (
                            <iframe
                                src={previewPdf.url}
                                title={`pdf-cart-${previewPdf.cartId}`}
                                className="h-full w-full"
                            />
                        )}
                    </div>
                    <DialogFooter className="flex-col gap-2 sm:flex-row">
                        <Button
                            variant="outline"
                            onClick={() => setPreviewPdf(null)}
                        >
                            {t('Fermer')}
                        </Button>
                        {previewPdf && (
                            <Button asChild>
                                <a
                                    href={previewPdf.url}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    {t('Ouvrir dans un nouvel onglet')}
                                </a>
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
