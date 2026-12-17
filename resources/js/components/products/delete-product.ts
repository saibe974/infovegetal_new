import { confirmDelete } from '@/components/confirm-dialog';
import products from '@/routes/products';
import { router } from '@inertiajs/react';

/** Suppression d'un produit, partout la même : dialog standard puis DELETE. */
export async function deleteProduct(id: number, name?: string | null) {
    if (!(await confirmDelete({ name, preference: 'deleteProduct' }))) return;
    router.delete(products.admin.destroy.url(id), { preserveScroll: true });
}
