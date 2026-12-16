<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class DbProducts extends Model
{
    use Traits\HasSortable;

    protected $fillable = [
        'name',
        'description',
        'defaults',
        'champs',
        'update_fields',
        'category_mode',
        'category_block_prefix',
        'category_block_column',
        'categories',
        'traitement',
        'header_row_index',
        'source_delimiter',
        'mergins',
        'country',
        'mod_liv',
        'mini',
    ];

    protected $sortable = [
        'id',
        'country',
        'name',
        'created_at',
        'updated_at',
        'active_products_count',
    ];

    protected $casts = [
        'defaults' => 'array',
        'champs' => 'array',
        'update_fields' => 'array',
        'categories' => 'array',
        'mergins' => 'array',
        'header_row_index' => 'integer',
        'category_block_column' => 'integer',
        'mini' => 'integer',
    ];

    /**
     * Inverse many-to-many relation to users via pivot `db_product_user`.
     */
    public function users(): BelongsToMany
    {
        return $this->belongsToMany(\App\Models\User::class, 'db_product_user', 'db_product_id', 'user_id')
            ->withTimestamps()
            ->withPivot(['attributes']);
    }

    /**
     * Owners: they may delete the database and choose its other owners.
     */
    public function owners(): BelongsToMany
    {
        return $this->belongsToMany(\App\Models\User::class, 'db_product_owner', 'db_product_id', 'user_id')
            ->withTimestamps();
    }

    public function isOwnedBy(User $user): bool
    {
        return $this->owners()->whereKey($user->id)->exists();
    }

    /**
     * Owner, active billing user, or seller to whom a billing user delegated management.
     */
    public function isManagedBy(User $user): bool
    {
        return static::query()->whereKey($this->id)->managedBy($user)->exists();
    }

    public function isSoldBy(User $user): bool
    {
        return $this->sellerRules()
            ->where('seller_user_id', $user->id)
            ->where('active', true)
            ->exists();
    }

    /**
     * @param  Builder<DbProducts>  $query
     */
    public function scopeManagedBy(Builder $query, User $user): Builder
    {
        return $query->where(fn (Builder $scope) => $scope
            ->whereHas('owners', fn (Builder $owners) => $owners->whereKey($user->id))
            ->orWhereHas('billingRules', fn (Builder $rules) => $rules
                ->where('billing_user_id', $user->id)
                ->where('active', true))
            ->orWhereHas('sellerRules', fn (Builder $rules) => $rules
                ->where('seller_user_id', $user->id)
                ->where('can_manage', true)
                ->where('active', true)));
    }

    /**
     * Databases a user manages or sells on: what the database screens list for him.
     *
     * @param  Builder<DbProducts>  $query
     */
    public function scopeWorkedOnBy(Builder $query, User $user): Builder
    {
        return $query->where(fn (Builder $scope) => $scope
            ->managedBy($user)
            ->orWhereHas('sellerRules', fn (Builder $rules) => $rules
                ->where('seller_user_id', $user->id)
                ->where('active', true)));
    }

    public function carriers(): BelongsToMany
    {
        return $this->belongsToMany(Carrier::class, 'carrier_db_product', 'db_product_id', 'carrier_id')
            ->withPivot('supplement_per_roll');
    }

    /**
     * Billing users attached to this DB product.
     */
    public function billingUsers(): BelongsToMany
    {
        return $this->belongsToMany(\App\Models\User::class, 'db_product_billing_user', 'db_product_id', 'billing_user_id')
            ->withTimestamps()
            ->withPivot(['defaults', 'active']);
    }

    /**
     * Raw billing rules rows for this DB product.
     */
    public function billingRules(): HasMany
    {
        return $this->hasMany(DbProductBillingUser::class, 'db_product_id');
    }

    public function sellerRules(): HasMany
    {
        return $this->hasMany(DbProductSellerUser::class, 'db_product_id');
    }

    public function sellerUsers(): BelongsToMany
    {
        return $this->belongsToMany(\App\Models\User::class, 'db_product_seller_user', 'db_product_id', 'seller_user_id')
            ->withPivot(['billing_user_id', 'conditions', 'use_billing_profile', 'billing_profile_id', 'seller_defaults', 'can_manage', 'active'])
            ->withTimestamps();
    }

    public function clientSalesConditions(): HasMany
    {
        return $this->hasMany(ClientSalesCondition::class, 'db_product_id');
    }

    public function orderHeaders(): HasMany
    {
        return $this->hasMany(OrderHeader::class, 'db_product_id');
    }

    public function orderLines(): HasMany
    {
        return $this->hasMany(OrderLine::class, 'db_product_id');
    }

    public function products(): HasMany
    {
        return $this->hasMany(Product::class, 'db_products_id');
    }
}
