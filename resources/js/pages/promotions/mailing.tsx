import { PromotionPageHeader } from '@/components/promotions/promotion-page-header';
import { ButtonsActions } from '@/components/buttons-actions';
import { confirmDelete, confirmAction } from '@/components/confirm-dialog';
import { SaveButton } from '@/components/save-button';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { withAppLayout } from '@/layouts/app-layout';
import { type Promotion, type SharedData } from '@/types';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { DeleteIcon, EditIcon, SaveIcon, SendIcon } from '@/lib/icons';
import { useEffect, useRef, useState } from 'react';

type Content = { name: string; subject: string; preheader: string; heading: string; body: string; cta_label: string; cta_url: string };
type Mailing = Content & {
    id: number; include_banner: boolean; products_layout: ProductsLayout | null; status: 'draft' | 'ready' | 'sending' | 'sent' | 'cancelled';
    scheduled_at: string | null; recipient_count: number; sent_count: number;
    skipped_count: number; failed_count: number; pending_count: number; processing_count: number;
};
type ProductsLayout = 'grid' | 'flex';
type FeaturedProduct = { id: number; title: string; description: string | null; image: string | null };
type Props = { promotion: Promotion; mailings: Mailing[]; mailTransport: string; featuredProducts: FeaturedProduct[] };
const empty: Content = { name: '', subject: '', preheader: '', heading: '', body: '', cta_label: '', cta_url: '' };
const labels = { draft: 'Brouillon', ready: 'Prêt à lancer', sending: 'Envoi commencé', sent: 'Traitement terminé', cancelled: 'Annulé' };
const fields: Array<[keyof Content, string]> = [
    ['name', 'Nom interne'], ['subject', 'Objet du message'], ['preheader', 'Texte d’aperçu (facultatif)'],
    ['heading', 'Titre (facultatif)'], ['body', 'Message'],
];
const defaultCtaLabel = 'Voir l’offre';
type EditorData = Content & { cta: boolean; include_banner: boolean; products: boolean; products_layout: ProductsLayout };

