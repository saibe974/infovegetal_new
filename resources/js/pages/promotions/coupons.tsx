import { PromotionPageHeader } from '@/components/promotions/promotion-page-header';
import { ButtonsActions } from '@/components/buttons-actions';
import { confirmDelete } from '@/components/confirm-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { SaveButton } from '@/components/save-button';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { withAppLayout } from '@/layouts/app-layout';
import { type CouponDiscountType, type CouponFunder, type CouponScope, type Promotion, type PromotionCoupon } from '@/types';
import { Head, router, useForm } from '@inertiajs/react';
import { AlertCircle } from 'lucide-react';
import { AddIcon, DeleteIcon, SaveIcon } from '@/lib/icons';
import { FormEvent, useState } from 'react';

type Props = { promotion: Promotion; coupons: PromotionCoupon[] };

type CouponFormData = {
    code: string;
    discount_type: CouponDiscountType;
    discount_value: number | string;
    scope: CouponScope;
    funded_by: CouponFunder;
    minimum_order_ht: number | string;
    maximum_discount_ht: number | string;
    usage_limit: number | string;
    usage_limit_per_customer: number | string;
    starts_at: string;
    ends_at: string;
    stackable_with_promo_price: boolean;
    active: boolean;
};

const emptyCoupon = (): CouponFormData => ({
    code: '', discount_type: 'percent', discount_value: 10, scope: 'promotion_products', funded_by: 'seller',
    minimum_order_ht: 0, maximum_discount_ht: '', usage_limit: '', usage_limit_per_customer: 1,
    starts_at: '', ends_at: '', stackable_with_promo_price: true, active: true,
});

const couponFormData = (coupon: PromotionCoupon): CouponFormData => ({
    code: coupon.code,
    discount_type: coupon.discount_type,
    discount_value: coupon.discount_value,
    scope: coupon.scope,
    funded_by: coupon.funded_by,
    minimum_order_ht: coupon.minimum_order_ht,
    maximum_discount_ht: coupon.maximum_discount_ht ?? '',
    usage_limit: coupon.usage_limit ?? '',
    usage_limit_per_customer: coupon.usage_limit_per_customer,
    starts_at: coupon.starts_at ?? '',
    ends_at: coupon.ends_at ?? '',
    stackable_with_promo_price: coupon.stackable_with_promo_price,
    active: coupon.active,
});

function FieldError({ message }: { message?: string }) {
    return message ? <p className="text-xs text-destructive">{message}</p> : null;
}

