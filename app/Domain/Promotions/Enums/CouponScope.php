<?php

namespace App\Domain\Promotions\Enums;

enum CouponScope: string
{
    /** Legacy: every product of the cart plus shipping. No longer offered in the form. */
    case Cart = 'cart';
    case PromotionProducts = 'promotion_products';
    case Shipping = 'shipping';
    case ProductsAndShipping = 'products_and_shipping';

    public function coversProducts(): bool
    {
        return $this !== self::Shipping;
    }

    public function coversShipping(): bool
    {
        return $this !== self::PromotionProducts;
    }
}
