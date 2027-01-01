import { formatRupiah, getLocalDateString, getLocalISOString } from '../../lib/utils';
import { matchVoucherHandoverKasir } from '../../lib/categoryHelper';
import { callGeminiAPI } from '../../lib/botEngine';
import type {
  PaketDataActiveShift,
  PaketDataAfterClosingSale,
  PaketDataAuditCategory,
  PaketDataAuditLog,
  PaketDataAuditLogMetadata,
  PaketDataCategory,
  PaketDataClosingItem,
  PaketDataClosingRecord,
  PaketDataDataset,
  PaketDataLogoSlot,
  PaketDataOperator,
  PaketDataPendingAbsen,
  PaketDataProduct,
  PaketDataProductTimelineEvent,
  PaketDataQrisSale,
  PaketDataStockEntry,
  BulkParsedProductDraft,
} from './types';

/**
 * Rancangan namespace/schema khusus di Supabase nanti (100% terpisah dari tabel utama & Voucher lama).
 * Saat siap migrasi online, Storage Adapter ini cukup diarahkan ke schema/tabel di bawah.
 */
export const PAKET_DATA_SUPABASE_SCHEMA = 'paket_data';
export const PAKET_DATA_SUPABASE_TABLES = {
  products: 'paket_data.products',
  stockEntries: 'paket_data.stock_entries',
  activeShift: 'paket_data.active_shifts',
  qrisSales: 'paket_data.qris_sales',
  closings: 'paket_data.shift_closings',
  afterClosingSales: 'paket_data.after_closing_sales',
  auditLogs: 'paket_data.audit_logs',
  storeSettings: 'paket_data.store_settings',
} as const;

const STORAGE_PREFIX = 'alpha_paket_data';

function getStorageKey(storeId: string, bucket: keyof PaketDataDataset): string {
  const safeStore = storeId && storeId.trim() ? storeId.trim() : 'default';
  return `${STORAGE_PREFIX}_${safeStore}_${bucket}`;
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('PaketData localStorage write failed:', err);
  }
}

export function generatePaketDataId(prefix = 'PD'): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export const PAKET_DATA_CATEGORIES: PaketDataCategory[] = [
  'Voucher',
  'Perdana',
  'Pulsa',
  'Lainnya',
];

export function normalizePaketDataCategory(raw?: string): PaketDataCategory {
  const clean = (raw || '').trim().toLowerCase();
  if (clean === 'perdana' || clean.includes('perdana') || clean.includes('kartu')) return 'Perdana';
  if (clean === 'pulsa') return 'Pulsa';
  if (clean === 'lainnya') return 'Lainnya';
  // Legacy 'Paket Data', 'Voucher Fisik', 'Voucher', atau kosong -> default 'Voucher'
  return 'Voucher';
}

export function loadPaketDataDataset(storeId: string): PaketDataDataset {
  const rawProducts = safeReadJson<PaketDataProduct[]>(getStorageKey(storeId, 'products'), []);
  const products = rawProducts.map(p => ({
    ...p,
    category: normalizePaketDataCategory(p.category),
  }));
  return {
    products,
    stockEntries: safeReadJson<PaketDataStockEntry[]>(getStorageKey(storeId, 'stockEntries'), []),
    qrisSales: safeReadJson<PaketDataQrisSale[]>(getStorageKey(storeId, 'qrisSales'), []),
    closings: safeReadJson<PaketDataClosingRecord[]>(getStorageKey(storeId, 'closings'), []),
    afterClosingSales: safeReadJson<PaketDataAfterClosingSale[]>(getStorageKey(storeId, 'afterClosingSales'), []),
    auditLogs: safeReadJson<PaketDataAuditLog[]>(getStorageKey(storeId, 'auditLogs'), []),
    activeShift: safeReadJson<PaketDataActiveShift | null>(getStorageKey(storeId, 'activeShift'), null),
  };
}

export const PAKET_DATA_LOGO_UPDATED_EVENT = 'paketDataLogosUpdated';
let activeLogoStoreId = 'default';

export function getPendingShift2Id(dateStr: string): string {
  return `PENDING_SHIFT_2_${dateStr}`;
}

