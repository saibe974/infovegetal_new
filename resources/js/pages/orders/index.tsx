import SearchSelect from '@/components/app/search-select';
import {
    COLUMN_KEYS,
    COLUMN_LABELS,
    CartsList,
    statusLabels,
    type CartSummary,
    type ColumnVisibility,
} from '@/components/cart/carts-list';
import { ButtonsActions } from '@/components/buttons-actions';
import { ColumnsMenu } from '@/components/columns-menu';
import { ListToolbar } from '@/components/list-toolbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    ViewModeToggle,
    type ViewMode,
} from '@/components/ui/view-mode-toggle';
import { withAppLayout } from '@/layouts/app-layout';
import { useI18n } from '@/lib/i18n';
import { formatCurrency } from '@/lib/utils';
import { type BreadcrumbItem, type PaginatedCollection } from '@/types';
import { Head, InfiniteScroll, router } from '@inertiajs/react';
import { useStoredColumns } from '@/hooks/use-stored-columns';
import { RemoveIcon } from '@/lib/icons';
import { useMemo, useState } from 'react';

type Filters = {
    status: string[];
    invoiced: 'yes' | 'no' | null;
    from: string | null;
    to: string | null;
};

type Props = {
    collection: PaginatedCollection<CartSummary>;
    q?: string | null;
    filters: Filters;
    statusCounts: Record<string, number>;
    summary: { count: number; total: number };
};

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Orders', href: '/orders' }];

const STATUS_ORDER = [
    'current',
    'processing',
    'delivering',
    'delivered',
    'closed',
    'processed',
];

const COLUMNS_STORAGE_KEY = 'ordersListColumns';
const VIEW_STORAGE_KEY = 'orders';

type OrdersView = 'table' | 'list' | 'grid';

const defaultColumns = Object.fromEntries(
    COLUMN_KEYS.map((key) => [key, true]),
) as ColumnVisibility;

const readStoredView = (): OrdersView => {
    if (typeof window === 'undefined') return 'table';
    try {
        const views = JSON.parse(localStorage.getItem('views') || '{}');
        const view = views[VIEW_STORAGE_KEY];
        return view === 'list' || view === 'grid' ? view : 'table';
    } catch {
        return 'table';
    }
};

/** Paramètres d'URL courants, sans la pagination. */
const currentParams = () => {
    const params = new URLSearchParams(window.location.search);
    params.delete('page');
    return params;
};

