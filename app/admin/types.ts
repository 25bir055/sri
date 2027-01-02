export type ProductStatus = "draft" | "published" | "archived";

export type AdminImage = {
  id?: number;
  url: string;
  alt_text: string;
  colour: string;
  is_primary: boolean;
  sort_order: number;
  uploading?: boolean;
  progress?: number;
  error?: string;
  localFile?: File;
};

export type AdminVariant = {
  sku: string;
  size: string;
  colour: string;
  material: string;
  attributes: Record<string, string>;
  price: number;
  mrp: number;
  stock: number;
  image_url: string;
  active: boolean;
};

export type AdminProductForm = {
  id?: number;
  name: string;
  name_ta: string;
  slug: string;
  main_category: string;
  category: string;
  short_description: string;
  description: string;
  fabric: string;
  colour: string;
  pattern: string;
  occasion: string;
  brand: string;
  care: string;
  origin_country: string;
  weight: string;
  product_code: string;
  length: string;
  tags: string[];
  featured_sections: string[];
  status: ProductStatus;
  active: boolean;
  cost_price: number;
  mrp: number;
  price: number;
  tax_info: string;
  sku: string;
  barcode: string;
  stock: number;
  low_stock_threshold: number;
  track_inventory: boolean;
  allow_backorders: boolean;
  has_variants: boolean;
  video_url: string;
  attributes: Record<string, string | string[] | boolean>;
  images: AdminImage[];
  variants: AdminVariant[];
};

export type AdminProductRow = {
  id: number;
  name: string;
  name_ta?: string;
  slug: string;
  category: string;
  fabric?: string;
  colour?: string;
  description?: string;
  short_description?: string;
  pattern?: string;
  occasion?: string;
  brand?: string;
  origin_country?: string;
  weight?: string;
  product_code?: string;
  care?: string;
  length?: string;
  tags?: string[];
  featured_sections?: string[];
  status?: ProductStatus;
  active?: boolean;
  video_url?: string;
  track_inventory?: boolean;
  allow_backorders?: boolean;
  low_stock_threshold?: number;
  tax_info?: string;
  barcode?: string;
  attributes?: Record<string, string | string[] | boolean>;
  updated_at?: string;
  created_at?: string;
  cost_price?: number;
  product_images?: Array<{
    id?: number;
    url: string;
    alt_text?: string;
    colour?: string;
    is_primary?: boolean;
    sort_order?: number;
  }>;
  product_variants?: Array<{
    sku: string;
    size: string;
    colour?: string;
    material?: string;
    attributes?: Record<string, string>;
    price: number;
    mrp: number;
    image_url?: string;
    active?: boolean;
    inventory?: { stock: number } | Array<{ stock: number }> | null;
  }>;
  order_referenced?: boolean;
};

export type AdminSectionKey =
  | "dashboard"
  | "analytics"
  | "sales_reports"
  | "all_products"
  | "add_product"
  | "edit_product"
  | "categories"
  | "collections"
  | "inventory"
  | "low_stock"
  | "orders_confirmed"
  | "orders_new_paid"
  | "orders_packing"
  | "orders_ready"
  | "orders_shipped"
  | "orders_out"
  | "orders_delivered"
  | "orders_cancellations"
  | "orders_cancelled"
  | "return_requests"
  | "customers"
  | "reviews"
  | "shipments"
  | "delivery_partners"
  | "qr_management"
  | "delivery_history"
  | "banners"
  | "special_offers"
  | "coupons"
  | "newsletter_subscribers"
  | "notifications_centre"
  | "notification_settings"
  | "store_settings"
  | "shipping_settings"
  | "payment_settings"
  | "admin_profile"
  | "roles_permissions";