export function setActivePaketDataLogoStore(storeId: string): void {
  const safeStore = storeId && storeId.trim() ? storeId.trim() : 'default';
  activeLogoStoreId = safeStore;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}_active_logo_store`, safeStore);
  } catch {
    // ignore storage quota
  }
}

export function getActivePaketDataLogoStore(): string {
  try {
    return localStorage.getItem(`${STORAGE_PREFIX}_active_logo_store`) || activeLogoStoreId || 'default';
  } catch {
    return activeLogoStoreId || 'default';
  }
}

export function loadPaketDataCustomLogos(
  storeId?: string
): Partial<Record<PaketDataLogoSlot, string>> {
  const targetStore = storeId && storeId.trim() ? storeId.trim() : getActivePaketDataLogoStore();
  return safeReadJson<Partial<Record<PaketDataLogoSlot, string>>>(
    `${STORAGE_PREFIX}_${targetStore}_customLogos`,
    {}
  );
}

export function savePaketDataCustomLogo(
  storeId: string,
  slot: PaketDataLogoSlot,
  dataUrl: string | null
): Partial<Record<PaketDataLogoSlot, string>> {
  const safeStore = storeId && storeId.trim() ? storeId.trim() : 'default';
  const current = loadPaketDataCustomLogos(safeStore);
  const next = { ...current };
  if (dataUrl) {
    next[slot] = dataUrl;
  } else {
    delete next[slot];
  }
  safeWriteJson(`${STORAGE_PREFIX}_${safeStore}_customLogos`, next);
  try {
    window.dispatchEvent(new CustomEvent(PAKET_DATA_LOGO_UPDATED_EVENT, { detail: { storeId: safeStore } }));
  } catch {
    // ignore
  }
  return next;
}

export function resolveOperatorLogoSlot(
  operator: string,
  productName = '',
  _category = ''
): PaketDataLogoSlot {
  const opLower = (operator || '').toLowerCase();
  const nameLower = (productName || '').toLowerCase();
  const combined = `${opLower} ${nameLower}`;
  if (combined.includes('by.u') || /\bbyu\b/.test(combined)) return 'byu';
  if (combined.includes('im3')) return 'im3';
  if (opLower.includes('indosat') || opLower.includes('isat')) return 'indosat';
  if (opLower.includes('telkomsel') || opLower.includes('tsel')) return 'telkomsel';
  if (opLower.includes('xl')) return 'xl';
  if (opLower.includes('axis')) return 'axis';
  if (opLower.includes('tri') || opLower === '3') return 'tri';
  if (opLower.includes('smartfren') || opLower.includes('smart')) return 'smartfren';
  return 'lainnya';
}

export function markPaketDataAbsenPendingOpen(
  storeId: string,
  cashierName: string,
  shiftName: string
): void {
  const safeStore = storeId && storeId.trim() ? storeId.trim() : 'default';
  const payload: PaketDataPendingAbsen = {
    date: getLocalDateString(),
    cashierName: cashierName || 'Kasir',
    shiftName: shiftName || 'Shift 1 (Pagi)',
    timestamp: getLocalISOString(),
  };
  safeWriteJson(`${STORAGE_PREFIX}_${safeStore}_pendingAbsen`, payload);
}

export function readPaketDataAbsenPendingOpen(storeId: string): PaketDataPendingAbsen | null {
  const safeStore = storeId && storeId.trim() ? storeId.trim() : 'default';
  const payload = safeReadJson<PaketDataPendingAbsen | null>(
    `${STORAGE_PREFIX}_${safeStore}_pendingAbsen`,
    null
  );
  if (!payload || payload.date !== getLocalDateString()) return null;
  return payload;
}

export function clearPaketDataAbsenPendingOpen(storeId: string): void {
  const safeStore = storeId && storeId.trim() ? storeId.trim() : 'default';
  try {
    localStorage.removeItem(`${STORAGE_PREFIX}_${safeStore}_pendingAbsen`);
  } catch {
    // ignore
  }
}

/**
 * Ubah label shift dari login/absensi ('PAGI' | 'SIANG' | 'MALAM' atau teks bebas)
 * menjadi pasangan shiftNumber & shiftName yang seragam di modul Paket Data.
 */
export function resolvePaketDataShiftFromName(rawShift?: string): {
  shiftNumber: 1 | 2 | 3;
  shiftName: string;
} {
  const raw = (rawShift || '').trim();
  if (/malam|3/i.test(raw)) {
    return { shiftNumber: 3, shiftName: 'Shift 3 (Malam)' };
  }
  if (/siang|sore|2/i.test(raw)) {
    return { shiftNumber: 2, shiftName: 'Shift 2 (Siang)' };
  }
  return { shiftNumber: 1, shiftName: 'Shift 1 (Pagi)' };
}

/**
 * Baca sumber shift aktif milik akun kasir yang sedang login hari ini.
 */
export function readPaketDataLoginShiftRaw(storeId: string, username?: string): string {
  try {
    const activeShiftSaved = localStorage.getItem('alphaPro_active_shift');
    if (activeShiftSaved && activeShiftSaved.trim()) return activeShiftSaved.trim();

    const safeStore = storeId && storeId.trim() ? storeId.trim() : 'default';
    const today = getLocalDateString();
    if (username && username.trim()) {
      const storeAbsens = safeReadJson<Record<string, { date?: string; shift?: string }>>(
        `alphaPro_${safeStore}_absen_harian`,
        {}
      );
      const fromStore = storeAbsens[username];
      if (fromStore?.date === today && fromStore.shift) return fromStore.shift;

      const legacyAbsens = safeReadJson<Record<string, { date?: string; shift?: string }>>(
        'alphaPro_absen_harian',
        {}
      );
      const fromLegacy = legacyAbsens[username];
      if (fromLegacy?.date === today && fromLegacy.shift) return fromLegacy.shift;
    }

    const pending = readPaketDataAbsenPendingOpen(safeStore);
    if (pending?.shiftName) return pending.shiftName;

    const tempShift = localStorage.getItem('alphaPro_temp_shift');
    if (tempShift && tempShift.trim()) return tempShift.trim();
  } catch {
    // ignore
  }
  return '';
}

export function savePaketDataBucket<K extends keyof PaketDataDataset>(
  storeId: string,
  bucket: K,
  value: PaketDataDataset[K]
): void {
  safeWriteJson(getStorageKey(storeId, bucket), value);
}

/**
 * Jika toko lupa di-closing kemarin dan hari sudah berganti, tutup otomatis shift kemarin
 * agar transaksi kemarin aman tercatat dan hari ini toko mulai dalam status TUTUP (wajib Buka Toko).
 */
export function rolloverExpiredPaketDataShift(
  storeId: string,
  dataset: PaketDataDataset
): { dataset: PaketDataDataset; rolledOver: boolean } {
  const todayStr = getLocalDateString();
  const shift = dataset.activeShift;
  if (!shift || shift.status !== 'OPEN' || shift.date >= todayStr) {
    return { dataset, rolledOver: false };
  }

  const now = getLocalISOString();
  const shiftQris = dataset.qrisSales.filter(q => q.shiftId === shift.id);
  const qrisMap: Record<string, number> = {};
  shiftQris.forEach(q => {
    qrisMap[q.productId] = (qrisMap[q.productId] || 0) + q.qty;
  });

  const items: PaketDataClosingItem[] = [];
  const finalStockMap: Record<string, number> = {};
  let totalInitialStock = 0;
  let totalIncomingStock = 0;
  let totalFinalStock = 0;
  let totalSoldPcs = 0;
  let totalCashPcs = 0;
  let totalQrisPcs = 0;
  let totalOmset = 0;
  let totalModalHpp = 0;
  let qrisAmount = 0;
  let cashExpected = 0;

  dataset.products
    .filter(p => !p.isHidden)
    .forEach(p => {
      const calc = computeShiftOpnameRow({
        initialStock: shift.initialStocks[p.id] ?? p.currentStock,
        incomingStock: shift.incomingStocks[p.id] || 0,
        qrisPcs: qrisMap[p.id] || 0,
        finalPhysicalInput: shift.finalInputs[p.id],
        costPrice: p.costPrice,
        sellingPrice: p.sellingPrice,
      });

      finalStockMap[p.id] = calc.finalStock;
      totalInitialStock += calc.initialStock;
      totalIncomingStock += calc.incomingStock;
      totalFinalStock += calc.finalStock;
      totalSoldPcs += calc.soldPcs;
      totalCashPcs += calc.cashPcs;
      totalQrisPcs += calc.qrisPcs;
      totalOmset += calc.totalOmset;
      totalModalHpp += calc.totalCost;
      qrisAmount += calc.qrisAmount;
      cashExpected += calc.cashAmount;

      if (calc.soldPcs > 0 || calc.incomingStock > 0) {
        items.push({
          productId: p.id,
          productName: p.name,
          operator: p.operator,
          costPrice: p.costPrice,
          sellingPrice: p.sellingPrice,
          initialStock: calc.initialStock,
          incomingStock: calc.incomingStock,
          finalStock: calc.finalStock,
          soldPcs: calc.soldPcs,
          qrisPcs: calc.qrisPcs,
          cashPcs: calc.cashPcs,
          qrisAmount: calc.qrisAmount,
          cashAmount: calc.cashAmount,
          totalOmset: calc.totalOmset,
          totalCost: calc.totalCost,
          profit: calc.profit,
        });
      }
    });

  const closingId = generatePaketDataId('CLS');
  const closingRecord: PaketDataClosingRecord = {
    id: closingId,
    storeId,
    shiftNumber: shift.shiftNumber,
    shiftName: shift.shiftName,
    date: shift.date,
    timestamp: now,
    cashierFromName: shift.openedBy,
    cashierToName: 'Tutup Otomatis (Ganti Hari)',
    totalInitialStock,
    totalIncomingStock,
    totalFinalStock,
    totalSoldPcs,
    totalCashPcs,
    totalQrisPcs,
    totalOmset,
    totalModalHpp,
    totalLabaBersih: totalOmset - totalModalHpp,
    qrisAmount,
    cashExpected,
    cashPhysical: cashExpected,
    cashDifference: 0,
    isLocked: true,
    note: 'Ditutup otomatis saat berganti hari',
    items,
  };

  const nextClosings = [closingRecord, ...dataset.closings];
  savePaketDataBucket(storeId, 'closings', nextClosings);

  const nextProducts = dataset.products.map(p =>
    finalStockMap[p.id] !== undefined
      ? { ...p, currentStock: finalStockMap[p.id], updatedAt: now }
      : p
  );
  savePaketDataBucket(storeId, 'products', nextProducts);

  const closedShift: PaketDataActiveShift = {
    ...shift,
    status: 'CLOSED',
    closedAt: now,
    closingId,
  };
  savePaketDataBucket(storeId, 'activeShift', closedShift);

  const nextLogs = appendAuditLog(
    storeId,
    dataset.auditLogs,
    'closing',
    `Tutup Otomatis (${shift.shiftName})`,
    `Berganti hari dari ${shift.date} → ${todayStr}. Terjual ${totalSoldPcs} pcs (Cash ${formatRupiah(cashExpected).replace(',00', '')} | QRIS ${formatRupiah(qrisAmount).replace(',00', '')}).`,
    'Sistem'
  );

  return {
    dataset: {
      ...dataset,
      products: nextProducts,
      closings: nextClosings,
      activeShift: closedShift,
      auditLogs: nextLogs,
    },
    rolledOver: true,
  };
}

export function appendAuditLog(
  storeId: string,
  existingLogs: PaketDataAuditLog[],
  category: PaketDataAuditCategory,
  title: string,
  detail: string,
  actorName: string,
  productId?: string,
  metadata?: PaketDataAuditLogMetadata
): PaketDataAuditLog[] {
  const entry: PaketDataAuditLog = {
    id: generatePaketDataId('LOG'),
    storeId,
    category,
    ...(productId ? { productId } : {}),
    title,
    detail,
    actorName: actorName || 'Owner',
    date: getLocalDateString(),
    timestamp: getLocalISOString(),
    ...(metadata ? { metadata } : {}),
  };
  const next = [entry, ...existingLogs].slice(0, 1000);
  savePaketDataBucket(storeId, 'auditLogs', next);
  return next;
}

/**
 * Deteksi operator otomatis berdasarkan kata kunci umum nama produk konter.
 */
export function detectOperatorFromName(name: string): PaketDataOperator {
  const upper = (name || '').toUpperCase();
  if (/(\bTSEL\b|TELKOMSEL|\bSIMPATI\b|\bBY\.?U\b|\bBYU\b|\bLOOP\b|\bKARTU AS\b)/.test(upper)) return 'Telkomsel';
  if (/(\bISAT\b|INDOSAT|\bIM3\b|\bMENTARI\b|\bFREEDOM\b)/.test(upper)) return 'Indosat';
  if (/(\bAXIS\b|\bAIGO\b|\bBRONET\b|\bOWSEM\b)/.test(upper)) return 'Axis';
  if (/(\bTRI\b|\bTHREE\b|\b3\b|\bAON\b|\bHAPPY\b)/.test(upper)) return 'Tri';
  if (/(\bXL\b|\bXTRA\b|\bHOTROD\b)/.test(upper)) return 'XL';
  if (/(\bSF\b|SMARTFREN|\bSMART\b|\bUNLIMITED NONSTOP\b)/.test(upper)) return 'Smartfren';
  return 'Lainnya';
}

export function normalizeOperatorName(raw: string, fallbackName = ''): PaketDataOperator {
  const upper = (raw || '').toUpperCase().trim();
  if (upper.includes('TSEL') || upper.includes('TELKOMSEL') || upper.includes('BY.U') || upper.includes('BYU')) return 'Telkomsel';
  if (upper.includes('ISAT') || upper.includes('INDOSAT') || upper.includes('IM3')) return 'Indosat';
  if (upper.includes('AXIS')) return 'Axis';
  if (upper === '3' || upper.includes('TRI') || upper.includes('THREE')) return 'Tri';
  if (upper.includes('XL')) return 'XL';
  if (upper.includes('SMART')) return 'Smartfren';
  if (fallbackName) return detectOperatorFromName(fallbackName);
  return 'Lainnya';
}

function parseFlexiblePriceNumber(raw: string): number {
  const cleaned = (raw || '').trim().toLowerCase().replace(/^rp\.?\s*/i, '');
  if (!cleaned) return 0;
  const kMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)\s*(?:k|rb)\b/i);
  if (kMatch) {
    const val = parseFloat(kMatch[1].replace(',', '.'));
    return isNaN(val) ? 0 : Math.round(val * 1000);
  }
  const digits = cleaned.replace(/[^0-9]/g, '');
  return digits ? (parseInt(digits, 10) || 0) : 0;
}

/**
 * Parser teks lokal super cepat untuk salinan daftar harga WA/Excel tanpa bergantung API AI.
 * Mendukung format utama:
 *   nama provider/nama produk/harga modal/harga jual/stok/stok alert
 * serta format '=', '|', ';', tab, maupun teks bebas seperti "TSEL 3GB 5Hr = 14000 / 16000 (10)".
 */
export function parseBulkProductsText(rawText: string): BulkParsedProductDraft[] {
  const lines = (rawText || '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  const drafts: BulkParsedProductDraft[] = [];

  for (const line of lines) {
    // Lewati baris header / judul murni tanpa angka harga
    if (/^[=\-*#\s]+[A-Za-z\s]+$/.test(line) && !/\d{3,}/.test(line)) continue;
    if (/^nama\s*provider\s*[/=;|]/i.test(line)) continue;

    // Prioritas 1: Format 4-6 kolom: nama provider / nama produk / harga modal / harga jual / stok / stok alert
    let structuredParts: string[] | null = null;
    for (const sep of ['/', '=', '|', ';', '\t']) {
      if (line.includes(sep)) {
        const parts = line.split(sep).map(s => s.trim());
        if (parts.length >= 4 && parts[0] && parts[1]) {
          structuredParts = parts;
          break;
        }
      }
    }

    if (structuredParts) {
      const providerRaw = structuredParts[0];
      const name = structuredParts[1];
      const costPrice = parseFlexiblePriceNumber(structuredParts[2]);
      const sellingPrice = parseFlexiblePriceNumber(structuredParts[3]) || costPrice;
      const currentStock = structuredParts[4] ? Math.max(0, parseInt(structuredParts[4].replace(/[^0-9]/g, ''), 10) || 0) : 0;
      const minStockRaw = structuredParts[5] ? parseInt(structuredParts[5].replace(/[^0-9]/g, ''), 10) : NaN;
      const minStockLevel = !isNaN(minStockRaw) && minStockRaw > 0 ? minStockRaw : 5;

      drafts.push({
        tempId: generatePaketDataId('TMP'),
        selected: true,
        name,
        operator: normalizeOperatorName(providerRaw, name),
        category: 'Voucher',
        costPrice,
        sellingPrice,
        currentStock,
        minStockLevel,
      });
      continue;
    }

    // Prioritas 2: Format 3 kolom Excel (tab / titik koma / pipa): Nama | Modal | Jual | [Stok] | [Alert]
    const delimitedParts = line.includes('\t')
      ? line.split('\t').map(s => s.trim())
      : line.includes(';')
      ? line.split(';').map(s => s.trim())
      : line.includes('|')
      ? line.split('|').map(s => s.trim())
      : null;

    if (delimitedParts && delimitedParts.length >= 3) {
      const name = delimitedParts[0];
      if (!name) continue;
      const numericCols = delimitedParts
        .slice(1)
        .map(p => parseFlexiblePriceNumber(p))
        .filter(n => !isNaN(n));
      if (numericCols.length >= 2) {
        const costPrice = numericCols[0] || 0;
        const sellingPrice = numericCols[1] || costPrice;
        const currentStock = numericCols[2] ?? 0;
        const minStockLevel = numericCols[3] && numericCols[3] > 0 ? numericCols[3] : 5;
        const operator = detectOperatorFromName(name);
        drafts.push({
          tempId: generatePaketDataId('TMP'),
          selected: true,
          name,
          operator,
          category: 'Voucher',
          costPrice,
          sellingPrice,
          currentStock,
          minStockLevel,
        });
        continue;
      }
    }

    // Prioritas 3: Format teks bebas misal: "TSEL 3GB 5Hr = 14000 / 16000 (10)" atau "ISAT 5GB 15k 18k"
    const normalized = line.replace(/(\d+)\s*(?:k|rb)\b/gi, (_, num) => String(Number(num) * 1000));
    const numberMatches = [...normalized.matchAll(/(?:Rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,7}|\b\d{1,3}\b)/gi)];
    const bigNumbers = numberMatches
      .map(m => ({ raw: m[0], val: parseInt(m[1].replace(/[.,]/g, ''), 10), index: m.index ?? 0 }))
      .filter(n => n.val >= 500);

    if (bigNumbers.length >= 1) {
      const firstPriceIdx = bigNumbers[0].index;
      const rawName = normalized.slice(0, firstPriceIdx).replace(/[=:\-•|]+$/g, '').trim();
      const name = rawName || line.replace(/\s+/g, ' ').trim();
      const costPrice = bigNumbers.length >= 2 ? bigNumbers[0].val : 0;
      const sellingPrice = bigNumbers.length >= 2 ? bigNumbers[1].val : bigNumbers[0].val;

      // Cari angka kecil di akhir sebagai stok bila ada (misal "(10)" atau "stok 5")
      const afterLastPrice = normalized.slice((bigNumbers[bigNumbers.length - 1].index) + bigNumbers[bigNumbers.length - 1].raw.length);
      const stockMatch = afterLastPrice.match(/(\d{1,4})/);
      const currentStock = stockMatch ? parseInt(stockMatch[1], 10) : 0;

      drafts.push({
        tempId: generatePaketDataId('TMP'),
        selected: true,
        name,
        operator: detectOperatorFromName(name),
        category: 'Voucher',
        costPrice,
        sellingPrice,
        currentStock,
        minStockLevel: 5,
      });
    }
  }

  return drafts;
}

/**
 * Menyelamatkan objek JSON produk yang sudah lengkap jika respons Gemini terpotong batas token ([SCAN_PARTIAL]).
 */
function salvagePartialBulkJson(rawText: string): any[] {
  const text = rawText.replace(/\[SCAN_PARTIAL\]/g, '').trim();
  const clean = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();

  const start = clean.indexOf('[');
  if (start === -1) return [];
  const body = clean.slice(start);

  try {
    const r = JSON.parse(body.endsWith(']') ? body : body + ']');
    if (Array.isArray(r) && r.length > 0) return r;
  } catch {}

  const lastBrace = body.lastIndexOf('}');
  if (lastBrace > 0) {
    try {
      const r = JSON.parse(body.substring(0, lastBrace + 1) + ']');
      if (Array.isArray(r) && r.length > 0) return r;
    } catch {}
  }

  const matches = body.match(/\{[^{}]+\}/g);
  if (matches) {
    const salvaged = matches
      .map(m => { try { return JSON.parse(m); } catch { return null; } })
      .filter(Boolean)
      .filter(obj => obj.name || obj.operator);
    if (salvaged.length > 0) return salvaged;
  }

  return [];
}

/**
 * Ekstraksi daftar produk massal menggunakan Gemini AI (mengadopsi logika upload massal halaman Voucher,
 * mendukung teks acak, format nama provider/nama produk/harga modal/harga jual/stok/stok alert, maupun foto nota).
 */
export async function parseBulkProductsWithAI(
  promptText: string,
  imageBase64?: string,
  imageMimeType?: string
): Promise<{ items: BulkParsedProductDraft[]; isPartial: boolean }> {
  const apiKey = (localStorage.getItem('alphaPro_gemini_api_key') || '').trim();
  if (!apiKey) {
    throw new Error('API Key Gemini belum diset. Silakan isi di pengaturan Bot Alpha (ikon bot di beranda) atau gunakan Ekstrak Instan.');
  }

  const systemPrompt = `Anda adalah sistem data extractor cerdas untuk aplikasi Paket Data & Voucher konter.
