import BillingFileEditor from '@/components/sales/BillingFileEditor';
import EditableProfileTitle from '@/components/sales/EditableProfileTitle';
import SalesConditionsForm from '@/components/sales/sales-conditions-form';
import SellerProfileConditionsEditor from '@/components/sales/SellerProfileConditionsEditor';
import {
    type ActivePanelItem,
    type BillingDraft,
    type SellerDraft,
} from '@/components/sales/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useI18n } from '@/lib/i18n';
import {
    type BillingDefaults,
    type BillingFileTemplate,
    type SalesConditionProfile,
    type SalesConditions,
} from '@/types';
import { ChevronUp, UserIcon } from 'lucide-react';
import { DeleteIcon } from '@/lib/icons';
import { useEffect, useMemo } from 'react';
import { ButtonsActions } from '../buttons-actions';
import { formatSalesConditionsSummary } from './billing-utils';

type Option = { value: string; label: string };

type BillingConditionsEditorProps = {
    className?: string;
    activeBillingRule: BillingDraft | null;
    activeBillingLabel: string;
    activePanelItem: ActivePanelItem;
    currentProfile: SalesConditionProfile | null;
    currentSeller: SellerDraft | null;
    currentFile: BillingFileTemplate | null;
    isFileEditorExpanded: boolean;
    currentSellerDefaults: BillingDefaults | null;
    currentSellerProfile: SalesConditionProfile | null;
    currentSellerInheritedProfile: SalesConditionProfile | null;
    canManageProfiles: boolean;
    canManageSellerProfiles: boolean;
    canDelegateManage: boolean;
    carriers: Array<{
        id: number;
        name: string;
        country?: string | null;
        zones?: Array<{ id: number; carrier_id: number; name: string }>;
    }>;
    userOptionById: Map<number, Option>;
    setActiveSellerProfileId: (value: string | null) => void;
    onRenameBillingProfile: (value: string) => void;
    onChangeBillingProfileConditions: (value: SalesConditions) => void;
    onToggleSellerCanManage: (checked: boolean) => void;
    onChangeSellerUseBillingProfile: (useBillingProfile: boolean) => void;
    onChangeSellerBillingProfile: (billingProfileId: string | null) => void;
    onChangeSellerCustomConditions: (value: SalesConditions) => void;
    onChangeBillingFile: (value: BillingFileTemplate) => void;
    onFileEditorExpandedChange: (expanded: boolean) => void;
    onAddSellerProfile: () => void;
    onDeleteSellerProfile: (profileId: string) => void;
    onRenameSellerProfile: (value: string) => void;
    onChangeSellerProfileConditions: (value: SalesConditions) => void;
};

