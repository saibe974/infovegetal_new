import { ButtonsActions } from '@/components/buttons-actions';
import { PageHeader } from '@/components/page-header';
import { SectionNav, type SectionNavItem } from '@/components/section-nav';
import CountryFlag from '@/components/ui/country-flag';
import { useI18n } from '@/lib/i18n';
import dbProducts from '@/routes/db-products';
import { InfoIcon, RowsIcon, ShellIcon } from 'lucide-react';
import { ReactNode } from 'react';

export type DatabaseSection = 'info' | 'mapping' | 'billing';

type Props = {
    dbProductId?: number | null;
    country?: string | null;
    title: ReactNode;
    activeSection: DatabaseSection;
    onSectionChange?: (section: 'info' | 'mapping') => void;
    canAccessBilling?: boolean;
    onSave: () => void;
    saving?: boolean;
    /** Modifications en attente (voir SaveButton). */
    dirty?: boolean;
};

/** En-tête d'une base produits : PageHeader + onglets Info / Mapping / Facturation. */
export function DatabaseStickyBar({
    dbProductId,
    country,
    title,
    activeSection,
    onSectionChange,
    canAccessBilling = false,
    onSave,
    saving = false,
    dirty,
}: Props) {
    const { t } = useI18n();

    const section = (
        id: 'info' | 'mapping',
        label: string,
        icon: SectionNavItem<DatabaseSection>['icon'],
    ): SectionNavItem<DatabaseSection> => ({
        id,
        label,
        icon,
        onSelect: onSectionChange ? () => onSectionChange(id) : undefined,
        href:
            onSectionChange || !dbProductId
                ? null
                : id === 'info'
                  ? dbProducts.edit(dbProductId).url
                  : dbProducts.mapping(dbProductId).url,
    });

    const items: SectionNavItem<DatabaseSection>[] = [
        section('info', t('Info'), InfoIcon),
        section('mapping', t('Mapping'), RowsIcon),
        ...(dbProductId && canAccessBilling
            ? [
                  {
                      id: 'billing' as const,
                      label: t('Billing'),
                      icon: ShellIcon,
                      href: dbProducts.billing(dbProductId).url,
                  },
              ]
            : []),
    ];

    return (
        <PageHeader
            back={dbProducts.index().url}
            leading={
                <CountryFlag
                    countryCode={country ?? ''}
                    title={country ?? ''}
                    className="w-4 shrink-0"
                />
            }
            title={<span className="capitalize">{title}</span>}
            nav={
                <SectionNav
                    label={t('Database')}
                    active={activeSection}
                    items={items}
                />
            }
        >
            <ButtonsActions save={onSave} saving={saving} dirty={dirty} />
        </PageHeader>
    );
}
