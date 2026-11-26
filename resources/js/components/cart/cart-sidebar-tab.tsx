import { useSidebar } from '@/components/ui/sidebar';
import { useI18n } from '@/lib/i18n';
import { SharedData } from '@/types';
import { router, usePage } from '@inertiajs/react';
import { ShoppingCart } from 'lucide-react';
import { useContext, useEffect, useState } from 'react';
import {
    APP_HEADER_HEIGHT,
    HEADER_SLIDE_TRANSITION,
    useHeaderHiddenShift,
} from '@/hooks/use-scroll-header-visibility';
import { CartContext } from './cart.context';

const GAP = 8;

type TabPosition = { top: number; animate: boolean };

/**
 * Bord inférieur de la zone collante en haut de l'écran : le header (selon son
 * état cible, pas sa position en cours d'animation) et les sticky-bars visibles
 * dans la moitié haute. Une barre épinglée est lue via son `top` inline, qui est
 * lui aussi la valeur cible : la languette peut alors glisser avec la même
 * transition CSS. Une barre encore dans le flux suit le scroll, sans transition.
 */
function computePosition(headerShift: number): TabPosition {
    let bottom = document.querySelector('.top-sticky') ? APP_HEADER_HEIGHT - headerShift : 0;
    let animate = true;

    document.querySelectorAll<HTMLElement>('[data-sticky-bar]').forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.height === 0 || rect.top >= window.innerHeight / 2) {
            return;
        }
        const sticky = el.parentElement;
        if (sticky && sticky.style.position === 'fixed') {
            const pinnedTop = Number.parseFloat(sticky.style.top) || 0;
            bottom = Math.max(bottom, pinnedTop + el.offsetHeight);
        } else if (rect.bottom > bottom) {
            bottom = rect.bottom;
            animate = false;
        }
    });

    return { top: Math.max(0, Math.round(bottom)) + GAP, animate };
}

/**
 * Languette fine collée au bord droit (desktop), juste sous la sticky-bar :
 * rouvre le volet panier quand il est replié. Masquée si le volet est ouvert,
 * sur mobile, ou si le panier est vide.
 */
export function CartSidebarTab() {
    const { t } = useI18n();
    const { auth } = usePage<SharedData>().props;
    const { items } = useContext(CartContext);
    const { isMobile, isOpenId, openSidebar } = useSidebar();
    const visible = !isMobile && Boolean(auth.user) && items.length > 0 && !isOpenId('right');
    const headerShift = useHeaderHiddenShift();
    const [position, setPosition] = useState<TabPosition>({ top: APP_HEADER_HEIGHT + GAP, animate: true });

    useEffect(() => {
        if (!visible) {
            return;
        }

        let frame = 0;
        const update = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                const next = computePosition(headerShift);
                // Pas de re-render au scroll tant que la position ne change pas.
                setPosition((prev) =>
                    prev.top === next.top && prev.animate === next.animate ? prev : next,
                );
            });
        };

        update();
        window.addEventListener('scroll', update, { passive: true, capture: true });
        window.addEventListener('resize', update);
        const removeNavigate = router.on('navigate', update);

        // La sticky-bar peut changer de hauteur selon le contenu.
        const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
        if (observer) {
            observer.observe(document.body);
            document
                .querySelectorAll('[data-sticky-bar]')
                .forEach((el) => observer.observe(el));
        }

        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('scroll', update, { capture: true });
            window.removeEventListener('resize', update);
            removeNavigate();
            observer?.disconnect();
        };
    }, [visible, headerShift]);

    if (!visible) {
        return null;
    }

    return (
        <button
            type='button'
            onClick={() => openSidebar('right')}
            title={t('Show cart')}
            aria-label={t('Show cart')}
            style={{ top: position.top, transition: position.animate ? HEADER_SLIDE_TRANSITION : undefined }}
            className='fixed right-0 z-30 flex w-7 flex-col items-center gap-1.5 rounded-l-md border border-r-0 bg-primary py-2 text-primary-foreground shadow-md transition-[width] hover:w-8'
        >
            <ShoppingCart className='size-4' />
            <span className='text-xs font-medium tracking-wide [writing-mode:vertical-rl]'>
                {t('Cart')}
            </span>
            <span className='flex size-4 items-center justify-center rounded-full bg-red-600 text-[10px] leading-none text-white'>
                {items.length > 99 ? '99+' : items.length}
            </span>
        </button>
    );
}
