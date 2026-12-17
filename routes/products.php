<?php

use App\Http\Controllers\Api\DbProductsController as ApiDbProductsController;
use App\Http\Controllers\Api\DbProductsWidgetController;
use App\Http\Controllers\BulkProductController;
use App\Http\Controllers\CategoryProductsController;
use App\Http\Controllers\DbProductsController;
use App\Http\Controllers\MediaController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\TagController;
use App\Http\Resources\ProductResource;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Routes publiques de consultation des produits
Route::prefix('products')->name('products.')->group(function () {
    Route::get('/', [ProductController::class, 'index'])->name('index');
    Route::get('/{product}', [ProductController::class, 'show'])->name('show')->whereNumber('product');
});

// API publique pour récupérer un produit (pour l'ajout au panier après login)
Route::get('/api/products/{product}', function (Product $product) {
    abort_unless($product->isOrderableAt(), 404);

    return new ProductResource($product->load(['category', 'tags', 'dbProduct']));
});

// API authentifiée pour le panier (prix calculés selon le user courant)
Route::middleware(['auth'])->get('/api/auth/products/{product}', function (Request $request, Product $product) {
    $user = $request->user();
    $isImpersonated = $user && method_exists($user, 'isImpersonated') && $user->isImpersonated();
    $isAdminView = $user && $user->hasRole('admin') && ! $isImpersonated;

    abort_unless($isAdminView || $product->isOrderableAt(), 404);

    $dbProductId = (int) ($product->db_products_id ?? 0);

    if ($user && $dbProductId > 0) {
        $resolvedAttributes = app(\App\Services\PriceCalculatorService::class)
            ->resolveUserAttributes($user, $dbProductId);

        if (is_array($resolvedAttributes) && $resolvedAttributes !== []) {
            $product->setAttribute('db_user_attributes', $resolvedAttributes);
        }
    }

    return new ProductResource($product->load(['category', 'tags', 'dbProduct']));
});

// Route pour sauvegarder le panier en session (authentifiée)
Route::post('/products/save-cart-filter', [ProductController::class, 'saveCartToSession'])
    ->middleware(['auth'])
    ->name('products.save-cart-filter');

