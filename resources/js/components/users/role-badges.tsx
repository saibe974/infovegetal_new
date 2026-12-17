import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function roleBadgeClass(roleName: string) {
    if (roleName === 'commercial') return 'border-transparent bg-blue-500 text-white hover:bg-blue-500/90';
    if (roleName === 'group') return 'border-transparent bg-purple-500 text-white hover:bg-purple-500/90';
    if (roleName === 'supplier') return 'border-transparent bg-amber-500 text-white hover:bg-amber-500/90';
    return undefined;
}

export function roleBadgeVariant(roleName: string): 'default' | 'secondary' | 'destructive' | 'outline' {
    if (roleName === 'dev') return 'destructive';
    if (roleName === 'admin') return 'default';
    if (roleName === 'client') return 'secondary';
    return 'outline';
}

/** Badges des rôles d'un utilisateur, « Aucun rôle » s'il n'en a pas. */
export function RoleBadges({ roles, className }: { roles?: Array<{ id: number; name: string }> | null; className?: string }) {
    const { t } = useI18n();
    const list = roles ?? [];

    return (
        <span className={cn('flex flex-wrap gap-1', className)}>
            {list.map((role) => (
                <Badge key={role.id} variant={roleBadgeVariant(role.name)} className={roleBadgeClass(role.name)}>
                    {t(role.name)}
                </Badge>
            ))}
            {list.length === 0 && <Badge variant="outline">{t('No role')}</Badge>}
        </span>
    );
}