Tugas Anda: Ekstrak SEMUA data produk dari teks berantakan maupun gambar nota/daftar harga.
Abaikan kalimat obrolan atau header dekoratif yang tidak relevan.
Konversi singkatan harga (misal: "25rb", "25k", "14.5k") menjadi angka rupiah utuh (25000, 14500).
Jika input berbentuk baris dengan pemisah "/" atau "=" seperti "nama provider/nama produk/harga modal/harga jual/stok/stok alert", petakan tepat ke field yang sesuai.
Kembalikan HANYA array JSON valid (tanpa markdown \`\`\` atau teks lain) dengan format per item:
[{ "operator": "Telkomsel" | "Indosat" | "XL" | "Tri" | "Axis" | "Smartfren" | "Lainnya", "name": "string", "category": "Voucher" | "Perdana" | "Pulsa" | "Lainnya", "costPrice": number, "sellingPrice": number, "currentStock": number, "minStockLevel": number }]
Jika stok alert tidak disebutkan, isi minStockLevel dengan 5. Jika stok awal tidak disebutkan, isi currentStock dengan 0. Jika harga modal tidak disebutkan, isi costPrice dengan 0. Jika operator tidak jelas, deteksi dari nama produk atau isi "Lainnya".
PENTING: Output harus dimulai dari karakter "[" dan diakhiri "]". Jangan tambahkan teks penjelasan apapun.`;

  const userPrompt = promptText.trim()
    ? `Ekstrak semua produk paket data / voucher dari input berikut:\n${promptText}`
    : 'Ekstrak semua baris produk paket data / voucher beserta harga modal, harga jual, dan stok dari foto nota/daftar harga ini.';

  const rawReply = await callGeminiAPI(
    userPrompt,
    [],
    apiKey,
    systemPrompt,
    4096,
    imageBase64 ? { mimeType: imageMimeType || 'image/jpeg', base64: imageBase64 } : null
  );

  const isPartial = rawReply.includes('[SCAN_PARTIAL]');
  let cleanReply = rawReply.replace(/\[SCAN_PARTIAL\]/g, '').trim();
  cleanReply = cleanReply.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();

  const arrayMatch = cleanReply.match(/(\[[\s\S]*\])/);
  if (arrayMatch) cleanReply = arrayMatch[1];

  let parsed: any[] = [];
  try {
    parsed = JSON.parse(cleanReply);
    if (!Array.isArray(parsed)) parsed = [];
  } catch {
    if (isPartial) {
      parsed = salvagePartialBulkJson(rawReply);
    } else {
      throw new Error(
        'Gemini merespons tapi format JSON belum terbaca. Coba kurangi jumlah baris sekali scan atau gunakan Ekstrak Instan.'
      );
    }
  }

  const items = parsed
    .filter((item: any) => item && typeof item.name === 'string' && item.name.trim())
    .map((item: any) => {
      const name = String(item.name).trim();
      const cat = normalizePaketDataCategory(String(item.category || 'Voucher'));
      const minRaw = Number(item.minStockLevel);
      return {
        tempId: generatePaketDataId('AI'),
        selected: true,
        name,
        operator: normalizeOperatorName(String(item.operator || ''), name),
        category: cat,
        costPrice: Math.max(0, Math.round(Number(item.costPrice) || 0)),
        sellingPrice: Math.max(0, Math.round(Number(item.sellingPrice) || 0)),
        currentStock: Math.max(0, Math.round(Number(item.currentStock ?? item.stock) || 0)),
        minStockLevel: !isNaN(minRaw) && minRaw > 0 ? Math.round(minRaw) : 5,
      };
    });

  return { items, isPartial };
}