Route::middleware(['auth', 'verified'])->group(function () {
    // API routes accessibles depuis l'admin (JSON)
    Route::prefix('api')
        ->name('api.')
        ->middleware(['role_or_permission_or_impersonator:admin|db_products.manage.all|db_products.manage.own'])
        ->group(function () {
            Route::get('/db-products', [ApiDbProductsController::class, 'index'])
                ->name('db-products.index');
            Route::get('/db-products-widget', [DbProductsWidgetController::class, 'index'])
                ->middleware('dashboard.widget:db-products')
                ->name('db-products-widget.index');
        });

    // Routes admin des produits - nécessite le rôle admin
    Route::middleware(['role_or_impersonator:admin'])->prefix('admin/products')->name('products.admin.')->group(function () {
        Route::get('/', [ProductController::class, 'index'])->name('index');
        Route::get('/create', [ProductController::class, 'create'])->name('create');
        Route::get('/bulk-edit', [BulkProductController::class, 'edit'])->name('bulk-edit');
        Route::put('/bulk-update', [BulkProductController::class, 'update'])->name('bulk-update');
        Route::post('/', [ProductController::class, 'store'])->name('store');
        Route::get('/{product}/edit', [ProductController::class, 'edit'])->name('edit');
        Route::put('/{product}', [ProductController::class, 'update'])->name('update');
        Route::delete('/{product}', [ProductController::class, 'destroy'])->name('destroy');
    });

    Route::match(['get', 'post'], '/admin/products/export', [ProductController::class, 'export'])
        ->middleware(['role_or_permission_or_impersonator:admin|products.export'])
        ->name('products.admin.export');

    // Product import endpoints: admin ou permissions db_products.manage.*
    Route::prefix('admin/products/import')->name('products.admin.import.')->middleware([
        'role_or_permission_or_impersonator:admin|db_products.manage.all|db_products.manage.own',
        \App\Http\Middleware\EnsureImportOwner::class,
    ])->group(function () {
        Route::post('/process', [ProductController::class, 'importProcess'])->name('process');
        Route::post('/process-chunk', [ProductController::class, 'importProcessChunk'])->name('process_chunk');
        Route::post('/cancel', [ProductController::class, 'importCancel'])->name('cancel');
        Route::get('/progress/{id}', [ProductController::class, 'importProgress'])->name('progress');
        Route::get('/report/{id}', [ProductController::class, 'importReport'])->name('report');
    });

    // Catégories de produits
    Route::post('category-products/reorder', [CategoryProductsController::class, 'reorder'])->name('category-products.reorder')->middleware(['role_or_permission_or_impersonator:admin|products.categories.manage']);
    Route::get('category-products/children', [CategoryProductsController::class, 'children'])->name('category-products.children')->middleware(['role_or_permission_or_impersonator:admin|products.categories.manage']);
    Route::post('products/categories/move', [CategoryProductsController::class, 'move'])
        ->name('products.categories.move')
        ->middleware(['role_or_permission_or_impersonator:admin|products.categories.manage']);
    Route::resource('category-products', CategoryProductsController::class)
        ->middleware(['role_or_permission_or_impersonator:admin|products.categories.manage']);

    // DbProducts
    Route::post('db-products/analyze-sample', [DbProductsController::class, 'analyzeSample'])
        ->name('db-products.analyze-sample')
        ->middleware(['role_or_permission_or_impersonator:admin|db_products.manage.all|db_products.manage.own']);
    Route::put('db-products/{db_product}/import-config', [DbProductsController::class, 'updateImportConfig'])
        ->name('db-products.import-config')
        ->middleware(['role_or_permission_or_impersonator:admin|db_products.manage.all|db_products.manage.own']);
    Route::get('db-products', [DbProductsController::class, 'index'])
        ->name('db-products.index')
        ->middleware(['role_or_permission_or_impersonator:admin|db_products.manage.all|db_products.manage.own']);
    Route::get('db-products/{db_product}/edit', [DbProductsController::class, 'edit'])
        ->name('db-products.edit')
        ->middleware(['role_or_permission_or_impersonator:admin|db_products.manage.all|db_products.manage.own']);
    Route::get('db-products/{db_product}/mapping', [DbProductsController::class, 'mapping'])
        ->name('db-products.mapping')
        ->middleware(['role_or_permission_or_impersonator:admin|db_products.manage.all|db_products.manage.own']);
    Route::get('db-products/{db_product}/billing', [DbProductsController::class, 'billing'])
        ->name('db-products.billing')
        ->middleware(['role_or_permission_or_impersonator:admin|db_products.manage.all|db_products.manage.own']);
    Route::put('db-products/{db_product}', [DbProductsController::class, 'update'])
        ->name('db-products.update')
        ->middleware(['role_or_permission_or_impersonator:admin|db_products.manage.all|db_products.manage.own']);
    Route::put('db-products/{db_product}/mapping', [DbProductsController::class, 'updateMapping'])
        ->name('db-products.update-mapping')
        ->middleware(['role_or_permission_or_impersonator:admin|db_products.manage.all|db_products.manage.own']);
    Route::put('db-products/{db_product}/billing', [DbProductsController::class, 'updateBilling'])
        ->name('db-products.update-billing')
        ->middleware(['role_or_permission_or_impersonator:admin|db_products.manage.all|db_products.manage.own']);
    // Création et suppression : la policy DbProductsPolicy décide (créateur = propriétaire).
    Route::resource('db-products', DbProductsController::class)
        ->only(['create', 'store', 'destroy'])
        ->middleware(['role_or_permission_or_impersonator:admin|dev|db_products.create|db_products.manage.all|db_products.manage.own']);

    // Tags
    Route::resource('tags-products', TagController::class)->middleware(['role_or_impersonator:admin']);
});

// Images manquantes — admin, dev, gestionnaires db produits
Route::middleware(['role_or_permission_or_impersonator:admin|dev|db_products.manage.all|db_products.manage.own'])
    ->prefix('products/images')
    ->name('products.images.')
    ->group(function () {
        Route::get('/', [MediaController::class, 'images'])->name('index');
        Route::get('/items', [MediaController::class, 'imageItems'])->name('items');
        Route::get('/compare-items', [MediaController::class, 'compareItems'])->name('items.compare');
        Route::post('/action/download', [MediaController::class, 'actionDownload'])->name('action.download');
        Route::post('/action/compare', [MediaController::class, 'actionCompare'])->name('action.compare');
        Route::post('/action/refresh', [MediaController::class, 'actionRefreshRemote'])->name('action.refresh');
        Route::post('/action/thumbnail', [MediaController::class, 'actionThumbnail'])->name('action.thumbnail');
        Route::post('/action/remove-missing-img-link', [MediaController::class, 'actionRemoveMissingImgLink'])->name('action.remove-missing-img-link');
    });
