import { SectionNav } from '@/components/section-nav';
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
    { id: 'publication', label: 'Publication', icon: Send },
    { id: 'mailing', label: 'Mailing', icon: Mail },
];

/** Section tabs of the promotion workspace, rendered inside PromotionPageHeader. */
export function PromotionWorkspaceNav({ promotionId, active }: Props) {
    return (
        <SectionNav
            label="Sections de la promotion"
            active={active}
            items={sections.map((section) => ({
                ...section,
                // Sections need a saved promotion: during creation only "Général" is reachable.
                href: promotionId ? `/promotions/${promotionId}/edit/${section.id}` : null,
                unavailableTitle: 'Enregistrez d’abord la promotion',
            }))}
        />
    );
}
