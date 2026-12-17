/** Morceaux d'affichage d'un transporteur, communs à la page Transporteurs et à son widget. */
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { CountryFlag } from '@/components/ui/country-flag';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { type Carrier } from '@/types';

const WEEKDAY_LABELS: Record<string, string> = {
    '1': 'Monday',
    '2': 'Tuesday',
    '3': 'Wednesday',
    '4': 'Thursday',
    '5': 'Friday',
    '6': 'Saturday',
    '7': 'Sunday',
};

export const formatDays = (days: string[] | null | undefined, translate: (key: string) => string) => {
    if (!days || days.length === 0) {
        return '-';
    }

    const labels = days
        .map((day) => WEEKDAY_LABELS[day])
        .filter(Boolean)
        .map(translate);

    return labels.length > 0 ? labels.join(', ') : '-';
};

/** Bases livrables, avec drapeau et supplément par rouleau. */
export function CarrierBases({ carrier, className }: { carrier: Carrier; className?: string }) {
    const { t } = useI18n();

    return (
        <div className={cn('flex flex-wrap gap-1', className)}>
            {carrier.db_products?.map((db) => (
                <span key={db.id} className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs">
                    <CountryFlag countryCode={db.country} title={db.name} className="h-2.5 w-auto rounded-[2px]" />
                    {db.name}
                    {db.supplement_per_roll > 0
                        ? ' + ' + db.supplement_per_roll.toLocaleString('fr-FR') + ' ' + t('€/roll')
                        : ''}
                </span>
            ))}
        </div>
    );
}

const getCsrfToken = (): string =>
    (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null)?.content ?? '';

/** Taxgo éditable sur place : enregistré à la sortie du champ (Entrée), Échap annule. */
export function TaxgoInput({ carrier, className }: { carrier: Carrier; className?: string }) {
    const { t } = useI18n();
    const initialValue = carrier.taxgo === null || carrier.taxgo === undefined ? '' : String(carrier.taxgo);
    const [value, setValue] = useState(initialValue);
    const [savedValue, setSavedValue] = useState(initialValue);
    const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

    const save = async () => {
        if (status === 'saving' || value === savedValue) {
            return;
        }

        setStatus('saving');
        try {
            const response = await fetch(`/carriers/${carrier.id}/taxgo`, {
                method: 'PATCH',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': getCsrfToken(),
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({
                    taxgo: value === '' ? null : Number(value),
                }),
            });

            if (!response.ok) {
                throw new Error('Taxgo update failed');
            }

            const result = (await response.json()) as { taxgo: number | null };
            const normalizedValue = result.taxgo === null ? '' : String(result.taxgo);
            setValue(normalizedValue);
            setSavedValue(normalizedValue);
            setStatus('saved');
            setTimeout(() => setStatus('idle'), 1200);
        } catch {
            setStatus('error');
        }
    };

    return (
        <Input
            type="number"
            min="0"
            step="0.01"
            value={value}
            onChange={(event) => {
                setValue(event.target.value);
                setStatus('idle');
            }}
            onBlur={() => void save()}
            onKeyDown={(event) => {
                if (event.key === 'Enter') {
                    event.currentTarget.blur();
                }
                if (event.key === 'Escape') {
                    setValue(savedValue);
                    setStatus('idle');
                    event.currentTarget.blur();
                }
            }}
            disabled={status === 'saving'}
            aria-label={`Taxgo ${carrier.name}`}
            aria-invalid={status === 'error'}
            title={status === 'error' ? t('Error while updating') : undefined}
            className={cn('h-8 w-24 text-right', status === 'saved' && 'border-green-600', className)}
        />
    );
}