function MailingEditor({ promotionId, offerUrl, bannerUrl, featuredProducts, mailing, onClose }: { promotionId: number; offerUrl: string; bannerUrl: string | null; featuredProducts: FeaturedProduct[]; mailing: Mailing | null; onClose: () => void }) {
    const initial: EditorData = mailing
        ? { ...(Object.fromEntries((Object.keys(empty) as Array<keyof Content>).map((key) => [key, mailing[key] ?? ''])) as Content), cta: Boolean(mailing.cta_label), include_banner: mailing.include_banner, products: Boolean(mailing.products_layout), products_layout: mailing.products_layout ?? 'grid' }
        : { ...empty, cta_label: defaultCtaLabel, cta_url: offerUrl, cta: true, include_banner: Boolean(bannerUrl), products: featuredProducts.length > 0, products_layout: 'grid' };
    const form = useForm<EditorData>(initial);
    const [preview, setPreview] = useState(false);
    const toggleCta = (checked: boolean) => {
        form.setData((data) => ({ ...data, cta: checked, cta_label: data.cta_label || defaultCtaLabel, cta_url: data.cta_url || offerUrl }));
    };
    const payload = ({ cta, products, ...data }: EditorData) => ({ ...data, ...(cta ? {} : { cta_label: '', cta_url: '' }), products_layout: products ? data.products_layout : null });
    const csrf = usePage<SharedData>().props.csrf_token ?? '';
    const formRef = useRef<HTMLFormElement>(null);
    const [testing, setTesting] = useState(false);
    const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
    // Sends the content as currently edited (even unsaved) to the signed-in user only.
    const sendTest = async () => {
        if (!formRef.current?.reportValidity()) return;
        setTesting(true);
        setTestResult(null);
        try {
            const response = await fetch(`/promotions/${promotionId}/mailings/test`, {
                method: 'POST', credentials: 'same-origin',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf },
                body: JSON.stringify(payload(form.data)),
            });
            const result = await response.json().catch(() => null) as { message?: string; errors?: Record<string, string[]> } | null;
            const firstError = result?.errors ? Object.values(result.errors)[0]?.[0] : undefined;
            setTestResult({ ok: response.ok, message: response.ok ? (result?.message ?? 'Aperçu envoyé.') : (firstError || result?.message || 'L’envoi de l’aperçu a échoué.') });
        } catch {
            setTestResult({ ok: false, message: 'L’envoi de l’aperçu a échoué.' });
        } finally {
            setTesting(false);
        }
    };
    return <Card><CardHeader><CardTitle>{mailing ? 'Modifier le brouillon' : 'Nouveau mailing'}</CardTitle></CardHeader><CardContent>
        <form ref={formRef} className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            form.transform(payload);
            const options = { preserveScroll: true, onSuccess: onClose };
            if (mailing) form.put(`/promotions/${promotionId}/mailings/${mailing.id}`, options);
            else form.post(`/promotions/${promotionId}/mailings`, options);
        }}>
            {bannerUrl && <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={form.data.include_banner} onCheckedChange={(value) => form.setData('include_banner', value === true)} />
                Intégrer le bandeau de la présentation en en-tête du mail
                <img src={bannerUrl} alt="" className="ml-2 h-8 rounded border object-cover" />
            </label>}
            {fields.map(([key, label]) => <div key={key} className="space-y-1">
                <Label htmlFor={`mailing-${key}`}>{label}</Label>
                {key === 'body' ? <textarea className="w-full rounded-md border bg-background p-3 text-sm" id={`mailing-${key}`} rows={8} value={form.data[key]} onChange={(event) => form.setData(key, event.target.value)} required /> :
                    <Input id={`mailing-${key}`} value={form.data[key]} onChange={(event) => form.setData(key, event.target.value)} required={key === 'name' || key === 'subject'} />}
                {form.errors[key] && <p className="text-sm text-destructive">{form.errors[key]}</p>}
            </div>)}
            {featuredProducts.length > 0 && <div className="space-y-1">
                <Label htmlFor="mailing-products_layout">Produits mis en avant</Label>
                <div className="flex items-center gap-2">
                    <Checkbox checked={form.data.products} onCheckedChange={(value) => form.setData('products', value === true)} aria-label="Intégrer les produits mis en avant" />
                    <span className="text-sm">Intégrer les {featuredProducts.length} produit{featuredProducts.length > 1 ? 's' : ''} (image, titre et texte)</span>
                    <Select value={form.data.products_layout} onValueChange={(value) => form.setData('products_layout', value as ProductsLayout)} disabled={!form.data.products}>
                        <SelectTrigger id="mailing-products_layout" className="w-40" aria-label="Disposition des produits"><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="grid">Grille</SelectItem><SelectItem value="flex">Liste</SelectItem></SelectContent>
                    </Select>
                </div>
                {form.errors.products_layout && <p className="text-sm text-destructive">{form.errors.products_layout}</p>}
            </div>}
            <div className="space-y-1">
                <Label htmlFor="mailing-cta_label">Bouton</Label>
                <div className="flex items-center gap-2">
                    <Checkbox checked={form.data.cta} onCheckedChange={(value) => toggleCta(value === true)} aria-label="Afficher le bouton" />
                    <Input id="mailing-cta_label" className="w-48 shrink-0" value={form.data.cta_label} onChange={(event) => form.setData('cta_label', event.target.value)} disabled={!form.data.cta} required={form.data.cta} aria-label="Texte du bouton" />
                    <Input id="mailing-cta_url" className="min-w-0 flex-1" type="url" value={form.data.cta_url} onChange={(event) => form.setData('cta_url', event.target.value)} disabled={!form.data.cta} required={form.data.cta} aria-label="Lien du bouton" />
                </div>
                {(form.errors.cta_label || form.errors.cta_url) && <p className="text-sm text-destructive">{form.errors.cta_label || form.errors.cta_url}</p>}
            </div>
            <p className="text-xs text-muted-foreground">Texte simple, sans HTML. Le lien de désinscription est ajouté automatiquement. Décochez la case pour envoyer le mailing sans bouton.</p>
            <div className="flex flex-wrap gap-2"><SaveButton saving={form.processing} dirty={mailing ? form.isDirty : undefined}><SaveIcon />Enregistrer le brouillon</SaveButton><Button type="button" variant="outline" onClick={() => setPreview(!preview)}>Aperçu</Button><Button type="button" variant="outline" disabled={testing} onClick={sendTest}><SendIcon />{testing ? 'Envoi…' : 'Envoyer un aperçu à l’utilisateur en cours'}</Button><Button type="button" variant="ghost" onClick={onClose}>Fermer</Button></div>
            {testResult && <p role={testResult.ok ? 'status' : 'alert'} className={`text-sm ${testResult.ok ? 'text-green-700' : 'text-destructive'}`}>{testResult.message}</p>}
            {preview && <div className="space-y-4 rounded-lg border bg-muted/30 p-6">
                {bannerUrl && form.data.include_banner && <img src={bannerUrl} alt="" className="w-full max-w-[600px] rounded" />}
                <p className="text-xs text-muted-foreground">{form.data.preheader}</p><h2 className="text-xl font-semibold">{form.data.heading || form.data.subject}</h2>
                <p className="whitespace-pre-wrap">{form.data.body}</p>
                {form.data.products && <div className={form.data.products_layout === 'grid' ? 'grid grid-cols-2 gap-4' : 'divide-y'}>
                    {featuredProducts.map((product) => form.data.products_layout === 'grid'
                        ? <div key={product.id} className="space-y-2 rounded-md border bg-background p-3">
                            {product.image && <img src={product.image} alt="" className="mx-auto max-h-40 object-contain" />}
                            <p className="font-semibold">{product.title}</p>
                            {product.description && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{product.description}</p>}
                        </div>
                        : <div key={product.id} className="flex gap-4 py-2">
                            {product.image && <img src={product.image} alt="" className="w-[120px] shrink-0 object-contain" />}
                            <div><p className="font-semibold">{product.title}</p>{product.description && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{product.description}</p>}</div>
                        </div>)}
                </div>}
                {form.data.cta && form.data.cta_label && <span className="inline-block rounded bg-primary px-4 py-2 text-primary-foreground">{form.data.cta_label}</span>}
                <p className="text-xs underline">Se désinscrire des mailings</p>
            </div>}
        </form>
    </CardContent></Card>;
}

