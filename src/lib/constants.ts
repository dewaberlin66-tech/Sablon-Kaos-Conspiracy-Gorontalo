import type { OrderStatus, SizeCode, StoreSettings } from '../types.ts';

export const STORE_IDENTITY = {
  name: 'SABLON KAOS CONSPIRACY',
  owner: 'Dewa Berlin',
  secondAdmin: 'Ayu Ari',
  ownerEmail: 'dewaberlin66@gmail.com',
  address: 'Desa Tri Rukun, Kecamatan Wonosari, Kabupaten Boalemo, Provinsi Gorontalo',
  postalCode: '96262',
  phoneDisplay: '085396277556',
  phoneWa: '6285396277556',
} as const;

export const BRAND_ASSETS = {
  adminLogo: '/assets/aistudio/Logo_Conspiracy_b766d78f.jpg',
  signature: '/assets/aistudio/TTD_Dewa_1_77e2f069.png',
  stamp: '/assets/aistudio/Cap_Conspiracy2_964362bf.png',
  customerLogo: '/assets/aistudio/square-image_Costumer_cc86776f.png',
  heroBanner: '/src/assets/images/hero_conspiracy_studio_1797915497099.jpg',
  kaosPolosImg: '/src/assets/images/product_kaos_polos_heavy_1797915498184.jpg',
  kaosSablonImg: '/src/assets/images/product_kaos_sablon_dtf_1797915497487.jpg',
  hoodieImg: '/src/assets/images/product_hoodie_conspiracy_1797915497519.jpg',
  totebagImg: '/src/assets/images/product_totebag_raglan_1797915498452.jpg',
} as const;

export const PRODUCT_CATEGORIES_DEFAULT: Array<{ name: string; type: 'produk' | 'jasa'; slug: string }> = [
  { name: 'Kaos polos', type: 'produk', slug: 'kaos-polos' },
  { name: 'Kaos sablon', type: 'produk', slug: 'kaos-sablon' },
  { name: 'Kaos lengan pendek', type: 'produk', slug: 'kaos-lengan-pendek' },
  { name: 'Kaos lengan panjang', type: 'produk', slug: 'kaos-lengan-panjang' },
  { name: 'Kaos lengan pendek dan panjang', type: 'produk', slug: 'kaos-lengan-pendek-panjang' },
  { name: 'Kaos raglan', type: 'produk', slug: 'kaos-raglan' },
  { name: 'Kaos oversize', type: 'produk', slug: 'kaos-oversize' },
  { name: 'Hoodie', type: 'produk', slug: 'hoodie' },
  { name: 'Jaket', type: 'produk', slug: 'jaket' },
  { name: 'Jersey', type: 'produk', slug: 'jersey' },
  { name: 'Topi', type: 'produk', slug: 'topi' },
  { name: 'Tote bag', type: 'produk', slug: 'tote-bag' },
  { name: 'Produk custom lainnya', type: 'produk', slug: 'produk-custom-lainnya' },
  { name: 'Sablon manual + DTF Premium', type: 'jasa', slug: 'sablon-manual-dtf-premium' },
  { name: 'Sablon manual Plastisol', type: 'jasa', slug: 'sablon-manual-plastisol' },
  { name: 'Sablon manual Rubber', type: 'jasa', slug: 'sablon-manual-rubber' },
  { name: 'Sablon DTF Premium', type: 'jasa', slug: 'sablon-dtf-premium' },
  { name: 'Sablon Polyflex', type: 'jasa', slug: 'sablon-polyflex' },
  { name: 'Sablon Discharge', type: 'jasa', slug: 'sablon-discharge' },
  { name: 'Sablon Plascharge', type: 'jasa', slug: 'sablon-plascharge' },
  { name: 'Jasa desain', type: 'jasa', slug: 'jasa-desain' },
  { name: 'Jasa pembuatan film/screen', type: 'jasa', slug: 'jasa-film-screen' },
  { name: 'Jasa konveksi', type: 'jasa', slug: 'jasa-konveksi' },
];

export const ORDER_STATUS_LIST: OrderStatus[] = [
  'Pesanan Baru',
  'Menunggu Konfirmasi',
  'Menunggu Pembayaran',
  'Pembayaran Diterima',
  'Diproses',
  'Sedang Dikemas',
  'Dikirim',
  'Selesai',
  'Dibatalkan',
];

export const SABLON_POSITIONS = [
  'Depan',
  'Belakang',
  'Dada kiri',
  'Dada kanan',
  'Lengan kiri',
  'Lengan kanan',
  'Posisi lainnya',
];

export const SIZE_OPTIONS: SizeCode[] = ['S', 'M', 'L', 'XL', 'XXL'];

