import { router } from '@inertiajs/react';
import { useEffect, useState } from 'react';

const pad = (value: number) => String(value).padStart(2, '0');

/** Seconds left until `target`, ticking every second; reloads the page shortly after it reaches zero. */
export function useCountdown(target: string | null, { reloadAtZero = true } = {}) {
    const end = target ? new Date(target).getTime() : 0;
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!target) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [target]);
    const remaining = target ? Math.max(0, Math.floor((end - now) / 1000)) : 0;
    useEffect(() => {
        // Small margin for clock differences between the browser and the server.
        if (!target || !reloadAtZero || remaining > 0) return;
        const reload = window.setTimeout(() => router.reload(), 2000);
        return () => window.clearTimeout(reload);
    }, [target, reloadAtZero, remaining]);

    return remaining;
}

/** Days (only when > 0), hours, minutes, seconds of a remaining duration. */
export function countdownParts(remaining: number): Array<{ value: string; unit: string }> {
    const days = Math.floor(remaining / 86400);
    const parts = [
        { value: String(days), unit: days > 1 ? 'jours' : 'jour' },
        { value: pad(Math.floor((remaining % 86400) / 3600)), unit: 'h' },
        { value: pad(Math.floor((remaining % 3600) / 60)), unit: 'min' },
        { value: pad(remaining % 60), unit: 's' },
    ];

    return days > 0 ? parts : parts.slice(1);
}

/** Countdown blocks; `compact` for tight spaces such as the catalogue banner. */
export function Countdown({ target, compact = false, className = '' }: { target: string; compact?: boolean; className?: string }) {
    const remaining = useCountdown(target);

    return <div role="timer" aria-live="off" className={`flex gap-1.5 font-mono tabular-nums ${className}`}>
        {countdownParts(remaining).map(({ value, unit }) => <span key={unit} className={compact ? 'rounded bg-black/60 px-1.5 py-0.5 text-sm text-white' : 'rounded-md bg-amber-900 px-3 py-2 text-lg text-white'}>
            {value}<span className={`ml-0.5 font-sans ${compact ? 'text-[10px]' : 'text-xs'}`}>{unit}</span>
        </span>)}
    </div>;
}
