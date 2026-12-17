<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\CarrierResource;
use App\Models\Carrier;
use App\Support\WidgetLimit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Widget dashboard « Transporteurs » : même recherche que la page carriers/index (admin, via la route).
 */
class CarriersWidgetController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Carrier::query()->with('dbProducts')->withCount('zones');

        $search = trim((string) $request->get('q', ''));
        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', '%'.$search.'%')
                    ->orWhereHas('dbProducts', fn ($db) => $db->where('name', 'like', '%'.$search.'%'));
            });
        }

        $total = (clone $query)->count();

        if ($request->get('sort') === 'recent') {
            $query->orderByDesc('updated_at')->orderByDesc('id');
        } else {
            $query->orderBy('name');
        }

        $limit = WidgetLimit::from($request);

        return response()->json([
            'items' => CarrierResource::collection($query->limit($limit)->get())->resolve(),
            'total' => $total,
        ]);
    }
}
