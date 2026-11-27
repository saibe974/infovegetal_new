import { cn } from '@/lib/utils';
import { Link } from '@inertiajs/react';
import { Eye, FileText, Gift, Mail, PackageSearch, Send, Users } from 'lucide-react';

export type PromotionSection = 'general' | 'products' | 'presentation' | 'coupons' | 'audience' | 'mailing' | 'publication';

type Props = {
    promotionId?: number | null;
    active: PromotionSection;
};

const sections: Array<{ id: PromotionSection; label: string; icon: typeof FileText }> = [
    { id: 'general', label: 'Général', icon: FileText },
    { id: 'presentation', label: 'Présentation', icon: Eye },
    { id: 'products', label: 'Produits', icon: PackageSearch },
    { id: 'coupons', label: 'Coupons', icon: Gift },
    { id: 'audience', label: 'Audience', icon: Users },
    { id: 'mailing', label: 'Mailing', icon: Mail },
    { id: 'publication', label: 'Publication', icon: Send },
];

const tabClass = 'flex shrink-0 items-center gap-2 border-b-2 px-3 py-1.5 text-sm whitespace-nowrap';

/** Section tabs of the promotion workspace, rendered inside PromotionPageHeader. */
export function PromotionWorkspaceNav({ promotionId, active }: Props) {
    return (
        <nav className="flex items-center gap-1 overflow-x-auto lg:justify-center" aria-label="Sections de la promotion">
            {sections.map(({ id, label, icon: Icon }) => {
                const isActive = id === active;
                // Sections need a saved promotion: during creation only "Général" is reachable.
                const href = promotionId ? `/promotions/${promotionId}/edit/${id}` : null;
                const content = <><Icon className="size-4" /><span>{label}</span></>;

                if (href && !isActive) {
                    return (
                        <Link key={id} href={href} className={cn(tabClass, 'border-transparent text-muted-foreground hover:border-muted-foreground/30 hover:text-foreground')}>
                            {content}
                        </Link>
                    );
                }

                return (
                    <span
                        key={id}
                        className={cn(tabClass, isActive ? 'border-primary font-medium text-foreground' : 'cursor-not-allowed border-transparent text-muted-foreground/50')}
                        aria-current={isActive ? 'page' : undefined}
                        title={!isActive ? 'Enregistrez d’abord la promotion' : undefined}
                    >
                        {content}
                    </span>
                );
            })}
        </nav>
    );
}