export const DEFAULT_WHATSAPP_TEMPLATES: Record<string, string> = {
  konfirmasi_pesanan:
    'Halo Kak {nama}, pesanan Anda *{nomor_pesanan}* di SABLON KAOS CONSPIRACY telah kami konfirmasi. Total tagihan: {total}. Terima kasih!',
  pesanan_diterima:
    'Halo Kak {nama}, pesanan *{nomor_pesanan}* sudah masuk ke sistem SABLON KAOS CONSPIRACY. Kami akan segera mengecek detail & file desain Anda.',
  info_pembayaran:
    'Halo Kak {nama}, pembayaran untuk pesanan *{nomor_pesanan}* sebesar {dibayar} telah kami terima. Sisa tagihan: {sisa} ({status_pembayaran}).',
  pengingat_pembayaran:
    'Halo Kak {nama}, mengingatkan untuk pesanan *{nomor_pesanan}* masih terdapat sisa pembayaran sebesar {sisa}. Mohon konfirmasi jika sudah melakukan pelunasan. Terima kasih.',
  pesanan_diproses:
    'Halo Kak {nama}, kabar baik! Pesanan sablon *{nomor_pesanan}* saat ini sedang dalam proses produksi di workshop SABLON KAOS CONSPIRACY.',
  pesanan_selesai:
    'Halo Kak {nama}, pesanan *{nomor_pesanan}* sudah SELESAI diproduksi dan siap diambil / dikirim. Sisa tagihan: {sisa}.',
  info_pengiriman:
    'Halo Kak {nama}, pesanan *{nomor_pesanan}* telah dikirim menuju alamat {alamat}. Terima kasih telah mempercayakan sablon Anda kepada SABLON KAOS CONSPIRACY!',
  kirim_invoice:
    'Halo Kak {nama}, berikut rincian Nota/Invoice resmi SABLON KAOS CONSPIRACY untuk pesanan *{nomor_pesanan}*\nTotal: {total}\nDP/Dibayar: {dibayar}\nSisa: {sisa}\nStatus: {status_pembayaran}.',
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: STORE_IDENTITY.name,
  ownerName: STORE_IDENTITY.owner,
  secondAdminName: STORE_IDENTITY.secondAdmin,
  address: STORE_IDENTITY.address,
  postalCode: STORE_IDENTITY.postalCode,
  whatsapp: STORE_IDENTITY.phoneWa,
  secondAdminWhatsapp: STORE_IDENTITY.phoneWa,
  maxDesignFileSizeMb: 10,
  whatsappTemplates: DEFAULT_WHATSAPP_TEMPLATES,
};

export function formatRp(value: number): string {
  const num = Number.isFinite(value) ? Math.round(value) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

export function toWaNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return STORE_IDENTITY.phoneWa;
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('62')) return digits;
  return '62' + digits;
}

export function buildWaUrl(phone: string, message: string): string {
  return `https://wa.me/${toWaNumber(phone)}?text=${encodeURIComponent(message)}`;
}

export function applyWaTemplate(
  template: string,
  vars: {
    nama?: string;
    nomor_pesanan?: string;
    total?: string;
    dibayar?: string;
    sisa?: string;
    status_pembayaran?: string;
    alamat?: string;
  }
): string {
  return template
    .replaceAll('{nama}', vars.nama ?? 'Pelanggan')
    .replaceAll('{nomor_pesanan}', vars.nomor_pesanan ?? '-')
    .replaceAll('{total}', vars.total ?? 'Rp 0')
    .replaceAll('{dibayar}', vars.dibayar ?? 'Rp 0')
    .replaceAll('{sisa}', vars.sisa ?? 'Rp 0')
    .replaceAll('{status_pembayaran}', vars.status_pembayaran ?? '-')
    .replaceAll('{alamat}', vars.alamat ?? '-');
}

export function isSafeUrl(url: string | undefined): boolean {
  if (!url) return false;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function computeVariantPrice(
  product: {
    basePrice: number;
    discountPercent?: number;
    sizePrices?: Partial<Record<SizeCode, number>>;
    sleeveExtraPrices?: Record<string, number>;
  },
  size: SizeCode,
  sleeveType: string
): { unitPrice: number; finalUnitPrice: number } {
  const sizeBase = product.sizePrices?.[size] ?? product.basePrice;
  const sleeveExtra = product.sleeveExtraPrices?.[sleeveType] ?? (sleeveType === 'Panjang' ? 12000 : 0);
  const unitPrice = Math.max(0, Math.round(sizeBase + sleeveExtra));
  const disc = Math.max(0, Math.min(100, product.discountPercent ?? 0));
  const finalUnitPrice = Math.round(unitPrice * (1 - disc / 100));
  return { unitPrice, finalUnitPrice };
}
