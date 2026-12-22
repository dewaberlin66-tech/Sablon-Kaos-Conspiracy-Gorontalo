import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from './firebase.ts';
import {
  BRAND_ASSETS,
  DEFAULT_STORE_SETTINGS,
  PRODUCT_CATEGORIES_DEFAULT,
} from './constants.ts';
import type {
  ActivityLog,
  AdminAccount,
  Banner,
  CashTransaction,
  CustomerRecord,
  InventoryMovement,
  NotificationItem,
  OrderRecord,
  OrderStatus,
  OrderStatusHistory,
  PasswordResetRequest,
  PaymentRecord,
  PaymentStatus,
  ProductCategory,
  ProductCost,
  ProductItem,
  PurchaseRecord,
  StoreSettings,
  Supplier,
  UserProfile,
} from '../types.ts';

export function makeId(prefix = 'doc'): string {
  const rnd = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rnd}`;
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function logActivity(entry: Omit<ActivityLog, 'id'>) {
  const id = makeId('log');
  try {
    await setDoc(doc(db, 'activity_logs', id), {
      ...entry,
      createdAt: entry.createdAt || new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Activity log skipped:', err);
  }
}

export async function ensureStoreDefaults(): Promise<void> {
  try {
    const settingsRef = doc(db, 'store_settings', 'main');
    const settingsSnap = await getDoc(settingsRef);
    if (!settingsSnap.exists()) {
      await setDoc(settingsRef, {
        ...DEFAULT_STORE_SETTINGS,
        updatedAt: new Date().toISOString(),
      });
    }

    const catSnap = await getDocs(query(collection(db, 'product_categories'), limit(5)));
    if (catSnap.empty) {
      const batch = writeBatch(db);
      PRODUCT_CATEGORIES_DEFAULT.forEach((c, idx) => {
        const refDoc = doc(db, 'product_categories', `cat_${c.slug}`);
        batch.set(refDoc, {
          name: c.name,
          type: c.type,
          slug: c.slug,
          sortOrder: idx + 1,
          active: true,
        });
      });
      await batch.commit();
    }

    const bannerSnap = await getDocs(query(collection(db, 'banners'), limit(2)));
    if (bannerSnap.empty) {
      await setDoc(doc(db, 'banners', 'banner_main_conspiracy'), {
        title: 'SABLON KAOS MANUAL & DTF PREMIUM',
        subtitle: 'Workshop Sablon & Konveksi Streetwear Boalemo — Kualitas Distro, Presisi Tinggi.',
        imageUrl: BRAND_ASSETS.heroBanner,
        ctaText: 'Lihat Katalog',
        targetCategory: 'Semua',
        active: true,
        sortOrder: 1,
        createdAt: new Date().toISOString(),
      });
    }

    const prodSnap = await getDocs(query(collection(db, 'products'), limit(1)));
    if (prodSnap.empty) {
      const initialCatalog: Array<{ prod: Omit<ProductItem, 'id'>; cost: number; id: string }> = [
        {
          id: 'prod_kaos_polos_24s',
          cost: 38000,
          prod: {
            sku: 'CSP-KP-24S',
            name: 'Kaos Polos Heavyweight Cotton Combed 24s',
            categoryName: 'Kaos polos',
            kind: 'produk',
            description: 'Kaos polos bahan 100% Cotton Combed 24s gramasi 185gsm, jahitan rantai rapi standar distro, nyaman dipakai harian maupun media sablon.',
            imageUrl: BRAND_ASSETS.kaosPolosImg,
            basePrice: 65000,
            discountPercent: 0,
            stock: 85,
            minStock: 15,
            unit: 'pcs',
            colors: ['Hitam Jet', 'Putih Tulang', 'Abu Misty', 'Charcoal'],
            sleeveTypes: ['Pendek', 'Panjang'],
            sizePrices: { S: 60000, M: 65000, L: 68000, XL: 73000, XXL: 80000 },
            sleeveExtraPrices: { Pendek: 0, Panjang: 12000 },
            notes: 'Tersedia lengan pendek dan panjang',
            active: true,
            published: true,
            soldCount: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        },
        {
          id: 'prod_kaos_sablon_dtf',
          cost: 52000,
          prod: {
            sku: 'CSP-KS-DTF',
            name: 'Kaos Sablon Custom DTF Premium + Combed 24s',
            categoryName: 'Kaos sablon',
            kind: 'produk',
            description: 'Paket kaos Cotton Combed 24s lengkap dengan sablon DTF Premium full color tajam, elastis, tidak mudah retak, bebas desain.',
            imageUrl: BRAND_ASSETS.kaosSablonImg,
            basePrice: 95000,
            discountPercent: 5,
            stock: 60,
            minStock: 10,
            unit: 'pcs',
            colors: ['Hitam Jet', 'Putih', 'Navy', 'Olive'],
            sleeveTypes: ['Pendek', 'Panjang'],
            sizePrices: { S: 90000, M: 95000, L: 98000, XL: 105000, XXL: 115000 },
            sleeveExtraPrices: { Pendek: 0, Panjang: 15000 },
            notes: 'Harga sudah termasuk sablon A3/A4',
            active: true,
            published: true,
            soldCount: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        },
        {
          id: 'prod_hoodie_conspiracy',
          cost: 115000,
          prod: {
            sku: 'CSP-HD-FLC',
            name: 'Hoodie Boxy Heavy Fleece 330gsm',
            categoryName: 'Hoodie',
            kind: 'produk',
            description: 'Hoodie streetwear potongan boxy menggunakan bahan Cotton Fleece 330gsm tebal dan lembut, cocok untuk sablon Plastisol maupun DTF.',
            imageUrl: BRAND_ASSETS.hoodieImg,
            basePrice: 185000,
            discountPercent: 0,
            stock: 32,
            minStock: 8,
            unit: 'pcs',
            colors: ['Charcoal', 'Hitam', 'Abu Tua'],
            sleeveTypes: ['Panjang'],
            sizePrices: { S: 175000, M: 185000, L: 190000, XL: 200000, XXL: 215000 },
            sleeveExtraPrices: { Panjang: 0 },
            notes: 'Siap sablon custom komunitas atau brand',
            active: true,
            published: true,
            soldCount: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        },
        {
          id: 'prod_totebag_raglan',
          cost: 24000,
          prod: {
            sku: 'CSP-TB-RG',
            name: 'Tote Bag Kanvas Tebal & Kaos Raglan Custom',
            categoryName: 'Tote bag',
            kind: 'produk',
            description: 'Tote bag kanvas premium atau kaos raglan 3/4 kombinasi warna dengan hasil sablon presisi untuk merchandise event dan brand.',
            imageUrl: BRAND_ASSETS.totebagImg,
            basePrice: 45000,
            discountPercent: 0,
            stock: 50,
            minStock: 10,
            unit: 'pcs',
            colors: ['Natural Kanvas', 'Putih-Hitam', 'Abu-Hitam'],
            sleeveTypes: ['Pendek', 'Raglan'],
            sizePrices: { S: 42000, M: 45000, L: 48000, XL: 52000, XXL: 58000 },
            sleeveExtraPrices: { Pendek: 0, Raglan: 10000 },
            notes: 'Cocok untuk merchandise & event',
            active: true,
            published: true,
            soldCount: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        },
        {
          id: 'jasa_sablon_plastisol',
          cost: 15000,
          prod: {
            sku: 'CSP-JS-PLS',
            name: 'Jasa Sablon Manual Plastisol (Curing Press)',
            categoryName: 'Sablon manual Plastisol',
            kind: 'jasa',
            description: 'Jasa sablon manual tinta Plastisol kualitas ekspor dengan finishing hot press doff/glossy. Warna solid, tahan cuci bertahun-tahun.',
            imageUrl: BRAND_ASSETS.heroBanner,
            basePrice: 35000,
            discountPercent: 0,
            stock: 999,
            minStock: 10,
            unit: 'jasa',
            colors: ['Custom Warna Sablon'],
            sleeveTypes: ['Pendek', 'Panjang'],
            sizePrices: { S: 32000, M: 35000, L: 35000, XL: 38000, XXL: 42000 },
            sleeveExtraPrices: { Pendek: 0, Panjang: 5000 },
            notes: 'Minimal order sablon manual 12 pcs',
            active: true,
            published: true,
            soldCount: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        },
      ];

      const batch = writeBatch(db);
      for (const item of initialCatalog) {
        batch.set(doc(db, 'products', item.id), item.prod);
        batch.set(doc(db, 'product_costs', item.id), {
          productId: item.id,
          costPrice: item.cost,
          updatedAt: new Date().toISOString(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    console.warn('Initial catalog bootstrap check:', err);
  }
}

export async function saveProduct(
  product: Omit<ProductItem, 'id'> & { id?: string },
  costPrice: number,
  actorName: string
): Promise<string> {
  const id = product.id || makeId('prod');
  const now = new Date().toISOString();
  const payload: Omit<ProductItem, 'id'> = {
    sku: product.sku,
    name: product.name,
    categoryId: product.categoryId || '',
    categoryName: product.categoryName,
    kind: product.kind,
    description: product.description || '',
    imageUrl: product.imageUrl || BRAND_ASSETS.kaosPolosImg,
    basePrice: Number(product.basePrice) || 0,
    discountPercent: Number(product.discountPercent) || 0,
    stock: Number(product.stock) || 0,
    minStock: Number(product.minStock) || 5,
    unit: product.unit || 'pcs',
    colors: product.colors || ['Hitam', 'Putih'],
    sleeveTypes: product.sleeveTypes || ['Pendek', 'Panjang'],
    sizePrices: product.sizePrices || {},
    sleeveExtraPrices: product.sleeveExtraPrices || { Pendek: 0, Panjang: 12000 },
    notes: product.notes || '',
    active: product.active,
    published: product.published,
    soldCount: product.soldCount || 0,
    createdAt: product.createdAt || now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'products', id), payload);
    batch.set(doc(db, 'product_costs', id), {
      productId: id,
      costPrice: Number(costPrice) || 0,
      updatedAt: now,
    });
    await batch.commit();
    await logActivity({
      actorName,
      action: product.id ? 'Ubah Produk/Jasa' : 'Tambah Produk/Jasa',
      targetType: 'products',
      targetId: id,
      details: `${payload.name} (SKU: ${payload.sku})`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
  }
}

export async function deleteProduct(productId: string, actorName: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'products', productId));
    batch.delete(doc(db, 'product_costs', productId));
    await batch.commit();
    await logActivity({
      actorName,
      action: 'Hapus Produk',
      targetType: 'products',
      targetId: productId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

export async function uploadDesignFile(
  file: File,
  folderPath: string,
  maxSizeMb: number
): Promise<{ url: string; fileName: string }> {
  const maxBytes = maxSizeMb * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(`Ukuran file melebihi batas maksimal ${maxSizeMb} MB.`);
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${folderPath}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);
  const snap = await uploadBytes(storageRef, file);
  const url = await getDownloadURL(snap.ref);
  return { url, fileName: file.name };
}

export async function saveOrderWithAccounting(params: {
  order: Omit<OrderRecord, 'id'> & { id?: string };
  initialPaymentMethod?: string;
  actorName: string;
  deductStock: boolean;
}): Promise<string> {
  const { order, initialPaymentMethod, actorName, deductStock } = params;
  const orderId = order.id || makeId('ord');
  const now = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', orderId);
      const existingSnap = await tx.get(orderRef);
      const isNew = !existingSnap.exists();

      if (deductStock && isNew) {
        for (const item of order.items) {
          if (!item.productId) continue;
          const prodRef = doc(db, 'products', item.productId);
          const prodSnap = await tx.get(prodRef);
          if (prodSnap.exists()) {
            const pData = prodSnap.data() as ProductItem;
            if (pData.kind === 'produk') {
              const prevStock = Number(pData.stock || 0);
              const newStock = Math.max(0, prevStock - item.quantity);
              tx.update(prodRef, {
                stock: newStock,
                soldCount: Number(pData.soldCount || 0) + item.quantity,
                updatedAt: now,
              });
              const movRef = doc(db, 'inventory_movements', makeId('mov'));
              tx.set(movRef, {
                productId: item.productId,
                productName: item.name,
                type: 'keluar',
                quantityChange: -item.quantity,
                previousStock: prevStock,
                newStock,
                reason: `Penjualan ${order.orderNumber}`,
                referenceId: orderId,
                createdBy: actorName,
                createdAt: now,
              } satisfies Omit<InventoryMovement, 'id'>);
            }
          }
        }
      }

      tx.set(orderRef, {
        ...order,
        createdAt: order.createdAt || now,
        updatedAt: now,
      });

      if (isNew) {
        const histRef = doc(db, 'order_status_history', makeId('hist'));
        tx.set(histRef, {
          orderId,
          customerUid: order.customerUid || '',
          fromStatus: '',
          toStatus: order.status,
          changedBy: actorName,
          note: order.source === 'customer' ? 'Pesanan dibuat dari Toko Online' : 'Pesanan dibuat oleh Admin',
          createdAt: now,
        } satisfies Omit<OrderStatusHistory, 'id'>);

        if (order.paidAmount > 0 && order.source === 'admin') {
          const payType: PaymentRecord['type'] = order.paidAmount >= order.totalAmount ? 'Pelunasan' : 'DP';
          const payRef = doc(db, 'payments', makeId('pay'));
          tx.set(payRef, {
            orderId,
            orderNumber: order.orderNumber,
            customerId: order.customerId || '',
            customerUid: order.customerUid || '',
            customerName: order.customerName,
            type: payType,
            amount: order.paidAmount,
            method: initialPaymentMethod || order.paymentMethod || 'Tunai',
            note: `Pembayaran awal ${payType} ${order.orderNumber}`,
            recordedBy: actorName,
            createdAt: now,
          } satisfies Omit<PaymentRecord, 'id'>);

          const cashRef = doc(db, 'cash_transactions', makeId('cash'));
          tx.set(cashRef, {
            date: order.orderDate || todayIsoDate(),
            type: 'masuk',
            category: payType === 'DP' ? 'Pembayaran DP' : 'Pelunasan Pesanan',
            amount: order.paidAmount,
            description: `${payType} pesanan ${order.orderNumber} (${order.customerName})`,
            referenceId: orderId,
            paymentMethod: initialPaymentMethod || order.paymentMethod || 'Tunai',
            createdBy: actorName,
            createdAt: now,
          } satisfies Omit<CashTransaction, 'id'>);
        }
      }
    });

    if (order.source === 'customer') {
      await setDoc(doc(db, 'notifications', makeId('notif')), {
        targetRole: 'admin',
        title: `Pesanan Baru ${order.orderNumber}`,
        message: `${order.customerName} memesan ${order.items.length} item senilai Rp ${order.totalAmount.toLocaleString('id-ID')}.`,
        type: 'order',
        read: false,
        createdAt: now,
      } satisfies Omit<NotificationItem, 'id'>);
    }

    await logActivity({
      actorUid: order.customerUid,
      actorName,
      action: order.id ? 'Perbarui Pesanan' : 'Buat Pesanan',
      targetType: 'orders',
      targetId: orderId,
      details: `${order.orderNumber} — ${order.customerName} (Total: ${order.totalAmount})`,
    });

    return orderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function updateOrderStatus(
  order: OrderRecord,
  newStatus: OrderStatus,
  actorName: string,
  note = ''
): Promise<void> {
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', order.id), {
      status: newStatus,
      updatedAt: now,
    });
    batch.set(doc(db, 'order_status_history', makeId('hist')), {
      orderId: order.id,
      customerUid: order.customerUid || '',
      fromStatus: order.status,
      toStatus: newStatus,
      changedBy: actorName,
      note: note || `Status diubah ke ${newStatus}`,
      createdAt: now,
    } satisfies Omit<OrderStatusHistory, 'id'>);
    if (order.customerUid) {
      batch.set(doc(db, 'notifications', makeId('notif')), {
        targetRole: 'customer',
        uid: order.customerUid,
        title: `Status Pesanan ${order.orderNumber}`,
        message: `Pesanan Anda kini berstatus: ${newStatus}`,
        type: 'status',
        read: false,
        createdAt: now,
      } satisfies Omit<NotificationItem, 'id'>);
    }
    await batch.commit();
    await logActivity({
      actorName,
      action: 'Ubah Status Pesanan',
      targetType: 'orders',
      targetId: order.id,
      details: `${order.orderNumber}: ${order.status} -> ${newStatus}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function recordOrderPayment(params: {
  order: OrderRecord;
  type: PaymentRecord['type'];
  amount: number;
  method: string;
  note: string;
  actorName: string;
}): Promise<void> {
  const { order, type, amount, method, note, actorName } = params;
  const now = new Date().toISOString();
  const cleanAmount = Math.max(0, Math.round(amount));

  try {
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', order.id);
      const snap = await tx.get(orderRef);
      if (!snap.exists()) throw new Error('Pesanan tidak ditemukan');
      const current = snap.data() as OrderRecord;

      let newPaid = Number(current.paidAmount || 0);
      if (type === 'Refund') {
        newPaid = Math.max(0, newPaid - cleanAmount);
      } else {
        newPaid = Math.min(current.totalAmount, newPaid + cleanAmount);
      }

      const newRemaining = Math.max(0, current.totalAmount - newPaid);
      let newPaymentStatus: PaymentStatus = 'Belum Dibayar';
      if (newPaid <= 0) {
        newPaymentStatus = 'Belum Dibayar';
      } else if (newRemaining === 0) {
        newPaymentStatus = 'Lunas';
      } else if (type === 'DP' && Number(current.paidAmount || 0) === 0) {
        newPaymentStatus = 'DP';
      } else {
        newPaymentStatus = 'Dibayar Sebagian';
      }

      tx.update(orderRef, {
        paidAmount: newPaid,
        remainingDebt: newRemaining,
        paymentStatus: newPaymentStatus,
        paymentMethod: method,
        updatedAt: now,
      });

      tx.set(doc(db, 'payments', makeId('pay')), {
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerId: order.customerId || '',
        customerUid: order.customerUid || '',
        customerName: order.customerName,
        type,
        amount: cleanAmount,
        method,
        note,
        recordedBy: actorName,
        createdAt: now,
      } satisfies Omit<PaymentRecord, 'id'>);

      tx.set(doc(db, 'cash_transactions', makeId('cash')), {
        date: todayIsoDate(),
        type: type === 'Refund' ? 'keluar' : 'masuk',
        category:
          type === 'DP'
            ? 'Pembayaran DP'
            : type === 'Refund'
              ? 'Pengembalian Dana'
              : 'Pelunasan Pesanan',
        amount: cleanAmount,
        description: `${type} ${order.orderNumber} (${order.customerName})`,
        referenceId: order.id,
        paymentMethod: method,
        createdBy: actorName,
        createdAt: now,
      } satisfies Omit<CashTransaction, 'id'>);
    });

    await logActivity({
      actorName,
      action: `Catat Pembayaran (${type})`,
      targetType: 'orders',
      targetId: order.id,
      details: `${order.orderNumber} — Rp ${cleanAmount.toLocaleString('id-ID')}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payments/${order.id}`);
  }
}

