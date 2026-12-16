import type { DisplayPreferences } from '@/lib/display-preferences';
import type { DashboardWidgetConfig } from '@/lib/dashboard-preferences';
import { InertiaLinkProps } from '@inertiajs/react';
import { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export interface PaginatedCollection<T> {
    data: T[];
    links: {
        first: string;
        last: string;
        prev: string | null;
        next: string | null;
    };
    meta: {
        current_page: number;
        from: number;
        last_page: number;
        path: string;
        per_page: number;
        to: number;
        total: number;
        links: {
            url: string | null;
            label: string;
            active: boolean;
        }[];
    };
}

export interface ProductCategory {
    id: number;
    name: string;
    parent_id?: number | null;
    depth?: number;
    has_children?: boolean;
    created_at?: string;
    updated_at?: string;
    [key: string]: unknown; // This allows for additional properties...
}

export interface dbProduct {
    id: number | null;
    name: string;
    country?: string;
    description: string | null;
    champs: Record<string, unknown> | null;
    update_fields?: string[] | null;
    category_mode?: 'column' | 'block';
    category_block_prefix?: string | null;
    category_block_column?: number | null;
    categories: Record<string, unknown> | null;
    traitement: string | null;
    header_row_index?: number | null;
    source_delimiter?: string | null;
    mod_liv?: string | null;
    mini?: number | null;
    billing_users?: BillingUserRule[];
    /** Liste des bases uniquement. */
    products_count?: number;
    active_products_count?: number;
    abilities?: {
        update?: boolean;
        manage?: boolean;
        delete?: boolean;
        billing?: boolean;
    };
    created_at: string | null;
    updated_at: string | null;
}

export interface SalesConditionProfile {
    id: string;
    name: string;
    conditions: SalesConditions;
}

export type BillingFileEvent = 'order' | 'delivery' | 'invoice' | 'credit_note';
export type BillingFileExtension = 'csv' | 'tsv' | 'xlsx' | 'pdf' | 'xls';

export interface BillingFileColumn {
    id: string;
    name: string;
}

export interface BillingFileRow {
    id: string;
    cells: Record<string, string>;
}

export type BillingFileBlockType = 'header' | 'items' | 'footer';

export interface BillingFileBlock {
    id: string;
    name: string;
    type: BillingFileBlockType;
    enabled: boolean;
    show_headers: boolean;
    columns: BillingFileColumn[];
    rows: BillingFileRow[];
}

export interface BillingFileTemplate {
    id: string;
    template_id?: string | null;
    name: string;
    filename: string;
    event: BillingFileEvent;
    events: BillingFileEvent[];
    enabled: boolean;
    shared: boolean;
    delimiter: ';' | ',' | '\t' | '|';
    extension: BillingFileExtension;
    /** Legacy fields kept while stored templates are transparently upgraded. */
    scope?: 'items' | 'document';
    system?: boolean;
    /** Legacy columns copied into each block during normalization. */
    columns?: BillingFileColumn[];
    rows?: BillingFileRow[];
    blocks: BillingFileBlock[];
}

export interface BillingDefaults {
    profiles: SalesConditionProfile[];
    default_profile_id?: string | null;
    files?: BillingFileTemplate[];
}

export interface SellerDefaults {
    profiles: SalesConditionProfile[];
    default_profile_id?: string | null;
}

export interface SalesConditions {
    retro_com?: number | boolean;
    billing_margin?: number;
    m?: number;
    mm?: number;
    pd?: number;
    h?: number;
    l?: number;
    lm?: number;
    c?: string;
    mc?: number;
    me?: number;
    mr?: number;
    tvap?: number;
    tvat?: number | null;
    t?: string | number | null;
    z?: number | null;
    p?: string;
    [key: string]: string | number | boolean | null | undefined;
}

export interface SellerUserRule {
    id: number;
    name: string;
    email: string;
    conditions?: SalesConditions;
    use_billing_profile?: boolean;
    billing_profile_id?: string | null;
    seller_defaults?: SellerDefaults;
    can_manage?: boolean;
}

export interface BillingUserRule {
    id: number;
    name: string;
    email: string;
    defaults?: BillingDefaults | SalesConditions;
    sellers: SellerUserRule[];
}

export interface DbProductBillingUser {
    db_product_id: number;
    billing_user_id: number;
    defaults?: BillingDefaults | SalesConditions;
    active?: boolean;
}

export interface ClientSalesCondition {
    db_product_id: number;
    billing_user_id: number;
    seller_user_id?: number | null;
    conditions_override?: SalesConditions;
    active?: boolean;
}

export interface CarrierZone {
    id?: number;
    carrier_id?: number;
    name: string;
    tariffs?: Record<string, number | string>;
    created_at?: string;
    updated_at?: string;
}

export interface Carrier {
    id?: number;
    name: string;
    db_products?: Array<{
        id: number;
        name: string;
        country?: string | null;
        supplement_per_roll: number;
    }>;
    days?: string[] | null;
    loading_days?: string[] | null;
    minimum_delay_hours?: number | null;
    order_cutoff_time?: string | null;
    taxgo?: number | null;
    zones?: CarrierZone[];
    zones_count?: number;
    created_at?: string;
    updated_at?: string;
}

export interface Product {
    id: number;
    name: string;
    img_link: string;
    image_original?: string | null;
    image_medium?: string | null;
    image_thumb?: string | null;
    description: string;
    price: number;
    price_ttc?: number | null;
    active: boolean;
    available_from?: string | null;
    available_until?: string | null;
    availability_status?: 'available' | 'upcoming' | 'ended' | 'inactive';
    db_products_id?: number | null;
    ref?: string | null;
    ean13?: string | null;
    pot?: number | string | null;
    height?: string | number | null;
    price_floor?: number | null;
    price_roll?: number | null;
    price_promo?: number | null;
    producer_id?: number | null;
    producer?: { id: number; name: string } | null;
    tva_id?: number | null;
    cond?: number | 1;
    floor?: number | null;
    roll?: number | null;
    unite?: number | null;
    multiple?: boolean | number | string | null;
    category?: ProductCategory | null;
    dbProduct?: dbProduct | null;
    db_user_attributes?: Record<string, unknown> | null;
    db_user_transport?: {
        carrier_id: number;
        zone_id: number;
        zone_name: string;
        taxgo: number;
        tariffs: Record<string, number | string | null>;
    } | null;
    attributes: Record<string, unknown> | null;
    created_at: string;
    updated_at: string;
    tags?: { id: number; name: string; slug: string }[];
    [key: string]: unknown; // This allows for additional properties...
}

export type PromotionStatus =
    | 'draft'
    | 'ready'
    | 'scheduled'
    | 'active'
    | 'suspended'
    | 'ended'
    | 'cancelled';
export type PromotionVisibility =
    | 'public'
    | 'authenticated'
    | 'targeted'
    | 'unlisted';

export interface Promotion {
    presentation_title?: string | null;
    presentation_body?: string | null;
    terms?: string | null;
    show_coupons?: boolean;
    banner_url?: string | null;
    public_url?: string;
    id: number;
    title: string;
    slug: string;
    description?: string | null;
    status: PromotionStatus;
    visibility: PromotionVisibility;
    created_by_id?: number | null;
    responsible_user_id?: number | null;
    creator?: Pick<User, 'id' | 'name'> | null;
    responsible?: Pick<User, 'id' | 'name'> | null;
    starts_at?: string | null;
    ends_at?: string | null;
    created_at?: string | null;
    updated_at?: string | null;
}

export interface PromotionProductSelection {
    id: number;
    name: string;
    ref?: string | null;
    sku?: string | null;
    img_link?: string | null;
    active: boolean;
    available_from?: string | null;
    available_until?: string | null;
    availability_status: 'available' | 'upcoming' | 'ended' | 'inactive';
    database?: { id: number; name: string } | null;
    category?: { id: number; name: string } | null;
    featured?: boolean;
    show_before_availability?: boolean;
    custom_title?: string | null;
    custom_description?: string | null;
}

export type CouponDiscountType = 'percent' | 'fixed';
export type CouponScope = 'cart' | 'promotion_products' | 'shipping' | 'products_and_shipping';
export type CouponFunder = 'seller' | 'billing_user';

export interface PromotionCoupon {
    id: number;
    code: string;
    discount_type: CouponDiscountType;
    discount_value: number;
    scope: CouponScope;
    funded_by: CouponFunder;
    minimum_order_ht: number;
    maximum_discount_ht?: number | null;
    usage_limit?: number | null;
    usage_limit_per_customer: number;
    starts_at?: string | null;
    ends_at?: string | null;
    effective_starts_at?: string | null;
    effective_ends_at?: string | null;
    stackable_with_promo_price: boolean;
    active: boolean;
}

export type PromotionAudienceMode = 'all_accessible' | 'selected';

export interface PromotionAudienceUser {
    id: number;
    name: string;
    email: string;
    ref?: string | null;
    address_town?: string | null;
    mailing: boolean;
    parent?: { id: number; name: string } | null;
    selected: boolean;
}

export type ProductDetailed = Product;

export interface BreadcrumbItem {
    title: string;
    href: string;
}

export interface NavGroup {
    title: string;
    items: NavItem[];
}

export interface NavItem {
    title: string;
    href: NonNullable<InertiaLinkProps['href']>;
    icon?: LucideIcon | null;
    isActive?: boolean;
    target?: string;
    featured?: boolean;
}

export interface NavItemExtended extends NavItem {
    subItems?: NavItem[];
}

export interface Auth {
    user?: User | null;
    can_access_contracts?: boolean;
    can_manage_promotions?: boolean;
    impersonate_from?: number | null;
    impersonator?: User | null;
    impersonation_strict_mode?: boolean;
}

export interface SharedData {
    name: string;
    locale: string;
    quote: { message: string; author: string };
    auth: Auth;
    csrf_token?: string;
    cart?: {
        id: number;
        status?: string | null;
        comment?: string;
        item_comments?: Record<string, string>;
    } | null;
    cart_refresh_token?: number | string | null;
    users?: User[];
    sidebarOpen: boolean;
    appearancePreferences?: DisplayPreferences | null;
    dashboardLayout?: DashboardWidgetConfig[] | null;
    flash: {
        success?: string;
        error?: string;
    };
    query: Record<string, unknown>;
    [key: string]: unknown;
}

export interface User {
    id: number;
    name: string;
    alias?: string | null;
    ref?: string | null;
    phone?: string | null;
    address_road?: string | null;
    address_zip?: string | null;
    address_town?: string | null;
    active?: boolean;
    mailing?: boolean;
    email: string;
    avatar?: string;
    logo_url?: string | null;
    email_verified_at: string | null;
    two_factor_enabled?: boolean;
    created_at: string;
    updated_at: string;
    roles?: { id: number; name: string }[];
    permissions?: { id: number; name: string }[];
    abilities?: {
        view?: boolean;
        update?: boolean;
        delete?: boolean;
        assign_roles?: boolean;
        assign_permissions?: boolean;
        move?: boolean;
        impersonate?: boolean;
        manage_db?: boolean;
    };
    [key: string]: unknown; // This allows for additional properties...
}

export interface RightSidebarProps {
    id?: string;
    side?: 'left' | 'right';
    variant?: 'sidebar' | 'floating' | 'inset';
    className?: string;
    headerClassName?: string;
    header?: ReactNode;
    children?: ReactNode;
    footer?: ReactNode;
    [key: string]: unknown;
}
