import { PageHeader } from '@/components/page-header';
import { PromotionWorkspaceNav, type PromotionSection } from '@/components/promotions/promotion-workspace-nav';
import { Badge } from '@/components/ui/badge';
import { type PromotionStatus } from '@/types';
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

/** En-tête de l'espace d'une promotion : PageHeader + onglets de sections. */
export function PromotionPageHeader({ title, status, section, promotionId, actions }: Props) {
    return (
        <PageHeader
            zIndex={20}
            className="promotion-page-header mb-5"
            stickyClassName="shadow-sm"
            title={title}
            back={section ? '/promotions' : false}
            badge={status ? <Badge variant={statusVariants[status] ?? 'secondary'}>{statusLabels[status]}</Badge> : undefined}
            nav={section ? <PromotionWorkspaceNav promotionId={promotionId} active={section} /> : undefined}
        >
            {actions}
        </PageHeader>
    );
}