/**
 * Baca daftar produk dari modul Voucher lama secara READ-ONLY untuk bahan impor uji coba awal.
 * Tidak mengubah atau menyentuh data Voucher lama sama sekali.
 */
export function readLegacyVoucherProductsForImport(storeId: string): Omit<PaketDataProduct, 'id' | 'storeId' | 'createdAt' | 'updatedAt'>[] {
  const candidates = [
    storeId && storeId !== 'all' ? `v_${storeId}_products` : '',
    'v_default_products',
    'v_products',
  ].filter(Boolean);

  for (const key of candidates) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const list = JSON.parse(raw);
      if (!Array.isArray(list) || list.length === 0) continue;

      return list
        .filter((p: any) => p && typeof p.name === 'string' && p.name.trim())
        .map((p: any) => ({
          name: String(p.name).trim(),
          operator: normalizeOperatorName(String(p.operator || ''), String(p.name)),
          category: normalizePaketDataCategory(String(p.category || 'Voucher')),
          costPrice: Math.max(0, Number(p.costPrice) || 0),
          sellingPrice: Math.max(0, Number(p.sellingPrice) || 0),
          currentStock: Math.max(0, Number(p.currentStock) || 0),
          minStockLevel: Math.max(1, Number(p.minStockLevel) || 5),
          isHidden: Boolean(p.isHidden),
        }));
    } catch {
      // Lanjut cek kandidat key lain
    }
  }
  return [];
}