function CouponFields({ data, setData, errors, responsibleName }: {
    responsibleName?: string | null;
    data: CouponFormData;
    setData: <K extends keyof CouponFormData>(key: K, value: CouponFormData[K]) => void;
    errors: Partial<Record<keyof CouponFormData, string>>;
}) {
    return (
        <div className="@container"><div className="grid gap-4 @md:grid-cols-2">
            <label className="space-y-1 text-sm">Code
                <Input value={data.code} onChange={(e) => setData('code', e.target.value.toUpperCase())} placeholder="CODECOUPON" />
                <FieldError message={errors.code} />
            </label>
            <div className="grid grid-cols-[1fr_1fr] gap-2">
                <label className="space-y-1 text-sm">Remise
                    <Input type="number" min="0" step="0.01" value={data.discount_value} onChange={(e) => setData('discount_value', e.target.value)} />
                    <FieldError message={errors.discount_value} />
                </label>
                <label className="space-y-1 text-sm">Type
                    <Select value={data.discount_type} onValueChange={(value: CouponDiscountType) => setData('discount_type', value)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="percent">Pourcentage (%)</SelectItem><SelectItem value="fixed">Euros (€)</SelectItem></SelectContent>
                    </Select>
                </label>
            </div>
            <label className="space-y-1 text-sm">S’applique
                <Select value={data.scope} onValueChange={(value: CouponScope) => setData('scope', value)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="promotion_products">Sur les produits</SelectItem>
                        <SelectItem value="shipping">Sur le transport</SelectItem>
                        <SelectItem value="products_and_shipping">Sur les produits et le transport</SelectItem>
                        {data.scope === 'cart' && <SelectItem value="cart">Panier complet (ancien réglage)</SelectItem>}
                    </SelectContent>
                </Select>
                <span className="block text-xs text-muted-foreground">« Produits » = les produits de la sélection de cette promotion.</span>
                <FieldError message={errors.scope} />
            </label>
            <label className="space-y-1 text-sm">Remise financée par
                <Select value={data.funded_by} onValueChange={(value: CouponFunder) => setData('funded_by', value)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="seller">Responsable{responsibleName ? ` : ${responsibleName}` : ''}</SelectItem><SelectItem value="billing_user">Facturant</SelectItem></SelectContent>
                </Select>
            </label>
            {/* <label className="space-y-1 text-sm">Minimum de commande HT
                <Input type="number" min="0" step="0.01" value={data.minimum_order_ht} onChange={(e) => setData('minimum_order_ht', e.target.value)} />
                <FieldError message={errors.minimum_order_ht} />
            </label>
            <label className="space-y-1 text-sm">Plafond de remise HT <span className="text-muted-foreground">(facultatif)</span>
                <Input type="number" min="0" step="0.01" value={data.maximum_discount_ht} onChange={(e) => setData('maximum_discount_ht', e.target.value)} />
                <FieldError message={errors.maximum_discount_ht} />
            </label>
            <label className="space-y-1 text-sm">Limite globale <span className="text-muted-foreground">(vide = illimitée)</span>
                <Input type="number" min="1" step="1" value={data.usage_limit} onChange={(e) => setData('usage_limit', e.target.value)} />
                <FieldError message={errors.usage_limit} />
            </label> */}
            <div className="grid gap-4 @md:col-span-2 @md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem]">
                <label className="space-y-1 text-sm">Début propre <span className="text-muted-foreground">(vide = promotion)</span>
                    <Input type="datetime-local" value={data.starts_at} onChange={(e) => setData('starts_at', e.target.value)} />
                    <FieldError message={errors.starts_at} />
                </label>
                <label className="space-y-1 text-sm">Fin propre <span className="text-muted-foreground">(vide = promotion)</span>
                    <Input type="datetime-local" value={data.ends_at} onChange={(e) => setData('ends_at', e.target.value)} />
                    <FieldError message={errors.ends_at} />
                </label>
                <label className="space-y-1 text-sm">Utilisations par client
                    <Input type="number" min="1" step="1" value={data.usage_limit_per_customer} onChange={(e) => setData('usage_limit_per_customer', e.target.value)} />
                    <FieldError message={errors.usage_limit_per_customer} />
                </label>
            </div>
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={data.stackable_with_promo_price} onCheckedChange={(v) => setData('stackable_with_promo_price', v === true)} />Cumulable avec les prix promo</label>
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={data.active} onCheckedChange={(v) => setData('active', v === true)} />Coupon actif</label>
        </div></div>
    );
}

function ExistingCoupon({ promotion, coupon }: { promotion: Promotion; coupon: PromotionCoupon }) {
    const { data, setData, put, processing, errors, isDirty } = useForm<CouponFormData>(couponFormData(coupon));
    const submit = (event: FormEvent) => { event.preventDefault(); put(`/promotions/${promotion.id}/coupons/${coupon.id}`, { preserveScroll: true }); };
    const remove = async () => { if (await confirmDelete({ name: coupon.code, preference: 'deleteCoupon' })) router.delete(`/promotions/${promotion.id}/coupons/${coupon.id}`, { preserveScroll: true }); };

    return <Card>
        <CardHeader className="flex-row items-start justify-between gap-4">
            <div><div className="flex items-center gap-2"><CardTitle>{coupon.code}</CardTitle><Badge variant={coupon.active ? 'outline' : 'secondary'}>{coupon.active ? 'Actif' : 'Inactif'}</Badge></div><CardDescription>Dates vides : héritage automatique de la promotion.</CardDescription></div>
            <Button type="button" variant="destructive-outline" size="icon" onClick={remove} aria-label={`Supprimer ${coupon.code}`} title="Supprimer le coupon"><DeleteIcon /></Button>
        </CardHeader>
        <CardContent>
            <form onSubmit={submit} className="space-y-4"><CouponFields data={data} setData={setData} errors={errors} responsibleName={promotion.responsible?.name} /><div className="flex justify-end"><SaveButton saving={processing} dirty={isDirty}><SaveIcon />Enregistrer</SaveButton></div></form>
        </CardContent>
    </Card>;
}

export default withAppLayout<Props>(
    [{ title: 'Promotions', href: '/promotions' }, { title: 'Coupons', href: '/promotions' }],
    false,
    ({ promotion, coupons }) => {
        const { data, setData, post, processing, errors, reset, clearErrors } = useForm<CouponFormData>(emptyCoupon());
        const [creating, setCreating] = useState(false);
        const closeCreation = () => { setCreating(false); reset(); clearErrors(); };
        const submit = (event: FormEvent) => { event.preventDefault(); post(`/promotions/${promotion.id}/coupons`, { preserveScroll: true, onSuccess: closeCreation }); };

        return <>
            <Head title={`Coupons — ${promotion.title}`} />
            <PromotionPageHeader
                section="coupons"
                promotionId={promotion.id}
                title={promotion.title}
                status={promotion.status}
                actions={<ButtonsActions add={creating ? undefined : () => setCreating(true)} addLabel="Ajouter un coupon" />}
            />
            <div className="promotion-workspace">
                <div className="space-y-6">
                    {creating && Object.keys(errors).length > 0 && <Alert variant="destructive"><AlertCircle /><AlertTitle>Coupon non enregistré</AlertTitle><AlertDescription>Vérifiez les champs signalés.</AlertDescription></Alert>}
                    <div className="grid items-start gap-6 xl:grid-cols-2">
                    {creating && <Card><CardHeader><CardTitle className="flex items-center gap-2"><AddIcon className="size-5" />Nouveau coupon</CardTitle><CardDescription>Le code est commun à tous les clients pour cette première version.</CardDescription></CardHeader><CardContent><form onSubmit={submit} className="space-y-5"><CouponFields data={data} setData={setData} errors={errors} responsibleName={promotion.responsible?.name} /><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={closeCreation} disabled={processing}>Annuler</Button><Button disabled={processing}><AddIcon />Créer le coupon</Button></div></form></CardContent></Card>}
                    {coupons.length === 0 ? (!creating && <div className="rounded-lg border border-dashed p-10 text-center xl:col-span-2 text-sm text-muted-foreground"><p className="font-medium text-foreground">Pas de coupon</p><p className="mt-1">La promotion peut rester une simple sélection de produits. Utilisez « Ajouter un coupon » pour en créer un.</p></div>) : coupons.map((coupon) => <ExistingCoupon key={coupon.id} promotion={promotion} coupon={coupon} />)}
                    </div>
                </div>
            </div>
        </>;
    },
);
