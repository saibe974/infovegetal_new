import { DialogUpload } from '@/components/dialog-upload';
import ProductsImportTreatment from '@/components/products/import';
import { RowActions } from '@/components/row-actions';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import dbProducts from '@/routes/db-products';
import products from '@/routes/products';
import { Link } from '@inertiajs/react';
import { ShellIcon } from 'lucide-react';

export type DbProductActionsItem = {
    id: number;
    name: string;
    abilities?: {
        update?: boolean;
        manage?: boolean;
        delete?: boolean;
        billing?: boolean;
    } | null;
};

export function DbProductActions({ item }: { item: DbProductActionsItem }) {
    const { t } = useI18n();

    return (
        <RowActions
            edit={item.abilities?.update ? dbProducts.edit(item.id).url : undefined}
            delete={item.abilities?.delete ? dbProducts.destroy(item.id).url : undefined}
            name={item.name}
            confirm={{ preference: 'deleteDbProduct' }}
        >
            {item.abilities?.manage ? (
                <DialogUpload
                    title={`${t('Update database')} ${item.name}`}
                    uploadUrl="/upload"
                    importProcessUrl={products.admin.import.process.url()}
                    importProcessChunkUrl={products.admin.import.process_chunk.url()}
                    importCancelUrl={products.admin.import.cancel.url()}
                    importProgressUrl={(id) =>
                        products.admin.import.progress.url({ id })
                    }
                    postTreatmentComponent={ProductsImportTreatment}
                    postTreatmentProps={{ dbProductsId: item.id }}
                    finishedLink={{
                        label: t('Missing image'),
                        href: products.images.index.url(),
                    }}
                    buttonLabel=""
                />
            ) : null}
            {item.abilities?.billing ? (
                <Button
                    asChild
                    size="icon"
                    variant="outline"
                    title={t('Billing')}
                >
                    <Link
                        href={dbProducts.billing(item.id).url}
                        aria-label={t('Billing')}
                    >
                        <ShellIcon />
                    </Link>
                </Button>
            ) : null}
        </RowActions>
    );
}
