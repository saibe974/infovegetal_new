import { PromotionWorkspaceNav, type PromotionSection } from '@/components/promotions/promotion-workspace-nav';
import { Badge } from '@/components/ui/badge';
import { StickyBar } from '@/components/ui/sticky-bar';
import { type PromotionStatus } from '@/types';
import { Link } from '@inertiajs/react';
import { ArrowLeftCircle } from 'lucide-react';
import { type ReactNode } from 'react';

const statusLabels: Record<PromotionStatus, string> = {
    draft: 'Brouillon', ready: 'Prête', scheduled: 'Programmée', active: 'Active', suspended: 'Suspendue', ended: 'Terminée', cancelled: 'Annulée',
};

const statusVariants: Partial<Record<PromotionStatus, 'default' | 'secondary' | 'destructive' | 'outline'>> = {
    active: 'default', cancelled: 'destructive', ended: 'outline', suspended: 'outline',
};

type Props = {
    title: ReactNode;
    status?: PromotionStatus | null;
    /** Section of the promotion workspace: shows the back arrow and the section tabs. */
    section?: PromotionSection;
    promotionId?: number | null;
    /** Page actions (save, add…), aligned to the right. */
    actions?: ReactNode;
};

export function PromotionPageHeader({ title, status, section, promotionId, actions }: Props) {
    return (
        <div className="mb-5">
            <StickyBar zIndex={20} className="promotion-page-header" stickyClassName="shadow-sm">
                <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2">
                    {section && (
                        <Link href="/promotions" className="shrink-0 rounded-full text-muted-foreground hover:text-foreground" title="Retour à la liste" aria-label="Retour à la liste">
                            <ArrowLeftCircle className="size-7" />
                        </Link>
                    )}
                    <div className="min-w-0 shrink">
                        <h1 className="truncate text-xl leading-tight font-bold">{title}</h1>
                        {status && <Badge variant={statusVariants[status] ?? 'secondary'} className="mt-1">{statusLabels[status]}</Badge>}
                    </div>
                    {section && (
                        <div className="order-last w-full min-w-0 lg:order-none lg:w-auto lg:flex-1">
                            <PromotionWorkspaceNav promotionId={promotionId} active={section} />
                        </div>
                    )}
                    {actions && <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2">{actions}</div>}
                </div>
            </StickyBar>
        </div>
    );
}