/**
 * Hitung rekap baris opname shift dengan rumus double-entry ketat:
 * Stok Tersedia = Stok Awal + Stok Masuk
 * Maks Sisa Fisik = max(0, Stok Tersedia - Terjual QRIS)
 * Total Terjual = Stok Tersedia - Sisa Fisik
 * Terjual Cash = Total Terjual - Terjual QRIS
 */
export function computeShiftOpnameRow(params: {
  initialStock: number;
  incomingStock: number;
  qrisPcs: number;
  finalPhysicalInput: number | '' | undefined;
  costPrice: number;
  sellingPrice: number;
}) {
  const initialStock = Math.max(0, Number(params.initialStock) || 0);
  const incomingStock = Math.max(0, Number(params.incomingStock) || 0);
  const qrisPcs = Math.max(0, Number(params.qrisPcs) || 0);
  const availableStock = initialStock + incomingStock;
  const maxAllowedFinal = Math.max(0, availableStock - qrisPcs);

  const hasInput = params.finalPhysicalInput !== '' && params.finalPhysicalInput !== undefined;
  const finalStock = hasInput ? Math.max(0, Number(params.finalPhysicalInput) || 0) : availableStock;
  const isOverMaxError = hasInput && finalStock > maxAllowedFinal;

  const soldPcs = hasInput ? Math.max(0, availableStock - finalStock) : qrisPcs;
  const cashPcs = Math.max(0, soldPcs - qrisPcs);
  const qrisAmount = qrisPcs * params.sellingPrice;
  const cashAmount = cashPcs * params.sellingPrice;
  const totalOmset = soldPcs * params.sellingPrice;
  const totalCost = soldPcs * params.costPrice;
  const profit = totalOmset - totalCost;

  return {
    initialStock,
    incomingStock,
    availableStock,
    qrisPcs,
    maxAllowedFinal,
    hasInput,
    finalStock,
    isOverMaxError,
    soldPcs,
    cashPcs,
    qrisAmount,
    cashAmount,
    totalOmset,
    totalCost,
    profit,
  };
}