export default withAppLayout<Props>(
    breadcrumbs,
    true,
    ({ collection, q, filters, statusCounts, summary }) => {
        const { t } = useI18n();
        const [search, setSearch] = useState('');
        const [view, setView] = useState<OrdersView>(readStoredView);
        const {
            columns,
            setColumn,
            reset: resetColumns,
        } = useStoredColumns<keyof ColumnVisibility>(
            COLUMNS_STORAGE_KEY,
            defaultColumns,
        );

        // Les mêmes réglages que le widget, pilotés ici par la page.
        const settings = useMemo(
            () => ({
                view: view === 'grid' ? 'cards' : view,
                status: 'all',
                limit: 0,
                ...Object.fromEntries(
                    COLUMN_KEYS.map((key) => [
                        `show${key.charAt(0).toUpperCase()}${key.slice(1)}`,
                        columns[key],
                    ]),
                ),
            }),
            [view, columns],
        );

        const carts = useMemo(
            () =>
                Array.from(
                    new Map(
                        collection.data.map((item) => [item.id, item]),
                    ).values(),
                ),
            [collection.data],
        );

        const visit = (params: URLSearchParams) => {
            const query = params.toString();
            router.visit(
                window.location.pathname + (query ? `?${query}` : ''),
                {
                    preserveState: false,
                    preserveScroll: true,
                    replace: true,
                },
            );
        };

        const setParam = (name: string, value: string | null) => {
            const params = currentParams();
            if (value) params.set(name, value);
            else params.delete(name);
            visit(params);
        };

        const toggleStatus = (status: string | null) => {
            const params = currentParams();
            const selected = new Set(filters.status);
            params.delete('status[]');
            if (status !== null) {
                if (selected.has(status)) selected.delete(status);
                else selected.add(status);
                selected.forEach((value) => params.append('status[]', value));
            }
            visit(params);
        };

        const onSearchSubmit = (
            value: string,
            options?: { force?: boolean },
        ) => {
            const trimmed = (value ?? '').trim();
            if (!options?.force && trimmed.length === 0) return;
            setSearch('');
            setParam('q', trimmed || null);
        };

        const hasFilters =
            !!q ||
            filters.status.length > 0 ||
            !!filters.invoiced ||
            !!filters.from ||
            !!filters.to;

        const resetFilters = () => {
            const params = currentParams();
            ['q', 'status[]', 'invoiced', 'from', 'to'].forEach((name) =>
                params.delete(name),
            );
            visit(params);
        };

        const allCount = Object.values(statusCounts).reduce(
            (sum, count) => sum + count,
            0,
        );
        const shownStatuses = STATUS_ORDER.filter(
            (status) =>
                (statusCounts[status] ?? 0) > 0 ||
                filters.status.includes(status),
        );

        const exportUrl = () => {
            const query = currentParams().toString();
            return `/orders/export${query ? `?${query}` : ''}`;
        };

        const chipClass = (active: boolean) =>
            `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition ${
                active
                    ? 'border-brand-main bg-brand-main/15 font-medium text-brand-main'
                    : 'hover:bg-accent'
            }`;

        return (
            <>
                <Head title={t('Orders')} />
                <ListToolbar
                    search={
                        <SearchSelect
                            value={search}
                            onChange={setSearch}
                            onSubmit={onSearchSubmit}
                            propositions={[]}
                            count={summary.count}
                            query={q ?? ''}
                            placeholder={t(
                                'Search by number, client, email or comment',
                            )}
                        />
                    }
                >
                    <ViewModeToggle
                        viewMode={view}
                        onViewModeChange={(mode: ViewMode) =>
                            setView(mode as OrdersView)
                        }
                        pageKey={VIEW_STORAGE_KEY}
                        modes={['table', 'list', 'grid']}
                        mobileMenuModes={['list', 'grid']}
                    />
                    <ColumnsMenu
                        columns={COLUMN_KEYS.map((key) => ({
                            key,
                            label: t(COLUMN_LABELS[key]),
                        }))}
                        visible={columns}
                        onChange={setColumn}
                        onReset={resetColumns}
                    />
                    <ButtonsActions export={exportUrl()} />
                </ListToolbar>

                <div className="mb-4 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            className={chipClass(filters.status.length === 0)}
                            onClick={() => toggleStatus(null)}
                        >
                            {t('All orders')}
                            <span className="text-xs opacity-70">
                                {allCount}
                            </span>
                        </button>
                        {shownStatuses.map((status) => (
                            <button
                                key={status}
                                type="button"
                                aria-pressed={filters.status.includes(status)}
                                className={chipClass(
                                    filters.status.includes(status),
                                )}
                                onClick={() => toggleStatus(status)}
                            >
                                {t(statusLabels[status] ?? status)}
                                <span className="text-xs opacity-70">
                                    {statusCounts[status] ?? 0}
                                </span>
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-end gap-3">
                        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                            {t('Invoicing')}
                            <Select
                                value={filters.invoiced ?? 'all'}
                                onValueChange={(value) =>
                                    setParam(
                                        'invoiced',
                                        value === 'all' ? null : value,
                                    )
                                }
                            >
                                <SelectTrigger className="h-9 w-44">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">
                                        {t('All orders')}
                                    </SelectItem>
                                    <SelectItem value="yes">
                                        {t('Invoiced')}
                                    </SelectItem>
                                    <SelectItem value="no">
                                        {t('Not invoiced')}
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        </label>
                        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                            {t('Updated from')}
                            <Input
                                type="date"
                                className="h-9 w-40"
                                value={filters.from ?? ''}
                                max={filters.to ?? undefined}
                                onChange={(event) =>
                                    setParam('from', event.target.value || null)
                                }
                            />
                        </label>
                        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                            {t('to')}
                            <Input
                                type="date"
                                className="h-9 w-40"
                                value={filters.to ?? ''}
                                min={filters.from ?? undefined}
                                onChange={(event) =>
                                    setParam('to', event.target.value || null)
                                }
                            />
                        </label>
                        {hasFilters && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-9"
                                onClick={resetFilters}
                            >
                                <RemoveIcon className="size-4" />
                                {t('Reset filters')}
                            </Button>
                        )}
                        <p className="ml-auto text-sm text-muted-foreground">
                            {summary.count}{' '}
                            {t(summary.count > 1 ? 'orders' : 'order')} ·{' '}
                            <span className="font-medium text-foreground">
                                {formatCurrency(summary.total)}
                            </span>
                        </p>
                    </div>
                </div>

                <InfiniteScroll data="collection">
                    <CartsList settings={settings} carts={carts} sortable />
                </InfiniteScroll>
            </>
        );
    },
);
