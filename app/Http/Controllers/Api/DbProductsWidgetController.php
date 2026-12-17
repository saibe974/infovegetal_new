<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\DbProductsResource;
use App\Models\DbProducts;
use App\Policies\DbProductsPolicy;
use App\Support\WidgetLimit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DbProductsWidgetController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = DbProducts::query()->orderByDesc('updated_at');

        if (! app(DbProductsPolicy::class)->isGlobalManager($user)) {
            $query->workedOnBy($user);
        }

        $search = trim((string) $request->get('q', ''));
        if ($search !== '') {
            $query->where('name', 'like', '%'.$search.'%');
        }

        $total = (clone $query)->count();
        $limit = WidgetLimit::from($request);

        return response()->json([
            'items' => DbProductsResource::collection($query->limit($limit)->get())->resolve(),
            'total' => $total,
        ]);
    }
}
