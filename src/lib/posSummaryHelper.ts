import { supabase } from './supabase';

export interface PosTransactionCacheItem {
  id: string;
  store_id?: string;
  timestamp?: string;
  created_at?: string;
  items?: any[];
  subtotal?: number;
  diskonTotal?: number;
  diskon_total?: number;
  grandTotal?: number;
  grand_total?: number;
  metodeBayar?: 'TUNAI' | 'QRIS' | string;
  metode_bayar?: 'TUNAI' | 'QRIS' | string;
  uangDiterima?: number;
  kembalian?: number;
  kasir?: string;
}

export interface PosMainAppSummary {
  totalTxCount: number;
  totalQty: number;
  totalOmset: number;
  totalCashAmount: number;
  totalQrisAmount: number;
  totalProfit: number;
}

export function getPosStoreCacheKey(storeId: string): string {
  const safe = storeId && storeId.trim() ? storeId.trim() : 'default';
  return `alphaPro_${safe}_pos_transactions_cache`;
}

export function savePosTransactionsToStoreCache(storeId: string, rows: PosTransactionCacheItem[]): void {
  if (!storeId || storeId === 'all') return;
  try {
    const normalized = rows.map(r => ({ ...r, store_id: r.store_id || storeId }));
    localStorage.setItem(getPosStoreCacheKey(storeId), JSON.stringify(normalized));
  } catch {
    // ignore
  }
}

export async function fetchPosTransactionsFromCloud(storeId: string): Promise<PosTransactionCacheItem[] | null> {
  if (!storeId || storeId === 'all') return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  try {
    const { data, error } = await supabase
      .from('pos_transactions')
      .select('*')
      .eq('store_id', storeId)
      .order('created_at', { ascending: false })
      .limit(500);
    if (error || !data) return null;
    const mapped: PosTransactionCacheItem[] = data.map((r: any) => ({
      id: r.id,
      store_id: r.store_id || storeId,
      timestamp: r.created_at,
      created_at: r.created_at,
      items: Array.isArray(r.items) ? r.items : [],
      subtotal: Number(r.subtotal) || 0,
      diskonTotal: Number(r.diskon_total) || 0,
      grandTotal: Number(r.grand_total) || 0,
      metodeBayar: r.metode_bayar || 'TUNAI',
      uangDiterima: Number(r.uang_diterima) || 0,
      kembalian: Number(r.kembalian) || 0,
      kasir: r.kasir || 'Kasir',
    }));
    savePosTransactionsToStoreCache(storeId, mapped);
    return mapped;
  } catch {
    return null;
  }
}

function getLocalDateYmdFromIso(isoOrDate?: string): string {
  if (!isoOrDate) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) return isoOrDate;
  try {
    const d = new Date(isoOrDate);
    if (Number.isNaN(d.getTime())) return String(isoOrDate).slice(0, 10);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().split('T')[0];
  } catch {
    return String(isoOrDate).slice(0, 10);
  }
}

function matchPosKasir(
  kasirField: string | undefined,
  targetKasir: string | null | undefined,
  kasirList?: Record<string, { name?: string }>,
  fallbackName?: string
): boolean {
  if (!targetKasir || targetKasir === 'Semua') return true;
  const targetLower = targetKasir.trim().toLowerCase();
  const displayName = (kasirList?.[targetKasir]?.name || fallbackName || '').trim().toLowerCase();
  const rowKasir = (kasirField || '').trim().toLowerCase();
  if (!rowKasir) return false;
  return rowKasir === targetLower || (displayName !== '' && rowKasir === displayName);
}

/**
 * Ringkasan transaksi POS Kasir per toko & tanggal (real-time Tunai vs QRIS).
 */
export function computePosKasirMainAppSummary(params: {
  storeId: string;
  dateStr: string;
  targetKasir?: string | null;
  kasirList?: Record<string, { name?: string }>;
  fallbackCashierName?: string;
  rowsOverride?: PosTransactionCacheItem[];
}): PosMainAppSummary {
  const result: PosMainAppSummary = {
    totalTxCount: 0,
    totalQty: 0,
    totalOmset: 0,
    totalCashAmount: 0,
    totalQrisAmount: 0,
    totalProfit: 0,
  };

  if (!params.storeId || params.storeId === 'all') return result;

  const byId = new Map<string, PosTransactionCacheItem>();
  const ingest = (list: PosTransactionCacheItem[], onlyMatchingStore: boolean) => {
    list.forEach(item => {
      if (!item || !item.id) return;
      if (onlyMatchingStore && item.store_id && item.store_id !== params.storeId) return;
      if (!byId.has(item.id)) byId.set(item.id, item);
    });
  };

  if (params.rowsOverride && params.rowsOverride.length > 0) {
    ingest(params.rowsOverride, true);
  } else {
    try {
      const storeRaw = localStorage.getItem(getPosStoreCacheKey(params.storeId));
      if (storeRaw) ingest(JSON.parse(storeRaw), true);
    } catch {
      // ignore
    }
    try {
      const legacyRaw = localStorage.getItem('alphaPro_pos_transactions');
      if (legacyRaw) {
        const legacyRows: PosTransactionCacheItem[] = JSON.parse(legacyRaw);
        // Gunakan cache global hanya untuk item yang jelas milik toko ini (atau jika cache toko kosong)
        ingest(
          legacyRows.filter(r => (r.store_id ? r.store_id === params.storeId : byId.size === 0)),
          false
        );
      }
    } catch {
      // ignore
    }
  }

  byId.forEach(row => {
    const rowDate = getLocalDateYmdFromIso(row.timestamp || row.created_at);
    if (rowDate !== params.dateStr) return;

    if (!matchPosKasir(row.kasir, params.targetKasir, params.kasirList, params.fallbackCashierName)) {
      return;
    }

    const total = Number(row.grandTotal ?? row.grand_total) || 0;
    const method = String(row.metodeBayar ?? row.metode_bayar ?? 'TUNAI').toUpperCase();

    result.totalTxCount += 1;
    result.totalOmset += total;
    if (method === 'QRIS') {
      result.totalQrisAmount += total;
    } else {
      result.totalCashAmount += total;
    }

    const items = Array.isArray(row.items) ? row.items : [];
    items.forEach(it => {
      const qty = Math.max(0, Number(it?.qty) || 0);
      result.totalQty += qty;
      const sell = Number(it?.product?.harga ?? it?.harga) || 0;
      const cost = Number(it?.product?.harga_modal ?? it?.harga_modal) || 0;
      const disc = Number(it?.diskon) || 0;
      if (cost > 0 && qty > 0) {
        result.totalProfit += sell * qty - disc - cost * qty;
      }
    });
  });

  return result;
}