export const PAKET_DATA_OPERATOR_ORDER: PaketDataOperator[] = [
  'Telkomsel',
  'Indosat',
  'XL',
  'Tri',
  'Axis',
  'Smartfren',
  'Lainnya',
];

/**
 * Urutkan produk per kategori / nama provider sesuai urutan standar konter, lalu abjad nama produk.
 */
export function sortPaketDataProducts<T extends { operator: PaketDataOperator; name: string }>(
  items: T[]
): T[] {
  const rank = new Map<PaketDataOperator, number>(
    PAKET_DATA_OPERATOR_ORDER.map((op, i) => [op, i])
  );
  return [...items].sort((a, b) => {
    const rA = rank.get(a.operator) ?? 99;
    const rB = rank.get(b.operator) ?? 99;
    if (rA !== rB) return rA - rB;
    return (a.name || '').localeCompare(b.name || '', 'id-ID', { numeric: true });
  });
}

/**
 * Kelompokkan item yang sudah terurut berdasarkan operator/providernya.
 */
export function groupByPaketDataOperator<T extends { operator: PaketDataOperator; name: string }>(
  items: T[]
): Array<{ operator: PaketDataOperator; items: T[] }> {
  const sorted = sortPaketDataProducts(items);
  const groups = new Map<PaketDataOperator, T[]>();
  sorted.forEach(item => {
    const op = item.operator || 'Lainnya';
    const arr = groups.get(op) || [];
    arr.push(item);
    groups.set(op, arr);
  });
  return Array.from(groups.entries()).map(([operator, list]) => ({ operator, items: list }));
}

