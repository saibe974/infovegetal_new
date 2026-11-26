import { ButtonsActions } from '@/components/buttons-actions';
import {
    getCarrierOverridesStorageKey,
    readCarrierOverrides,
    subscribeToCarrierOverrides,
    writeCarrierOverrides,
    type CarrierOverrides,
} from '@/components/cart/cart-carrier-storage';
import {
    getCartDiscountsStorageKey,
    readCartDiscounts,
    writeCartDiscounts,
    type CartDiscountDraft as DbDiscountDraft,
    type CartDiscountType as DiscountType,
} from '@/components/cart/cart-discount-storage';
import { useCartOrder } from '@/components/cart/cart-order.context';
import {
    getCartPricing,
    getPurchaseBasesPerUnit,
    type PurchaseBasesPerUnit,
} from '@/components/cart/cart-pricing';
import {
    getQuantityStep,
    getUniteQuantity,
} from '@/components/cart/cart-quantity-rules';
import {
    buildCartTransportContext,
    calculateCartShipping,
    getCarrierOptions,
    refreshCartTransport,
} from '@/components/cart/cart-shipping';
import { CartContext } from '@/components/cart/cart.context';
import { getProductCartImage } from '@/components/products/product-cart-image';
import {
    buildRollDistribution,
    ProductRoll,
} from '@/components/products/product-roll';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import CountryFlag from '@/components/ui/country-flag';
import { DatePicker } from '@/components/ui/datePicker';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { StickyBar } from '@/components/ui/sticky-bar';
import { HEADER_SLIDE_TRANSITION, useHeaderHiddenShift } from '@/hooks/use-scroll-header-visibility';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { withAppLayout } from '@/layouts/app-layout';
import { useI18n } from '@/lib/i18n';
import { getEffectiveUser, hasAnyRole, hasPermission } from '@/lib/roles';
import {
    computeSellingPrice,
    normalizeSellingPrice,
} from '@/lib/selling-price';
import { cn, formatCurrency } from '@/lib/utils';
import products from '@/routes/products';
import { SharedData, type BreadcrumbItem } from '@/types';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    ArrowLeftCircle,
    FlowerIcon,
    Info,
    Minus,
    Pencil,
    Plus,
    TicketPercent,
    Trash2,
    TruckIcon,
} from 'lucide-react';
import {
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type MouseEvent,
} from 'react';
import BasicSticky from 'react-sticky-el';

type Props = Record<string, never>;

/** Prix client (revente) affiché en gris sous le prix d'achat. */
type ClientPrice = {
    unit: number;
    total: number;
    /** Prix client si le transport facturé en plus était nul (achat rendu). */
    withoutExtraTransport: { unit: number; total: number } | null;
};

/** Écart relatif du vrai prix par rapport au prix calculé. */
const priceGap = (real: number, calculated: number): number =>
    calculated > 0 ? (real - calculated) / calculated : 0;

/** Couleur du vrai prix selon son écart : > 20 % rouge, > 5 % orange, sinon vert. */
function gapColorClass(gap: number): string {
    if (gap > 0.2) return 'text-red-600 dark:text-red-400';
    if (gap > 0.05) return 'text-orange-500 dark:text-orange-400';
    return 'text-green-600 dark:text-green-400';
}

/**
 * Prix client (revente) sous le prix d'achat, en gris. Achat rendu avec
 * transport facturé en plus : en gris le prix calculé sans ce transport, puis
 * le vrai prix client (transport facturé inclus) coloré selon l'écart, avec un
 * « i » qui explique la différence.
 */
function ClientPriceHint({
    price,
    field,
}: {
    price: ClientPrice | null;
    field: 'unit' | 'total';
}) {
    const { t } = useI18n();
    if (!price) return null;

    const calculated = price.withoutExtraTransport?.[field];
    const gap =
        calculated !== undefined ? priceGap(price[field], calculated) : 0;

    return (
        <>
            <p className="text-xs font-normal text-muted-foreground">
                {formatCurrency(calculated ?? price[field])}
            </p>
            {calculated !== undefined ? (
                <p
                    className={cn(
                        'inline-flex items-center gap-1 text-xs font-normal',
                        gapColorClass(gap),
                    )}
                >
                    {formatCurrency(price[field])}
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <button
                                type="button"
                                aria-label={t('Explication du prix client')}
                                className="text-blue-600 dark:text-blue-400"
                            >
                                <Info className="size-3.5" />
                            </button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs text-left">
                            {t('Prix client souhaité')} :{' '}
                            {formatCurrency(calculated)}.{' '}
                            {t('Prix client réel')} :{' '}
                            {formatCurrency(price[field])} (+
                            {Math.round(gap * 1000) / 10} %).{' '}
                            {t(
                                "L'écart vient du transport facturé en plus du prix rendu (roll incomplet, minimum de transport, suppléments). Avec des rolls complets, le prix réel rejoint le prix souhaité.",
                            )}
                        </TooltipContent>
                    </Tooltip>
                </p>
            ) : null}
        </>
    );
}

const useCartSidebarTopOffset = () => {
    const [topOffset, setTopOffset] = useState(0);
    // Le header garde sa hauteur quand il se masque : on retire son décalage ici.
    const headerShift = useHeaderHiddenShift();

    useEffect(() => {
        const elements = Array.from(
            document.querySelectorAll<HTMLElement>(
                '.top-sticky, .sticky-bar-cart',
            ),
        );

        const update = () => {
            const nextOffset = elements.reduce((total, element) => {
                const marginBottom = element.classList.contains(
                    'sticky-bar-cart',
                )
                    ? Number.parseFloat(
                          window.getComputedStyle(element).marginBottom,
                      ) || 0
                    : 0;

                return (
                    total +
                    Math.ceil(
                        element.getBoundingClientRect().height + marginBottom,
                    )
                );
            }, 0);

            setTopOffset(nextOffset);
        };

        update();
        window.addEventListener('resize', update);

        const resizeObserver =
            typeof ResizeObserver !== 'undefined'
                ? new ResizeObserver(update)
                : null;
        elements.forEach((element) => resizeObserver?.observe(element));

        return () => {
            window.removeEventListener('resize', update);
            resizeObserver?.disconnect();
        };
    }, []);

    return Math.max(0, topOffset - headerShift);
};

const parseDiscountValue = (value: string): number => {
    const parsed = Number(value.replace(',', '.'));
    return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
};

const calculateDiscountAmount = (
    grossTotal: number,
    discount?: DbDiscountDraft,
): number => {
    if (!discount || grossTotal <= 0) return 0;

    const value = parseDiscountValue(discount.value);
    const amount =
        discount.type === 'percent'
            ? (grossTotal * Math.min(100, value)) / 100
            : Math.min(grossTotal, value);

    return Math.round(amount * 100) / 100;
};

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Products',
        href: products.index().url,
    },
];

const toText = (value: unknown): string =>
    value === undefined || value === null ? '' : String(value);

type CartCarrierTiming = {
    name: string;
    days: string[] | null;
    minimum_delay_hours: number;
    order_cutoff_time: string;
};

const formatLocalDate = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const getDayOfWeek = (dateStr: string): number => {
    const date = new Date(`${dateStr}T00:00:00`);
    return ((date.getDay() + 6) % 7) + 1;
};

const getCarrierMinimumDeliveryDate = (
    carrier: CartCarrierTiming,
    now = new Date(),
): string => {
    const delayHours = Math.max(0, Number(carrier.minimum_delay_hours ?? 24));
    const cutoffMatch = String(carrier.order_cutoff_time ?? '12:00').match(
        /^(\d{1,2}):(\d{2})/,
    );
    const cutoffMinutes = cutoffMatch
        ? Number(cutoffMatch[1]) * 60 + Number(cutoffMatch[2])
        : 12 * 60;
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const cutoffPenaltyHours = currentMinutes >= cutoffMinutes ? 24 : 0;
    const candidate = new Date(
        now.getTime() + (delayHours + cutoffPenaltyHours) * 60 * 60 * 1000,
    );
    const allowedDays = new Set((carrier.days ?? []).map(Number));

    if (allowedDays.size > 0) {
        for (let offset = 0; offset < 14; offset += 1) {
            const weekday = ((candidate.getDay() + 6) % 7) + 1;
            if (allowedDays.has(weekday)) break;
            candidate.setDate(candidate.getDate() + 1);
            candidate.setHours(0, 0, 0, 0);
        }
    }

    return formatLocalDate(candidate);
};

const getAllowedDays = (
    groupedItems: Array<{
        id: number;
        carrierOptions?: Array<{ carrierId: number }>;
    }>,
    carrierOverrides: Record<number, { carrierId: number }>,
    cartCarriers: Record<string, { days: string[] | null }>,
): Set<number> => {
    const days = new Set<number>();
    for (const g of groupedItems) {
        const override = carrierOverrides[g.id];
        const cid = override?.carrierId ?? g.carrierOptions?.[0]?.carrierId;
        if (!cid) continue;
        const carrierDays = cartCarriers[String(cid)]?.days;
        if (!carrierDays) return new Set();
        carrierDays.forEach((d) => days.add(Number(d)));
    }
    return days;
};

