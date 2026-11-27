import React, { useContext } from "react";
import { deleteProduct as deleteProductWithConfirm } from '@/components/products/delete-product';
import { Link, router, usePage } from "@inertiajs/react";
import { useI18n } from "@/lib/i18n";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Check as CheckIcon, X as XIcon, MoveVertical, CircleSlash2, Sprout, Zap } from 'lucide-react';
import { DeleteIcon, EditIcon } from '@/lib/icons';
import { type Product, SharedData } from "@/types";
import { CartContext } from "@/components/cart/cart.context";
import { cn } from "@/lib/utils";
import { resolveProductPrices } from "@/lib/resolve-product-prices";
import { CountryFlag } from "@/components/ui/country-flag";
import { ProductOrderButtons } from "@/components/products/product-order-buttons";



type Props = {
    product: Product;
    canEdit?: boolean;
    canDelete?: boolean;
    editProduct?: (productId: number) => void;
    deleteProduct?: (productId: number, name?: string | null) => void;
    className?: string;
    linkClassName?: string;
    showStatusBadge?: boolean;
};

export function ProductCard({
    product,
    canEdit = false,
    canDelete = false,
    editProduct,
    deleteProduct,
    className,
    linkClassName,
    showStatusBadge = false,
}: Props) {
    const { t } = useI18n();

    const { auth } = usePage<SharedData>().props;
    const user = auth?.user;
    const isAuthenticated = !!user;
    const isPrivileged = !!auth?.user?.roles?.some((role) => ['dev', 'admin', 'commercial'].includes(role.name));

    const filterByProducer = (e: React.MouseEvent, producerId: number) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        params.delete('producer');
        params.append('producer[]', String(producerId));
        router.visit(`/products?${params.toString()}`, { preserveScroll: true });
    };

    const name = String(product?.name ?? "");
    const description = String(product?.description ?? "");
    const img = (
        product?.image_medium
        ?? product?.img_link
        ?? "/placeholder.png"
    );

    const handleEdit = (id: number) => {
        if (editProduct) return editProduct(id);
        router.visit(`/admin/products/${id}/edit`);
    };

    const handleDelete = (id: number) => {
        if (deleteProduct) return deleteProduct(id, product.name);
        void deleteProductWithConfirm(id, product.name);
    };

    const { items } = useContext(CartContext);

    const isInCart = items.some((item) => item.product.id === product.id);

    const buildShowUrl = (id: number) => {
        if (typeof window === 'undefined') return `/products/${id}`;
        const params = new URLSearchParams(window.location.search);
        if (params.get('q')) {
            return `/products/${id}?from=search`;
        }
        return `/products/${id}`;
    };

    const { price, price_floor: priceFloor, price_roll: priceRoll } = resolveProductPrices(product);
    const canOrder = isAuthenticated && (price !== null || priceFloor !== null || priceRoll !== null);
    const countryCode = (product.dbProduct?.country ?? '').trim().toUpperCase();

    // console.log(product)

    return (
        <Link
            key={product.id}
            href={buildShowUrl(product.id)}
            className={cn(
                "no-underline group hover:no-underline hover:scale-102 transition-transform duration-300",
                linkClassName,
            )}
            aria-label={`Voir ${name}`}
        >
            <Card
                className={cn(
                    'relative flex flex-col p-4 gap-3 h-full overflow-hidden',
                    isInCart && 'border-green-200/70 ring-1 ring-green-300/60 bg-green-50/60 dark:border-green-900 dark:bg-green-950/20',
                    className,
                )}
            >
                {countryCode ? (
                    <span className="absolute top-2 right-2 rounded-md border bg-white/90 px-1.5 py-1 shadow-sm">
                        <CountryFlag countryCode={countryCode} title={countryCode} className="w-5" />
                    </span>
                ) : null}
                {product?.price_promo && Number(product.price_promo) > 0 ? (
                    <div className="absolute top-6 -left-10 w-40">
                        <div className="gap-1 bg-red-600 text-white inline-flex items-center justify-center px-4 py-2 text-sm font-semibold shadow-lg -rotate-45 w-full">
                            <Zap className="w-5 h-5" />
                            <span>{t('PROMO')}</span>
                        </div>
                    </div>
                ) : null}

                {showStatusBadge && (
                    <div className="absolute top-3 right-3">
                        <span
                            className={
                                "inline-flex items-center gap-2 px-2 py-1 text-xs font-semibold rounded-full shadow-sm " +
                                (product?.active ? "bg-green-600 text-white" : "bg-red-500 text-white")
                            }
                            aria-hidden="true"
                        >
                            {product?.active ? <CheckIcon className="w-4 h-4" /> : <XIcon className="w-4 h-4" />}
                            {product?.active ? t("In stock") : t("Out of stock")}
                        </span>
                    </div>
                )}

                <CardHeader className="p-0 self-center">
                    <img src={img} alt={name} className="w-full max-w-100 h-80 object-cover rounded" />
                </CardHeader>

                <CardTitle className="p-0">
                    <div className="flex items-start gap-1">
                        <div className="min-w-0 flex-1">
                            <span className="block text-lg font-semibold whitespace-nowrap overflow-hidden text-ellipsis group-hover:underline underline-offset-3 transition-all duration-300">
                                {name.charAt(0).toUpperCase() + name.slice(1)}
                            </span>
                        </div>
                        {(canEdit || canDelete) && (
                            <div className="flex shrink-0 items-center">
                                {canEdit && (
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="size-6"
                                        aria-label={t('Edit product')}
                                        title={t('Edit product')}
                                        onClick={(e: React.MouseEvent) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            handleEdit(product.id);
                                        }}
                                    >
                                        <EditIcon className="size-3.5" />
                                    </Button>
                                )}
                                {canDelete && (
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="size-6 text-destructive hover:text-destructive hover:bg-destructive/10"
                                        aria-label={t('Delete product')}
                                        title={t('Delete product')}
                                        onClick={(e: React.MouseEvent) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            handleDelete(product.id);
                                        }}
                                    >
                                        <DeleteIcon className="size-3.5" />
                                    </Button>
                                )}
                            </div>
                        )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        {product?.ref ? (
                            <span className="min-w-0 truncate text-xs font-medium italic text-gray-500">
                                {t('Ref')}: {String(product.ref)}
                            </span>
                        ) : null}
                        {product?.producer ? (
                            <button
                                type="button"
                                className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-brand-main/30 bg-brand-main/10 px-2 py-0.5 text-xs text-foreground transition-colors hover:border-brand-main hover:bg-brand-main/20"
                                title={t('Filter by producer')}
                                onClick={(e) => filterByProducer(e, product.producer!.id)}
                            >
                                <Sprout className="size-3 shrink-0" />
                                <span>
                                    {isPrivileged
                                        ? (product.producer.name || `#${product.producer.id}`)
                                        : `#${product.producer.id}`}
                                </span>
                            </button>
                        ) : (
                            <span className="ml-auto text-xs text-muted-foreground">-</span>
                        )}
                    </div>
                </CardTitle>

                <CardContent className="p-0 flex flex-col justify-between gap-5 flex-1">
                    <p className="font-light text-sm whitespace-nowrap overflow-hidden text-ellipsis">
                        {description.charAt(0).toUpperCase() + description.slice(1)}
                    </p>

                    <div className="flex items-center text-xs font-light italic w-full">
                        {product?.pot ? (
                            <p className=" flex gap-1" title={t('Diameter of the pot')}>
                                <span><CircleSlash2 className="size-3" /></span>
                                <span>{String(product.pot)} cm</span>
                            </p>
                        ) : null}

                        {product?.height && product?.pot ? (
                            <span className="mx-2">-</span>
                        ) : null}

                        {product?.height ? (
                            <p className="flex" title={t('Height')}>
                                <span><MoveVertical className="size-4" /></span>
                                <span>{String(product.height)} cm</span>
                            </p>
                        ) : null}
                    </div>


                    {/* <div className="flex-1" /> */}


                    {canOrder && (
                        <div className="relative w-full">
                            <div className="w-full h-1 bg-black/10 dark:bg-accent rounded" />
                            {product?.unite != null && product.unite > Number(product.cond) ? (
                                <span className="absolute left-1/2 -top-2 -translate-x-1/2 bg-card px-2 text-xs text-muted-foreground">
                                    {t('Mini')} : {String(product.unite)}
                                </span>
                            ) : null}
                        </div>
                    )}
                </CardContent>

                {canOrder && (
                    <CardFooter className="w-full p-0">
                        <ProductOrderButtons product={product} className="grid w-full grid-flow-col auto-cols-fr" />
                    </CardFooter>
                )}
            </Card>
        </Link>
    );
}
