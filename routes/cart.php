<?php

use App\Http\Controllers\Api\CartsWidgetController;
use App\Http\Controllers\CartController;
use App\Http\Controllers\OrderController;
use App\Http\Controllers\OrderWorkflowController;
use App\Services\DashboardAccessService;
use App\Services\UserManagementAuthorizationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::middleware(['auth', 'verified'])->group(function () {
    // Avant orders/{cart} pour que « export » ne soit pas pris pour un identifiant.
    Route::get('orders', [OrderController::class, 'index'])->name('orders.index');
    Route::get('orders/export', [OrderController::class, 'export'])->name('orders.export');

    Route::prefix('orders/{cart}')->name('orders.')->group(function () {
        Route::get('/', [OrderWorkflowController::class, 'show'])->name('show');
        Route::put('/lines', [OrderWorkflowController::class, 'update'])->name('lines');
        Route::post('/actions', [OrderWorkflowController::class, 'action'])->name('actions');
        Route::post('/comments', [OrderWorkflowController::class, 'comment'])->name('comments');
        Route::post('/issues', [OrderWorkflowController::class, 'report'])->name('issues');
        Route::put('/issues/{issue}', [OrderWorkflowController::class, 'review'])->name('issues.review');
        Route::put('/numbering', [OrderWorkflowController::class, 'numbering'])->name('numbering');
        Route::get('/products', [OrderWorkflowController::class, 'products'])->name('products');
        Route::get('/documents/{document}', [OrderWorkflowController::class, 'document'])->name('documents');
    });
    Route::prefix('cart')->name('cart.')->group(function () {
        Route::get('/', [CartController::class, 'index'])->name('index');
        Route::get('/checkout', [CartController::class, 'checkout'])->name('checkout');
        Route::post('/add', [CartController::class, 'addProduct'])->name('add');
        Route::post('/remove', [CartController::class, 'removeProduct'])->name('remove');
        Route::post('/coupon/preview', [CartController::class, 'previewCoupon'])->name('coupon.preview');
        Route::post('/save', [CartController::class, 'save'])->name('save');
        Route::post('/order', [CartController::class, 'placeOrder'])->name('order');
        Route::post('/generate-pdf', [CartController::class, 'generatePdf'])->name('generate-pdf');
        Route::post('/generate-pdf-tcpdf', [CartController::class, 'generatePdfTcpdf'])->name('generate-pdf-tcpdf');
        Route::put('/{cart}/status', [CartController::class, 'updateStatus'])->name('update-status');
        Route::delete('/{cart}', [CartController::class, 'destroy'])->name('destroy');
    });

    Route::get('dashboard', function (Request $request) {
        $user = $request->user();

        abort_unless(app(UserManagementAuthorizationService::class)->canViewAnyOrders($user), 403);

        // Chaque widget charge ses données (ex. Commandes : api.carts-widget.index).
        return Inertia::render('dashboard', app(DashboardAccessService::class)->pageProps($user));
    })->name('dashboard');

    // Widget dashboard : commandes (périmètre et recherche de la page Commandes)
    Route::get('/api/carts-widget', [CartsWidgetController::class, 'index'])
        ->middleware('dashboard.widget:carts')
        ->name('api.carts-widget.index');
});
