import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { useI18n } from '@/lib/i18n';
import { DeleteIcon } from '@/lib/icons';

type Props = {
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    confirmationEnabled: boolean;
    confirmationLabel?: string;
    showConfirmationPreference?: boolean;
    onConfirmationEnabledChange: (enabled: boolean) => void;
    onCancel: () => void;
    onConfirm: () => void;
    /** `delete` (défaut) : bouton rouge + poubelle. `action` : bouton principal. */
    variant?: 'delete' | 'action';
};

export function ConfirmationDialog({
    open,
    title,
    description,
    confirmLabel,
    confirmationEnabled,
    confirmationLabel,
    showConfirmationPreference = true,
    onConfirmationEnabledChange,
    onCancel,
    onConfirm,
    variant = 'delete',
}: Props) {
    const { t } = useI18n();

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => !nextOpen && onCancel()}
        >
            <DialogContent className="sm:max-w-md" showCloseButton={false}>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>

                {showConfirmationPreference && (
                    <label className="flex cursor-pointer items-center gap-3 rounded-lg bg-muted/50 p-3 text-sm">
                        <Checkbox
                            checked={confirmationEnabled}
                            onCheckedChange={(checked) =>
                                onConfirmationEnabledChange(checked === true)
                            }
                        />
                        {confirmationLabel ?? t('Always ask for confirmation')}
                    </label>
                )}

                <DialogFooter>
                    <Button variant="outline" onClick={onCancel}>
                        {t('Cancel')}
                    </Button>
                    <Button
                        variant={variant === 'delete' ? 'destructive' : 'default'}
                        onClick={onConfirm}
                    >
                        {variant === 'delete' && <DeleteIcon />}
                        {confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
