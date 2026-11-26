import { useSyncExternalStore } from 'react';

const TOP_REVEAL_OFFSET = 16;
const HIDE_DISTANCE = 12;
const SHOW_DISTANCE = 8;

/** Hauteur du header principal (classe `h-16` du conteneur `.top-sticky`). */
export const APP_HEADER_HEIGHT = 64;

/**
 * Transition à appliquer au `top` des éléments collants sous le header :
 * même durée et même courbe que le glissement du header, pour qu'ils bougent ensemble.
 */
export const HEADER_SLIDE_TRANSITION = 'top 200ms ease-out';

// Store partagé : un seul écouteur de scroll pour tous les composants, qui voient
// donc tous le même état au même rendu (header, sticky-bars, volet panier…).
let isVisible = true;
let lastScrollY = 0;
let direction: -1 | 0 | 1 = 0;
let distance = 0;
let frame: number | null = null;
const listeners = new Set<() => void>();

function setVisible(next: boolean) {
    if (next === isVisible) return;
    isVisible = next;
    listeners.forEach((listener) => listener());
}

function update() {
    frame = null;

    const scrollY = Math.max(window.scrollY, 0);
    const delta = scrollY - lastScrollY;
    lastScrollY = scrollY;

    if (scrollY <= TOP_REVEAL_OFFSET) {
        direction = 0;
        distance = 0;
        setVisible(true);
        return;
    }

    if (delta === 0) return;

    const nextDirection = delta > 0 ? 1 : -1;
    if (direction !== nextDirection) {
        direction = nextDirection;
        distance = 0;
    }

    distance += Math.abs(delta);

    if (
        (nextDirection === 1 && distance >= HIDE_DISTANCE) ||
        (nextDirection === -1 && distance >= SHOW_DISTANCE)
    ) {
        setVisible(nextDirection === -1);
        distance = 0;
    }
}

function handleScroll() {
    if (frame === null) {
        frame = window.requestAnimationFrame(update);
    }
}

function subscribe(listener: () => void) {
    if (listeners.size === 0) {
        lastScrollY = Math.max(window.scrollY, 0);
        window.addEventListener('scroll', handleScroll, { passive: true });
    }
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
            window.removeEventListener('scroll', handleScroll);
            if (frame !== null) {
                window.cancelAnimationFrame(frame);
                frame = null;
            }
        }
    };
}

export function useScrollHeaderVisibility() {
    return useSyncExternalStore(
        subscribe,
        () => isVisible,
        () => true,
    );
}

/**
 * De combien le header est remonté (0 s'il est visible, sa hauteur s'il est masqué).
 * Les éléments collants le retranchent de leur `top` et laissent la transition CSS
 * (HEADER_SLIDE_TRANSITION) animer le déplacement, sans re-render à chaque image.
 */
export function useHeaderHiddenShift() {
    return useScrollHeaderVisibility() ? 0 : APP_HEADER_HEIGHT;
}
