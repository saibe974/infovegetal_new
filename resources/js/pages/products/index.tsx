import { withAppLayout } from '@/layouts/app-layout';
import products from '@/routes/products';
import { useEffect, useRef, useState } from 'react';
import { SharedData, type BreadcrumbItem, Product, PaginatedCollection, type ProductCategory } from '@/types';
import { InfiniteScroll, usePage, router, Head } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { LoadingIcon } from '@/lib/icons';
import SearchSelect, { type Option as SearchOption } from '@/components/app/search-select';
import { DialogUpload } from '@/components/dialog-upload';
import { getEffectiveUser, isAdmin, hasPermission, canViewProducerNames } from '@/lib/roles';
import ProductsTable, {
    PRODUCTS_TABLE_COLUMNS_KEY,
    defaultProductsTableColumns,
    productsTableColumnLabels,
} from '@/components/products/products-table';
import { ColumnsMenu } from '@/components/columns-menu';
import { ListToolbar } from '@/components/list-toolbar';
import { useStoredColumns } from '@/hooks/use-stored-columns';
import { ProductsCardsList } from '@/components/products/products-cards-list';
import { ProductsSmallCardsList } from '@/components/products/products-small-cards-list';
import ProductsImportTreatment from '@/components/products/import';
import { useI18n } from '@/lib/i18n';
import BasicSticky from 'react-sticky-el';
import { ViewModeToggle, type ViewMode } from '@/components/ui/view-mode-toggle';
import { ProductsFilters } from '@/components/products/products-filters';
import { type CatalogSelection, SelectionBanner } from '@/components/promotions/selection-banner';
import { useIsMobile } from '@/hooks/use-mobile';
import { HEADER_SLIDE_TRANSITION } from '@/hooks/use-scroll-header-visibility';
import { useStickyTopOffset } from '@/hooks/use-sticky-top-offset';
import { useCollapseMenuForCart } from '@/hooks/use-collapse-menu-for-cart';
import { persistPagePreference } from '@/lib/display-preferences';
import ProductDetails from '@/components/products/product-details';
import { ButtonsActions } from '@/components/buttons-actions';
import { useCart } from '@/components/cart/use-cart';
import { ProductsExportPanel, type ProductExportOptions } from '@/components/products/products-template-export-panel';

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Products',
        href: products.index().url,
    },
];

type FiltersState = {
    active: 'all' | 'active' | 'inactive';
    category: number | null;
    country: string[];
    pot: string[];
    height: string[];
    producer: string[];
    image: 'all' | 'with' | 'without';
    promo: boolean | null;
    letter: string | null;
    selection: string | null;
};

type RawFilters = {
    active: boolean | null;
    category: number | null;
    country?: string[] | string | null;
    pot?: string[] | string | null;
    height?: string[] | string | null;
    producer?: string[] | string | null;
    image?: string | null;
    promo?: boolean | null;
    letter?: string | null;
    selection?: string | null;
};

type CartFilter = { cart?: string };
type FilterKey = 'active' | 'category' | 'country' | 'pot' | 'height' | 'producer' | 'image' | 'promo' | 'letter' | 'selection' | 'cart';

import { dbProduct } from '@/types';

type Props = {
    exportOptions: ProductExportOptions;
    collection: PaginatedCollection<Product>;
    q: string | null;
    filters?: RawFilters;
    categories?: ProductCategory[];
    dbProducts?: dbProduct[];
    categoryOptions?: number[];
    countryOptions?: string[];
    potOptions?: string[];
    heightOptions?: string[];
    imageOptions?: ('with' | 'without')[];
    promoOptions?: boolean[];
    producerOptions?: { id: number; name: string }[];
    letterOptions?: string[];
    selection?: { slug: string; title: string } | null;
    selections?: CatalogSelection[];
};

const normalizeMultiFilter = (value?: string[] | string | null): string[] => {
    const values = Array.isArray(value) ? value : value ? [value] : [];
    return Array.from(new Set(values.map((item) => String(item).trim()).filter(Boolean)));
};