export default function BillingConditionsEditor({
    className,
    activeBillingRule,
    activeBillingLabel,
    activePanelItem,
    currentProfile,
    currentSeller,
    currentFile,
    isFileEditorExpanded,
    currentSellerDefaults,
    currentSellerProfile,
    currentSellerInheritedProfile,
    canManageProfiles,
    canManageSellerProfiles,
    canDelegateManage,
    carriers,
    userOptionById,
    setActiveSellerProfileId,
    onRenameBillingProfile,
    onChangeBillingProfileConditions,
    onToggleSellerCanManage,
    onChangeSellerUseBillingProfile,
    onChangeSellerBillingProfile,
    onChangeSellerCustomConditions,
    onChangeBillingFile,
    onFileEditorExpandedChange,
    onAddSellerProfile,
    onDeleteSellerProfile,
    onRenameSellerProfile,
    onChangeSellerProfileConditions,
}: BillingConditionsEditorProps) {
    const { t } = useI18n();

    const profiles = useMemo(() => activeBillingRule?.defaults.profiles ?? [], [activeBillingRule]);

    useEffect(() => {
        if (!currentSeller || profiles.length === 0) {
            return;
        }

        if (
            currentSeller.use_billing_profile &&
            !currentSeller.billing_profile_id &&
            !currentSellerInheritedProfile?.id
        ) {
            onChangeSellerBillingProfile(profiles[0].id);
        }
    }, [
        currentSeller,
        profiles,
        currentSellerInheritedProfile?.id,
        onChangeSellerBillingProfile,
    ]);

    return (
        <Card
            className={`space-y-4 p-6 ${activePanelItem?.type === 'seller' ? 'border-blue-200/80 bg-blue-50/60 dark:border-blue-400/25 dark:bg-blue-500/10' : ''} ${activePanelItem?.type === 'profile' ? 'border-amber-200/80 bg-amber-50/60 dark:border-amber-400/25 dark:bg-amber-500/10' : ''} ${activePanelItem?.type === 'file' ? 'border-violet-200/80 bg-violet-50/60 dark:border-violet-400/25 dark:bg-violet-500/10' : ''} ${className ?? ''}`}
        >
            {!activeBillingRule ? (
                <p className="text-sm text-muted-foreground">
                    {t(
                        'Select a billing user to edit profiles and seller conditions.',
                    )}
                </p>
            ) : activePanelItem?.type === 'file' && currentFile ? (
                <BillingFileEditor
                    file={currentFile}
                    canManage={canManageProfiles}
                    expanded={isFileEditorExpanded}
                    onChange={onChangeBillingFile}
                    onExpandedChange={onFileEditorExpandedChange}
                />
            ) : activePanelItem?.type === 'profile' && currentProfile ? (
                <CardContent className="space-y-4 px-0">
                    <SalesConditionsForm
                        value={currentProfile.conditions ?? {}}
                        onChange={(next) => {
                            if (!canManageProfiles) {
                                return;
                            }

                            onChangeBillingProfileConditions(next);
                        }}
                        carriers={carriers ?? []}
                        mode="defaults"
                        profileName={currentProfile.name}
                        canRenameProfile={canManageProfiles}
                        onRenameProfile={onRenameBillingProfile}
                    />
                </CardContent>
            ) : activePanelItem?.type === 'seller' && currentSeller ? (
                <>
                    <CardHeader className="flex flex-row items-start justify-between gap-3 rounded-md border border-blue-200/80 bg-blue-100/70 px-4 py-3 dark:border-blue-400/30 dark:bg-blue-500/15">
                        <CardTitle className="flex items-center gap-2">
                            <UserIcon className="h-4 w-4 text-muted-foreground" />
                            <span>
                                {userOptionById.get(
                                    Number(currentSeller.seller_user_id),
                                )?.label ?? `#${currentSeller.seller_user_id}`}
                            </span>
                        </CardTitle>
                        {canDelegateManage ? (
                            <div className="space-y-2">
                                <label className="flex items-center gap-2 text-sm">
                                    <Input
                                        type="checkbox"
                                        className="h-4 w-4"
                                        checked={Boolean(
                                            currentSeller.can_manage,
                                        )}
                                        onChange={(e) =>
                                            onToggleSellerCanManage(
                                                e.target.checked,
                                            )
                                        }
                                    />
                                    <span>{t('Peut gerer cette DB')}</span>
                                </label>
                            </div>
                        ) : null}
                    </CardHeader>

                    <CardContent className="space-y-6 px-0">
                        <div className="space-y-2">
                            <h3 className="text-sm font-semibold">
                                {activeBillingLabel} {t('vend à')}{' '}
                                {userOptionById.get(
                                    Number(currentSeller.seller_user_id),
                                )?.label ??
                                    `#${currentSeller.seller_user_id}`}{' '}
                                {t('sous le profil')}
                            </h3>

                            <Select
                                value={
                                    !currentSeller.use_billing_profile
                                        ? '__custom__'
                                        : (currentSeller.billing_profile_id ??
                                          currentSellerInheritedProfile?.id ??
                                          profiles[0]?.id ??
                                          '__custom__')
                                }
                                onValueChange={(v) => {
                                    if (v === '__custom__') {
                                        onChangeSellerUseBillingProfile(false);
                                    } else {
                                        onChangeSellerUseBillingProfile(true);
                                        onChangeSellerBillingProfile(v);
                                    }
                                }}
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="__custom__">
                                        {t('Custom setup')}
                                    </SelectItem>
                                    {profiles.map((profile) => (
                                        <SelectItem
                                            key={profile.id}
                                            value={profile.id}
                                        >
                                            <span className="block">
                                                {profile.name}
                                            </span>
                                            <span className="block text-xs text-muted-foreground">
                                                {formatSalesConditionsSummary(
                                                    profile.conditions,
                                                    t('Direct sale'),
                                                )}
                                            </span>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            {!currentSeller.use_billing_profile ? (
                                <SalesConditionsForm
                                    value={currentSeller.conditions ?? {}}
                                    onChange={(next) =>
                                        onChangeSellerCustomConditions(next)
                                    }
                                    carriers={carriers ?? []}
                                    mode="override"
                                />
                            ) : null}
                        </div>

                        <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <h3 className="text-sm font-semibold">
                                    {t('Profils de ')}{' '}
                                    {userOptionById.get(
                                        Number(currentSeller.seller_user_id),
                                    )?.label ??
                                        `#${currentSeller.seller_user_id}`}
                                </h3>
                                {canManageSellerProfiles ? (
                                    <ButtonsActions add={onAddSellerProfile} />
                                ) : null}
                            </div>

                            <div className="space-y-2">
                                {(currentSellerDefaults?.profiles ?? []).map(
                                    (profile) => (
                                        <div
                                            key={profile.id}
                                            className="space-y-2"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                {currentSellerProfile?.id ===
                                                profile.id ? (
                                                    <div className="flex min-h-14 w-full items-center gap-3 rounded-md border border-primary bg-muted px-3 py-2">
                                                        <label className="flex shrink-0 items-center gap-2 text-sm">
                                                            <Input
                                                                type="checkbox"
                                                                className="size-4"
                                                                checked={Boolean(
                                                                    currentSellerProfile
                                                                        .conditions
                                                                        ?.retro_com,
                                                                )}
                                                                disabled={
                                                                    !canManageSellerProfiles
                                                                }
                                                                onChange={(
                                                                    event,
                                                                ) =>
                                                                    onChangeSellerProfileConditions(
                                                                        {
                                                                            ...(currentSellerProfile.conditions ??
                                                                                {}),
                                                                            retro_com:
                                                                                event
                                                                                    .target
                                                                                    .checked
                                                                                    ? 1
                                                                                    : 0,
                                                                        },
                                                                    )
                                                                }
                                                            />
                                                            <span>
                                                                {t('Rétro com')}
                                                            </span>
                                                        </label>
                                                        <EditableProfileTitle
                                                            name={profile.name}
                                                            canEdit={
                                                                canManageSellerProfiles
                                                            }
                                                            onRename={
                                                                onRenameSellerProfile
                                                            }
                                                            className="min-w-0 flex-1 truncate text-base"
                                                        />
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            title={t('Close')}
                                                            onClick={() =>
                                                                setActiveSellerProfileId(
                                                                    null,
                                                                )
                                                            }
                                                        >
                                                            <ChevronUp className="size-4" />
                                                        </Button>
                                                    </div>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        aria-expanded={false}
                                                        className="w-full rounded-md border border-border px-3 py-2 text-left"
                                                        onClick={() =>
                                                            setActiveSellerProfileId(
                                                                profile.id,
                                                            )
                                                        }
                                                    >
                                                        <span className="block truncate font-medium">
                                                            {profile.name}
                                                        </span>
                                                        <span className="block truncate text-xs text-muted-foreground">
                                                            {formatSalesConditionsSummary(
                                                                profile.conditions,
                                                                t(
                                                                    'Vente directe',
                                                                ),
                                                            )}
                                                        </span>
                                                    </button>
                                                )}
                                                {canManageSellerProfiles ? (
                                                    <Button
                                                        type="button"
                                                        variant="destructive-outline"
                                                        size="icon"
                                                        onClick={() =>
                                                            onDeleteSellerProfile(
                                                                profile.id,
                                                            )
                                                        }
                                                    >
                                                        <DeleteIcon className="h-4 w-4" />
                                                    </Button>
                                                ) : null}
                                            </div>
                                            {currentSellerProfile?.id ===
                                            profile.id ? (
                                                <div className="rounded-md border border-border bg-card p-4">
                                                    <SellerProfileConditionsEditor
                                                        currentSeller={
                                                            currentSeller
                                                        }
                                                        currentSellerProfile={
                                                            currentSellerProfile
                                                        }
                                                        canManageSellerProfiles={
                                                            canManageSellerProfiles
                                                        }
                                                        carriers={carriers}
                                                        onRenameSellerProfile={
                                                            onRenameSellerProfile
                                                        }
                                                        onChangeSellerProfileConditions={
                                                            onChangeSellerProfileConditions
                                                        }
                                                        showProfileHeader={
                                                            false
                                                        }
                                                        embedded
                                                    />
                                                </div>
                                            ) : null}
                                        </div>
                                    ),
                                )}
                            </div>

                            {(currentSellerDefaults?.profiles ?? []).length ===
                            0 ? (
                                <p className="text-sm text-muted-foreground">
                                    {t('Aucun profil commercial défini.')}
                                </p>
                            ) : null}
                        </div>
                    </CardContent>
                </>
            ) : (
                <p className="text-sm text-muted-foreground">
                    {t(
                        'Sélectionnez un profil, un commercial ou un fichier à modifier.',
                    )}
                </p>
            )}
        </Card>
    );
}
