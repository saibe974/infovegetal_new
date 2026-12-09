import SearchSelect from '@/components/app/search-select';
import {
    type ActivePanelItem,
    type BillingDraft,
} from '@/components/sales/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { FormField } from '@/components/ui/form-field';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { BillingFileTemplate } from '@/types';
import {
    ArrowDownAZ,
    ArrowDownUp,
    ArrowUpZA,
    ChevronDown,
    Share2Icon,
    ZapIcon,
} from 'lucide-react';
import { DeleteIcon } from '@/lib/icons';
import { useMemo, useState } from 'react';
import { ButtonsActions } from '../buttons-actions';
import { formatSalesConditionsSummary } from './billing-utils';

type Option = {
    description?: string;
    value: string;
    label: string;
};

type BillingTreePanelProps = {
    className?: string;
    activeBillingRule: BillingDraft | null;
    activeBillingLabel: string;
    activePanelItem: ActivePanelItem;
    setActivePanelItem: (value: ActivePanelItem) => void;
    canManageProfiles: boolean;
    canManageSellers: boolean;
    sellerSearch: string;
    setSellerSearch: (value: string) => void;
    availableSellerOptions: Option[];
    userOptionById: Map<number, Option>;
    openSection: 'profiles' | 'sellers' | 'files' | null;
    onOpenSectionChange: (
        section: 'profiles' | 'sellers' | 'files' | null,
    ) => void;
    onAddProfile: () => void;
    onDeleteProfile: (profileId: string) => void;
    onAddSeller: (sellerId: number) => void;
    onDeleteSeller: (sellerId: number) => void;
    onAddFile: () => void;
    onChangeFile: (file: BillingFileTemplate) => void;
    onDeleteFile: (fileId: string) => void;
    onImpersonateSeller?: (sellerId: number) => void;
};

