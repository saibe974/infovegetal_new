import { Button } from '@/components/ui/button';
import { withAppLayout } from '@/layouts/app-layout';
import { Head, Link } from '@inertiajs/react';
import { ArrowRight, CalendarClock, LayoutGrid, Leaf } from 'lucide-react';

type Offer = { title: string; summary: string; url: string; catalog_url: string | null; banner: string | null; ends_at: string | null };
type UpcomingOffer = { id: number; url: string; catalog_url: string | null; title: string; summary: string; banner: string | null; starts_at: string | null; ends_at: string | null };
type Props = {
    offers: { data: Offer[]; prev_page_url: string | null; next_page_url: string | null };
    upcoming: UpcomingOffer[];
};

const formatDate = (value: string) => new Date(value).toLocaleDateString('fr-FR');

export default withAppLayout<Props>([{ title: 'Offres et sélections', href: '/offres' }], false,
    ({ offers, upcoming }) => <>
        <Head title="Offres et sélections" />
        <div className="mx-auto max-w-6xl space-y-8 py-6"><div><p className="mb-3 text-sm font-medium text-emerald-700">À découvrir</p><h1 className="text-3xl font-semibold sm:text-4xl">Offres et sélections</h1><p className="mt-3 text-muted-foreground">Découvrez les sélections actuellement ouvertes à votre compte ou au public.</p></div>
            {offers.data.length === 0 ? <p className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">Aucune offre disponible pour le moment.</p> : <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{offers.data.map((offer) => <article key={offer.url} className="flex flex-col items-start gap-4 overflow-hidden rounded-xl border bg-card p-6">{offer.banner ? <img src={offer.banner} alt="" loading="lazy" className="-mx-6 -mt-6 aspect-[3/1] w-[calc(100%+3rem)] max-w-none object-cover" /> : <Leaf className="size-8 text-emerald-700" />}<h2 className="text-xl font-semibold">{offer.title}</h2>{offer.summary && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{offer.summary}</p>}{offer.ends_at && <p className="text-xs text-muted-foreground">Jusqu’au {formatDate(offer.ends_at)}</p>}<div className="mt-auto flex flex-wrap gap-2"><Button asChild variant="outline"><Link href={offer.url}>Découvrir<ArrowRight className="size-4" /></Link></Button>{offer.catalog_url && <Button asChild variant="ghost"><Link href={offer.catalog_url}><LayoutGrid className="size-4" />Voir dans le catalogue</Link></Button>}</div></article>)}</div>}
            <div className="flex justify-between gap-3">{offers.prev_page_url ? <Button asChild variant="outline"><Link href={offers.prev_page_url}>Précédent</Link></Button> : <span />}{offers.next_page_url && <Button asChild variant="outline"><Link href={offers.next_page_url}>Suivant</Link></Button>}</div>
            {upcoming.length > 0 && <section className="space-y-5">
                <div><h2 className="text-2xl font-semibold">Prochainement</h2><p className="mt-2 text-muted-foreground">Ces offres ouvriront bientôt.</p></div>
                <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{upcoming.map((offer) => <article key={offer.id} className="flex flex-col items-start gap-4 overflow-hidden rounded-xl border border-dashed bg-muted/30 p-6">{offer.banner ? <img src={offer.banner} alt="" loading="lazy" className="-mx-6 -mt-6 aspect-[3/1] w-[calc(100%+3rem)] max-w-none object-cover opacity-80" /> : <CalendarClock className="size-8 text-muted-foreground" />}<h3 className="text-xl font-semibold">{offer.title}</h3>{offer.summary && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{offer.summary}</p>}<p className="mt-auto text-sm font-medium text-emerald-700">{offer.starts_at ? `À partir du ${formatDate(offer.starts_at)}` : 'Bientôt disponible'}{offer.ends_at && <span className="font-normal text-muted-foreground"> · jusqu’au {formatDate(offer.ends_at)}</span>}</p><div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href={offer.url}>Aperçu<ArrowRight className="size-4" /></Link></Button>{offer.catalog_url && <Button asChild variant="ghost"><Link href={offer.catalog_url}><LayoutGrid className="size-4" />Voir dans le catalogue</Link></Button>}</div></article>)}</div>
            </section>}
        </div>
    </>, { showRightSidebar: false },
);