export async function recordSupplierPurchase(
  purchase: Omit<PurchaseRecord, 'id'>,
  actorName: string
): Promise<string> {
  const purchaseId = makeId('pur');
  const now = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      if (purchase.productId) {
        const prodRef = doc(db, 'products', purchase.productId);
        const prodSnap = await tx.get(prodRef);
        if (prodSnap.exists()) {
          const pData = prodSnap.data() as ProductItem;
          const prevStock = Number(pData.stock || 0);
          const newStock = prevStock + Number(purchase.quantity);
          tx.update(prodRef, { stock: newStock, updatedAt: now });
          tx.set(doc(db, 'inventory_movements', makeId('mov')), {
            productId: purchase.productId,
            productName: pData.name,
            type: 'masuk',
            quantityChange: Number(purchase.quantity),
            previousStock: prevStock,
            newStock,
            reason: `Pembelian Supplier ${purchase.purchaseNumber}`,
            referenceId: purchaseId,
            createdBy: actorName,
            createdAt: now,
          } satisfies Omit<InventoryMovement, 'id'>);
        }
      }

      tx.set(doc(db, 'purchases', purchaseId), {
        ...purchase,
        createdAt: now,
      });

      if (purchase.paymentStatus === 'Lunas') {
        tx.set(doc(db, 'cash_transactions', makeId('cash')), {
          date: purchase.purchaseDate || todayIsoDate(),
          type: 'keluar',
          category: 'Pembelian Bahan',
          amount: Number(purchase.totalCost),
          description: `Pembelian ${purchase.itemName} (${purchase.quantity}x) — ${purchase.supplierName || 'Supplier'}`,
          referenceId: purchaseId,
          paymentMethod: purchase.paymentMethod || 'Tunai',
          createdBy: actorName,
          createdAt: now,
        } satisfies Omit<CashTransaction, 'id'>);
      }
    });

    await logActivity({
      actorName,
      action: 'Catat Pembelian Supplier',
      targetType: 'purchases',
      targetId: purchaseId,
      details: `${purchase.itemName} (${purchase.quantity} pcs) — Rp ${purchase.totalCost.toLocaleString('id-ID')}`,
    });
    return purchaseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `purchases/${purchaseId}`);
  }
}