export default function BillingTreePanel({
    className,
    activeBillingRule,
    activeBillingLabel,
    activePanelItem,
    setActivePanelItem,
    canManageProfiles,
    canManageSellers,
    sellerSearch,
    setSellerSearch,
    availableSellerOptions,
    userOptionById,
    openSection,
    onOpenSectionChange,
    onAddProfile,
    onDeleteProfile,
    onAddSeller,
    onDeleteSeller,
    onAddFile,
    onChangeFile,
    onDeleteFile,
    onImpersonateSeller,
}: BillingTreePanelProps) {
    const { t } = useI18n();

    const [showSellerSearch, setShowSellerSearch] = useState(false);
    const [profileSort, setProfileSort] = useState<'none' | 'asc' | 'desc'>(
        'asc',
    );

    const profiles = activeBillingRule?.defaults.profiles;
    const sortedProfiles = useMemo(() => {
        const list = [...(profiles ?? [])];
        if (profileSort === 'none') {
            return list;
        }
        const direction = profileSort === 'asc' ? 1 : -1;
        return list.sort(
            (a, b) =>
                direction *
                String(a.name ?? '').localeCompare(
                    String(b.name ?? ''),
                    undefined,
                    { numeric: true, sensitivity: 'base' },
                ),
        );
    }, [profiles, profileSort]);

    const nextProfileSort = { none: 'asc', asc: 'desc', desc: 'none' } as const;
    const ProfileSortIcon =
        profileSort === 'asc'
            ? ArrowDownAZ
            : profileSort === 'desc'
              ? ArrowUpZA
              : ArrowDownUp;
    const profileSortTitle =
        profileSort === 'asc'
            ? t('Tri par nom : A → Z')
            : profileSort === 'desc'
              ? t('Tri par nom : Z → A')
              : t('Trier par nom');

    const toggleSection = (section: 'profiles' | 'sellers' | 'files') => {
        onOpenSectionChange(openSection === section ? null : section);
        setActivePanelItem(null);
    };

    return (
        <Card className={`space-y-4 p-6 ${className ?? ''}`}>
            {!activeBillingRule ? (
                <p className="text-sm text-muted-foreground">
                    {t('Select a billing user from the list.')}
                </p>
            ) : (
                <>
                    <CardHeader className="px-0 pb-2">
                        <CardTitle>{activeBillingLabel}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 px-0">
                        <Collapsible
                            open={openSection === 'profiles'}
                            onOpenChange={() => toggleSection('profiles')}
                            className="rounded-md border border-amber-200/80 bg-amber-50/60 dark:border-amber-400/25 dark:bg-amber-500/10"
                        >
                            <CollapsibleTrigger asChild>
                                <div
                                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 transition-colors hover:bg-amber-100/70 dark:hover:bg-amber-500/15 ${openSection === 'profiles' ? 'bg-amber-100/70 dark:bg-amber-500/15' : ''}`}
                                >
                                    <h3 className="text-lg font-semibold">
                                        {t('Profiles')}
                                    </h3>
                                    <div className="flex items-center gap-1">
                                        {openSection === 'profiles' ? (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className={cn(
                                                    'size-8',
                                                    profileSort !== 'none' &&
                                                        'bg-amber-200/60 dark:bg-amber-500/20',
                                                )}
                                                title={profileSortTitle}
                                                aria-label={profileSortTitle}
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    setProfileSort(
                                                        nextProfileSort[
                                                            profileSort
                                                        ],
                                                    );
                                                }}
                                            >
                                                <ProfileSortIcon className="h-4 w-4" />
                                            </Button>
                                        ) : null}
                                        {canManageProfiles &&
                                            openSection === 'profiles' ? (
                                            <ButtonsActions
                                                add={() => {
                                                    onAddProfile();
                                                }}
                                            />
                                        ) : null}
                                        <ChevronDown
                                            className={`size-4 transition-transform duration-200 ${openSection === 'profiles' ? 'rotate-180' : ''}`}
                                        />
                                    </div>
                                </div>
                            </CollapsibleTrigger>
                            <CollapsibleContent className="border-t border-amber-200/80 px-3 py-3 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-1 dark:border-amber-400/25">
                                <div className="min-h-[220px] space-y-2">
                                    {sortedProfiles.map((profile) => (
                                        <div
                                            key={profile.id}
                                            className="flex items-center justify-between gap-2"
                                        >
                                            <button
                                                type="button"
                                                className={`w-full rounded-md border bg-background/80 px-3 py-2 text-left ${activePanelItem?.type === 'profile' && String(activePanelItem.id) === profile.id ? 'border-amber-500 bg-amber-100 dark:border-amber-400/40 dark:bg-amber-500/15' : 'border-amber-200/80 dark:border-amber-400/25'}`}
                                                onClick={() =>
                                                    setActivePanelItem({
                                                        type: 'profile',
                                                        id: profile.id,
                                                    })
                                                }
                                            >
                                                <span className="block truncate font-medium">
                                                    {profile.name}
                                                </span>
                                                <span className="block truncate text-xs text-muted-foreground">
                                                    {formatSalesConditionsSummary(
                                                        profile.conditions,
                                                        t('Direct sale'),
                                                    )}
                                                </span>
                                            </button>
                                            {canManageProfiles ? (
                                                <Button
                                                    type="button"
                                                    variant="destructive-outline"
                                                    size="icon"
                                                    onClick={() =>
                                                        onDeleteProfile(
                                                            profile.id,
                                                        )
                                                    }
                                                >
                                                    <DeleteIcon className="h-4 w-4" />
                                                </Button>
                                            ) : null}
                                        </div>
                                    ))}
                                </div>
                            </CollapsibleContent>
                        </Collapsible>

                        <Collapsible
                            open={openSection === 'sellers'}
                            onOpenChange={() => toggleSection('sellers')}
                            className="rounded-md border border-blue-200/80 bg-blue-50/60 dark:border-blue-400/25 dark:bg-blue-500/10"
                        >
                            <CollapsibleTrigger asChild>
                                <div
                                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 transition-colors hover:bg-blue-100/70 dark:hover:bg-blue-500/15 ${openSection === 'sellers' ? 'bg-blue-100/70 dark:bg-blue-500/15' : ''}`}
                                >
                                    <h3 className="text-lg font-semibold">
                                        {t('Commerciaux')}
                                    </h3>
                                    <div className="flex items-center gap-1">
                                        {canManageSellers &&
                                            openSection === 'sellers' ? (
                                            <ButtonsActions
                                                add={() =>
                                                    setShowSellerSearch(
                                                        (prev) => !prev,
                                                    )
                                                }
                                            />
                                        ) : null}
                                        <ChevronDown
                                            className={`size-4 transition-transform duration-200 ${openSection === 'sellers' ? 'rotate-180' : ''}`}
                                        />
                                    </div>
                                </div>
                            </CollapsibleTrigger>
                            <CollapsibleContent className="border-t border-blue-200/80 px-3 py-3 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-1 dark:border-blue-400/25">
                                <div className="space-y-3">
                                    {canManageSellers && showSellerSearch ? (
                                        <FormField
                                            label={t('Ajouter un commercial')}
                                        >
                                            <SearchSelect
                                                value={sellerSearch}
                                                onChange={setSellerSearch}
                                                onSubmit={(value) => {
                                                    const id = Number(
                                                        value
                                                            .trim()
                                                            .split(/\s+/)
                                                            .pop() ?? '',
                                                    );
                                                    if (
                                                        !Number.isInteger(id) ||
                                                        id <= 0
                                                    ) {
                                                        return;
                                                    }

                                                    onAddSeller(id);
                                                    setSellerSearch('');
                                                    setShowSellerSearch(false);
                                                }}
                                                propositions={
                                                    availableSellerOptions
                                                }
                                                selection={[]}
                                                loading={false}
                                                minQueryLength={0}
                                            />
                                        </FormField>
                                    ) : null}

                                    <div className="min-h-[220px] space-y-2">
                                        {(activeBillingRule.sellers ?? []).map(
                                            (seller) => {
                                                const id = Number(
                                                    seller.seller_user_id,
                                                );
                                                const option =
                                                    userOptionById.get(id);
                                                if (!option) {
                                                    return null;
                                                }

                                                return (
                                                    <div
                                                        key={id}
                                                        className="flex items-center justify-between gap-2"
                                                    >
                                                        <button
                                                            type="button"
                                                            className={`w-full rounded-md border bg-background/80 px-3 py-2 text-left ${activePanelItem?.type === 'seller' && Number(activePanelItem.id) === id ? 'border-blue-500 bg-blue-100 dark:border-blue-400/40 dark:bg-blue-500/15' : 'border-blue-200/80 dark:border-blue-400/25'}`}
                                                            onClick={() =>
                                                                setActivePanelItem(
                                                                    {
                                                                        type: 'seller',
                                                                        id,
                                                                    },
                                                                )
                                                            }
                                                        >
                                                            <span
                                                                className="font-medium"
                                                                {...(option?.description
                                                                    ? {
                                                                        title: option.description,
                                                                    }
                                                                    : {})}
                                                            >
                                                                {option.label}
                                                            </span>
                                                        </button>
                                                        {onImpersonateSeller ? (
                                                            <ButtonsActions
                                                                impersonate={() =>
                                                                    onImpersonateSeller(
                                                                        id,
                                                                    )
                                                                }
                                                            />
                                                        ) : null}
                                                        {canManageSellers ? (
                                                            <ButtonsActions
                                                                delete={() =>
                                                                    onDeleteSeller(
                                                                        id,
                                                                    )
                                                                }
                                                            />
                                                        ) : null}
                                                    </div>
                                                );
                                            },
                                        )}
                                    </div>
                                </div>
                            </CollapsibleContent>
                        </Collapsible>

                        <Collapsible
                            open={openSection === 'files'}
                            onOpenChange={() => toggleSection('files')}
                            className="rounded-md border border-violet-200/80 bg-violet-50/60 dark:border-violet-400/25 dark:bg-violet-500/10"
                        >
                            <CollapsibleTrigger asChild>
                                <div
                                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 transition-colors hover:bg-violet-100/70 dark:hover:bg-violet-500/15 ${openSection === 'files' ? 'bg-violet-100/70 dark:bg-violet-500/15' : ''}`}
                                >
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-lg font-semibold">
                                            {t('Fichiers')}
                                        </h3>
                                        <Badge className="border-violet-300 bg-violet-500/10 text-violet-700 dark:border-violet-400/40 dark:text-violet-300">
                                            Premium
                                        </Badge>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        {canManageProfiles &&
                                            openSection === 'files' ? (
                                            <ButtonsActions add={onAddFile} />
                                        ) : null}
                                        <ChevronDown
                                            className={`size-4 transition-transform duration-200 ${openSection === 'files' ? 'rotate-180' : ''}`}
                                        />
                                    </div>
                                </div>
                            </CollapsibleTrigger>
                            <CollapsibleContent className="border-t border-violet-200/80 px-3 py-3 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-1 dark:border-violet-400/25">
                                <div className="min-h-[220px] space-y-2">
                                    {(
                                        activeBillingRule.defaults.files ?? []
                                    ).map((file) => (
                                        <div
                                            key={file.id}
                                            className="flex items-center justify-between gap-2"
                                        >
                                            <button
                                                type="button"
                                                className={`min-w-0 flex-1 rounded-md border bg-background/80 px-3 py-2 text-left ${activePanelItem?.type === 'file' && String(activePanelItem.id) === file.id ? 'border-violet-500 bg-violet-100 dark:border-violet-400/40 dark:bg-violet-500/15' : 'border-violet-200/80 dark:border-violet-400/25'}`}
                                                onClick={() =>
                                                    setActivePanelItem({
                                                        type: 'file',
                                                        id: file.id,
                                                    })
                                                }
                                            >
                                                <span className="block truncate font-medium">
                                                    {file.name}
                                                </span>
                                                <span className="block truncate text-xs text-muted-foreground">
                                                    {file.id === 'order-pdf'
                                                        ? t('Système')
                                                        : file.enabled
                                                            ? t('Actif')
                                                            : t('Inactif')}{' '}
                                                    ·{' '}
                                                    {file.extension.toUpperCase()}
                                                </span>
                                            </button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                disabled={
                                                    !canManageProfiles ||
                                                    file.id === 'order-pdf'
                                                }
                                                className={cn(
                                                    'shrink-0',
                                                    file.id === 'order-pdf' ||
                                                        file.enabled
                                                        ? 'bg-green-500/10 text-green-700 hover:bg-green-500/15 hover:text-green-800 dark:text-green-400'
                                                        : 'bg-muted text-muted-foreground',
                                                )}
                                                title={t(
                                                    file.id === 'order-pdf'
                                                        ? 'Le PDF est toujours généré automatiquement'
                                                        : file.enabled
                                                            ? 'Génération automatique activée'
                                                            : 'Génération automatique désactivée',
                                                )}
                                                aria-label={t(
                                                    file.enabled
                                                        ? 'Désactiver la génération automatique'
                                                        : 'Activer la génération automatique',
                                                )}
                                                aria-pressed={
                                                    file.id === 'order-pdf' ||
                                                    file.enabled
                                                }
                                                onClick={() =>
                                                    onChangeFile({
                                                        ...file,
                                                        enabled: !file.enabled,
                                                    })
                                                }
                                            >
                                                <ZapIcon className="h-4 w-4" />
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                disabled={
                                                    !canManageProfiles ||
                                                    file.id === 'order-pdf'
                                                }
                                                className={cn(
                                                    'shrink-0',
                                                    file.id === 'order-pdf' ||
                                                        file.shared
                                                        ? 'bg-blue-500/10 text-blue-700 hover:bg-blue-500/15 hover:text-blue-800 dark:text-blue-400'
                                                        : 'bg-muted text-muted-foreground',
                                                )}
                                                title={t(
                                                    file.id === 'order-pdf'
                                                        ? 'Le PDF est toujours partagé avec les destinataires'
                                                        : file.shared
                                                            ? 'Partage avec les destinataires activé'
                                                            : 'Partage avec les destinataires désactivé',
                                                )}
                                                aria-label={t(
                                                    file.shared
                                                        ? 'Désactiver le partage'
                                                        : 'Activer le partage',
                                                )}
                                                aria-pressed={
                                                    file.id === 'order-pdf' ||
                                                    file.shared
                                                }
                                                onClick={() =>
                                                    onChangeFile({
                                                        ...file,
                                                        shared: !file.shared,
                                                    })
                                                }
                                            >
                                                <Share2Icon className="h-4 w-4" />
                                            </Button>
                                            {canManageProfiles &&
                                                !file.system ? (
                                                <Button
                                                    type="button"
                                                    variant="destructive-outline"
                                                    size="icon"
                                                    onClick={() =>
                                                        onDeleteFile(file.id)
                                                    }
                                                >
                                                    <DeleteIcon className="h-4 w-4" />
                                                </Button>
                                            ) : null}
                                        </div>
                                    ))}
                                </div>
                            </CollapsibleContent>
                        </Collapsible>
                    </CardContent>
                </>
            )}
        </Card>
    );
}