function MailingCard({ promotionId, mailing, onEdit }: { promotionId: number; mailing: Mailing; onEdit: () => void }) {
    const csrf = usePage<SharedData>().props.csrf_token ?? '';
    const [progress, setProgress] = useState(mailing);
    const [running, setRunning] = useState(false);
    const [error, setError] = useState('');
    const stop = useRef(true);
    const busy = useRef(false);
    const alive = useRef(true);
    const preparation = useForm({ scheduled_at: '' });
    const base = `/promotions/${promotionId}/mailings/${mailing.id}`;
    useEffect(() => setProgress(mailing), [mailing]);
    useEffect(() => {
        alive.current = true;
        return () => { alive.current = false; stop.current = true; };
    }, []);
    useEffect(() => {
        const warn = (event: BeforeUnloadEvent) => { if (busy.current) event.preventDefault(); };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, []);

    const send = async () => {
        if (busy.current) return;
        busy.current = true;
        stop.current = false;
        setRunning(true);
        setError('');
        try {
            while (!stop.current) {
                const response = await fetch(`${base}/send-batch`, {
                    method: 'POST', credentials: 'same-origin',
                    headers: { Accept: 'application/json', 'X-CSRF-TOKEN': csrf },
                });
                const result = await response.json().catch(() => null) as (Mailing & { message?: string; errors?: Record<string, string[]> }) | null;
                if (!response.ok || !result) throw new Error(result?.errors?.mailing?.[0] || result?.message || 'Envoi interrompu. Rechargez la page pour consulter la progression avant de reprendre.');
                if (alive.current) setProgress(result);
                if (result.pending_count === 0 || result.status === 'cancelled') break;
                // Pace requests to stay below the server's per-minute limit.
                await new Promise((resolve) => window.setTimeout(resolve, 1100));
            }
        } catch (exception) {
            if (alive.current) setError(exception instanceof Error ? exception.message : 'Envoi interrompu.');
        } finally {
            busy.current = false;
            if (alive.current) setRunning(false);
        }
    };

    return <Card><CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle>Nom : {mailing.name}</CardTitle><span className="text-sm text-muted-foreground">{labels[progress.status]}</span></div></CardHeader><CardContent className="space-y-4">
        <p className="font-medium">objet : {mailing.subject}</p>
        {progress.status === 'draft' ? <>
            <div className="flex gap-2"><Button variant="outline" onClick={onEdit}><EditIcon />Modifier</Button><Button variant="destructive-outline" onClick={async () => { if (await confirmDelete({ name: mailing.subject, title: 'Supprimer ce brouillon ?', preference: 'deleteMailing' })) router.delete(base, { preserveScroll: true }); }}><DeleteIcon />Supprimer</Button></div>
            <form className="space-y-2 border-t pt-4" onSubmit={async (event) => {
                event.preventDefault();
                if (!(await confirmAction({ title: 'Figer le mailing ?', description: 'Le contenu et les destinataires actuels seront figés : le mailing ne sera plus modifiable. Aucun email ne sera envoyé avant votre lancement manuel.', confirmLabel: 'Figer' }))) return;
                preparation.transform((data) => ({ scheduled_at: data.scheduled_at ? new Date(data.scheduled_at).toISOString() : null }));
                preparation.post(`${base}/prepare`, { preserveScroll: true });
            }}>
                <Label htmlFor={`schedule-${mailing.id}`}>Disponible à partir du (facultatif)</Label>
                <Input id={`schedule-${mailing.id}`} type="datetime-local" value={preparation.data.scheduled_at} onChange={(event) => preparation.setData('scheduled_at', event.target.value)} />
                <p className="text-xs text-muted-foreground">Sans date : lancement possible immédiatement. Aucun démarrage automatique à la date indiquée.</p>
                {Object.values(preparation.errors).map((message, index) => <p key={index} className="text-sm text-destructive">{message}</p>)}
                <Button className="bg-green-600 text-white hover:bg-green-700" disabled={preparation.processing}>Enregistrer</Button>
            </form>
        </> : <>
            {progress.scheduled_at && <p className="text-sm">Disponible à partir du {new Date(progress.scheduled_at).toLocaleString('fr-FR')}</p>}
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4"><span>{progress.recipient_count} destinataires</span><span>{progress.sent_count} envoyés</span><span>{progress.skipped_count} ignorés</span><span>{progress.failed_count} non confirmés</span></div>
            <progress className="h-3 w-full" max={Math.max(1, progress.recipient_count)} value={progress.sent_count + progress.skipped_count + progress.failed_count} aria-label="Progression du mailing" />
            <p className="text-sm text-muted-foreground">{progress.pending_count} en attente. « Envoyé » signifie accepté par le transport, pas nécessairement livré en boîte de réception.</p>
            {progress.processing_count > 0 && <p className="text-sm text-amber-700">{progress.processing_count} en cours ou à vérifier après une interruption. Ils ne seront pas renvoyés automatiquement.</p>}
            {progress.failed_count > 0 && <p className="text-sm text-amber-700">Des envois n’ont pas été confirmés. Vérifiez les journaux du transport avant tout nouvel envoi.</p>}
            {['ready', 'sending'].includes(progress.status) && <div className="flex flex-wrap gap-2">
                {running ? <Button variant="outline" onClick={() => { stop.current = true; }}>Mettre en pause après le message courant</Button> : <Button onClick={send}>{progress.status === 'ready' ? 'Lancer l’envoi' : 'Reprendre / actualiser'}</Button>}
                <Button variant="ghost" disabled={running} onClick={async () => { if (await confirmAction({ title: 'Annuler les envois restants ?', description: 'Les messages encore en attente ne seront pas envoyés. Les messages déjà envoyés ne peuvent pas être rappelés.', confirmLabel: 'Annuler les envois' })) router.post(`${base}/cancel`, {}, { preserveScroll: true }); }}>Annuler les envois restants</Button>
            </div>}
        </>}
        {running && <p role="status" className="text-sm">Envoi en cours… Gardez cette page ouverte.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </CardContent></Card>;
}

export default withAppLayout<Props>(
    [{ title: 'Promotions', href: '/promotions' }, { title: 'Mailing', href: '/promotions' }], false,
    ({ promotion, mailings, mailTransport, featuredProducts }) => {
        const [editing, setEditing] = useState<Mailing | null | undefined>(undefined);
        return <>
            <Head title={`Mailing — ${promotion.title}`} />
            <PromotionPageHeader section="mailing" promotionId={promotion.id} title={promotion.title} status={promotion.status} actions={<ButtonsActions add={() => setEditing(null)} addLabel="Nouveau mailing" />} />
            <div className="promotion-workspace mx-auto w-full max-w-[1200px]"><div className="space-y-6">
                <div className="rounded-lg border bg-muted/30 p-4 text-sm">L’envoi se fait depuis cette page. Préparez l’audience, puis lancez l’envoi manuellement. Une fermeture arrête les requêtes suivantes ; la progression reste enregistrée. Les clients inactifs ou désinscrits sont ignorés au moment de l’envoi.</div>
                {['log', 'array'].includes(mailTransport) && <p className="rounded-lg border border-amber-500 p-4 text-sm">Mode de test ({mailTransport}) : aucun email ne sera livré. Configurez le transport email de l’hébergeur avant de lancer un mailing réel.</p>}
                {editing !== undefined && <MailingEditor key={editing?.id ?? 'new'} promotionId={promotion.id} offerUrl={promotion.public_url ?? ''} bannerUrl={promotion.banner_url ?? null} featuredProducts={featuredProducts} mailing={editing} onClose={() => setEditing(undefined)} />}
                {mailings.length === 0 && editing === undefined && <p className="py-8 text-center text-muted-foreground">Aucun mailing. Vous pouvez publier une promotion sans en créer.</p>}
                {mailings.map((mailing) => <MailingCard key={mailing.id} promotionId={promotion.id} mailing={mailing} onEdit={() => setEditing(mailing)} />)}
            </div></div>
        </>;
    },
);