const CarrierAwareDatePicker = ({
    deliveryDate,
    setDeliveryDate,
    groupedItems,
    carrierOverrides,
    cartCarriers,
    t,
}: {
    deliveryDate: string;
    setDeliveryDate: (v: string) => void;
    groupedItems: Array<{
        id: number;
        carrierOptions?: Array<{ carrierId: number }>;
    }>;
    carrierOverrides: Record<number, { carrierId: number }>;
    cartCarriers: Record<string, CartCarrierTiming>;
    t: (key: string) => string;
}) => {
    const allowedDays = getAllowedDays(
        groupedItems,
        carrierOverrides,
        cartCarriers,
    );
    const minimumDate = groupedItems.reduce((latestDate, group) => {
        const carrierId =
            carrierOverrides[group.id]?.carrierId ??
            group.carrierOptions?.[0]?.carrierId;
        const carrier = carrierId ? cartCarriers[String(carrierId)] : undefined;
        if (!carrier) return latestDate;
        const carrierDate = getCarrierMinimumDeliveryDate(carrier);
        return carrierDate > latestDate ? carrierDate : latestDate;
    }, '');
    const carrierSelectionKey = groupedItems
        .map(
            (group) =>
                `${group.id}:${carrierOverrides[group.id]?.carrierId ?? group.carrierOptions?.[0]?.carrierId ?? ''}`,
        )
        .join('|');
    const previousCarrierSelection = useRef(carrierSelectionKey);

    useEffect(() => {
        if (!minimumDate) return;
        const carrierChanged =
            previousCarrierSelection.current !== carrierSelectionKey;
        previousCarrierSelection.current = carrierSelectionKey;

        const deliveryWeekday = deliveryDate
            ? getDayOfWeek(deliveryDate)
            : null;
        const invalidWeekday =
            deliveryWeekday !== null &&
            allowedDays.size > 0 &&
            !allowedDays.has(deliveryWeekday);
        if (
            carrierChanged ||
            !deliveryDate ||
            deliveryDate < minimumDate ||
            invalidWeekday
        ) {
            setDeliveryDate(minimumDate);
        }
    }, [
        allowedDays,
        deliveryDate,
        minimumDate,
        setDeliveryDate,
        carrierSelectionKey,
    ]);

    return (
        <div className="space-y-2">
            <label className="text-sm font-medium">
                {t('Date de livraison souhaitée')}
            </label>
            <DatePicker
                value={deliveryDate}
                onChange={setDeliveryDate}
                allowedDays={allowedDays}
                minDate={minimumDate}
                placeholder={t('Choisir une date')}
            />
        </div>
    );
};