const normalizeFilters = (raw?: RawFilters, cartFilter?: CartFilter): FiltersState & CartFilter => ({
    active: raw?.active === true ? 'active' : raw?.active === false ? 'inactive' : 'all',
    category: raw?.category ?? null,
    country: normalizeMultiFilter(raw?.country),
    pot: normalizeMultiFilter(raw?.pot),
    height: normalizeMultiFilter(raw?.height),
    producer: normalizeMultiFilter(raw?.producer),
    image: raw?.image === 'with' || raw?.image === 'without' ? raw.image : 'all',
    promo: raw?.promo ?? null,
    letter: raw?.letter ?? null,
    selection: raw?.selection ?? null,
    cart: cartFilter?.cart,
});


export default withAppLayout(breadcrumbs, (props: Props) => {
    const uniqueCount = Array.from(new Set(props.collection.data.map((p: Product) => p.id))).length;
    return uniqueCount < props.collection.meta.total;
}, ({ collection, q, filters: incomingFilters, categories = [], categoryOptions = [], countryOptions = [], potOptions = [], heightOptions = [], imageOptions = [], promoOptions = [], producerOptions = [], letterOptions = [], exportOptions, selection = null, selections = [] }: Props) => {
    // console.log(collection)
    const { t } = useI18n();
    const { auth, locale } = usePage<SharedData>().props;
    const showProducerNames = canViewProducerNames(auth?.user);
    const effectiveUser = getEffectiveUser(auth);
    const canEdit = isAdmin(effectiveUser) || hasPermission(effectiveUser, 'products.update');
    const canBulkEdit = isAdmin(effectiveUser);
    const openBulkEdit = () => {
        const params = new URLSearchParams(window.location.search);
        params.delete('page');
        router.get(`${products.admin.bulkEdit.url()}?${params.toString()}`);
    };
    const canDelete = isAdmin(effectiveUser) || hasPermission(effectiveUser, 'products.delete');
    const canImportExport = isAdmin(effectiveUser) || hasPermission(effectiveUser, 'products.import') || hasPermission(effectiveUser, 'products.export');
    const canExport = isAdmin(effectiveUser) || hasPermission(effectiveUser, 'products.export');
    const [exportView, setExportView] = useState(false);

    const page = usePage<{ searchPropositions?: Array<string | SearchOption> }>();
    const searchPropositions = page.props.searchPropositions ?? [];
    // const timerRef = useRef<ReturnType<typeof setTimeout>(undefined);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const propositionsRequestRef = useRef<AbortController | null>(null);
    useEffect(() => () => {
        if (timerRef.current) clearTimeout(timerRef.current);
        propositionsRequestRef.current?.abort();
    }, []);
    const [fetching, setFetching] = useState(false);
    const [search, setSearch] = useState('');

    // Le panier est maintenant géré via la session côté serveur
    const location = typeof window !== 'undefined' ? window.location : { search: '' };
    const urlParams = new URLSearchParams(location.search);
    const cartParam = urlParams.get('cart') === '1';

    const [filtersState, setFiltersState] = useState<FiltersState & CartFilter>(() => normalizeFilters(incomingFilters, { cart: cartParam ? '1' : undefined }));

    // Récupérer le contexte du panier pour afficher le badge
    const { items: cartItems } = useCart();

    useEffect(() => {
        setFiltersState(normalizeFilters(incomingFilters, { cart: cartParam ? '1' : undefined }));
    }, [incomingFilters, cartParam]);

    const getCategoryName = (categoryId: number | null) => {
        const category = categories.find((cat) => cat.id === categoryId);
        return category ? category.name : null;
    }

    const normalizeCountry = (value?: string | null) => {
        const trimmed = value?.trim();
        if (!trimmed) return null;
        return trimmed.length === 2 ? trimmed.toUpperCase() : trimmed;
    };

    const getCountryLabel = (value: string) => {
        const normalized = normalizeCountry(value) ?? value;
        if (normalized.length === 2 && typeof Intl !== 'undefined' && typeof Intl.DisplayNames !== 'undefined') {
            const displayNames = new Intl.DisplayNames([locale ?? 'fr'], { type: 'region' });
            return displayNames.of(normalized) ?? normalized;
        }
        return normalized;
    };

    const categoryChoices = categories.filter((category) =>
        categoryOptions.includes(category.id) && !(category.id === 1 && category.parent_id == null)
    );
    const countries = Array.from(
        new Set(
            countryOptions
                .map((value) => normalizeCountry(value))
                .filter((value): value is string => Boolean(value))
        )
    ).sort((a, b) => a.localeCompare(b));
    const singleCategory = categoryChoices.length === 1 ? categoryChoices[0] : null;
    const singleCountry = countries.length === 1 ? countries[0] : null;
    const singlePot = potOptions.length === 1 ? potOptions[0] : null;
    const singleHeight = heightOptions.length === 1 ? heightOptions[0] : null;
    const singleFilters = [
        singleCategory && filtersState.category === null
            ? { name: 'category', label: singleCategory.name }
            : null,
        singleCountry && filtersState.country.length === 0
            ? { name: 'country', label: getCountryLabel(singleCountry), country: singleCountry }
            : null,
        singlePot && filtersState.pot.length === 0
            ? { name: 'pot', label: String(singlePot), title: `${t('Pot diameter')}: ${singlePot}` }
            : null,
        singleHeight && filtersState.height.length === 0
            ? { name: 'height', label: String(singleHeight), title: `${t('Height')}: ${singleHeight}` }
            : null,
    ].filter((item): item is NonNullable<typeof item> => item !== null);

    const filtersActive = [
        filtersState.image !== 'all'
            ? {
                name: 'image',
                label: t(filtersState.image === 'with' ? 'With image' : 'Without image'),
                value: filtersState.image,
            }
            : null,
        filtersState.promo !== null
            ? { name: 'promo', label: t(filtersState.promo ? 'With promo' : 'Without promo') }
            : null,
        filtersState.active === 'inactive' ? { name: 'active', label: t('Inactive') } : null,
        filtersState.category !== null ? { name: 'category', label: getCategoryName(filtersState.category) || '' } : null,
        filtersState.country.length > 0
            ? {
                name: 'country',
                label: filtersState.country.map(getCountryLabel).join(', '),
                values: filtersState.country.map((value) => normalizeCountry(value) ?? value),
            }
            : null,
        filtersState.pot.length > 0
            ? { name: 'pot', label: `${t('Pot diameter')}: ${filtersState.pot.join(', ')}`, values: filtersState.pot }
            : null,
        filtersState.height.length > 0
            ? { name: 'height', label: `${t('Height')}: ${filtersState.height.join(', ')}`, values: filtersState.height }
            : null,
        filtersState.letter !== null
            ? { name: 'letter', label: `${t('First letter')}: ${filtersState.letter === '#' ? t('Other characters') : filtersState.letter}` }
            : null,
        filtersState.producer.length > 0
            ? {
                name: 'producer',
                label: filtersState.producer.map((id) => {
                    const producer = producerOptions.find((option) => String(option.id) === String(id));
                    return showProducerNames && producer?.name ? producer.name : `#${id}`;
                }).join(', '),
                values: filtersState.producer,
            }
            : null,
        filtersState.cart ? { name: 'cart', label: `${t('Cart')} (${cartItems.length})` } : null,
        filtersState.selection && selection ? { name: 'selection', label: `Sélection : ${selection.title}` } : null,
    ].filter((item): item is NonNullable<typeof item> => Boolean(item?.label));

    const [viewMode, setViewMode] = useState<ViewMode>(() => {
        if (typeof window === 'undefined') return 'table';
        const views = JSON.parse(localStorage.getItem('views') || '{}');
        return (views.products || 'table') as ViewMode;
    });
    const productsColumns = useStoredColumns(PRODUCTS_TABLE_COLUMNS_KEY, defaultProductsTableColumns);

    // 'docked' : filtres épinglés en colonne à gauche de la liste ; sinon panneau du SearchSelect
    const [filtersLayout, setFiltersLayout] = useState<'popover' | 'docked'>(() => {
        if (typeof window === 'undefined') return 'docked';
        const views = JSON.parse(localStorage.getItem('views') || '{}');
        return views.productsFilters === 'popover' ? 'popover' : 'docked';
    });
    const isMobile = useIsMobile();
    const hasAvailableFilters = categoryChoices.length >= 2
        || countryOptions.length >= 2
        || potOptions.length >= 2
        || heightOptions.length >= 2
        || producerOptions.length >= 2
        || imageOptions.length >= 2
        || promoOptions.length >= 2
        || letterOptions.length >= 2;
    const dockedFilters = !isMobile && filtersLayout === 'docked' && hasAvailableFilters;
    // La barre des initiales s'ajoute à droite de la colonne épinglée.
    const dockedWidth = letterOptions.length >= 2 || filtersState.letter !== null ? '19.5rem' : '17.5rem';
    const filtersStickyTop = useStickyTopOffset('.top-sticky, .header-search', dockedFilters);
    useCollapseMenuForCart(dockedFilters);

    const toggleFiltersPin = () => {
        setFiltersLayout((current) => {
            const next = current === 'docked' ? 'popover' : 'docked';
            if (typeof window !== 'undefined') {
                const views = JSON.parse(localStorage.getItem('views') || '{}');
                views.productsFilters = next;
                localStorage.setItem('views', JSON.stringify(views));
            }
            persistPagePreference('products', { filtersLayout: next });
            return next;
        });
    };

    const asideRef = useRef<HTMLElement | null>(null);
    const filtersColumnRef = useRef<HTMLDivElement | null>(null);

    // Colonne épinglée : réduit sa hauteur au fil du scroll pour que son bas
    // s'arrête au bas de la liste (jamais au-dessus du footer).
    useEffect(() => {
        const aside = asideRef.current;
        if (!dockedFilters || !aside) {
            return;
        }

        const update = () => {
            const column = filtersColumnRef.current;
            if (!column) {
                return;
            }

            const available = aside.getBoundingClientRect().bottom - filtersStickyTop - 16;
            if (available < 160) {
                column.style.visibility = 'hidden';
                return;
            }

            column.style.visibility = 'visible';
            // Ne jamais dépasser le viewport, sinon le bas de la colonne reste
            // hors d'atteinte et le défilement interne devient impossible.
            const maxViewport = Math.max(160, window.innerHeight - filtersStickyTop - 16);
            column.style.maxHeight = `${Math.min(Math.floor(available), Math.floor(maxViewport))}px`;
        };

        update();
        window.addEventListener('scroll', update, { passive: true });
        window.addEventListener('resize', update);
        const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
        observer?.observe(aside);

        return () => {
            window.removeEventListener('scroll', update);
            window.removeEventListener('resize', update);
            observer?.disconnect();
        };
    }, [dockedFilters, filtersStickyTop]);

    const buildQueryParams = (nextFilters: FiltersState & CartFilter, searchOverride: string | null = q ?? '') => {
        const params: Record<string, string | number | string[]> = {};
        const qValue = (searchOverride ?? '').trim();

        if (qValue.length > 0) {
            params.q = qValue;
        }

        if (nextFilters.active === 'active') {
            params.active = 1;
        } else if (nextFilters.active === 'inactive') {
            params.active = 0;
        }

        if (nextFilters.category) {
            params.category = nextFilters.category;
        }

        if (nextFilters.country.length > 0) {
            params.country = nextFilters.country;
        }

        if (nextFilters.pot.length > 0) {
            params.pot = nextFilters.pot;
        }

        if (nextFilters.height.length > 0) {
            params.height = nextFilters.height;
        }

        if (nextFilters.producer.length > 0) {
            params.producer = nextFilters.producer;
        }

        if (nextFilters.image !== 'all') {
            params.image = nextFilters.image;
        }

        if (nextFilters.promo !== null) {
            params.promo = nextFilters.promo ? 1 : 0;
        }

        if (nextFilters.letter) {
            params.letter = nextFilters.letter;
        }

        if (nextFilters.selection) {
            params.selection = nextFilters.selection;
        }

        if (nextFilters.cart) {
            params.cart = 1;
        }

        return params;
    };

    // The filters panel does not know the cart and selection filters: keep them unless explicitly given.
    const applyFilters = (next: Omit<FiltersState, 'selection'> & Partial<Pick<FiltersState, 'selection'>> & CartFilter) => {
        const mergedFilters: FiltersState & CartFilter = {
            ...next,
            selection: next.selection !== undefined ? next.selection : filtersState.selection,
            cart: Object.prototype.hasOwnProperty.call(next, 'cart') ? next.cart : filtersState.cart,
        };

        setFiltersState(mergedFilters);
        router.get(window.location.pathname, buildQueryParams(mergedFilters), {
            preserveState: exportView,
            reset: exportView ? ['collection'] : [],
            replace: true,
            preserveScroll: false,
        });
    };

    const removeFilter = (key: FilterKey) => {
        const nextFilters = { ...filtersState };
        if (key === 'active') {
            nextFilters.active = 'all';
        } else if (key === 'category') {
            nextFilters.category = null;
        } else if (key === 'country') {
            nextFilters.country = [];
        } else if (key === 'pot') {
            nextFilters.pot = [];
        } else if (key === 'height') {
            nextFilters.height = [];
        } else if (key === 'producer') {
            nextFilters.producer = [];
        } else if (key === 'image') {
            nextFilters.image = 'all';
        } else if (key === 'promo') {
            nextFilters.promo = null;
        } else if (key === 'letter') {
            nextFilters.letter = null;
        } else if (key === 'selection') {
            nextFilters.selection = null;
        } else if (key === 'cart') {
            nextFilters.cart = undefined;
            // Seulement effacer le filtre session, pas le panier lui-même
            fetch('/products/save-cart-filter', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({ cart_ids: [] }),
            }).catch(err => console.error('Erreur clear cart:', err));
        }
        applyFilters(nextFilters);
    }

    // The promotion selection survives a search pick; only « clear all » drops it.
    const resetFilters = (searchQuery: string | null = null, category: number | null = null, keepSelection = true) => {
        const nextFilters: FiltersState & CartFilter = {
            active: 'all',
            category,
            country: [],
            pot: [],
            height: [],
            producer: [],
            image: 'all',
            promo: null,
            letter: null,
            selection: keepSelection ? filtersState.selection : null,
            cart: undefined,
        };

        setSearch('');
        setFiltersState(nextFilters);

        if (filtersState.cart) {
            fetch('/products/save-cart-filter', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({ cart_ids: [] }),
            }).catch(err => console.error('Erreur clear cart:', err));
        }

        router.get(window.location.pathname, buildQueryParams(nextFilters, searchQuery), {
            preserveState: exportView,
            reset: exportView ? ['collection'] : [],
            replace: true,
            preserveScroll: false,
        });
    };

    const clearAllFilters = () => resetFilters(null, null, false);

    // Local state for client-fetched propositions to avoid Inertia refresh
    const [searchPropositionsState, setSearchPropositions] = useState<Array<string | SearchOption>>(searchPropositions ?? []);

    const handleSearch = (s: string) => {
        setSearch(s);
        propositionsRequestRef.current?.abort();
        setSearchPropositions([]);
        if (timerRef.current) {
            clearTimeout(timerRef.current);
        }
        if (s.length < 2) {
            setFetching(false);
            return;
        }
        const controller = new AbortController();
        propositionsRequestRef.current = controller;
        setFetching(true);
        timerRef.current = setTimeout(async () => {
            try {
                const params = new URLSearchParams({ context: 'products', limit: '10' });
                Object.entries(buildQueryParams(filtersState, s)).forEach(([key, value]) => {
                    if (Array.isArray(value)) {
                        value.forEach((item) => params.append(`${key}[]`, item));
                    } else {
                        params.set(key, String(value));
                    }
                });
                const res = await fetch(`/search-propositions?${params}`, { signal: controller.signal });
                if (!res.ok) return;
                const json = await res.json();
                if (!controller.signal.aborted) {
                    setSearchPropositions((json.propositions || []) as Array<string | SearchOption>);
                }
            } catch (error) {
                if (!controller.signal.aborted) console.error('Erreur propositions produits:', error);
            } finally {
                if (!controller.signal.aborted) setFetching(false);
            }
        }, 300);
    }

    const onSelect = (mysearch: string, options?: { force?: boolean }) => {
        const trimmed = (mysearch ?? '').trim();
        // If explicit clear requested, remove q from URL instead of setting q=""
        if (options?.force && trimmed.length === 0) {
            setSearch('');
            router.get(window.location.pathname, buildQueryParams(filtersState, null), {
                preserveState: exportView,
                reset: exportView ? ['collection'] : [],
                replace: true,
                preserveScroll: false,
            });
            return;
        }

        // Otherwise ignore empty submissions
        if (trimmed.length === 0) {
            return;
        }

        setSearch('');
        // Validation: navigation complète pour réactualiser la page
        router.get(window.location.pathname, buildQueryParams(filtersState, trimmed), {
            preserveState: exportView,
            reset: exportView ? ['collection'] : [],
            replace: true,
            preserveScroll: false,
        });

        // console.log("selected:", trimmed);
    };

    const handleSelectOption = (option: SearchOption) => {
        if (option.kind === 'category' && typeof option.id === 'number') {
            resetFilters(null, option.id);
        } else {
            resetFilters(option.value);
        }

        return true;
    };

    const uniqueCount = Array.from(new Set(collection.data.map((p: Product) => p.id))).length;

    // console.log('Debug filters:', { 
    //     filtersState, 
    //     dbProducts, 
    //     incomingFilters,
    //     filtersActive 
    // })

    const uniqueProducts = Array.from(new Map(collection.data.map((p) => [p.id, p])).values());
    const singleProduct = uniqueProducts.length === 1 ? uniqueProducts[0] : null;

    const productsFiltersProps = {
        categories,
        categoryOptions,
        countryOptions,
        potOptions,
        heightOptions,
        imageOptions,
        promoOptions,
        producerOptions,
        letterOptions,
        active: filtersState.active,
        categoryId: filtersState.category,
        country: filtersState.country,
        pot: filtersState.pot,
        height: filtersState.height,
        producer: filtersState.producer,
        image: filtersState.image,
        promo: filtersState.promo,
        letter: filtersState.letter,
        onApply: applyFilters,
    };

    return (
        <>
            <Head title={t('Products')} />
            {/* Promotes the other selections; the one filtering the catalogue only shows as an active filter chip. */}
            {selections.length > 0 && !exportView && <SelectionBanner selections={selections} onShow={(slug) => applyFilters({ ...filtersState, selection: slug })} />}
            <ListToolbar
                className="header-search z-25"
                search={
                    <SearchSelect
                        value={search}
                        onChange={handleSearch}
                        onSubmit={onSelect}
                        onSelectOption={handleSelectOption}
                        propositions={searchPropositionsState}
                        loading={fetching}
                        count={collection.meta.total}
                        compactMobile
                        query={q ?? ''}
                        fixedFilters={singleFilters}
                        filters={dockedFilters || !hasAvailableFilters ? undefined : (
                            <ProductsFilters
                                {...productsFiltersProps}
                                pin={{ docked: filtersLayout === 'docked', onToggle: toggleFiltersPin }}
                            />
                        )}
                        filtersActive={filtersActive}
                        removeFilter={(key: string) => removeFilter(key as FilterKey)}
                        clearAll={clearAllFilters}
                    />
                }
            >
                {!exportView && (
                    <ViewModeToggle
                        viewMode={viewMode}
                        onViewModeChange={setViewMode}
                        pageKey="products"
                        compact
                        modes={['table', 'list', 'grid']}
                        mobileMenuModes={['list', 'grid']}
                    />
                )}
                {viewMode === 'table' && !exportView && (
                    <ColumnsMenu
                        className="hidden sm:inline-flex"
                        columns={productsTableColumnLabels(t)}
                        visible={productsColumns.columns}
                        onChange={productsColumns.setColumn}
                        onReset={productsColumns.reset}
                    />
                )}
                {(canImportExport || canBulkEdit) && !exportView && (
                    <ButtonsActions
                        className='hidden md:flex'
                        import={
                            <DialogUpload
                                title='Upload'
                                description={t('Upload a file')}
                                uploadUrl='/upload'
                                importProcessUrl={products.admin.import.process.url()}
                                importProcessChunkUrl={products.admin.import.process_chunk.url()}
                                importCancelUrl={products.admin.import.cancel.url()}
                                importProgressUrl={(id) => products.admin.import.progress.url({ id })}
                                postTreatmentComponent={ProductsImportTreatment}
                                finishedLink={{
                                    label: t('Missing image'),
                                    href: products.images.index.url(),
                                }}
                                buttonLabel=''
                            />
                        }
                        export={canExport ? () => setExportView(true) : undefined}
                        exportLabel={t('Export')}
                        edit={canBulkEdit ? openBulkEdit : undefined}
                    />
                )}
                {(canExport || canBulkEdit) && !exportView && (
                    <ButtonsActions
                        className="md:hidden"
                        export={canExport ? () => setExportView(true) : undefined}
                        exportLabel={t('Export')}
                        edit={canBulkEdit ? openBulkEdit : undefined}
                    />
                )}
            </ListToolbar>

            {canExport && exportView ? (
                <ProductsExportPanel
                    onBack={() => setExportView(false)}
                    total={collection.meta.total}
                    options={exportOptions}
                    catalogUrl={page.url}
                    exportUrl={products.admin.export.url()}
                />
            ) : (
                <div className={dockedFilters ? 'flex gap-6' : undefined}>
                    {dockedFilters && (
                        <aside ref={asideRef} className="shrink-0" style={{ width: dockedWidth }}>
                            <BasicSticky
                                topOffset={-filtersStickyTop}
                                stickyStyle={{ top: filtersStickyTop, width: dockedWidth, zIndex: 20, transition: HEADER_SLIDE_TRANSITION }}
                            >
                                <div
                                    ref={filtersColumnRef}
                                    className="overflow-y-auto overscroll-contain"
                                    style={{ maxHeight: `calc(100dvh - ${filtersStickyTop + 16}px)` }}
                                >
                                    <ProductsFilters
                                        {...productsFiltersProps}
                                        variant="column"
                                        pin={{ docked: filtersLayout === 'docked', onToggle: toggleFiltersPin }}
                                    />
                                </div>
                            </BasicSticky>
                        </aside>
                    )}
                    <div className={dockedFilters ? 'min-w-0 flex-1' : undefined}>
                        {collection.data.length === 0 ? (
                            <div className='w-full flex flex-col items-center justify-center gap-4'>
                                {q ? (
                                    <>
                                        <p className='text-lg'>{t('No products match your search.')}</p>
                                        <Button
                                            variant='secondary'
                                            onClick={() => router.visit(products.index().url)}
                                        >
                                            {t('Reset search')}
                                        </Button>
                                    </>
                                ) : (
                                    <p className='text-lg'>{t('No products available.')}</p>
                                )}
                            </div>
                        ) : singleProduct ? (
                            <ProductDetails product={singleProduct} showBackLink={false} />
                        ) : (
                            <InfiniteScroll data="collection" buffer={600} className=''>
                                {viewMode === 'table' ? (
                                    <ProductsTable
                                        collection={{
                                            ...collection,
                                            data: uniqueProducts,
                                        }}
                                        canEdit={canEdit}
                                        canDelete={canDelete}
                                    />
                                ) : viewMode === 'list' ? (
                                    <ProductsSmallCardsList
                                        products={uniqueProducts}
                                        canEdit={canEdit}
                                        canDelete={canDelete}
                                        showStatusBadge={filtersState.active !== 'active'}
                                    />
                                ) : (
                                    <ProductsCardsList
                                        products={uniqueProducts}
                                        canEdit={canEdit}
                                        canDelete={canDelete}
                                        showStatusBadge={filtersState.active !== 'active'}
                                    />
                                )}
                            </InfiniteScroll>
                        )}

                        {singleProduct === null && uniqueCount < collection.meta.total &&
                            <div className='w-full h-50 flex items-center justify-center mt-4'>
                                <LoadingIcon size={50} className='animate-spin text-brand-main' />
                            </div>
                        }
                    </div>
                </div>
            )}
        </>

    )
})