const formatCompactRp = (val: number) => `Rp ${Math.round(val).toLocaleString('id-ID')}`;

/**
 * Gabungkan seluruh riwayat perubahan & transaksi stok untuk 1 produk (Restok, Closing, QRIS, Susulan, Revisi, Edit Produk).
 */
export function buildProductStockHistory(
  product: PaketDataProduct,
  data: {
    stockEntries: PaketDataStockEntry[];
    closings: PaketDataClosingRecord[];
    qrisSales: PaketDataQrisSale[];
    afterClosingSales: PaketDataAfterClosingSale[];
    auditLogs: PaketDataAuditLog[];
    activeShift: PaketDataActiveShift | null;
  }
): PaketDataProductTimelineEvent[] {
  const events: PaketDataProductTimelineEvent[] = [];

  // 1. Tambah Stok / Restok
  data.stockEntries
    .filter(e => e.productId === product.id)
    .forEach(e => {
      events.push({
        id: `stk-${e.id}`,
        kind: 'RESTOK',
        title: `Tambah Stok (+${e.qty} pcs)`,
        detail: `${e.previousStock} → ${e.newStock} pcs${e.note ? ` • ${e.note}` : ''}`,
        badgeText: `+${e.qty} pcs`,
        badgeTone: 'emerald',
        amountText: formatCompactRp(e.totalCost),
        actorName: e.cashierName,
        date: e.date,
        timestamp: e.timestamp,
      });
    });

  // 2. Terjual di Closing Shift
  data.closings.forEach(c => {
    const it = c.items.find(item => item.productId === product.id);
    if (!it || it.soldPcs <= 0) return;
    events.push({
      id: `cls-${c.id}-${it.productId}`,
      kind: 'SALE_CLOSING',
      title: `Terjual (${c.shiftName})`,
      detail: `Cash ${it.cashPcs} • QRIS ${it.qrisPcs} • Sisa ${it.finalStock} pcs`,
      badgeText: `-${it.soldPcs} pcs`,
      badgeTone: 'blue',
      amountText: formatCompactRp(it.totalOmset),
      actorName: c.cashierFromName,
      date: c.date,
      timestamp: c.timestamp,
    });
  });

  // 3. QRIS pada shift aktif berjalan (belum closing)
  if (data.activeShift && data.activeShift.status === 'OPEN') {
    data.qrisSales
      .filter(q => q.shiftId === data.activeShift!.id && q.productId === product.id)
      .forEach(q => {
        events.push({
          id: `qrs-${q.id}`,
          kind: 'SALE_QRIS',
          title: 'Jual Cepat QRIS (Shift Aktif)',
          detail: `${q.qty}x QRIS sebelum closing`,
          badgeText: `-${q.qty} pcs`,
          badgeTone: 'sky',
          amountText: formatCompactRp(q.totalAmount),
          actorName: q.cashierName,
          date: q.date,
          timestamp: q.timestamp,
        });
      });
  }

  // 4. Jual Susulan Pasca Closing
  data.afterClosingSales
    .filter(s => s.productId === product.id)
    .forEach(s => {
      events.push({
        id: `ssl-${s.id}`,
        kind: 'SALE_SUSULAN',
        title: `Jual Susulan (${s.paymentMethod})`,
        detail:
          s.paymentMethod === 'CASH'
            ? s.cashDestination === 'TITIP_LACI'
              ? 'Tunai • Titip Laci'
              : 'Tunai • Setor Owner'
            : 'Non-Tunai QRIS',
        badgeText: `-${s.qty} pcs`,
        badgeTone: 'amber',
        amountText: formatCompactRp(s.totalAmount),
        actorName: s.cashierName,
        date: s.date,
        timestamp: s.timestamp,
      });
    });

  // 5. Log perubahan produk, revisi stok manual, & batal QRIS (hindari duplikasi Restok/QRIS/Susulan)
  const quotedName = `"${product.name}"`;
  data.auditLogs.forEach(log => {
    const matched =
      log.productId === product.id ||
      (!log.productId &&
        (log.category === 'produk' || log.category === 'stok' || log.category === 'qris') &&
        (log.title.includes(product.name) || log.detail.includes(quotedName)));
    if (!matched) return;

    if (log.title.startsWith('Tambah Stok:')) return;
    if (log.title.startsWith('Jual Cepat QRIS:')) return;
    if (log.category === 'susulan') return;

    let kind: PaketDataProductTimelineEvent['kind'] = 'EDIT';
    let badgeText = 'Edit';
    let badgeTone: PaketDataProductTimelineEvent['badgeTone'] = 'indigo';

    if (log.metadata?.reasonType === 'audit_loss' || log.title.startsWith('[Audit Hilang/Rusak]')) {
      kind = 'REVISI';
      badgeText = 'Audit Rugi';
      badgeTone = 'rose';
    } else if (log.metadata?.reasonType === 'sale' || log.title.startsWith('[Koreksi Penjualan]')) {
      kind = 'REVISI';
      badgeText = 'Koreksi Jual';
      badgeTone = 'blue';
    } else if (log.title.startsWith('Revisi Stok')) {
      kind = 'REVISI';
      badgeText = 'Revisi';
      badgeTone = 'amber';
    } else if (log.title.startsWith('Tambah Produk')) {
      kind = 'BARU';
      badgeText = 'Baru';
      badgeTone = 'slate';
    } else if (log.title.startsWith('[QRIS Batal]')) {
      kind = 'SALE_QRIS';
      badgeText = 'Batal QRIS';
      badgeTone = 'rose';
    }

    events.push({
      id: `log-${log.id}`,
      kind,
      title: log.title.replace(/^Edit Produk:\s*/i, 'Edit: ').replace(/^Revisi Stok:\s*/i, 'Revisi: '),
      detail: log.detail,
      badgeText,
      badgeTone,
      actorName: log.actorName,
      date: log.date,
      timestamp: log.timestamp,
    });
  });

  return events.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
}

