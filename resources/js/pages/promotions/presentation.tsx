import { PromotionPageHeader } from '@/components/promotions/promotion-page-header';
import { SaveButton } from '@/components/save-button';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { withAppLayout } from '@/layouts/app-layout';
import { type Promotion } from '@/types';
import { Head, useForm } from '@inertiajs/react';
import { Check, ImageUp } from 'lucide-react';
import { DeleteIcon } from '@/lib/icons';
import { useEffect, useMemo, useRef } from 'react';

export default withAppLayout<{ promotion: Promotion }>(
    [{ title: 'Promotions', href: '/promotions' }, { title: 'Présentation', href: '/promotions' }], false,
    ({ promotion }) => {
        const form = useForm({ presentation_title: promotion.presentation_title ?? '', presentation_body: promotion.presentation_body ?? '', terms: promotion.terms ?? '', show_coupons: promotion.show_coupons ?? false, banner: null as File | null, remove_banner: false });
        const fileInput = useRef<HTMLInputElement>(null);
        const pendingBannerUrl = useMemo(() => (form.data.banner ? URL.createObjectURL(form.data.banner) : null), [form.data.banner]);
        useEffect(() => () => { if (pendingBannerUrl) URL.revokeObjectURL(pendingBannerUrl); }, [pendingBannerUrl]);
        const bannerPreview = pendingBannerUrl ?? (form.data.remove_banner ? null : promotion.banner_url ?? null);
        useEffect(() => {
            const warn = (event: BeforeUnloadEvent) => { if (form.isDirty) event.preventDefault(); };
            window.addEventListener('beforeunload', warn);
            return () => window.removeEventListener('beforeunload', warn);
        }, [form.isDirty]);
        return <>
            <Head title={`Présentation — ${promotion.title}`} />
            <PromotionPageHeader
                section="presentation"
                promotionId={promotion.id}
                title={promotion.title}
                status={promotion.status}
                actions={<>
                    {form.isDirty && <span className="text-sm text-amber-600">Modifications non enregistrées</span>}
                    <Button asChild variant="outline"><a href={`/promotions/${promotion.id}/preview`} target="_blank" rel="noopener noreferrer">Aperçu enregistré</a></Button>
                    <SaveButton form="promotion-presentation-form" type="submit" saving={form.processing} dirty={form.isDirty}><Check />{form.processing ? 'Enregistrement…' : 'Enregistrer'}</SaveButton>
                </>}
            />
            <div className="promotion-workspace mx-auto w-full max-w-[1200px]"><Card><CardHeader><CardTitle>Contenu visible par les clients</CardTitle></CardHeader><CardContent>
                <form id="promotion-presentation-form" className="space-y-5" onSubmit={(event) => { event.preventDefault(); form.transform((data) => ({ ...data, _method: 'put' }));
                    form.post(`/promotions/${promotion.id}/presentation`, { preserveScroll: true, forceFormData: true, onSuccess: () => { const saved = { ...form.data, banner: null, remove_banner: false }; form.setData(saved); form.setDefaults(saved); if (fileInput.current) fileInput.current.value = ''; } }); }}>
                    {['active', 'scheduled'].includes(promotion.status) && <p className="rounded border border-amber-500 p-3 text-sm">Cette promotion est publiée. Les modifications enregistrées s’appliquent immédiatement. Suspendez-la dans Publication si nécessaire.</p>}
                    <div className="space-y-2"><Label htmlFor="presentation_title">Titre de la page</Label><Input id="presentation_title" placeholder={promotion.title} value={form.data.presentation_title} onChange={(event) => form.setData('presentation_title', event.target.value)} /><p className="text-xs text-muted-foreground">Laissez vide pour reprendre le titre général.</p></div>
                    <div className="space-y-2">
                        <Label htmlFor="banner">Bandeau</Label>
                        {bannerPreview
                            ? <img src={bannerPreview} alt="Bandeau de l’offre" className="aspect-[4/1] w-full rounded-lg border object-cover" />
                            : <div className="flex aspect-[4/1] w-full items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Aucun bandeau : le fond vert par défaut est utilisé.</div>}
                        <input ref={fileInput} id="banner" type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { const file = event.target.files?.[0] ?? null; form.setData((data) => ({ ...data, banner: file, remove_banner: false })); }} />
                        <div className="flex flex-wrap gap-2">
                            <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()}><ImageUp className="size-4" />{bannerPreview ? 'Remplacer l’image' : 'Choisir une image'}</Button>
                            {bannerPreview && <Button type="button" variant="outline" size="sm" onClick={() => { form.setData((data) => ({ ...data, banner: null, remove_banner: Boolean(promotion.banner_url) })); if (fileInput.current) fileInput.current.value = ''; }}><DeleteIcon className="size-4" />Retirer</Button>}
                        </div>
                        <p className="text-xs text-muted-foreground">JPEG, PNG ou WebP, 10 Mo maximum, format large conseillé (ex. 1600 × 400). L’image est enregistrée dans le dossier « offres » des médias du responsable de la promotion.</p>
                    </div>
                    <div className="space-y-2"><Label htmlFor="presentation_body">Texte de présentation</Label><textarea id="presentation_body" rows={8} className="w-full rounded-md border bg-background p-3 text-sm" value={form.data.presentation_body} onChange={(event) => form.setData('presentation_body', event.target.value)} /></div>
                    <div className="space-y-2"><Label htmlFor="terms">Conditions de l’offre</Label><textarea id="terms" rows={5} className="w-full rounded-md border bg-background p-3 text-sm" value={form.data.terms} onChange={(event) => form.setData('terms', event.target.value)} /></div>
                    <label className="flex items-start gap-3 rounded-lg border p-4"><input type="checkbox" className="mt-1" checked={form.data.show_coupons} onChange={(event) => form.setData('show_coupons', event.target.checked)} /><span><span className="font-medium">Afficher les codes des coupons actifs</span><span className="mt-1 block text-sm text-muted-foreground">Les visiteurs autorisés verront les codes et leurs conditions. Désactivé par défaut : une sélection simple n’a pas besoin de coupon.</span></span></label>
                    <p className="text-sm text-muted-foreground">Texte simple, sans HTML. Les images des produits, titres personnalisés et mises en avant des produits viennent de la section Produits. La description interne n’est jamais publiée.</p>
                    {Object.values(form.errors).map((error, index) => <p key={index} className="text-sm text-destructive">{error}</p>)}
                </form>
            </CardContent></Card></div>
        </>;
    },
);