export default withAppLayout<Props>(
    breadcrumbs,
    false,
    () => {
        const { t } = useI18n();
        const cartSidebarTopOffset = useCartSidebarTopOffset();
        const {
            auth,
            cart,
            cart_contacts: cartContacts = {},
            cart_db_countries: cartDbCountries = {},
            cart_carriers: cartCarriers = {},
            cart_transport_options: cartTransportOptions = {},
            cart_transport_attributes: cartTransportAttributes = {},
            cart_transport_selection: storedTransportSelection = {},
            cart_discounts: storedDiscounts = {},
            cart_coupon_code: storedCouponCode = '',
            cart_selling_price: cartSellingPrice = null,
        } = usePage<
            SharedData & {
                cart_contacts?: Record<
                    string,
                    {
                        fact?: {
                            id: number;
                            name: string;
                            email: string;
                        } | null;
                        com?: {
                            id: number;
                            name: string;
                            email: string;
                        } | null;
                    }
                >;
                cart_db_countries?: Record<string, string | null>;
                cart_carriers?: Record<string, CartCarrierTiming>;
                cart_transport_options?: Record<
                    string,
                    {
                        carrier_id: number;
                        zone_id: number;
                        zone_name: string;
                        taxgo: number;
                        tariffs: Record<string, number | string | null>;
                    }
                >;
                cart_transport_attributes?: Record<
                    number,
                    Record<string, unknown>
                >;
                cart_transport_selection?: Record<
                    string,
                    {
                        carrier_id: number;
                        zone_id: number;
                    }
                >;
                cart_discounts?: Record<
                    string,
                    {
                        type: DiscountType;
                        value: number;
                    }
                >;
                cart_coupon_code?: string | null;
                cart_selling_price?: unknown;
            }
        >().props;
        const cartId = cart?.id;
        const carrierOverridesStorageKey = getCarrierOverridesStorageKey(
            auth?.user?.id,
            cartId,
        );
        const discountsStorageKey = getCartDiscountsStorageKey(
            auth?.user?.id,
            cartId,
        );
        const {
            items,
            updateQuantity,
            updateComment,
            orderComment,
            setOrderComment,
            removeFromCart,
            clearCart,
            refreshCart,
        } = useContext(CartContext);

        // Prix client (revente) : option par fournisseur, profil choisi par groupe
        const sellingPrice = useMemo(
            () => normalizeSellingPrice(cartSellingPrice),
            [cartSellingPrice],
        );
        const [clientPriceProfiles, setClientPriceProfiles] = useState<
            Record<number, string>
        >({});
        const getClientPrice = (
            groupId: number,
            bases: PurchaseBasesPerUnit | undefined,
            quantity: number,
        ): ClientPrice | null => {
            const rule = sellingPrice.profiles.find(
                (profile) => profile.id === clientPriceProfiles[groupId],
            )?.conditions;
            if (!rule || !bases) return null;
            const base =
                rule.base === 'including_transport'
                    ? bases.includingTransport
                    : bases.excludingTransport;
            const unit = computeSellingPrice(base, rule);
            // Achat rendu + transport facturé en plus : prix client si ce
            // transport était nul (seul le transport inclus dans le prix rendu).
            const withoutExtraUnit =
                rule.base === 'including_transport' &&
                bases.renderedPrice !== null
                    ? computeSellingPrice(bases.renderedPrice, rule)
                    : unit;
            return {
                unit,
                total: unit * quantity,
                withoutExtraTransport:
                    withoutExtraUnit !== unit
                        ? {
                              unit: withoutExtraUnit,
                              total: withoutExtraUnit * quantity,
                          }
                        : null,
            };
        };

        const [deliveryDate, setDeliveryDate] = useState('');
        const [openCommentProductIds, setOpenCommentProductIds] = useState<
            Set<number>
        >(() => new Set());
        const [isRefreshingCart, setIsRefreshingCart] = useState(false);

        const toggleProductComment = useCallback((productId: number) => {
            setOpenCommentProductIds((current) => {
                const next = new Set(current);
                if (next.has(productId)) next.delete(productId);
                else next.add(productId);
                return next;
            });
        }, []);
        const getStoredDiscounts = useCallback(
            (): Record<number, DbDiscountDraft> =>
                Object.fromEntries(
                    Object.entries(
                        storedDiscounts as Record<
                            string,
                            { type: DiscountType; value: number }
                        >,
                    ).map(([dbId, discount]) => [
                        Number(dbId),
                        {
                            type:
                                discount.type === 'percent'
                                    ? 'percent'
                                    : 'fixed',
                            value: String(discount.value ?? 0),
                        },
                    ]),
                ),
            [storedDiscounts],
        );
        const [discountsByDb, setDiscountsByDb] = useState<
            Record<number, DbDiscountDraft>
        >(() => readCartDiscounts(discountsStorageKey) ?? getStoredDiscounts());
        const discountsStorageKeyRef = useRef(discountsStorageKey);
        const effectiveUser = getEffectiveUser(auth);
        const canEditDiscount =
            hasAnyRole(effectiveUser, ['dev', 'admin', 'commercial']) ||
            hasPermission(effectiveUser, 'order.remise');

        useEffect(() => {
            if (discountsStorageKeyRef.current !== discountsStorageKey) {
                discountsStorageKeyRef.current = discountsStorageKey;
                setDiscountsByDb(
                    readCartDiscounts(discountsStorageKey) ??
                        getStoredDiscounts(),
                );
                return;
            }

            writeCartDiscounts(discountsStorageKey, discountsByDb);
        }, [discountsByDb, discountsStorageKey, getStoredDiscounts]);
        const getStoredTransportSelection = useCallback(
            (): CarrierOverrides =>
                Object.fromEntries(
                    Object.entries(
                        storedTransportSelection as Record<
                            string,
                            { carrier_id: number; zone_id: number }
                        >,
                    ).map(([supplierId, choice]) => [
                        Number(supplierId),
                        {
                            carrierId: Number(choice.carrier_id),
                            zoneId: Number(choice.zone_id),
                        },
                    ]),
                ),
            [storedTransportSelection],
        );
        const [carrierOverrides, setCarrierOverrides] =
            useState<CarrierOverrides>(() => {
                const localOverrides = readCarrierOverrides(
                    carrierOverridesStorageKey,
                );

                return localOverrides ?? getStoredTransportSelection();
            });
        const carrierStorageKeyRef = useRef(carrierOverridesStorageKey);
        useEffect(
            () =>
                subscribeToCarrierOverrides(
                    carrierOverridesStorageKey,
                    (next) => {
                        setCarrierOverrides((previous) =>
                            JSON.stringify(previous) === JSON.stringify(next)
                                ? previous
                                : next,
                        );
                    },
                ),
            [carrierOverridesStorageKey],
        );

        useEffect(() => {
            if (typeof window === 'undefined') {
                return;
            }

            if (carrierStorageKeyRef.current !== carrierOverridesStorageKey) {
                carrierStorageKeyRef.current = carrierOverridesStorageKey;
                setCarrierOverrides(
                    readCarrierOverrides(carrierOverridesStorageKey) ??
                        getStoredTransportSelection(),
                );
                return;
            }

            const overridesWithTransport = Object.fromEntries(
                Object.entries(carrierOverrides).map(([supplierId, choice]) => [
                    Number(supplierId),
                    {
                        ...choice,
                        transport:
                            choice.transport ??
                            cartTransportOptions[
                                `${choice.carrierId}:${choice.zoneId}`
                            ],
                    },
                ]),
            );
            writeCarrierOverrides(
                carrierOverridesStorageKey,
                overridesWithTransport,
            );
        }, [
            carrierOverrides,
            carrierOverridesStorageKey,
            cartTransportOptions,
            getStoredTransportSelection,
        ]);

        // const [isRefreshingCart, setIsRefreshingCart] = useState(false);
        const { isSaving, saveMessage, handleSaveCart, handleGenerateTcpdf } =
            useCartOrder();
        const [pageMessage, setPageMessage] = useState<string | null>(null);
        const [couponDraft, setCouponDraft] = useState(storedCouponCode ?? '');
        const [appliedCoupon, setAppliedCoupon] = useState<{
            code: string;
            discount_ht: number;
            funded_by: string;
        } | null>(null);
        const [couponMessage, setCouponMessage] = useState<string | null>(null);
        const [isCheckingCoupon, setIsCheckingCoupon] = useState(false);
        useEffect(() => {
            if (items.length === 0) {
                setCouponDraft('');
                setAppliedCoupon(null);
                setCouponMessage(null);
                setDiscountsByDb({});
                setCarrierOverrides({});
                setDeliveryDate('');
                setOpenCommentProductIds(new Set());
            }
        }, [items.length]);
        const hasRefreshedCartRef = useRef(false);

        useEffect(() => {
            if (hasRefreshedCartRef.current || items.length === 0) {
                return;
            }

            hasRefreshedCartRef.current = true;
            void refreshCart().catch(() => {
                setPageMessage(
                    t('Erreur lors du rafraichissement des prix transport'),
                );
            });
        }, [items.length, refreshCart, t]);

        const handleRefreshCart = useCallback(async () => {
            if (items.length === 0 || isRefreshingCart) {
                return;
            }

            setIsRefreshingCart(true);
            setPageMessage(null);
            try {
                await refreshCart();
                setPageMessage(
                    t(
                        'Panier rafraichi avec les prix et transports utilisateur',
                    ),
                );
                setTimeout(() => setPageMessage(null), 3000);
            } catch {
                setPageMessage(
                    t('Erreur lors du rafraichissement des prix transport'),
                );
            } finally {
                setIsRefreshingCart(false);
            }
        }, [items.length, isRefreshingCart, refreshCart, t]);

        const itemsPricing = useMemo(
            () =>
                refreshCartTransport(
                    items,
                    cartTransportAttributes,
                    cartTransportOptions,
                ).map((item) => ({
                    product: item.product,
                    quantity: item.quantity,
                    comment: item.comment,
                    pricing: getCartPricing(item.product, item.quantity),
                })),
            [items, cartTransportAttributes, cartTransportOptions],
        );

        const getGroupKey = (product: {
            db_products_id?: number | null;
            dbProduct?: { id?: number | null } | null;
        }) => Number(product.db_products_id ?? product.dbProduct?.id ?? 0);

        const getGroupLabel = useCallback(
            (product: {
                dbProduct?: { name?: string | null } | null;
                db_products_id?: number | null;
            }) => {
                if (product.dbProduct?.name)
                    return String(product.dbProduct.name);
                if (product.db_products_id)
                    return `DB #${product.db_products_id}`;
                return t('Sans DB');
            },
            [t],
        );

        const groupedItems = useMemo(() => {
            const groups = new Map<
                number,
                { id: number; label: string; items: typeof itemsPricing }
            >();

            itemsPricing.forEach((item) => {
                const groupId = getGroupKey(item.product);
                const label = getGroupLabel(item.product);
                const existing = groups.get(groupId);
                if (existing) {
                    existing.items.push(item);
                    return;
                }
                groups.set(groupId, { id: groupId, label, items: [item] });
            });

            const sharedShipping = calculateCartShipping(
                itemsPricing.map(({ product, quantity, comment }) => ({
                    product,
                    quantity,
                    comment,
                })),
                carrierOverrides,
                cartTransportOptions,
            );
            return Array.from(groups.values()).map((group) => {
                const cartItems = group.items.map(
                    ({ product, quantity, comment }) => ({
                        product,
                        quantity,
                        comment,
                    }),
                );
                const transport = buildCartTransportContext(cartItems);
                const shippingSummary = sharedShipping;
                const override = carrierOverrides[group.id];
                const originalAttributes = transport.attrsBySupplier[group.id];
                const selectedAttributes =
                    override && originalAttributes
                        ? {
                              ...originalAttributes,
                              t: override.carrierId,
                              z: override.zoneId,
                          }
                        : originalAttributes;
                const selectedTransport = override
                    ? cartTransportOptions[
                          `${override.carrierId}:${override.zoneId}`
                      ]
                    : transport.transportBySupplier[group.id];
                const supplier =
                    buildRollDistribution(cartItems).suppliers[group.id];
                const renderedDeliveryPerRoll =
                    sharedShipping.renderedPerRoll[group.id] ?? null;
                const pricedItems =
                    renderedDeliveryPerRoll === null
                        ? group.items
                        : group.items.map((item) => ({
                              ...item,
                              pricing: getCartPricing(
                                  item.product,
                                  item.quantity,
                                  { renderedDeliveryPerRoll },
                              ),
                          }));
                const itemsTotal = pricedItems.reduce(
                    (sum, item) => sum + item.pricing.lineTotal,
                    0,
                );
                const deliveryTotal = shippingSummary.bySupplier[group.id] ?? 0;
                const purchaseBases = getPurchaseBasesPerUnit(
                    pricedItems,
                    deliveryTotal,
                );
                const grossTotal = itemsTotal + deliveryTotal;
                const discountAmount = calculateDiscountAmount(
                    grossTotal,
                    discountsByDb[group.id],
                );
                const orderTotal = Math.max(0, grossTotal - discountAmount);
                const country = String(cartDbCountries[String(group.id)] ?? '')
                    .trim()
                    .toUpperCase();
                const contacts = cartContacts[String(group.id)] ?? null;
                const facturant = contacts?.fact ?? null;
                const commercial = contacts?.com ?? null;
                const attrs = transport.attrsBySupplier[group.id];
                const carrierOptions = getCarrierOptions(attrs);

                return {
                    ...group,
                    items: pricedItems,
                    purchaseBases,
                    cartItems,
                    itemsTotal,
                    shipping: shippingSummary,
                    transportContext: transport,
                    deliveryTotal,
                    discountAmount,
                    orderTotal,
                    country,
                    facturant,
                    commercial,
                    carrierOptions,
                    selectedAttributes,
                    selectedTransport,
                };
            });
        }, [
            itemsPricing,
            getGroupLabel,
            cartContacts,
            cartDbCountries,
            carrierOverrides,
            cartTransportOptions,
            discountsByDb,
        ]);

        const itemsTotal = groupedItems.reduce(
            (sum, group) => sum + group.itemsTotal,
            0,
        );
        const deliveryTotal = groupedItems.reduce(
            (sum, group) => sum + group.deliveryTotal,
            0,
        );
        const discountTotal = groupedItems.reduce(
            (sum, group) => sum + group.discountAmount,
            0,
        );
        const effectiveDiscountTotal =
            appliedCoupon?.discount_ht ?? discountTotal;
        const orderTotal = Math.max(
            0,
            itemsTotal + deliveryTotal - effectiveDiscountTotal,
        );

        useEffect(() => {
            setAppliedCoupon(null);
            setCouponMessage(null);
        }, [itemsTotal, deliveryTotal]);

        const applyCoupon = async () => {
            const code = couponDraft.trim().toUpperCase();
            if (!code) {
                setAppliedCoupon(null);
                setCouponMessage(null);
                return;
            }
            if (discountTotal > 0) {
                setCouponMessage(
                    'Supprimez les remises manuelles avant d’appliquer un coupon.',
                );
                return;
            }

            setIsCheckingCoupon(true);
            setCouponMessage(null);
            try {
                const response = await fetch('/cart/coupon/preview', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'X-CSRF-Token':
                            (
                                document.querySelector(
                                    'meta[name="csrf-token"]',
                                ) as HTMLMetaElement | null
                            )?.content ?? '',
                    },
                    body: JSON.stringify({
                        coupon_code: code,
                        items: groupedItems.flatMap((group) =>
                            group.items.map((item) => ({
                                id: item.product.id,
                                quantity: item.quantity,
                                line_total: item.pricing.lineTotal,
                            })),
                        ),
                        shipping_total: deliveryTotal,
                    }),
                });
                const result = await response.json();
                if (!response.ok) {
                    setAppliedCoupon(null);
                    setCouponMessage(
                        result?.errors?.coupon_code?.[0] ??
                            result?.message ??
                            'Coupon invalide.',
                    );
                    return;
                }
                setCouponDraft(result.code);
                setAppliedCoupon(result);
                setCouponMessage(
                    `Coupon appliqué : ${formatCurrency(result.discount_ht)} de remise HT.`,
                );
            } catch {
                setCouponMessage(
                    'Impossible de vérifier le coupon pour le moment.',
                );
            } finally {
                setIsCheckingCoupon(false);
            }
        };

        const orderOverrides = useMemo(
            () => ({
                transportSelection: Object.fromEntries(
                    Object.entries(carrierOverrides).map(
                        ([supplierId, choice]) => [
                            Number(supplierId),
                            {
                                carrier_id: choice.carrierId,
                                zone_id: choice.zoneId,
                            },
                        ],
                    ),
                ),
                pricingByProductId: Object.fromEntries(
                    groupedItems.flatMap((group) =>
                        group.items.map((item) => [
                            item.product.id,
                            {
                                unitPrice: item.pricing.unitPrice,
                                lineTotal: item.pricing.lineTotal,
                            },
                        ]),
                    ),
                ),
                shippingTotal: deliveryTotal,
                shippingByDb: Object.fromEntries(
                    groupedItems.map((group) => [
                        group.id,
                        group.deliveryTotal,
                    ]),
                ),
                discounts: appliedCoupon
                    ? {}
                    : canEditDiscount
                      ? Object.fromEntries(
                            groupedItems
                                .map((group) => {
                                    const discount = discountsByDb[group.id];
                                    return discount
                                        ? [
                                              group.id,
                                              {
                                                  type: discount.type,
                                                  value: parseDiscountValue(
                                                      discount.value,
                                                  ),
                                              },
                                          ]
                                        : null;
                                })
                                .filter(
                                    (
                                        entry,
                                    ): entry is [
                                        number,
                                        { type: DiscountType; value: number },
                                    ] => entry !== null,
                                ),
                        )
                      : undefined,
                couponCode: appliedCoupon?.code ?? '',
            }),
            [
                carrierOverrides,
                groupedItems,
                deliveryTotal,
                canEditDiscount,
                discountsByDb,
                appliedCoupon,
            ],
        );

        const handleQuantityChange = (productId: number, next: number) => {
            updateQuantity(productId, next);
        };

        const handleCarrierChange = useCallback(
            (
                supplierId: number,
                carrierOptions: Array<{ carrierId: number; zoneId: number }>,
                selectedIndex: string,
            ) => {
                const option = carrierOptions[Number(selectedIndex)];
                if (!option) {
                    return;
                }

                const transportKey = `${option.carrierId}:${option.zoneId}`;
                if (!cartTransportOptions[transportKey]) {
                    setPageMessage(
                        t(
                            'Tarifs indisponibles pour le transporteur sélectionné',
                        ),
                    );
                    return;
                }

                setPageMessage(null);
                setCarrierOverrides((previous) => ({
                    ...previous,
                    [supplierId]: {
                        carrierId: option.carrierId,
                        zoneId: option.zoneId,
                        transport: cartTransportOptions[transportKey],
                    },
                }));
                setDeliveryDate('');
            },
            [cartTransportOptions, t],
        );

        // const handleRefreshCart = async () => {
        //     if (items.length === 0 || isRefreshingCart) {
        //         return;
        //     }

        //     setIsRefreshingCart(true);

        //     try {
        //         await refreshCart();
        //         setPageMessage('Panier mis a jour selon les acces DB utilisateur');
        //         setTimeout(() => setPageMessage(null), 3000);
        //     } catch (error) {
        //         console.error('Error refreshing cart:', error);
        //         setPageMessage('Erreur lors de la mise a jour du panier');
        //     } finally {
        //         setIsRefreshingCart(false);
        //     }
        // };

        const handleCreateNewCart = async () => {
            if (!cartId) {
                return;
            }

            const confirmed = window.confirm(
                t(
                    'Voulez-vous vider le panier actif et en preparer un nouveau sans identifiant ?',
                ),
            );

            if (!confirmed) {
                return;
            }

            setPageMessage(null);

            try {
                const csrfToken = (
                    document.querySelector(
                        'meta[name="csrf-token"]',
                    ) as HTMLMetaElement
                )?.content;

                const response = await fetch(`/cart/${cartId}`, {
                    method: 'DELETE',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRF-Token': csrfToken || '',
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                });

                if (!response.ok) {
                    const data = await response.json().catch(() => ({}));
                    setPageMessage(
                        data?.message ||
                            t(
                                'Erreur lors de la preparation du nouveau panier',
                            ),
                    );
                    return;
                }

                clearCart({ skipConfirmation: true });
                setPageMessage(
                    t(
                        'Panier actif vide. Enregistrez pour creer un nouvel identifiant.',
                    ),
                );
                router.reload({ only: ['cart', 'cart_refresh_token'] });
            } catch (error) {
                console.error('Error creating new cart:', error);
                setPageMessage(
                    t('Erreur lors de la preparation du nouveau panier'),
                );
            }
        };

        return (
            <div className="">
                <Head title={t('Cart')} />
                <StickyBar
                    zIndex={20}
                    borderBottom={false}
                    className="sticky-bar-cart mb-4"
                >
                    <div className="flex w-full flex-wrap items-center justify-between gap-y-2 py-2">
                        <div className="flex shrink-0 items-center gap-3">
                            <Link
                                href="#"
                                onClick={(e: MouseEvent<Element>) => {
                                    e.preventDefault();
                                    window.history.back();
                                }}
                                className="transition-colors duration-200 hover:text-gray-500"
                            >
                                <ArrowLeftCircle size={32} />
                            </Link>
                            <h1 className="text-3xl font-bold">
                                {t('Order')}
                                {cartId ? (
                                    <>
                                        &nbsp;
                                        <button
                                            type="button"
                                            className="rounded"
                                            onClick={handleCreateNewCart}
                                            title={t('Creer un nouveau panier')}
                                            disabled={isSaving}
                                        >
                                            <Badge
                                                variant="secondary"
                                                style={{ fontSize: '2rem' }}
                                            >
                                                #{cartId}
                                            </Badge>
                                        </button>
                                    </>
                                ) : null}
                            </h1>
                        </div>

                        {items.length > 0 && (
                            <div className="ml-auto flex shrink-0 items-center gap-2">
                                <ButtonsActions
                                    refresh={handleRefreshCart}
                                    save={() =>
                                        void handleSaveCart(orderOverrides)
                                    }
                                    delete={clearCart}
                                    saving={isSaving}
                                    refreshing={isRefreshingCart}
                                />
                            </div>
                        )}
                    </div>
                </StickyBar>

                <div className="grid gap-6 lg:grid-cols-3">
                    <div className="space-y-6 lg:col-span-2">
                        {items.length === 0 && (
                            <Card>
                                <CardContent className="space-y-4">
                                    <div className="flex flex-col items-center gap-3 py-10 text-center text-muted-foreground">
                                        <p>{t('Votre panier est vide')}</p>
                                        <Button asChild>
                                            <Link href={products.index().url}>
                                                {t('Voir les produits')}
                                            </Link>
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        )}

                        {groupedItems.map((group) => (
                            <div key={group.id}>
                                <Card>
                                    <CardHeader>
                                        <CardTitle className="text-base">
                                            <div className="space-y-1 md:grid md:grid-cols-3 md:items-center md:gap-4 md:space-y-0">
                                                <div className="flex items-center justify-between rounded-md bg-muted/20 px-2 py-1.5 md:block md:rounded-none md:border-r md:border-border/60 md:bg-transparent md:px-0 md:py-0 md:pr-3 md:text-left">
                                                    <p className="hidden text-[11px] font-medium tracking-wide text-muted-foreground uppercase md:block">
                                                        {t('Produits')}
                                                    </p>
                                                    <div className="inline-flex items-center gap-2 text-sm font-semibold md:mt-1">
                                                        <CountryFlag
                                                            countryCode={
                                                                group.country
                                                            }
                                                            className="w-5 shrink-0 md:w-6"
                                                        />
                                                        {group.items.length}{' '}
                                                        <FlowerIcon className="inline size-4" />
                                                        <span className="hidden md:inline">
                                                            :{' '}
                                                            {formatCurrency(
                                                                group.itemsTotal,
                                                            )}
                                                        </span>
                                                    </div>
                                                    <span className="text-right text-sm font-semibold md:hidden">
                                                        {formatCurrency(
                                                            group.itemsTotal,
                                                        )}
                                                    </span>
                                                </div>

                                                <div className="flex items-center justify-between rounded-md bg-muted/20 px-2 py-1.5 md:block md:rounded-none md:border-r md:border-border/60 md:bg-transparent md:px-3 md:py-0 md:text-center">
                                                    <p className="hidden text-[11px] font-medium tracking-wide text-muted-foreground uppercase md:block">
                                                        {t('Transport')}
                                                    </p>
                                                    <div className="inline-flex items-center gap-2 text-sm font-semibold md:mt-1 md:justify-center">
                                                        <TruckIcon className="size-4 shrink-0" />
                                                        <span className="hidden md:inline">
                                                            {formatCurrency(
                                                                group.deliveryTotal,
                                                            )}
                                                        </span>
                                                    </div>
                                                    <span className="text-right text-sm font-semibold md:hidden">
                                                        {formatCurrency(
                                                            group.deliveryTotal,
                                                        )}
                                                    </span>
                                                </div>

                                                <div className="flex items-center justify-between rounded-md bg-muted/20 px-2 py-1.5 md:block md:rounded-none md:bg-transparent md:px-0 md:py-0 md:pl-3 md:text-right">
                                                    <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                                                        {t('Total')}
                                                    </p>
                                                    <p className="text-right text-lg leading-none font-bold md:mt-1">
                                                        {formatCurrency(
                                                            group.orderTotal,
                                                        )}
                                                    </p>
                                                </div>
                                            </div>
                                        </CardTitle>
                                        {sellingPrice.profiles.length > 0 ? (
                                            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 text-sm">
                                                <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
                                                    <Checkbox
                                                        checked={Boolean(
                                                            clientPriceProfiles[
                                                                group.id
                                                            ],
                                                        )}
                                                        onCheckedChange={(
                                                            checked,
                                                        ) =>
                                                            setClientPriceProfiles(
                                                                (previous) => {
                                                                    const next =
                                                                        {
                                                                            ...previous,
                                                                        };
                                                                    if (
                                                                        checked ===
                                                                        true
                                                                    ) {
                                                                        next[
                                                                            group.id
                                                                        ] =
                                                                            sellingPrice.default_profile_id ??
                                                                            sellingPrice
                                                                                .profiles[0]
                                                                                .id;
                                                                    } else {
                                                                        delete next[
                                                                            group
                                                                                .id
                                                                        ];
                                                                    }
                                                                    return next;
                                                                },
                                                            )
                                                        }
                                                    />
                                                    {t(
                                                        'Afficher le prix client',
                                                    )}
                                                </label>
                                                {clientPriceProfiles[
                                                    group.id
                                                ] &&
                                                sellingPrice.profiles.length >
                                                    1 ? (
                                                    <select
                                                        aria-label={t(
                                                            'Profil de prix de vente',
                                                        )}
                                                        className="h-8 rounded-md border bg-background px-2 text-sm"
                                                        value={
                                                            clientPriceProfiles[
                                                                group.id
                                                            ]
                                                        }
                                                        onChange={(event) =>
                                                            setClientPriceProfiles(
                                                                (previous) => ({
                                                                    ...previous,
                                                                    [group.id]:
                                                                        event
                                                                            .target
                                                                            .value,
                                                                }),
                                                            )
                                                        }
                                                    >
                                                        {sellingPrice.profiles.map(
                                                            (profile) => (
                                                                <option
                                                                    key={
                                                                        profile.id
                                                                    }
                                                                    value={
                                                                        profile.id
                                                                    }
                                                                >
                                                                    {
                                                                        profile.name
                                                                    }
                                                                </option>
                                                            ),
                                                        )}
                                                    </select>
                                                ) : null}
                                            </div>
                                        ) : null}
                                    </CardHeader>

                                    <CardContent className="space-y-6">
                                        {/* Produits */}
                                        <div className="overflow-hidden rounded-lg border">
                                            <div className="hidden grid-cols-[5rem_minmax(0,1fr)_4rem_7rem_4.5rem_4rem] items-center gap-2 border-b bg-muted/50 px-3 py-2 text-xs font-medium text-muted-foreground md:grid xl:grid-cols-[5rem_minmax(0,1fr)_5rem_6rem_7rem_9rem_6rem_5rem] xl:gap-3">
                                                <span>{t('Photo')}</span>
                                                <span>{t('Désignation')}</span>
                                                <span className="hidden text-right xl:block">
                                                    {t('Pot')}
                                                </span>
                                                <span className="hidden text-right xl:block">
                                                    {t('Hauteur')}
                                                </span>
                                                <span className="text-right">
                                                    {t('Prix')}
                                                </span>
                                                <span className="text-center">
                                                    {t('Quantité')}
                                                </span>
                                                <span className="text-right">
                                                    {t('Total')}
                                                </span>
                                                <span className="text-center">
                                                    {t('Actions')}
                                                </span>
                                            </div>
                                            {group.items.map(
                                                ({
                                                    product,
                                                    quantity,
                                                    comment,
                                                    pricing,
                                                }) => {
                                                    const unitPrice =
                                                        pricing.unitPrice;
                                                    const lineTotal =
                                                        pricing.lineTotal;
                                                    const clientPrice =
                                                        getClientPrice(
                                                            group.id,
                                                            group.purchaseBases[
                                                                product.id
                                                            ],
                                                            quantity,
                                                        );
                                                    const unite =
                                                        getUniteQuantity(
                                                            product,
                                                        );
                                                    const step =
                                                        getQuantityStep(
                                                            product,
                                                            quantity,
                                                        );
                                                    const isCommentOpen =
                                                        openCommentProductIds.has(
                                                            product.id,
                                                        );
                                                    const hasComment =
                                                        comment.trim() !== '';

                                                    return (
                                                        <div
                                                            key={product.id}
                                                            className="border-b last:border-b-0"
                                                        >
                                                            <div className="space-y-3 p-3 md:hidden">
                                                                <div className="flex items-start gap-3">
                                                                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-md border">
                                                                        <img
                                                                            src={getProductCartImage(
                                                                                product,
                                                                            )}
                                                                            alt={
                                                                                product.name
                                                                            }
                                                                            className="h-full w-full object-cover"
                                                                        />
                                                                        <Badge
                                                                            className={cn(
                                                                                'absolute -top-1 -right-1 rounded-full text-xs',
                                                                                quantity >
                                                                                    9
                                                                                    ? 'size-6 px-1.5'
                                                                                    : 'size-5 px-2',
                                                                            )}
                                                                        >
                                                                            {
                                                                                quantity
                                                                            }
                                                                        </Badge>
                                                                    </div>
                                                                    <div className="min-w-0 flex-1 space-y-1">
                                                                        <p className="line-clamp-2 text-sm leading-tight font-semibold capitalize">
                                                                            {
                                                                                product.name
                                                                            }
                                                                        </p>
                                                                        {toText(
                                                                            product.ref,
                                                                        ) ? (
                                                                            <p className="text-xs text-muted-foreground">
                                                                                Ref:{' '}
                                                                                {toText(
                                                                                    product.ref,
                                                                                )}
                                                                            </p>
                                                                        ) : null}
                                                                        {product.pot ||
                                                                        product.height ? (
                                                                            <p className="flex flex-wrap gap-x-2 text-sm leading-tight font-medium">
                                                                                {product.pot ? (
                                                                                    <span>
                                                                                        Pot
                                                                                        :{' '}
                                                                                        {String(
                                                                                            product.pot,
                                                                                        )}{' '}
                                                                                        cm
                                                                                    </span>
                                                                                ) : null}
                                                                                {product.height ? (
                                                                                    <span>
                                                                                        H
                                                                                        :{' '}
                                                                                        {String(
                                                                                            product.height,
                                                                                        )}{' '}
                                                                                        cm
                                                                                    </span>
                                                                                ) : null}
                                                                            </p>
                                                                        ) : null}
                                                                    </div>
                                                                </div>

                                                                <div className="grid grid-cols-2 gap-2 rounded-md bg-muted/30 p-2 text-sm">
                                                                    <div>
                                                                        <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
                                                                            {t(
                                                                                'Prix',
                                                                            )}
                                                                        </p>
                                                                        <p className="font-medium">
                                                                            {formatCurrency(
                                                                                unitPrice,
                                                                            )}
                                                                        </p>
                                                                        <ClientPriceHint
                                                                            price={
                                                                                clientPrice
                                                                            }
                                                                            field="unit"
                                                                        />
                                                                    </div>
                                                                    <div className="text-right">
                                                                        <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
                                                                            {t(
                                                                                'Total',
                                                                            )}
                                                                        </p>
                                                                        <p className="font-semibold">
                                                                            {formatCurrency(
                                                                                lineTotal,
                                                                            )}
                                                                        </p>
                                                                        <ClientPriceHint
                                                                            price={
                                                                                clientPrice
                                                                            }
                                                                            field="total"
                                                                        />
                                                                    </div>
                                                                </div>

                                                                <div className="flex items-center justify-between gap-2">
                                                                    <div className="flex items-center gap-2 rounded-lg bg-muted p-1">
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            className="h-8 w-8"
                                                                            onClick={() =>
                                                                                handleQuantityChange(
                                                                                    product.id,
                                                                                    quantity -
                                                                                        step,
                                                                                )
                                                                            }
                                                                        >
                                                                            <Minus className="h-4 w-4" />
                                                                        </Button>

                                                                        <Input
                                                                            type="text"
                                                                            min={
                                                                                unite
                                                                            }
                                                                            value={
                                                                                quantity
                                                                            }
                                                                            onChange={(
                                                                                e,
                                                                            ) =>
                                                                                handleQuantityChange(
                                                                                    product.id,
                                                                                    parseInt(
                                                                                        e
                                                                                            .target
                                                                                            .value,
                                                                                        10,
                                                                                    ),
                                                                                )
                                                                            }
                                                                            className="h-8 w-14 border-0 bg-transparent text-center"
                                                                        />

                                                                        <Button
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            className="h-8 w-8"
                                                                            onClick={() =>
                                                                                handleQuantityChange(
                                                                                    product.id,
                                                                                    quantity +
                                                                                        step,
                                                                                )
                                                                            }
                                                                        >
                                                                            <Plus className="h-4 w-4" />
                                                                        </Button>
                                                                    </div>

                                                                    <div className="flex items-center gap-1">
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            className={cn(
                                                                                'h-8 w-8',
                                                                                (hasComment ||
                                                                                    isCommentOpen) &&
                                                                                    'text-primary',
                                                                            )}
                                                                            onClick={() =>
                                                                                toggleProductComment(
                                                                                    product.id,
                                                                                )
                                                                            }
                                                                            aria-label={t(
                                                                                hasComment
                                                                                    ? 'Modifier le commentaire'
                                                                                    : 'Ajouter un commentaire',
                                                                            )}
                                                                            title={t(
                                                                                hasComment
                                                                                    ? 'Modifier le commentaire'
                                                                                    : 'Ajouter un commentaire',
                                                                            )}
                                                                        >
                                                                            <Pencil className="h-4 w-4" />
                                                                        </Button>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            className="h-8 w-8 text-destructive hover:text-destructive"
                                                                            onClick={() =>
                                                                                removeFromCart(
                                                                                    product.id,
                                                                                )
                                                                            }
                                                                            aria-label={t(
                                                                                'Retirer du panier',
                                                                            )}
                                                                            title={t(
                                                                                'Retirer du panier',
                                                                            )}
                                                                        >
                                                                            <Trash2 className="h-4 w-4" />
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <div className="hidden items-center gap-2 p-3 md:grid md:grid-cols-[5rem_minmax(0,1fr)_4rem_7rem_4.5rem_4rem] xl:grid-cols-[5rem_minmax(0,1fr)_5rem_6rem_7rem_9rem_6rem_5rem] xl:gap-3">
                                                                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded md:row-span-1">
                                                                    <img
                                                                        src={getProductCartImage(
                                                                            product,
                                                                        )}
                                                                        alt={
                                                                            product.name
                                                                        }
                                                                        className="h-full w-full object-cover"
                                                                    />
                                                                    <Badge
                                                                        className={cn(
                                                                            'absolute -top-1 -right-1 rounded-full text-xs',
                                                                            quantity >
                                                                                9
                                                                                ? 'size-6 px-1.5'
                                                                                : 'size-5 px-2',
                                                                        )}
                                                                    >
                                                                        {
                                                                            quantity
                                                                        }
                                                                    </Badge>
                                                                </div>

                                                                <div className="min-w-0 space-y-1">
                                                                    <p className="line-clamp-2 text-sm leading-tight font-semibold capitalize">
                                                                        {
                                                                            product.name
                                                                        }
                                                                    </p>

                                                                    {toText(
                                                                        product.ref,
                                                                    ) ? (
                                                                        <p className="text-xs text-muted-foreground">
                                                                            Ref:{' '}
                                                                            {toText(
                                                                                product.ref,
                                                                            )}
                                                                        </p>
                                                                    ) : null}

                                                                    {product.pot ||
                                                                    product.height ? (
                                                                        <p className="flex flex-wrap gap-x-2 text-sm leading-tight font-medium xl:hidden">
                                                                            {product.pot ? (
                                                                                <span>
                                                                                    Pot
                                                                                    :{' '}
                                                                                    {String(
                                                                                        product.pot,
                                                                                    )}{' '}
                                                                                    cm
                                                                                </span>
                                                                            ) : null}
                                                                            {product.height ? (
                                                                                <span>
                                                                                    H
                                                                                    :{' '}
                                                                                    {String(
                                                                                        product.height,
                                                                                    )}{' '}
                                                                                    cm
                                                                                </span>
                                                                            ) : null}
                                                                        </p>
                                                                    ) : null}

                                                                    <p className="line-clamp-1 text-xs text-muted-foreground xl:line-clamp-none">
                                                                        {
                                                                            product.description
                                                                        }
                                                                    </p>
                                                                </div>

                                                                <div className="hidden text-right text-sm leading-tight font-medium xl:block">
                                                                    {product.pot
                                                                        ? `${String(product.pot)} cm`
                                                                        : '—'}
                                                                </div>

                                                                <div className="hidden text-right text-sm leading-tight font-medium xl:block">
                                                                    {product.height
                                                                        ? `${String(product.height)} cm`
                                                                        : '—'}
                                                                </div>

                                                                <div className="text-right text-sm font-medium">
                                                                    {formatCurrency(
                                                                        unitPrice,
                                                                    )}
                                                                    <ClientPriceHint
                                                                        price={
                                                                            clientPrice
                                                                        }
                                                                        field="unit"
                                                                    />
                                                                </div>

                                                                <div className="flex w-fit items-center gap-1 rounded-lg bg-muted p-1 md:justify-self-center">
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        className="h-8 w-8"
                                                                        onClick={() =>
                                                                            handleQuantityChange(
                                                                                product.id,
                                                                                quantity -
                                                                                    step,
                                                                            )
                                                                        }
                                                                    >
                                                                        <Minus className="h-4 w-4" />
                                                                    </Button>

                                                                    <Input
                                                                        type="text"
                                                                        min={
                                                                            unite
                                                                        }
                                                                        value={
                                                                            quantity
                                                                        }
                                                                        onChange={(
                                                                            e,
                                                                        ) =>
                                                                            handleQuantityChange(
                                                                                product.id,
                                                                                parseInt(
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                                    10,
                                                                                ),
                                                                            )
                                                                        }
                                                                        className="h-8 w-8 border-0 text-center"
                                                                    />

                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        className="h-8 w-8"
                                                                        onClick={() =>
                                                                            handleQuantityChange(
                                                                                product.id,
                                                                                quantity +
                                                                                    step,
                                                                            )
                                                                        }
                                                                    >
                                                                        <Plus className="h-4 w-4" />
                                                                    </Button>
                                                                </div>

                                                                <div className="text-right text-sm font-semibold">
                                                                    {formatCurrency(
                                                                        lineTotal,
                                                                    )}
                                                                    <ClientPriceHint
                                                                        price={
                                                                            clientPrice
                                                                        }
                                                                        field="total"
                                                                    />
                                                                </div>

                                                                <div className="flex items-center md:justify-center">
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        className={cn(
                                                                            'h-8 w-8',
                                                                            (hasComment ||
                                                                                isCommentOpen) &&
                                                                                'text-primary',
                                                                        )}
                                                                        onClick={() =>
                                                                            toggleProductComment(
                                                                                product.id,
                                                                            )
                                                                        }
                                                                        aria-label={t(
                                                                            hasComment
                                                                                ? 'Modifier le commentaire'
                                                                                : 'Ajouter un commentaire',
                                                                        )}
                                                                        title={t(
                                                                            hasComment
                                                                                ? 'Modifier le commentaire'
                                                                                : 'Ajouter un commentaire',
                                                                        )}
                                                                    >
                                                                        <Pencil className="h-4 w-4" />
                                                                    </Button>
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        className="h-8 w-8 text-destructive hover:text-destructive"
                                                                        onClick={() =>
                                                                            removeFromCart(
                                                                                product.id,
                                                                            )
                                                                        }
                                                                        aria-label={t(
                                                                            'Retirer du panier',
                                                                        )}
                                                                        title={t(
                                                                            'Retirer du panier',
                                                                        )}
                                                                    >
                                                                        <Trash2 className="h-4 w-4" />
                                                                    </Button>
                                                                </div>
                                                            </div>

                                                            {(hasComment ||
                                                                isCommentOpen) && (
                                                                <div className="border-t bg-muted/20 px-3 py-2 md:pl-[6.75rem]">
                                                                    {isCommentOpen ? (
                                                                        <textarea
                                                                            id={`product-comment-${product.id}`}
                                                                            value={
                                                                                comment
                                                                            }
                                                                            autoFocus
                                                                            maxLength={
                                                                                2000
                                                                            }
                                                                            rows={
                                                                                2
                                                                            }
                                                                            onChange={(
                                                                                event,
                                                                            ) =>
                                                                                updateComment(
                                                                                    product.id,
                                                                                    event
                                                                                        .target
                                                                                        .value,
                                                                                )
                                                                            }
                                                                            placeholder={t(
                                                                                'Ex. couleur souhaitée, consigne de préparation…',
                                                                            )}
                                                                            aria-label={t(
                                                                                'Commentaire pour ce produit',
                                                                            )}
                                                                            className="w-full resize-y rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                                        />
                                                                    ) : (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                toggleProductComment(
                                                                                    product.id,
                                                                                )
                                                                            }
                                                                            className="flex w-full items-start gap-2 text-left text-sm text-muted-foreground hover:text-foreground"
                                                                            title={t(
                                                                                'Modifier le commentaire',
                                                                            )}
                                                                        >
                                                                            <Pencil className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                                                            <span className="whitespace-pre-wrap">
                                                                                {
                                                                                    comment
                                                                                }
                                                                            </span>
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                },
                                            )}
                                        </div>

                                        {/* Séparateur */}
                                        <Separator />

                                        {/* Rolls */}
                                        <div className="space-y-4">
                                            <ProductRoll
                                                items={group.cartItems}
                                                onAddCarton={(
                                                    productId,
                                                    cond,
                                                ) => {
                                                    const item =
                                                        group.cartItems.find(
                                                            ({ product }) =>
                                                                product.id ===
                                                                productId,
                                                        );
                                                    if (item)
                                                        handleQuantityChange(
                                                            productId,
                                                            item.quantity +
                                                                cond,
                                                        );
                                                }}
                                                onRemoveCarton={(
                                                    productId,
                                                    cond,
                                                ) => {
                                                    const item =
                                                        group.cartItems.find(
                                                            ({ product }) =>
                                                                product.id ===
                                                                productId,
                                                        );
                                                    if (item)
                                                        handleQuantityChange(
                                                            productId,
                                                            item.quantity -
                                                                cond,
                                                        );
                                                }}
                                                onRemoveProduct={removeFromCart}
                                                getSupplierPrice={(supplier) =>
                                                    group.shipping.bySupplier[
                                                        supplier.supplierId
                                                    ] ?? 0
                                                }
                                                getRollPrice={(
                                                    supplier,
                                                    roll,
                                                    rollIndex,
                                                ) => {
                                                    const prices =
                                                        group.shipping
                                                            .rollPrices[
                                                            supplier.supplierId
                                                        ];

                                                    return prices
                                                        ? (prices[rollIndex] ??
                                                              null)
                                                        : null;
                                                }}
                                            />
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>
                        ))}
                    </div>

                    <BasicSticky
                        topOffset={-cartSidebarTopOffset}
                        wrapperClassName="relative z-10"
                        stickyClassName="z-10"
                        stickyStyle={{ top: cartSidebarTopOffset, zIndex: 10, transition: HEADER_SLIDE_TRANSITION }}
                    >
                        <Card
                            className="sidebar flex flex-col gap-0 overflow-hidden py-0"
                            style={{
                                maxHeight: `calc(100svh - ${cartSidebarTopOffset}px)`,
                            }}
                        >
                            <CardHeader className="shrink-0 py-6">
                                <CardTitle>{t('Récapitulatif')}</CardTitle>
                                {saveMessage && (
                                    <div
                                        className={`mt-2 rounded p-2 text-sm ${
                                            saveMessage.includes('Erreur')
                                                ? 'border border-destructive text-destructive'
                                                : 'border border-green-600 text-green-600'
                                        }`}
                                    >
                                        {saveMessage}
                                    </div>
                                )}
                                {pageMessage && (
                                    <div
                                        className={`mt-2 rounded p-2 text-sm ${pageMessage.includes('Erreur') ? 'border border-destructive text-destructive' : 'border border-green-600 text-green-600'}`}
                                    >
                                        {pageMessage}
                                    </div>
                                )}
                            </CardHeader>
                            <CardContent className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-auto pb-6">
                                <div className="space-y-3">
                                    {groupedItems.map((group) => (
                                        <div
                                            key={group.id}
                                            className="relative rounded-md border px-3 py-2"
                                        >
                                            <div className="absolute -top-1 -left-2 shadow-sm">
                                                <CountryFlag
                                                    countryCode={group.country}
                                                    className="w-4"
                                                />
                                                {/* {isAdminUser && group.label ? ` ${group.label}` : ''} */}
                                            </div>
                                            <div className="flex items-center justify-between text-sm">
                                                <span>
                                                    {t('Total produits')}
                                                </span>
                                                <span className="font-semibold">
                                                    {formatCurrency(
                                                        group.itemsTotal,
                                                    )}
                                                </span>
                                            </div>
                                            {group.carrierOptions &&
                                            group.carrierOptions.length > 1 ? (
                                                (() => {
                                                    const override =
                                                        carrierOverrides[
                                                            group.id
                                                        ];
                                                    const currentIdx = override
                                                        ? group.carrierOptions!.findIndex(
                                                              (o) =>
                                                                  o.carrierId ===
                                                                      override.carrierId &&
                                                                  o.zoneId ===
                                                                      override.zoneId,
                                                          )
                                                        : 0;
                                                    const value = String(
                                                        currentIdx >= 0
                                                            ? currentIdx
                                                            : 0,
                                                    );
                                                    return (
                                                        <div className="flex items-center justify-between gap-2 text-sm">
                                                            <span>
                                                                {t(
                                                                    'Transporteur',
                                                                )}
                                                            </span>
                                                            <Select
                                                                value={value}
                                                                onValueChange={(
                                                                    value: string,
                                                                ) =>
                                                                    handleCarrierChange(
                                                                        group.id,
                                                                        group.carrierOptions!,
                                                                        value,
                                                                    )
                                                                }
                                                            >
                                                                <SelectTrigger className="h-7 w-48 text-xs">
                                                                    <SelectValue />
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    {group.carrierOptions.map(
                                                                        (
                                                                            option,
                                                                            idx,
                                                                        ) => (
                                                                            <SelectItem
                                                                                key={`${option.carrierId}-${option.zoneId}`}
                                                                                value={String(
                                                                                    idx,
                                                                                )}
                                                                            >
                                                                                {cartCarriers[
                                                                                    String(
                                                                                        option.carrierId,
                                                                                    )
                                                                                ]
                                                                                    ?.name ??
                                                                                    `#${option.carrierId}`}
                                                                            </SelectItem>
                                                                        ),
                                                                    )}
                                                                </SelectContent>
                                                            </Select>
                                                        </div>
                                                    );
                                                })()
                                            ) : group.carrierOptions &&
                                              group.carrierOptions.length ===
                                                  1 ? (
                                                <div className="flex items-center justify-between text-sm">
                                                    <span>
                                                        {t('Transporteur')}
                                                    </span>
                                                    <span className="text-muted-foreground">
                                                        {cartCarriers[
                                                            String(
                                                                group
                                                                    .carrierOptions[0]
                                                                    .carrierId,
                                                            )
                                                        ]?.name ??
                                                            `#${group.carrierOptions[0].carrierId}`}
                                                    </span>
                                                </div>
                                            ) : null}
                                            <div className="flex items-center justify-between text-sm">
                                                <span>
                                                    {t('Frais de transport')}
                                                </span>
                                                <span className="font-semibold">
                                                    {formatCurrency(
                                                        group.deliveryTotal,
                                                    )}
                                                </span>
                                            </div>

                                            {canEditDiscount && (
                                                <div className="flex items-center justify-between gap-2 text-sm">
                                                    <span>{t('Remise')}</span>
                                                    <div className="flex items-center gap-1">
                                                        <Input
                                                            type="text"
                                                            inputMode="decimal"
                                                            value={
                                                                discountsByDb[
                                                                    group.id
                                                                ]?.value ?? ''
                                                            }
                                                            onChange={(event) =>
                                                                setDiscountsByDb(
                                                                    (
                                                                        previous,
                                                                    ) => ({
                                                                        ...previous,
                                                                        [group.id]:
                                                                            {
                                                                                type:
                                                                                    previous[
                                                                                        group
                                                                                            .id
                                                                                    ]
                                                                                        ?.type ??
                                                                                    'percent',
                                                                                value: event
                                                                                    .target
                                                                                    .value,
                                                                            },
                                                                    }),
                                                                )
                                                            }
                                                            className="h-7 w-20 text-right text-xs"
                                                            aria-label={t(
                                                                'Valeur de la remise',
                                                            )}
                                                        />
                                                        <Select
                                                            value={
                                                                discountsByDb[
                                                                    group.id
                                                                ]?.type ??
                                                                'percent'
                                                            }
                                                            onValueChange={(
                                                                value: DiscountType,
                                                            ) =>
                                                                setDiscountsByDb(
                                                                    (
                                                                        previous,
                                                                    ) => ({
                                                                        ...previous,
                                                                        [group.id]:
                                                                            {
                                                                                type: value,
                                                                                value:
                                                                                    previous[
                                                                                        group
                                                                                            .id
                                                                                    ]
                                                                                        ?.value ??
                                                                                    '',
                                                                            },
                                                                    }),
                                                                )
                                                            }
                                                        >
                                                            <SelectTrigger className="h-7 w-16 text-xs">
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="fixed">
                                                                    €
                                                                </SelectItem>
                                                                <SelectItem value="percent">
                                                                    %
                                                                </SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                </div>
                                            )}
                                            {!canEditDiscount &&
                                                group.discountAmount > 0 && (
                                                    <div className="flex items-center justify-between text-sm">
                                                        <span>
                                                            {t('Remise')} (
                                                            {
                                                                discountsByDb[
                                                                    group.id
                                                                ]?.value
                                                            }
                                                            {discountsByDb[
                                                                group.id
                                                            ]?.type ===
                                                            'percent'
                                                                ? ' %'
                                                                : ' €'}
                                                            )
                                                        </span>
                                                        <span className="font-semibold">
                                                            -{' '}
                                                            {formatCurrency(
                                                                group.discountAmount,
                                                            )}
                                                        </span>
                                                    </div>
                                                )}
                                            {canEditDiscount &&
                                                group.discountAmount > 0 && (
                                                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                                                        <span>
                                                            {t(
                                                                'Montant de la remise',
                                                            )}
                                                        </span>
                                                        <span>
                                                            -{' '}
                                                            {formatCurrency(
                                                                group.discountAmount,
                                                            )}
                                                        </span>
                                                    </div>
                                                )}

                                            <div className="flex items-center justify-between text-sm font-semibold">
                                                <span>{t('Total')}</span>
                                                <span>
                                                    {formatCurrency(
                                                        group.orderTotal,
                                                    )}
                                                </span>
                                            </div>
                                            <Separator className="my-2" />
                                            <div className="flex flex-col text-sm font-semibold">
                                                <span>{t('Bill-to')} : </span>
                                                <span className="text-right">
                                                    {!group.facturant ? (
                                                        '-'
                                                    ) : group.facturant
                                                          .email ? (
                                                        <a
                                                            href={`mailto:${group.facturant.email}`}
                                                            className="text-primary hover:underline"
                                                        >
                                                            {group.facturant
                                                                .name ||
                                                                group.facturant
                                                                    .email}
                                                        </a>
                                                    ) : (
                                                        group.facturant.name ||
                                                        '-'
                                                    )}
                                                </span>
                                            </div>
                                            <div className="flex flex-col text-sm font-semibold">
                                                <span>{t('Sales rep')} : </span>
                                                <span className="text-right">
                                                    {!group.commercial ? (
                                                        '-'
                                                    ) : group.commercial
                                                          .email ? (
                                                        <a
                                                            href={`mailto:${group.commercial.email}`}
                                                            className="text-primary hover:underline"
                                                        >
                                                            {group.commercial
                                                                .name ||
                                                                group.commercial
                                                                    .email}
                                                        </a>
                                                    ) : (
                                                        group.commercial.name ||
                                                        '-'
                                                    )}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <CarrierAwareDatePicker
                                    deliveryDate={deliveryDate}
                                    setDeliveryDate={setDeliveryDate}
                                    groupedItems={groupedItems}
                                    carrierOverrides={carrierOverrides}
                                    cartCarriers={cartCarriers}
                                    t={t}
                                />

                                <div className="space-y-2">
                                    <label
                                        htmlFor="order-comment"
                                        className="text-sm font-medium"
                                    >
                                        {t(
                                            'Commentaire général de la commande',
                                        )}
                                    </label>
                                    <textarea
                                        id="order-comment"
                                        value={orderComment}
                                        maxLength={2000}
                                        rows={4}
                                        onChange={(event) =>
                                            setOrderComment(event.target.value)
                                        }
                                        placeholder={t(
                                            'Ajoutez une consigne valable pour toute la commande…',
                                        )}
                                        className="w-full resize-y rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    />
                                    <p className="text-right text-xs text-muted-foreground">
                                        {orderComment.length}/2000
                                    </p>
                                </div>

                                <div className="space-y-2 rounded-lg border p-3">
                                    <label
                                        htmlFor="coupon-code"
                                        className="flex items-center gap-2 text-sm font-medium"
                                    >
                                        <TicketPercent className="size-4" />
                                        Code promotionnel
                                    </label>
                                    <div className="flex gap-2">
                                        <Input
                                            id="coupon-code"
                                            value={couponDraft}
                                            onChange={(event) => {
                                                setCouponDraft(
                                                    event.target.value.toUpperCase(),
                                                );
                                                setAppliedCoupon(null);
                                                setCouponMessage(null);
                                            }}
                                            placeholder="VOTRE-CODE"
                                            maxLength={64}
                                        />
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => void applyCoupon()}
                                            disabled={
                                                isCheckingCoupon ||
                                                items.length === 0
                                            }
                                        >
                                            {isCheckingCoupon
                                                ? 'Vérification…'
                                                : 'Appliquer'}
                                        </Button>
                                    </div>
                                    {couponMessage && (
                                        <p
                                            className={cn(
                                                'text-xs',
                                                appliedCoupon
                                                    ? 'text-emerald-700'
                                                    : 'text-destructive',
                                            )}
                                        >
                                            {couponMessage}
                                        </p>
                                    )}
                                    {appliedCoupon && (
                                        <button
                                            type="button"
                                            className="text-xs text-muted-foreground underline"
                                            onClick={() => {
                                                setCouponDraft('');
                                                setAppliedCoupon(null);
                                                setCouponMessage(null);
                                            }}
                                        >
                                            Retirer le coupon
                                        </button>
                                    )}
                                </div>

                                <div className="space-y-2 rounded-lg border p-3">
                                    <div className="flex items-center justify-between text-sm">
                                        <span>{t('Total produits')}</span>
                                        <span className="font-semibold">
                                            {formatCurrency(itemsTotal)}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between text-sm">
                                        <span>{t('Frais de transport')}</span>
                                        <span className="font-semibold">
                                            {formatCurrency(deliveryTotal)}
                                        </span>
                                    </div>
                                    {effectiveDiscountTotal > 0 && (
                                        <div className="flex items-center justify-between text-sm text-muted-foreground">
                                            <span>
                                                {appliedCoupon
                                                    ? `Coupon ${appliedCoupon.code}`
                                                    : t('Remise')}
                                            </span>
                                            <span className="font-semibold">
                                                -{' '}
                                                {formatCurrency(
                                                    effectiveDiscountTotal,
                                                )}
                                            </span>
                                        </div>
                                    )}
                                    <div className="flex items-center justify-between text-base font-semibold">
                                        <span>{t('Total')}</span>
                                        <span>
                                            {formatCurrency(orderTotal)}
                                        </span>
                                    </div>
                                </div>
                            </CardContent>
                            <div className="shrink-0 border-t bg-card p-6 pt-4">
                                <Button
                                    className="w-full bg-brand-main hover:bg-brand-main-hover"
                                    size="lg"
                                    disabled={items.length === 0 || isSaving}
                                    onClick={() =>
                                        void handleGenerateTcpdf(orderOverrides)
                                    }
                                >
                                    {t('Commander')}
                                </Button>
                            </div>
                        </Card>
                    </BasicSticky>
                </div>
            </div>
        );
    },
    { showRightSidebar: false },
);
