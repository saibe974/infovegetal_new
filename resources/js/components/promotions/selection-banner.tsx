import { Countdown } from '@/components/promotions/countdown';
import { Button } from '@/components/ui/button';
import { Link } from '@inertiajs/react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ExternalLink, LayoutGrid, Leaf, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

export type SelectionFeatured = { id: number; title: string; description: string | null; image: string | null; url: string | null };
export type CatalogSelection = {
    slug: string;
    title: string;
    url: string;
    banner: string | null;
    starts_at: string | null;
    ends_at: string | null;
    featured: SelectionFeatured[];
};

const AUTOPLAY_MS = 4500;
const COLLAPSED_KEY = 'catalog-selections-collapsed';
const DISMISSED_KEY = 'catalog-selections-dismissed';
const formatDate = (value: string) => new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const readDismissed = (): string[] => {
    try {
        return JSON.parse(window.sessionStorage.getItem(DISMISSED_KEY) ?? '[]');
    } catch {
        return [];
    }
};

/**
 * Promotes the offers' selections above the catalogue (the one already filtering it is not passed in):
 * banner, countdown or end date, auto-scrolling featured products, and a button applying the selection filter.
 * Several selections are shown one at a time; collapse and dismissals are remembered for the session.
 */
export function SelectionBanner({ selections, onShow }: { selections: CatalogSelection[]; onShow: (slug: string) => void }) {
    const [dismissed, setDismissed] = useState<string[]>(() => (typeof window === 'undefined' ? [] : readDismissed()));
    const [collapsed, setCollapsed] = useState(() => typeof window !== 'undefined' && window.sessionStorage.getItem(COLLAPSED_KEY) === '1');
    const [index, setIndex] = useState(0);
    const visible = selections.filter((selection) => !dismissed.includes(selection.slug));
    if (visible.length === 0) return null;
    const current = visible[Math.min(index, visible.length - 1)];

    const toggle = () => setCollapsed((value) => {
        window.sessionStorage.setItem(COLLAPSED_KEY, value ? '0' : '1');
        return !value;
    });
    const dismiss = () => {
        const next = [...dismissed, current.slug];
        window.sessionStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
        setDismissed(next);
        setIndex(0);
    };
    const go = (delta: number) => setIndex((value) => (value + delta + visible.length) % visible.length);
    const timing = current.starts_at
        ? <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-100"><span>Ouvre dans</span><Countdown key={current.slug} target={current.starts_at} compact /></div>
        : current.ends_at ? <p className="text-xs text-emerald-100">Jusqu’au {formatDate(current.ends_at)}</p> : null;
    const iconButton = 'size-7 text-white hover:bg-white/15 hover:text-white';

    return <section aria-label="Sélections à découvrir" aria-roledescription="carrousel" className="mb-3 overflow-hidden rounded-xl border bg-card shadow-xs">
        <div className={collapsed ? 'flex' : 'flex flex-col md:flex-row'}>
            <div className={`relative flex shrink-0 flex-col justify-center gap-2 overflow-hidden bg-emerald-950 px-4 text-white ${collapsed ? 'w-full flex-row flex-wrap items-center justify-start py-2' : 'py-4 md:w-2/5 md:min-h-36'}`}>
                {current.banner
                    ? <><img key={current.banner} src={current.banner} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" /><div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-emerald-950/90 via-emerald-950/70 to-emerald-950/30" aria-hidden="true" /></>
                    : <Leaf className="pointer-events-none absolute -right-4 -top-4 size-28 rotate-12 text-emerald-800/50" aria-hidden="true" />}
                <div className="relative min-w-0 flex-1" aria-live="polite">
                    {!collapsed && <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200">Sélection{visible.length > 1 ? ` ${Math.min(index, visible.length - 1) + 1}/${visible.length}` : ''}</p>}
                    <h2 className={`truncate font-semibold ${collapsed ? 'text-sm' : 'text-lg'}`}>{current.title}</h2>
                </div>
                <div className="relative">{timing}</div>
                <div className={`relative flex flex-wrap items-center gap-1 ${collapsed ? 'ml-auto' : ''}`}>
                    <Button type="button" size="sm" className="h-7 bg-white text-emerald-950 hover:bg-emerald-50" onClick={() => onShow(current.slug)}><LayoutGrid className="size-3.5" />Voir la sélection</Button>
                    <Button asChild size="sm" variant="ghost" className="h-7 text-white hover:bg-white/15 hover:text-white"><Link href={current.url}>L’offre<ExternalLink className="size-3.5" /></Link></Button>
                    {visible.length > 1 && <>
                        <Button type="button" size="icon" variant="ghost" className={iconButton} onClick={() => go(-1)} aria-label="Sélection précédente"><ChevronLeft /></Button>
                        <Button type="button" size="icon" variant="ghost" className={iconButton} onClick={() => go(1)} aria-label="Sélection suivante"><ChevronRight /></Button>
                    </>}
                    {current.featured.length > 0 && <Button type="button" size="icon" variant="ghost" className={iconButton} onClick={toggle} aria-expanded={!collapsed} aria-label={collapsed ? 'Afficher les produits mis en avant' : 'Réduire le bandeau'}>{collapsed ? <ChevronDown /> : <ChevronUp />}</Button>}
                    <Button type="button" size="icon" variant="ghost" className={iconButton} onClick={dismiss} aria-label="Masquer cette sélection pour la session"><X /></Button>
                </div>
            </div>
            {!collapsed && current.featured.length > 0 && <FeaturedCarousel key={current.slug} products={current.featured} />}
        </div>
    </section>;
}

/** Horizontal snap strip, auto-advancing (paused on hover, focus, or reduced motion), looping back to the start. */
function FeaturedCarousel({ products }: { products: SelectionFeatured[] }) {
    const trackRef = useRef<HTMLUListElement>(null);
    const [paused, setPaused] = useState(false);
    const [overflowing, setOverflowing] = useState(false);

    const step = useCallback((direction: 1 | -1) => {
        const track = trackRef.current;
        if (!track) return;
        const item = track.firstElementChild as HTMLElement | null;
        const distance = (item?.offsetWidth ?? track.clientWidth) + 12;
        const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
        const atStart = track.scrollLeft <= 4;
        if (direction === 1 && atEnd) track.scrollTo({ left: 0, behavior: 'smooth' });
        else if (direction === -1 && atStart) track.scrollTo({ left: track.scrollWidth, behavior: 'smooth' });
        else track.scrollBy({ left: direction * distance, behavior: 'smooth' });
    }, []);

    useEffect(() => {
        const track = trackRef.current;
        if (!track) return;
        const measure = () => setOverflowing(track.scrollWidth > track.clientWidth + 4);
        measure();
        const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
        observer?.observe(track);
        return () => observer?.disconnect();
    }, [products]);

    useEffect(() => {
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (paused || reduced || !overflowing) return;
        const timer = window.setInterval(() => step(1), AUTOPLAY_MS);
        return () => window.clearInterval(timer);
    }, [paused, overflowing, step]);

    return <div className="relative min-w-0 flex-1 p-3" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)} onBlurCapture={() => setPaused(false)}>
        <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">À découvrir · {products.length} produit{products.length > 1 ? 's' : ''} mis en avant</p>
            {overflowing && <div className="flex gap-1">
                <Button type="button" size="icon" variant="outline" className="size-6" onClick={() => step(-1)} aria-label="Produits précédents"><ChevronLeft className="size-3.5" /></Button>
                <Button type="button" size="icon" variant="outline" className="size-6" onClick={() => step(1)} aria-label="Produits suivants"><ChevronRight className="size-3.5" /></Button>
            </div>}
        </div>
        <ul ref={trackRef} className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {products.map((product) => {
                const content = <>
                    <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                        {product.image ? <img src={product.image} alt="" loading="lazy" className="h-full w-full object-contain" /> : <Leaf className="size-6 text-muted-foreground/50" />}
                    </div>
                    <div className="min-w-0">
                        <p className="line-clamp-1 text-sm font-semibold">{product.title}</p>
                        {product.description && <p className="line-clamp-2 text-xs text-muted-foreground">{product.description}</p>}
                    </div>
                </>;
                const className = 'flex h-full items-center gap-3 rounded-lg border p-2 transition-colors';

                return <li key={product.id} className="w-64 shrink-0 snap-start">
                    {product.url
                        ? <Link href={product.url} className={`${className} hover:border-emerald-600 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30`}>{content}</Link>
                        : <div className={className}>{content}</div>}
                </li>;
            })}
        </ul>
    </div>;
}