export interface PaketDataMainAppClosedSummary {
  totalSoldPcs: number;
  totalCashPcs: number;
  totalQrisPcs: number;
  totalOmset: number;
  totalCashAmount: number;
  totalQrisAmount: number;
  totalProfit: number;
  totalInitialStock: number;
  totalFinalStock: number;
}

/**
 * Ringkasan penjualan Paket Data dari shift yang SUDAH CLOSING saja
 * (digunakan oleh Saldo Laci Kasir & Laporan Utama; jual susulan pasca closing
 * tetap terisolasi di modul Paket Data sesuai aturan akuntansi toko).
 */
export function computePaketDataMainAppSummary(params: {
  storeId: string;
  dateStr: string;
  targetKasir?: string | null;
  kasirList?: Record<string, { name?: string }>;
  fallbackCashierName?: string;
  closingsOverride?: PaketDataClosingRecord[];
}): PaketDataMainAppClosedSummary {
  const result: PaketDataMainAppClosedSummary = {
    totalSoldPcs: 0,
    totalCashPcs: 0,
    totalQrisPcs: 0,
    totalOmset: 0,
    totalCashAmount: 0,
    totalQrisAmount: 0,
    totalProfit: 0,
    totalInitialStock: 0,
    totalFinalStock: 0,
  };

  const safeStore = params.storeId && params.storeId !== 'all' ? params.storeId : 'default';
  const sourceClosings =
    params.closingsOverride && params.closingsOverride.length > 0
      ? params.closingsOverride
      : loadPaketDataDataset(safeStore).closings;

  sourceClosings.forEach(c => {
    let cDate = c.date;
    if (!cDate && c.timestamp) {
      try {
        cDate = new Date(new Date(c.timestamp).getTime() - new Date().getTimezoneOffset() * 60000)
          .toISOString()
          .split('T')[0];
      } catch {
        // ignore
      }
    }
    if (cDate !== params.dateStr) return;

    const cashierOk = matchVoucherHandoverKasir(
      { cashierFromName: c.cashierFromName },
      params.targetKasir,
      params.kasirList,
      params.fallbackCashierName
    );
    if (!cashierOk) return;

    const cashAmt = Math.max(0, Number(c.cashExpected ?? (c.totalOmset - c.qrisAmount)) || 0);
    result.totalSoldPcs += Number(c.totalSoldPcs) || 0;
    result.totalCashPcs += Number(c.totalCashPcs) || 0;
    result.totalQrisPcs += Number(c.totalQrisPcs) || 0;
    result.totalOmset += Number(c.totalOmset) || 0;
    result.totalCashAmount += cashAmt;
    result.totalQrisAmount += Number(c.qrisAmount) || 0;
    result.totalProfit += Number(c.totalLabaBersih) || 0;
    result.totalInitialStock += Number(c.totalInitialStock) || 0;
    result.totalFinalStock += Number(c.totalFinalStock) || 0;
  });

  return result;
}

