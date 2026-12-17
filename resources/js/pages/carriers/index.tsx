import { SortableTableHead } from '@/components/ui/sortable-table-head';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { withAppLayout } from '@/layouts/app-layout';
import carriers from '@/routes/carriers';
import {
    type BreadcrumbItem,
    type Carrier,
    type PaginatedCollection,
} from '@/types';
import { Head, InfiniteScroll, Link, router } from '@inertiajs/react';
import { useRef, useState } from 'react';
import { CarrierBases, TaxgoInput, formatDays } from '@/components/carriers/carrier-parts';

import SearchSelect from '@/components/app/search-select';
import { ButtonsActions } from '@/components/buttons-actions';
import { useI18n } from '@/lib/i18n';
import { ColumnsMenu } from '@/components/columns-menu';
import { ListToolbar } from '@/components/list-toolbar';
import { useStoredColumns } from '@/hooks/use-stored-columns';
import { RowActions } from '@/components/row-actions';

type OptionalColumn = 'name' | 'bases' | 'days' | 'taxgo' | 'zones' | 'actions';
type ColumnVisibility = Record<OptionalColumn, boolean>;

const defaultColumnVisibility: ColumnVisibility = {
    name: true,
    bases: true,
    days: true,
    taxgo: true,
    zones: true,
    actions: true,
};

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Carriers',
        href: carriers.index().url,
    },
];

type Props = {
    collection: PaginatedCollection<Carrier>;
    q?: string | null;
};

export default withAppLayout(breadcrumbs, true, ({ collection, q }: Props) => {
    const { t } = useI18n();
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [fetching, setFetching] = useState(false);
    const [search, setSearch] = useState('');

    const {
        columns: visibleColumns,
        setColumn,
        reset: resetColumns,
    } = useStoredColumns<OptionalColumn>(
        'carriersListColumns',
        defaultColumnVisibility,
    );

    const configurableColumns: Array<{ key: OptionalColumn; label: string }> = [
        { key: 'name', label: t('Name') },
        { key: 'bases', label: t('Deliverable bases') },
        { key: 'days', label: t('Days') },
        { key: 'taxgo', label: t('Taxgo') },
        { key: 'zones', label: t('Zones') },
        { key: 'actions', label: t('Actions') },
    ];

    const handleSearch = (s: string) => {
        setSearch(s);
        if (timerRef.current) {
            clearTimeout(timerRef.current);
        }
        router.cancelAll();
        if (s.length < 2) return;
        setFetching(true);
        timerRef.current = setTimeout(() => {
            setFetching(false);
        }, 150);
    };

    const onSelect = (value: string, options?: { force?: boolean }) => {
        const trimmed = (value ?? '').trim();
        if (options?.force && trimmed.length === 0) {
            const url = new URL(window.location.href);
            url.searchParams.delete('q');
            router.visit(url.toString(), { replace: true });
            setSearch('');
            return;
        }

        if (trimmed.length === 0) return;
        setSearch('');
        router.get(
            window.location.pathname,
            { q: trimmed },
            {
                preserveState: false,
                replace: true,
                preserveScroll: false,
            },
        );
    };

    return (
        <>
            <Head title={t('Carriers')} />
            <ListToolbar
                search={
                    <SearchSelect
                        value={search}
                        onChange={handleSearch}
                        onSubmit={onSelect}
                        propositions={[]}
                        loading={fetching}
                        count={collection.meta.total}
                        query={q ?? ''}
                        placeholder={t('Search carriers')}
                    />
                }
            >
                <ColumnsMenu
                    columns={configurableColumns}
                    visible={visibleColumns}
                    onChange={setColumn}
                    onReset={resetColumns}
                />
                <ButtonsActions
                    add={() => router.visit(carriers.create().url)}
                />
            </ListToolbar>

            <InfiniteScroll data="collection">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <SortableTableHead field="id">
                                ID
                            </SortableTableHead>
                            {visibleColumns.name && (
                                <SortableTableHead field="name">
                                    {t('Name')}
                                </SortableTableHead>
                            )}
                            {visibleColumns.bases && (
                                <TableHead>
                                    {t('Deliverable bases')}
                                </TableHead>
                            )}
                            {visibleColumns.days && (
                                <SortableTableHead field="days">
                                    {t('Days')}
                                </SortableTableHead>
                            )}
                            {visibleColumns.taxgo && (
                                <SortableTableHead field="taxgo">
                                    {t('Taxgo')}
                                </SortableTableHead>
                            )}
                            {visibleColumns.zones && (
                                <SortableTableHead field="zones_count">
                                    {t('Zones')}
                                </SortableTableHead>
                            )}
                            {visibleColumns.actions && (
                                <TableHead className="text-end">
                                    {t('Actions')}
                                </TableHead>
                            )}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {Array.from(
                            new Map(
                                collection.data.map((item) => [item.id, item]),
                            ).values(),
                        ).map((item) => (
                            <TableRow key={item.id}>
                                <TableCell>{item.id}</TableCell>
                                {visibleColumns.name && (
                                    <TableCell>
                                        <Link
                                            href={carriers.edit(item.id as number)}
                                            className="font-medium hover:underline"
                                        >
                                            {item.name}
                                        </Link>
                                    </TableCell>
                                )}
                                {visibleColumns.bases && (
                                    <TableCell>
                                        <CarrierBases carrier={item} />
                                    </TableCell>
                                )}
                                {visibleColumns.days && (
                                    <TableCell>
                                        {formatDays(item.days, t)}
                                    </TableCell>
                                )}
                                {visibleColumns.taxgo && (
                                    <TableCell>
                                        <TaxgoInput carrier={item} />
                                    </TableCell>
                                )}
                                {visibleColumns.zones && (
                                    <TableCell>{item.zones_count ?? 0}</TableCell>
                                )}
                                {visibleColumns.actions && (
                                    <TableCell>
                                    <RowActions
                                        edit={carriers.edit(item.id as number).url}
                                        delete={carriers.destroy(item.id as number).url}
                                        name={item.name}
                                        confirm={{ preference: 'deleteCarrier' }}
                                    />
                                </TableCell>
                                )}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </InfiniteScroll>
        </>
    );
});
