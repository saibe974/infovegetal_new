<?php

namespace App\Mail;

use App\Models\Product;
use App\Models\PromotionMailing;
use App\Services\PromotionMailImageResolver;
use App\Services\PromotionPageService;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Support\Facades\Storage;

class PromotionMailMessage extends Mailable
{
    public function __construct(
        public readonly PromotionMailing $mailing,
        public readonly string $unsubscribeUrl,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: $this->mailing->subject);
    }

    public function content(): Content
    {
        return new Content(view: 'mail.promotions.message', text: 'mail.promotions.message-text', with: [
            'banner' => $this->banner(),
            'products' => $this->products(),
            'productsLayout' => $this->mailing->products_layout,
        ]);
    }

    /**
     * The promotion banner to embed inline (base64 MIME part referenced by cid:), or null when not requested or missing.
     *
     * @return array{data: string, name: string, mime: string}|null
     */
    private function banner(): ?array
    {
        $path = $this->mailing->include_banner ? $this->mailing->promotion?->banner_path : null;
        $disk = Storage::disk('public');
        if (! $path || ! $disk->exists($path)) {
            return null;
        }

        return ['data' => $disk->get($path), 'name' => basename($path), 'mime' => $disk->mimeType($path) ?: 'image/jpeg'];
    }

    /**
     * Featured products with their image embedded inline, when the mailing asks for them.
     *
     * @return list<array{title: string, description: ?string, url: ?string, image: ?array{data: string, name: string, mime: string}}>
     */
    private function products(): array
    {
        $promotion = $this->mailing->promotion;
        if (! in_array($this->mailing->products_layout, ['grid', 'flex'], true) || ! $promotion) {
            return [];
        }
        // Grid cards are ~270px wide (600px source for retina), flex rows use a 120px thumbnail.
        $conversion = $this->mailing->products_layout === 'grid' ? 'small' : 'thumb';
        $images = app(PromotionMailImageResolver::class);

        return app(PromotionPageService::class)->featuredProducts($promotion)->map(fn (Product $product) => [
            'title' => $product->pivot->custom_title ?: $product->name,
            'description' => $product->pivot->custom_description,
            'url' => $product->isOrderableAt() ? route('products.show', $product) : null,
            'image' => $images->forProduct($product, $conversion),
        ])->all();
    }
}
