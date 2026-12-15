<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DbProducts;
use App\Policies\DbProductsPolicy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DbProductsController extends Controller
{
    /**
     * Databases the user may manage (import target, settings).
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = DbProducts::select(['id', 'name', 'description'])->orderBy('name');

        if (! app(DbProductsPolicy::class)->isGlobalManager($user)) {
            $query->managedBy($user);
        }

        return response()->json($query->get());
    }
}
