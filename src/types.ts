export type UserRole = 'admin' | 'customer';

export type OrderStatus =
  | 'Pesanan Baru'
  | 'Menunggu Konfirmasi'
  | 'Menunggu Pembayaran'
  | 'Pembayaran Diterima'
  | 'Diproses'
  | 'Sedang Dikemas'
  | 'Dikirim'
  | 'Selesai'
  | 'Dibatalkan';

export type PaymentStatus = 'Belum Dibayar' | 'DP' | 'Dibayar Sebagian' | 'Lunas';

export type SizeCode = 'S' | 'M' | 'L' | 'XL' | 'XXL';
export type SleeveType = 'Pendek' | 'Panjang' | 'Raglan' | 'Tanpa Lengan';

export interface AdminAccount {
  uid: string;
  username: string;
  displayName: string;
  email?: string;
  phone?: string;
  role: 'admin';
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserProfile {
  uid: string;
  username: string;
  fullName: string;
  phone: string;
  email?: string;
  address?: string;
  province?: string;
  regency?: string;
  district?: string;
  village?: string;
  postalCode?: string;
  role: 'customer';
  createdAt?: string;
  updatedAt?: string;
}

export interface CustomerRecord {
  id: string;
  uid?: string;
  username?: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  province?: string;
  regency?: string;
  district?: string;
  village?: string;
  postalCode?: string;
  totalSpent: number;
  totalDebt: number;
  status: 'Aktif' | 'VIP' | 'Nonaktif';
  registeredAt?: string;
  updatedAt?: string;
}

export interface ProductCategory {
  id: string;
  name: string;
  type: 'produk' | 'jasa';
  slug: string;
  sortOrder?: number;
  active: boolean;
}

export interface ProductItem {
  id: string;
  sku: string;
  name: string;
  categoryId?: string;
  categoryName: string;
  kind: 'produk' | 'jasa';
  description?: string;
  imageUrl?: string;
  basePrice: number;
  discountPercent?: number;
  stock: number;
  minStock?: number;
  unit?: string;
  colors?: string[];
  sleeveTypes?: string[];
  sizePrices?: Partial<Record<SizeCode, number>>;
  sleeveExtraPrices?: Record<string, number>;
  notes?: string;
  active: boolean;
  published: boolean;
  soldCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductCost {
  id: string;
  productId: string;
  costPrice: number;
  updatedAt?: string;
}

export interface Banner {
  id: string;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  ctaText?: string;
  targetCategory?: string;
  active: boolean;
  sortOrder?: number;
  createdAt?: string;
}

export interface CartItem {
  cartItemId: string;
  productId: string;
  sku: string;
  name: string;
  imageUrl?: string;
  size: SizeCode;
  sleeveType: string;
  color: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  customNotes?: string;
}

export interface OrderItem {
  productId: string;
  sku: string;
  name: string;
  imageUrl?: string;
  size: string;
  sleeveType: string;
  color: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  lineTotal: number;
}

export interface SablonDetails {
  jenisBahan?: string;
  jenisSablon?: string;
  posisiSablon?: string[];
  ukuranDesain?: string;
  warnaKaos?: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  source: 'admin' | 'customer';
  customerId?: string;
  customerUid?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress?: string;
  province?: string;
  regency?: string;
  district?: string;
  village?: string;
  postalCode?: string;
  orderDate?: string;
  dueDate?: string;
  items: OrderItem[];
  sablonDetails?: SablonDetails;
  designFileUrl?: string;
  designFileName?: string;
  designCost?: number;
  extraCost?: number;
  shippingCost?: number;
  discount?: number;
  subtotal?: number;
  totalAmount: number;
  paidAmount: number;
  remainingDebt: number;
  paymentMethod?: string;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  notes?: string;
  idempotencyKey?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrderStatusHistory {
  id: string;
  orderId: string;
  customerUid?: string;
  fromStatus?: string;
  toStatus: string;
  changedBy: string;
  note?: string;
  createdAt?: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  orderNumber?: string;
  customerId?: string;
  customerUid?: string;
  customerName: string;
  type: 'DP' | 'Pelunasan' | 'Cicilan' | 'Refund';
  amount: number;
  method: string;
  note?: string;
  recordedBy?: string;
  createdAt?: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson?: string;
  phone: string;
  address?: string;
  category?: string;
  notes?: string;
  createdAt?: string;
}

export interface PurchaseRecord {
  id: string;
  purchaseNumber: string;
  supplierId?: string;
  supplierName?: string;
  itemName: string;
  category?: string;
  productId?: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  purchaseDate?: string;
  paymentMethod?: string;
  paymentStatus: 'Lunas' | 'Hutang';
  notes?: string;
  createdAt?: string;
}

export interface InventoryMovement {
  id: string;
  productId: string;
  productName?: string;
  type: 'masuk' | 'keluar' | 'penyesuaian';
  quantityChange: number;
  previousStock: number;
  newStock: number;
  reason: string;
  referenceId?: string;
  createdBy?: string;
  createdAt?: string;
}

export interface CashTransaction {
  id: string;
  date: string;
  type: 'masuk' | 'keluar';
  category: string;
  amount: number;
  description: string;
  referenceId?: string;
  paymentMethod?: string;
  createdBy?: string;
  createdAt?: string;
}

export interface FavoriteItem {
  id: string;
  uid: string;
  productId: string;
  createdAt?: string;
}

export interface NotificationItem {
  id: string;
  targetRole: 'admin' | 'customer';
  uid?: string;
  title: string;
  message: string;
  type?: string;
  read: boolean;
  createdAt?: string;
}

export interface StoreSettings {
  storeName: string;
  ownerName: string;
  secondAdminName?: string;
  address?: string;
  postalCode?: string;
  whatsapp: string;
  secondAdminWhatsapp?: string;
  maxDesignFileSizeMb?: number;
  whatsappTemplates?: Record<string, string>;
  updatedAt?: string;
}

export interface PasswordResetRequest {
  id: string;
  accountType: 'admin' | 'customer';
  username: string;
  phone: string;
  note?: string;
  status: 'Menunggu' | 'Selesai';
  createdAt?: string;
}

export interface ActivityLog {
  id: string;
  actorUid?: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
  createdAt?: string;
}
