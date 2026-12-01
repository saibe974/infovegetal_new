<?php

namespace App\Services;

use App\Models\Product;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Throwable;

/**
 * Finds the bytes of a product image so a promotion email can embed it (base64 MIME part) and the
 * mailing editor can preview exactly the same picture (data URI).
 * Order: media library (requested conversion, then original) → local /path link → remote http(s) link.
 */
final class PromotionMailImageResolver
{
    /** Remote images bigger than this are left out of the email. */
    private const MAX_REMOTE_BYTES = 2 * 1024 * 1024;

    private const REMOTE_CACHE_SECONDS = 3600;

    /** @return array{data: string, name: string, mime: string}|null */
    public function forProduct(Product $product, string $conversion = 'thumb'): ?array
    {
        return $this->fromMedia($product, $conversion) ?? $this->fromLink($product->img_link);
    }

    public function dataUri(Product $product, string $conversion = 'thumb'): ?string
    {
        $image = $this->forProduct($product, $conversion);

        return $image ? 'data:'.$image['mime'].';base64,'.base64_encode($image['data']) : null;
    }

    /** @return array{data: string, name: string, mime: string}|null */
    private function fromMedia(Product $product, string $conversion): ?array
    {
        $media = $product->getFirstMedia('images');
        if (! $media instanceof Media) {
            return null;
        }
        $disk = Storage::disk($media->disk);
        foreach ([$conversion, ''] as $variant) {
            if ($variant !== '' && ! $media->hasGeneratedConversion($variant)) {
                continue;
            }
            $path = $media->getPathRelativeToRoot($variant);
            if ($disk->exists($path)) {
                return ['data' => $disk->get($path), 'name' => basename($path), 'mime' => $disk->mimeType($path) ?: 'image/jpeg'];
            }
        }

        return null;
    }

    /** @return array{data: string, name: string, mime: string}|null */
    private function fromLink(?string $link): ?array
    {
        $link = trim((string) $link);
        if ($link === '') {
            return null;
        }
        if (str_starts_with($link, '/') && ! str_starts_with($link, '//')) {
            $file = realpath(public_path(ltrim(parse_url($link, PHP_URL_PATH) ?: '', '/')));
            $root = realpath(public_path());
            if ($file && $root && str_starts_with($file, $root.DIRECTORY_SEPARATOR) && is_file($file) && str_starts_with((string) mime_content_type($file), 'image/')) {
                return ['data' => (string) file_get_contents($file), 'name' => basename($file), 'mime' => (string) mime_content_type($file)];
            }

            return null;
        }

        return preg_match('#^https?://#i', $link) ? $this->fromRemote($link) : null;
    }

    /**
     * Downloads a remote image once per hour (failures included) so a batch of sends does not refetch it per recipient.
     *
     * @return array{data: string, name: string, mime: string}|null
     */
    private function fromRemote(string $url): ?array
    {
        $cached = Cache::remember('promotion-mail-image:'.sha1($url), self::REMOTE_CACHE_SECONDS, function () use ($url): array {
            if (! $this->isPublicHost((string) parse_url($url, PHP_URL_HOST))) {
                return [];
            }
            try {
                $response = Http::timeout(8)->connectTimeout(4)->withOptions(['allow_redirects' => [
                    'max' => 3,
                    'protocols' => ['http', 'https'],
                    'on_redirect' => function ($request, $response, $target): void {
                        if (! $this->isPublicHost($target->getHost())) {
                            throw new \RuntimeException('Redirect to a non public host.');
                        }
                    },
                ]])->get($url);
            } catch (Throwable) {
                return [];
            }
            $mime = strtolower(trim(explode(';', (string) $response->header('Content-Type'))[0]));
            $body = $response->body();
            if (! $response->successful() || ! str_starts_with($mime, 'image/') || $body === '' || strlen($body) > self::MAX_REMOTE_BYTES) {
                return [];
            }

            // Base64 keeps binary safe in every cache store (database included).
            return ['data' => base64_encode($body), 'name' => basename((string) parse_url($url, PHP_URL_PATH)) ?: 'image', 'mime' => $mime];
        });

        return $cached === [] ? null : [...$cached, 'data' => (string) base64_decode($cached['data'])];
    }

    /** Refuses hosts resolving to private or reserved addresses (no requests into the server's own network). */
    private function isPublicHost(string $host): bool
    {
        if ($host === '') {
            return false;
        }
        $ips = filter_var($host, FILTER_VALIDATE_IP) ? [$host] : (gethostbynamel($host) ?: []);

        return $ips !== [] && collect($ips)->every(fn (string $ip) => filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false);
    }
}