export async function adjustProductStock(
  product: ProductItem,
  newStockValue: number,
  reason: string,
  actorName: string
): Promise<void> {
  const now = new Date().toISOString();
  const cleanStock = Math.max(0, Math.round(newStockValue));

  try {
    await runTransaction(db, async (tx) => {
      const prodRef = doc(db, 'products', product.id);
      const snap = await tx.get(prodRef);
      if (!snap.exists()) throw new Error('Produk tidak ditemukan');
      const prevStock = Number((snap.data() as ProductItem).stock || 0);
      const diff = cleanStock - prevStock;

      tx.update(prodRef, { stock: cleanStock, updatedAt: now });
      tx.set(doc(db, 'inventory_movements', makeId('mov')), {
        productId: product.id,
        productName: product.name,
        type: 'penyesuaian',
        quantityChange: diff,
        previousStock: prevStock,
        newStock: cleanStock,
        reason,
        createdBy: actorName,
        createdAt: now,
      } satisfies Omit<InventoryMovement, 'id'>);
    });

    await logActivity({
      actorName,
      action: 'Penyesuaian Stok',
      targetType: 'products',
      targetId: product.id,
      details: `${product.name}: ${product.stock} -> ${cleanStock} (${reason})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${product.id}`);
  }
}

export async function upsertCustomerFromProfile(profile: UserProfile): Promise<void> {
  try {
    const q = query(collection(db, 'customers'), where('uid', '==', profile.uid), limit(1));
    const snap = await getDocs(q);
    const now = new Date().toISOString();

    if (snap.empty) {
      const custId = `cust_${profile.uid}`;
      await setDoc(doc(db, 'customers', custId), {
        uid: profile.uid,
        username: profile.username,
        name: profile.fullName,
        phone: profile.phone,
        email: profile.email || '',
        address: profile.address || '',
        province: profile.province || '',
        regency: profile.regency || '',
        district: profile.district || '',
        village: profile.village || '',
        postalCode: profile.postalCode || '',
        totalSpent: 0,
        totalDebt: 0,
        status: 'Aktif',
        registeredAt: now,
        updatedAt: now,
      } satisfies Omit<CustomerRecord, 'id'>);
    } else {
      const existingDoc = snap.docs[0];
      await updateDoc(existingDoc.ref, {
        name: profile.fullName,
        phone: profile.phone,
        email: profile.email || '',
        address: profile.address || '',
        province: profile.province || '',
        regency: profile.regency || '',
        district: profile.district || '',
        village: profile.village || '',
        postalCode: profile.postalCode || '',
        updatedAt: now,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'customers');
  }
}

export async function saveCashTransaction(txData: Omit<CashTransaction, 'id'>, actorName: string): Promise<string> {
  const id = makeId('cash');
  try {
    await setDoc(doc(db, 'cash_transactions', id), {
      ...txData,
      createdBy: actorName,
      createdAt: new Date().toISOString(),
    });
    await logActivity({
      actorName,
      action: `Catat Kas ${txData.type === 'masuk' ? 'Masuk' : 'Keluar'}`,
      targetType: 'cash_transactions',
      targetId: id,
      details: `${txData.category}: Rp ${txData.amount.toLocaleString('id-ID')}`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `cash_transactions/${id}`);
  }
}

export async function saveSupplier(supplier: Omit<Supplier, 'id'> & { id?: string }): Promise<string> {
  const id = supplier.id || makeId('sup');
  try {
    await setDoc(doc(db, 'suppliers', id), {
      name: supplier.name,
      contactPerson: supplier.contactPerson || '',
      phone: supplier.phone,
      address: supplier.address || '',
      category: supplier.category || '',
      notes: supplier.notes || '',
      createdAt: supplier.createdAt || new Date().toISOString(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `suppliers/${id}`);
  }
}

export async function deleteDocSafe(collectionName: string, docId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, collectionName, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${docId}`);
  }
}

export async function submitPasswordResetTicket(data: Omit<PasswordResetRequest, 'id' | 'status'>): Promise<string> {
  const id = makeId('rst');
  try {
    await setDoc(doc(db, 'password_reset_requests', id), {
      ...data,
      status: 'Menunggu',
      createdAt: new Date().toISOString(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `password_reset_requests/${id}`);
  }
}

export async function saveAdminAccount(account: AdminAccount, actorName: string): Promise<void> {
  const now = new Date().toISOString();
  try {
    await setDoc(doc(db, 'admins', account.uid), {
      ...account,
      role: 'admin',
      updatedAt: now,
      createdAt: account.createdAt || now,
    });
    await logActivity({
      actorName,
      action: 'Simpan Akun Admin',
      targetType: 'admins',
      targetId: account.uid,
      details: `${account.displayName} (${account.username})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${account.uid}`);
  }
}

export async function saveStoreSettings(settings: StoreSettings, actorName: string): Promise<void> {
  try {
    await setDoc(doc(db, 'store_settings', 'main'), {
      ...settings,
      updatedAt: new Date().toISOString(),
    });
    await logActivity({
      actorName,
      action: 'Perbarui Pengaturan Toko',
      targetType: 'store_settings',
      targetId: 'main',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'store_settings/main');
  }
}

export async function saveBanner(banner: Omit<Banner, 'id'> & { id?: string }): Promise<string> {
  const id = banner.id || makeId('ban');
  try {
    await setDoc(doc(db, 'banners', id), {
      title: banner.title,
      subtitle: banner.subtitle || '',
      imageUrl: banner.imageUrl || BRAND_ASSETS.heroBanner,
      ctaText: banner.ctaText || 'Belanja Sekarang',
      targetCategory: banner.targetCategory || 'Semua',
      active: banner.active,
      sortOrder: banner.sortOrder || 1,
      createdAt: banner.createdAt || new Date().toISOString(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `banners/${id}`);
  }
}

export async function saveCategory(cat: Omit<ProductCategory, 'id'> & { id?: string }): Promise<string> {
  const id = cat.id || `cat_${cat.slug}`;
  try {
    await setDoc(doc(db, 'product_categories', id), {
      name: cat.name,
      type: cat.type,
      slug: cat.slug,
      sortOrder: cat.sortOrder || 1,
      active: cat.active,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `product_categories/${id}`);
  }
}
