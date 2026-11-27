import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ColumnsIcon } from '@/lib/icons';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type Props<K extends string> = {
    /** Colonnes configurables, dans l'ordre d'affichage (libellés déjà traduits). */
    columns: { key: K; label: string }[];
    visible: Record<K, boolean>;
    onChange: (key: K, visible: boolean) => void;
    onReset: () => void;
    className?: string;
};

/** Bouton standard « Choisir les colonnes » des barres d'outils de liste. */
export function ColumnsMenu<K extends string>({
    columns,
    visible,
    onChange,
    onReset,
    className,
}: Props<K>) {
    const { t } = useI18n();

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className={cn(className)}
                    title={t('Choose columns')}
                    aria-label={t('Choose columns')}
                >
                    <ColumnsIcon />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel>{t('Displayed columns')}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {columns.map((column) => (
                    <DropdownMenuCheckboxItem
                        key={column.key}
                        checked={visible[column.key]}
                        onCheckedChange={(checked) =>
                            onChange(column.key, Boolean(checked))
                        }
                        onSelect={(event) => event.preventDefault()}
                    >
                        {column.label}
                    </DropdownMenuCheckboxItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={onReset}>
                    {t('Reset columns')}
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
