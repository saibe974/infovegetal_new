<?php

namespace App\Support;

use Illuminate\Http\Request;

/**
 * Nombre d'éléments demandé par un widget de dashboard (`?limit=`).
 *
 * 0 = tout (le widget a cliqué « Afficher tout »), plafonné à ALL ; sinon entre 1 et MAX.
 */
final class WidgetLimit
{
    public const MAX = 50;

    public const ALL = 200;

    public static function from(Request $request, int $default = 8): int
    {
        $limit = (int) $request->get('limit', $default);

        return $limit <= 0 ? self::ALL : min(self::MAX, $limit);
    }
}
