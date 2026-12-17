import SearchSelect from '@/components/app/search-select';
import { ButtonsActions } from '@/components/buttons-actions';
import { ListToolbar } from '@/components/list-toolbar';
import { RowActions } from '@/components/row-actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { withAppLayout } from '@/layouts/app-layout';
import { RemoveIcon } from '@/lib/icons';
import { type PaginatedCollection, type Promotion, type PromotionStatus, type PromotionVisibility } from '@/types';
import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';

type Props = {
    collection: PaginatedCollection<Promotion>;
    filters: {
        q: string;
        status: string;
        visibility: string;
    };
    canCreate: boolean;
};

const statusLabels: Record<PromotionStatus, string> = {
    draft: 'Brouillon',
    ready: 'Prête',
    scheduled: 'Programmée',
    active: 'Active',
    suspended: 'Suspendue',
    ended: 'Terminée',
    cancelled: 'Annulée',
};

const visibilityLabels: Record<PromotionVisibility, string> = {
    public: 'Publique',
    authenticated: 'Utilisateurs connectés',
    targeted: 'Clients ciblés',
    unlisted: 'Lien uniquement',
};

const formatDate = (value?: string | null) => {
    if (!value) return '—';
    return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
};

export default withAppLayout(
    [{ title: 'Promotions', href: '/promotions' }],
    false,
    ({ collection, filters, canCreate }: Props) => {
        const [search, setSearch] = useState('');

        const visit = (next: Partial<Props['filters']>) => {
            const merged = { ...filters, ...next };
            router.get('/promotions', {
                q: merged.q?.trim() || undefined,
                status: merged.status && merged.status !== 'all' ? merged.status : undefined,
                visibility: merged.visibility && merged.visibility !== 'all' ? merged.visibility : undefined,
            }, { preserveState: false, preserveScroll: true, replace: true });
        };

        const onSearchSubmit = (value: string, options?: { force?: boolean }) => {
            const trimmed = (value ?? '').trim();
            if (!options?.force && trimmed.length === 0) return;
            setSearch('');
            visit({ q: trimmed });
        };

        const hasFilters = !!filters.q || !!filters.status || !!filters.visibility;

        const deleteDescription = (promotion: Promotion) =>
            `« ${promotion.title} » sera supprimée avec sa page, ses coupons et ses mailings. ${['active', 'scheduled'].includes(promotion.status) ? 'Elle est publiée : sa page et ses coupons cesseront immédiatement de fonctionner. ' : ''}Les commandes déjà passées ne sont pas modifiées.`;

        return (
            <>
                <Head title="Promotions" />

                <ListToolbar
                    search={
                        <SearchSelect
                            value={search}
                            onChange={setSearch}
                            onSubmit={onSearchSubmit}
                            propositions={[]}
                            count={collection.meta?.total ?? collection.data.length}
                            query={filters.q ?? ''}
                            placeholder="Titre, URL ou responsable"
                        />
                    }
                >
                    {canCreate && (
                        <ButtonsActions
                            addLabel="Créer une promotion"
                            add={() => router.visit('/promotions/create')}
                        />
                    )}
                </ListToolbar>

                <div className="mb-4 flex flex-wrap items-end gap-3">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                        Statut
                        <Select value={filters.status || 'all'} onValueChange={(status) => visit({ status })}>
                            <SelectTrigger className="h-9 w-52"><SelectValue placeholder="Tous les statuts" /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Tous les statuts</SelectItem>
                                {Object.entries(statusLabels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                        Visibilité
                        <Select value={filters.visibility || 'all'} onValueChange={(visibility) => visit({ visibility })}>
                            <SelectTrigger className="h-9 w-52"><SelectValue placeholder="Toutes les visibilités" /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Toutes les visibilités</SelectItem>
                                {Object.entries(visibilityLabels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </label>
                    {hasFilters && (
                        <Button type="button" variant="ghost" size="sm" className="h-9" onClick={() => visit({ q: '', status: '', visibility: '' })}>
                            <RemoveIcon className="size-4" />
                            Réinitialiser les filtres
                        </Button>
                    )}
                </div>

                {collection.data.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-12 text-center">
                        <p className="font-medium">Aucune promotion trouvée</p>
                        <p className="mt-1 text-sm text-muted-foreground">Créez un brouillon ou modifiez les filtres.</p>
                    </div>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Promotion</TableHead>
                                <TableHead>Responsable</TableHead>
                                <TableHead>Statut</TableHead>
                                <TableHead>Visibilité</TableHead>
                                <TableHead>Période</TableHead>
                                <TableHead className="text-right">Action</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {collection.data.map((promotion) => (
                                <TableRow key={promotion.id}>
                                    <TableCell>
                                        <Link className="font-medium hover:underline" href={`/promotions/${promotion.id}/edit/general`}>{promotion.title}</Link>
                                        <div className="text-xs text-muted-foreground">/{promotion.slug}</div>
                                    </TableCell>
                                    <TableCell>{promotion.responsible?.name ?? '—'}</TableCell>
                                    <TableCell><Badge variant={promotion.status === 'draft' ? 'secondary' : 'outline'}>{statusLabels[promotion.status]}</Badge></TableCell>
                                    <TableCell>{visibilityLabels[promotion.visibility]}</TableCell>
                                    <TableCell>
                                        <div>{formatDate(promotion.starts_at)}</div>
                                        {promotion.ends_at && <div className="text-xs text-muted-foreground">au {formatDate(promotion.ends_at)}</div>}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <RowActions
                                            edit={`/promotions/${promotion.id}/edit/general`}
                                            delete={canCreate ? `/promotions/${promotion.id}` : undefined}
                                            name={promotion.title}
                                            confirm={{ title: 'Supprimer la promotion ?', description: deleteDescription(promotion), preference: 'deletePromotion' }}
                                        />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}


                {(collection.links.prev || collection.links.next) && (
                    <div className="mt-4 flex justify-end gap-2">
                        <Button asChild={Boolean(collection.links.prev)} variant="outline" disabled={!collection.links.prev}>
                            {collection.links.prev ? <Link href={collection.links.prev}>Précédent</Link> : <span>Précédent</span>}
                        </Button>
                        <Button asChild={Boolean(collection.links.next)} variant="outline" disabled={!collection.links.next}>
                            {collection.links.next ? <Link href={collection.links.next}>Suivant</Link> : <span>Suivant</span>}
                        </Button>
                    </div>
                )}
            </>
        );
    },
);
