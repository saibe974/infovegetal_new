<?php

namespace App\Http\Resources;

use App\Models\DbProductBillingUser;
use App\Models\DbProductSellerUser;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DbProductsResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $actor = $request->user();
        $canManage = (bool) $actor?->can('update', $this->resource);
        $canDelete = (bool) $actor?->can('delete', $this->resource);
        $canBilling = (bool) $actor?->can('view', $this->resource);

        $billingUsers = [];

        $sellerRuleByKey = [];
        if ($this->relationLoaded('sellerRules')) {
            foreach ($this->sellerRules as $sellerRule) {
                if (! $sellerRule instanceof DbProductSellerUser || ! (bool) ($sellerRule->active ?? true)) {
                    continue;
                }

                $key = sprintf('%d:%d', (int) ($sellerRule->billing_user_id ?? 0), (int) ($sellerRule->seller_user_id ?? 0));
                $sellerRuleByKey[$key] = [
                    'conditions' => is_array($sellerRule->conditions) ? $sellerRule->conditions : [],
                    'use_billing_profile' => (bool) ($sellerRule->use_billing_profile ?? true),
                    'billing_profile_id' => isset($sellerRule->billing_profile_id) ? (string) $sellerRule->billing_profile_id : null,
                    'seller_defaults' => $this->normalizeBillingDefaults($sellerRule->seller_defaults),
                    'can_manage' => (bool) ($sellerRule->can_manage ?? false),
                ];
            }
        }

        if ($this->relationLoaded('billingRules')) {
            $billingUsers = $this->billingRules
                ->filter(fn (DbProductBillingUser $rule) => (bool) ($rule->active ?? true))
                ->map(function (DbProductBillingUser $rule) use ($sellerRuleByKey) {
                    $billingUser = $rule->relationLoaded('billingUser') ? $rule->billingUser : null;

                    if (! $billingUser) {
                        return null;
                    }

                    $sellers = $this->relationLoaded('sellerRules')
                        ? $this->sellerRules
                            ->filter(fn ($rule) => (bool) $rule->active && (int) $rule->billing_user_id === (int) $billingUser->id)
                            ->map(function ($rule) use ($billingUser, $sellerRuleByKey) {
                                $seller = $rule->sellerUser;
                                if (! $seller) {
                                    return null;
                                }

                                $sellerDefaultsKey = sprintf('%d:%d', (int) ($billingUser->id ?? 0), (int) $seller->id);
                                $sellerRule = $sellerRuleByKey[$sellerDefaultsKey] ?? [
                                    'conditions' => [],
                                    'use_billing_profile' => true,
                                    'billing_profile_id' => null,
                                    'seller_defaults' => [
                                        'profiles' => [],
                                        'default_profile_id' => null,
                                    ],
                                    'can_manage' => false,
                                ];

                                return [
                                    'id' => (int) $seller->id,
                                    'name' => (string) $seller->name,
                                    'email' => (string) ($seller->email ?? ''),
                                    'conditions' => $sellerRule['conditions'],
                                    'use_billing_profile' => (bool) $sellerRule['use_billing_profile'],
                                    'billing_profile_id' => $sellerRule['billing_profile_id'],
                                    'seller_defaults' => $sellerRule['seller_defaults'],
                                    'can_manage' => (bool) ($sellerRule['can_manage'] ?? false),
                                ];
                            })
                            ->filter()
                            ->values()
                            ->all()
                        : [];

                    return [
                        'id' => (int) $billingUser->id,
                        'name' => (string) $billingUser->name,
                        'email' => (string) ($billingUser->email ?? ''),
                        'defaults' => $this->normalizeBillingDefaults($rule->defaults),
                        'sellers' => $sellers,
                    ];
                })
                ->filter()
                ->values()
                ->all();
        }

        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'defaults' => $this->defaults,
            'champs' => $this->champs,
            'update_fields' => $this->update_fields,
            'category_mode' => $this->category_mode,
            'category_block_prefix' => $this->category_block_prefix,
            'category_block_column' => $this->category_block_column,
            'categories' => $this->categories,
            'traitement' => $this->traitement,
            'header_row_index' => $this->header_row_index,
            'source_delimiter' => $this->source_delimiter,
            'mergins' => $this->mergins,
            'country' => $this->country,
            'mod_liv' => $this->mod_liv,
            'mini' => $this->mini,
            'billing_users' => $billingUsers,
            'products_count' => $this->whenCounted('products'),
            'active_products_count' => $this->whenCounted('active_products'),
            'abilities' => [
                'update' => $canManage,
                'manage' => $canManage,
                'delete' => $canDelete,
                'billing' => $canBilling,
            ],
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }

    private function normalizeBillingDefaults(mixed $defaults): array
    {
        if (! is_array($defaults)) {
            return [
                'profiles' => [],
                'default_profile_id' => null,
            ];
        }

        $profiles = $defaults['profiles'] ?? null;
        if (is_array($profiles)) {
            return [
                'profiles' => collect($profiles)
                    ->filter(fn ($profile) => is_array($profile))
                    ->map(function ($profile) {
                        return [
                            'id' => (string) ($profile['id'] ?? 'standard'),
                            'name' => (string) ($profile['name'] ?? 'Standard'),
                            'conditions' => is_array($profile['conditions'] ?? null) ? $profile['conditions'] : [],
                        ];
                    })
                    ->values()
                    ->all(),
                'default_profile_id' => isset($defaults['default_profile_id'])
                    ? (string) $defaults['default_profile_id']
                    : null,
                'files' => collect(is_array($defaults['files'] ?? null) ? $defaults['files'] : [])
                    ->filter(fn ($file) => is_array($file))
                    ->values()
                    ->all(),
            ];
        }

        $legacyConditions = $defaults;
        unset($legacyConditions['files'], $legacyConditions['default_profile_id']);

        return [
            'profiles' => [
                [
                    'id' => 'standard',
                    'name' => 'Standard',
                    'conditions' => $legacyConditions,
                ],
            ],
            'default_profile_id' => 'standard',
            'files' => collect(is_array($defaults['files'] ?? null) ? $defaults['files'] : [])
                ->filter(fn ($file) => is_array($file))
                ->values()
                ->all(),
        ];
    }
}
