import { supabase } from '../../lib/supabase';
import {
  PAKET_DATA_SUPABASE_SCHEMA,
  loadPaketDataCustomLogos,
  loadPaketDataDataset,
  normalizePaketDataCategory,
  PAKET_DATA_LOGO_UPDATED_EVENT,
  readPaketDataAbsenPendingOpen,
  rolloverExpiredPaketDataShift,
  savePaketDataBucket,
} from './storage';
import type {
  PaketDataActiveShift,
  PaketDataAfterClosingSale,
  PaketDataAuditLog,
  PaketDataClosingRecord,
  PaketDataDataset,
  PaketDataLogoSlot,
  PaketDataPendingAbsen,
  PaketDataProduct,
  PaketDataQrisSale,
  PaketDataStockEntry,
} from './types';

export type PaketDataCloudSyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface PaketDataSyncStatus {
  state: PaketDataCloudSyncState;
  pendingCount: number;
  lastSyncedAt: string | null;
  errorMessage?: string;
}

export type PaketDataOutboxOpPayload =
  | { kind: 'UPSERT_PRODUCTS'; items: PaketDataProduct[] }
  | { kind: 'DELETE_PRODUCT'; itemId: string }
  | { kind: 'UPSERT_ACTIVE_SHIFT'; item: PaketDataActiveShift }
  | { kind: 'UPSERT_STOCK_ENTRIES'; items: PaketDataStockEntry[] }
  | { kind: 'UPSERT_QRIS_SALES'; items: PaketDataQrisSale[] }
  | { kind: 'DELETE_QRIS_SALE'; itemId: string }
  | { kind: 'UPSERT_CLOSINGS'; items: PaketDataClosingRecord[] }
  | { kind: 'UPSERT_AFTER_CLOSING_SALES'; items: PaketDataAfterClosingSale[] }
  | { kind: 'DELETE_AFTER_CLOSING_SALE'; itemId: string }
  | { kind: 'UPSERT_AUDIT_LOGS'; items: PaketDataAuditLog[] }
  | {
      kind: 'UPSERT_STORE_SETTINGS';
      customLogos?: Partial<Record<PaketDataLogoSlot, string>>;
      pendingAbsen?: PaketDataPendingAbsen | null;
      hasCustomLogos?: boolean;
      hasPendingAbsen?: boolean;
    };

export type PaketDataOutboxOp = PaketDataOutboxOpPayload & { id: string };

const STORAGE_PREFIX = 'alpha_paket_data';
const SYNC_EVENT = 'paketDataCloudSyncStatusChanged';

function outboxKey(storeId: string): string {
  const safeStore = storeId && storeId.trim() ? storeId.trim() : 'default';
  return `${STORAGE_PREFIX}_${safeStore}_outbox`;
}

function lastSyncKey(storeId: string): string {
  const safeStore = storeId && storeId.trim() ? storeId.trim() : 'default';
  return `${STORAGE_PREFIX}_${safeStore}_lastSync`;
}

function readOutbox(storeId: string): PaketDataOutboxOp[] {
  try {
    const raw = localStorage.getItem(outboxKey(storeId));
    return raw ? (JSON.parse(raw) as PaketDataOutboxOp[]) : [];
  } catch {
    return [];
  }
}

function writeOutbox(storeId: string, ops: PaketDataOutboxOp[]): void {
  try {
    localStorage.setItem(outboxKey(storeId), JSON.stringify(ops));
  } catch (err) {
    console.warn('Gagal simpan outbox Paket Data:', err);
  }
}

export function getPaketDataOutboxCount(storeId: string): number {
  return readOutbox(storeId).length;
}

export function getPaketDataLastSync(storeId: string): string | null {
  try {
    return localStorage.getItem(lastSyncKey(storeId));
  } catch {
    return null;
  }
}

function setPaketDataLastSync(storeId: string, iso: string): void {
  try {
    localStorage.setItem(lastSyncKey(storeId), iso);
  } catch {
    // ignore
  }
}

function emitSyncStatus(storeId: string, status: PaketDataSyncStatus): void {
  try {
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { storeId, status } }));
  } catch {
    // ignore
  }
}

export function subscribePaketDataSyncStatus(
  targetStoreId: string,
  cb: (status: PaketDataSyncStatus) => void
): () => void {
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<{ storeId: string; status: PaketDataSyncStatus }>;
    if (custom.detail?.storeId === targetStoreId) {
      cb(custom.detail.status);
    }
  };
  window.addEventListener(SYNC_EVENT, handler);
  return () => window.removeEventListener(SYNC_EVENT, handler);
}

const schemaClient = () => supabase.schema(PAKET_DATA_SUPABASE_SCHEMA);

// ── ROW MAPPERS (APP TYPES <-> SCHEMA paket_data) ──

const mapProductToRow = (p: PaketDataProduct, storeId: string, userId?: string) => ({
  id: p.id,
  store_id: storeId,
  user_id: userId || null,
  name: p.name,
  operator: p.operator,
  category: normalizePaketDataCategory(p.category),
  cost_price: Number(p.costPrice) || 0,
  selling_price: Number(p.sellingPrice) || 0,
  current_stock: Number(p.currentStock) || 0,
  min_stock_level: Number(p.minStockLevel) || 5,
  is_hidden: Boolean(p.isHidden),
  created_at: p.createdAt || new Date().toISOString(),
  updated_at: p.updatedAt || new Date().toISOString(),
});

const mapRowToProduct = (r: any): PaketDataProduct => ({
  id: String(r.id),
  storeId: String(r.store_id),
  name: String(r.name || ''),
  operator: r.operator || 'Lainnya',
  category: normalizePaketDataCategory(r.category),
  costPrice: Number(r.cost_price) || 0,
  sellingPrice: Number(r.selling_price) || 0,
  currentStock: Number(r.current_stock) || 0,
  minStockLevel: Number(r.min_stock_level) || 5,
  isHidden: Boolean(r.is_hidden),
  createdAt: String(r.created_at || ''),
  updatedAt: String(r.updated_at || ''),
});

const mapShiftToRow = (s: PaketDataActiveShift, storeId: string, userId?: string) => ({
  store_id: storeId,
  id: s.id,
  user_id: userId || null,
  status: s.status,
  shift_number: Number(s.shiftNumber) || 1,
  shift_name: s.shiftName,
  date: s.date,
  opened_at: s.openedAt,
  opened_by: s.openedBy,
  initial_stocks: s.initialStocks || {},
  incoming_stocks: s.incomingStocks || {},
  final_inputs: s.finalInputs || {},
  closed_at: s.closedAt || null,
  closing_id: s.closingId || null,
  updated_at: new Date().toISOString(),
});

const mapRowToShift = (r: any): PaketDataActiveShift => ({
  id: String(r.id),
  storeId: String(r.store_id),
  status: r.status === 'CLOSED' ? 'CLOSED' : 'OPEN',
  shiftNumber: Number(r.shift_number) || 1,
  shiftName: String(r.shift_name || 'Shift 1 (Pagi)'),
  date: String(r.date || ''),
  openedAt: String(r.opened_at || ''),
  openedBy: String(r.opened_by || ''),
  initialStocks: r.initial_stocks || {},
  incomingStocks: r.incoming_stocks || {},
  finalInputs: r.final_inputs || {},
  closedAt: r.closed_at || undefined,
  closingId: r.closing_id || undefined,
});

const mapStockEntryToRow = (e: PaketDataStockEntry, storeId: string, userId?: string) => ({
  id: e.id,
  store_id: storeId,
  user_id: userId || null,
  product_id: e.productId,
  product_name: e.productName,
  operator: e.operator,
  qty: Number(e.qty) || 0,
  cost_price: Number(e.costPrice) || 0,
  total_cost: Number(e.totalCost) || 0,
  previous_stock: Number(e.previousStock) || 0,
  new_stock: Number(e.newStock) || 0,
  cashier_name: e.cashierName,
  note: e.note || null,
  date: e.date,
  timestamp: e.timestamp,
});

const mapRowToStockEntry = (r: any): PaketDataStockEntry => ({
  id: String(r.id),
  storeId: String(r.store_id),
  productId: String(r.product_id),
  productName: String(r.product_name || ''),
  operator: r.operator || 'Lainnya',
  qty: Number(r.qty) || 0,
  costPrice: Number(r.cost_price) || 0,
  totalCost: Number(r.total_cost) || 0,
  previousStock: Number(r.previous_stock) || 0,
  newStock: Number(r.new_stock) || 0,
  cashierName: String(r.cashier_name || ''),
  note: r.note || undefined,
  date: String(r.date || ''),
  timestamp: String(r.timestamp || ''),
});

const mapQrisToRow = (q: PaketDataQrisSale, storeId: string, userId?: string) => ({
  id: q.id,
  store_id: storeId,
  user_id: userId || null,
  shift_id: q.shiftId,
  product_id: q.productId,
  product_name: q.productName,
  operator: q.operator,
  qty: Number(q.qty) || 1,
  selling_price: Number(q.sellingPrice) || 0,
  cost_price: Number(q.costPrice) || 0,
  total_amount: Number(q.totalAmount) || 0,
  total_cost: Number(q.totalCost) || 0,
  cashier_name: q.cashierName,
  date: q.date,
  timestamp: q.timestamp,
});

const mapRowToQris = (r: any): PaketDataQrisSale => ({
  id: String(r.id),
  storeId: String(r.store_id),
  shiftId: String(r.shift_id || ''),
  productId: String(r.product_id),
  productName: String(r.product_name || ''),
  operator: r.operator || 'Lainnya',
  qty: Number(r.qty) || 1,
  sellingPrice: Number(r.selling_price) || 0,
  costPrice: Number(r.cost_price) || 0,
  totalAmount: Number(r.total_amount) || 0,
  totalCost: Number(r.total_cost) || 0,
  cashierName: String(r.cashier_name || ''),
  date: String(r.date || ''),
  timestamp: String(r.timestamp || ''),
});

const mapClosingToRow = (c: PaketDataClosingRecord, storeId: string, userId?: string) => ({
  id: c.id,
  store_id: storeId,
  user_id: userId || null,
  shift_number: Number(c.shiftNumber) || 1,
  shift_name: c.shiftName,
  date: c.date,
  timestamp: c.timestamp,
  cashier_from_name: c.cashierFromName,
  cashier_to_name: c.cashierToName,
  total_initial_stock: Number(c.totalInitialStock) || 0,
  total_incoming_stock: Number(c.totalIncomingStock) || 0,
  total_final_stock: Number(c.totalFinalStock) || 0,
  total_sold_pcs: Number(c.totalSoldPcs) || 0,
  total_cash_pcs: Number(c.totalCashPcs) || 0,
  total_qris_pcs: Number(c.totalQrisPcs) || 0,
  total_omset: Number(c.totalOmset) || 0,
  total_modal_hpp: Number(c.totalModalHpp) || 0,
  total_laba_bersih: Number(c.totalLabaBersih) || 0,
  qris_amount: Number(c.qrisAmount) || 0,
  cash_expected: Number(c.cashExpected) || 0,
  cash_physical: Number(c.cashPhysical) || 0,
  cash_difference: Number(c.cashDifference) || 0,
  is_locked: Boolean(c.isLocked),
  note: c.note || null,
  items: c.items || [],
  updated_at: new Date().toISOString(),
});

const mapRowToClosing = (r: any): PaketDataClosingRecord => ({
  id: String(r.id),
  storeId: String(r.store_id),
  shiftNumber: Number(r.shift_number) || 1,
  shiftName: String(r.shift_name || ''),
  date: String(r.date || ''),
  timestamp: String(r.timestamp || ''),
  cashierFromName: String(r.cashier_from_name || ''),
  cashierToName: String(r.cashier_to_name || ''),
  totalInitialStock: Number(r.total_initial_stock) || 0,
  totalIncomingStock: Number(r.total_incoming_stock) || 0,
  totalFinalStock: Number(r.total_final_stock) || 0,
  totalSoldPcs: Number(r.total_sold_pcs) || 0,
  totalCashPcs: Number(r.total_cash_pcs) || 0,
  totalQrisPcs: Number(r.total_qris_pcs) || 0,
  totalOmset: Number(r.total_omset) || 0,
  totalModalHpp: Number(r.total_modal_hpp) || 0,
  totalLabaBersih: Number(r.total_laba_bersih) || 0,
  qrisAmount: Number(r.qris_amount) || 0,
  cashExpected: Number(r.cash_expected) || 0,
  cashPhysical: Number(r.cash_physical) || 0,
  cashDifference: Number(r.cash_difference) || 0,
  isLocked: Boolean(r.is_locked),
  note: r.note || undefined,
  items: Array.isArray(r.items) ? r.items : [],
});

const mapSusulanToRow = (s: PaketDataAfterClosingSale, storeId: string, userId?: string) => ({
  id: s.id,
  store_id: storeId,
  user_id: userId || null,
  closing_id: s.closingId || null,
  product_id: s.productId,
  product_name: s.productName,
  operator: s.operator,
  qty: Number(s.qty) || 1,
  selling_price: Number(s.sellingPrice) || 0,
  cost_price: Number(s.costPrice) || 0,
  total_amount: Number(s.totalAmount) || 0,
  total_cost: Number(s.totalCost) || 0,
  payment_method: s.paymentMethod,
  cash_destination: s.cashDestination,
  cashier_name: s.cashierName,
  date: s.date,
  timestamp: s.timestamp,
  acknowledged_by_morning_cashier: Boolean(s.acknowledgedByMorningCashier),
  updated_at: new Date().toISOString(),
});

const mapRowToSusulan = (r: any): PaketDataAfterClosingSale => ({
  id: String(r.id),
  storeId: String(r.store_id),
  closingId: r.closing_id || undefined,
  productId: String(r.product_id),
  productName: String(r.product_name || ''),
  operator: r.operator || 'Lainnya',
  qty: Number(r.qty) || 1,
  sellingPrice: Number(r.selling_price) || 0,
  costPrice: Number(r.cost_price) || 0,
  totalAmount: Number(r.total_amount) || 0,
  totalCost: Number(r.total_cost) || 0,
  paymentMethod: r.payment_method === 'QRIS' ? 'QRIS' : 'CASH',
  cashDestination: r.cash_destination === 'SETOR_OWNER' ? 'SETOR_OWNER' : 'TITIP_LACI',
  cashierName: String(r.cashier_name || ''),
  date: String(r.date || ''),
  timestamp: String(r.timestamp || ''),
  acknowledgedByMorningCashier: Boolean(r.acknowledged_by_morning_cashier),
});

const mapLogToRow = (l: PaketDataAuditLog, storeId: string, userId?: string) => ({
  id: l.id,
  store_id: storeId,
  user_id: userId || null,
  category: l.category,
  product_id: l.productId || null,
  title: l.title,
  detail: l.detail,
  actor_name: l.actorName,
  date: l.date,
  timestamp: l.timestamp,
  metadata: l.metadata || null,
});

const mapRowToLog = (r: any): PaketDataAuditLog => ({
  id: String(r.id),
  storeId: String(r.store_id),
  category: r.category || 'stok',
  productId: r.product_id || undefined,
  title: String(r.title || ''),
  detail: String(r.detail || ''),
  actorName: String(r.actor_name || ''),
  date: String(r.date || ''),
  timestamp: String(r.timestamp || ''),
  metadata: r.metadata || undefined,
});

// Track recent local writes per store so realtime self-echo doesn't loop unnecessarily
const recentWriteTsMap = new Map<string, number>();
function markLocalCloudWrite(storeId: string) {
  recentWriteTsMap.set(storeId, Date.now());
}
export function isPaketDataRecentSelfWrite(storeId: string): boolean {
  const ts = recentWriteTsMap.get(storeId) || 0;
  return Date.now() - ts < 650;
}

function formatSupabaseErrorMessage(err: any): string {
  const msg = String(err?.message || err?.details || err || 'Kesalahan jaringan');
  if (err?.code === 'PGRST106' || msg.includes('Invalid schema') || msg.includes('paket_data')) {
    if (msg.includes('Invalid schema') || msg.includes('must be one of')) {
      return 'Schema "paket_data" belum di-expose di Supabase Dashboard -> Project Settings -> Data API -> Exposed schemas.';
    }
  }
  return msg;
}

async function executeOutboxOp(op: PaketDataOutboxOp, storeId: string, userId?: string): Promise<void> {
  const db = schemaClient();

  switch (op.kind) {
    case 'UPSERT_PRODUCTS': {
      if (op.items.length === 0) return;
      const rows = op.items.map(p => mapProductToRow(p, storeId, userId));
      const { error } = await db.from('products').upsert(rows, { onConflict: 'id' });
      if (error) throw error;
      return;
    }
    case 'DELETE_PRODUCT': {
      const { error } = await db.from('products').delete().eq('id', op.itemId).eq('store_id', storeId);
      if (error) throw error;
      return;
    }
    case 'UPSERT_ACTIVE_SHIFT': {
      const row = mapShiftToRow(op.item, storeId, userId);
      const { error } = await db.from('active_shifts').upsert(row, { onConflict: 'store_id' });
      if (error) throw error;
      return;
    }
    case 'UPSERT_STOCK_ENTRIES': {
      if (op.items.length === 0) return;
      const rows = op.items.map(e => mapStockEntryToRow(e, storeId, userId));
      const { error } = await db.from('stock_entries').upsert(rows, { onConflict: 'id' });
      if (error) throw error;
      return;
    }
    case 'UPSERT_QRIS_SALES': {
      if (op.items.length === 0) return;
      const rows = op.items.map(q => mapQrisToRow(q, storeId, userId));
      const { error } = await db.from('qris_sales').upsert(rows, { onConflict: 'id' });
      if (error) throw error;
      return;
    }
    case 'DELETE_QRIS_SALE': {
      const { error } = await db.from('qris_sales').delete().eq('id', op.itemId).eq('store_id', storeId);
      if (error) throw error;
      return;
    }
    case 'UPSERT_CLOSINGS': {
      if (op.items.length === 0) return;
      const rows = op.items.map(c => mapClosingToRow(c, storeId, userId));
      const { error } = await db.from('shift_closings').upsert(rows, { onConflict: 'id' });
      if (error) throw error;
      return;
    }
    case 'UPSERT_AFTER_CLOSING_SALES': {
      if (op.items.length === 0) return;
      const rows = op.items.map(s => mapSusulanToRow(s, storeId, userId));
      const { error } = await db.from('after_closing_sales').upsert(rows, { onConflict: 'id' });
      if (error) throw error;
      return;
    }
    case 'DELETE_AFTER_CLOSING_SALE': {
      const { error } = await db.from('after_closing_sales').delete().eq('id', op.itemId).eq('store_id', storeId);
      if (error) throw error;
      return;
    }
    case 'UPSERT_AUDIT_LOGS': {
      if (op.items.length === 0) return;
      const rows = op.items.map(l => mapLogToRow(l, storeId, userId));
      const { error } = await db.from('audit_logs').upsert(rows, { onConflict: 'id' });
      if (error) throw error;
      return;
    }
    case 'UPSERT_STORE_SETTINGS': {
      const existingLogos = op.hasCustomLogos ? op.customLogos || {} : loadPaketDataCustomLogos(storeId);
      const existingPending = op.hasPendingAbsen ? op.pendingAbsen ?? null : readPaketDataAbsenPendingOpen(storeId);
      const { error } = await db.from('store_settings').upsert(
        {
          store_id: storeId,
          user_id: userId || null,
          custom_logos: existingLogos,
          pending_absen: existingPending,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'store_id' }
      );
      if (error) throw error;
      return;
    }
  }
}

const flushLockMap = new Map<string, Promise<PaketDataSyncStatus>>();

export async function flushPaketDataOutbox(
  storeId: string,
  userId?: string
): Promise<PaketDataSyncStatus> {
  const safeStore = storeId && storeId.trim() ? storeId.trim() : 'default';
  const existingLock = flushLockMap.get(safeStore);
  if (existingLock) return existingLock;

  const task = (async (): Promise<PaketDataSyncStatus> => {
    let ops = readOutbox(safeStore);
    if (ops.length === 0) {
      const status: PaketDataSyncStatus = {
        state: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced',
        pendingCount: 0,
        lastSyncedAt: getPaketDataLastSync(safeStore),
      };
      emitSyncStatus(safeStore, status);
      return status;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const status: PaketDataSyncStatus = {
        state: 'offline',
        pendingCount: ops.length,
        lastSyncedAt: getPaketDataLastSync(safeStore),
      };
      emitSyncStatus(safeStore, status);
      return status;
    }

    emitSyncStatus(safeStore, {
      state: 'syncing',
      pendingCount: ops.length,
      lastSyncedAt: getPaketDataLastSync(safeStore),
    });

    while (ops.length > 0) {
      const currentOp = ops[0];
      try {
        markLocalCloudWrite(safeStore);
        await executeOutboxOp(currentOp, safeStore, userId);
        ops = readOutbox(safeStore).filter(o => o.id !== currentOp.id);
        writeOutbox(safeStore, ops);
      } catch (err) {
        const msg = formatSupabaseErrorMessage(err);
        const status: PaketDataSyncStatus = {
          state: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
          pendingCount: ops.length,
          lastSyncedAt: getPaketDataLastSync(safeStore),
          errorMessage: msg,
        };
        emitSyncStatus(safeStore, status);
        return status;
      }
    }

    const nowIso = new Date().toISOString();
    setPaketDataLastSync(safeStore, nowIso);
    const doneStatus: PaketDataSyncStatus = {
      state: 'synced',
      pendingCount: 0,
      lastSyncedAt: nowIso,
    };
    emitSyncStatus(safeStore, doneStatus);
    return doneStatus;
  })();

  flushLockMap.set(safeStore, task);
  try {
    return await task;
  } finally {
    flushLockMap.delete(safeStore);
  }
}

export function enqueuePaketDataSync(
  storeId: string,
  ops: PaketDataOutboxOpPayload[],
  userId?: string
): void {
  if (!ops || ops.length === 0) return;
  const safeStore = storeId && storeId.trim() ? storeId.trim() : 'default';
  const current = readOutbox(safeStore);
  const stamped: PaketDataOutboxOp[] = ops.map((op, idx) => ({
    ...op,
    id: `OP-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
  })) as PaketDataOutboxOp[];

  // Coalesce repeated UPSERT_ACTIVE_SHIFT entries to avoid backlog while typing
  let nextQueue = [...current];
  for (const op of stamped) {
    if (op.kind === 'UPSERT_ACTIVE_SHIFT') {
      nextQueue = nextQueue.filter(existing => existing.kind !== 'UPSERT_ACTIVE_SHIFT');
    } else if (op.kind === 'UPSERT_STORE_SETTINGS') {
      nextQueue = nextQueue.filter(existing => existing.kind !== 'UPSERT_STORE_SETTINGS');
    }
    nextQueue.push(op);
  }

  writeOutbox(safeStore, nextQueue);
  void flushPaketDataOutbox(safeStore, userId);
}

/**
 * Unggah penuh seluruh dataset lokal toko ini ke schema `paket_data` di Supabase.
 */
export async function pushAllLocalPaketDataToCloud(
  storeId: string,
  userId?: string
): Promise<{ status: PaketDataSyncStatus; uploadedCounts: Record<string, number> }> {
  const safeStore = storeId && storeId.trim() ? storeId.trim() : 'default';
  const local = loadPaketDataDataset(safeStore);
  const logos = loadPaketDataCustomLogos(safeStore);
  const ops: PaketDataOutboxOpPayload[] = [];

  if (local.products.length > 0) ops.push({ kind: 'UPSERT_PRODUCTS', items: local.products });
  if (local.activeShift) ops.push({ kind: 'UPSERT_ACTIVE_SHIFT', item: local.activeShift });
  if (local.stockEntries.length > 0) ops.push({ kind: 'UPSERT_STOCK_ENTRIES', items: local.stockEntries });
  if (local.qrisSales.length > 0) ops.push({ kind: 'UPSERT_QRIS_SALES', items: local.qrisSales });
  if (local.closings.length > 0) ops.push({ kind: 'UPSERT_CLOSINGS', items: local.closings });
  if (local.afterClosingSales.length > 0) {
    ops.push({ kind: 'UPSERT_AFTER_CLOSING_SALES', items: local.afterClosingSales });
  }
  if (local.auditLogs.length > 0) ops.push({ kind: 'UPSERT_AUDIT_LOGS', items: local.auditLogs });
  if (Object.keys(logos).length > 0) {
    ops.push({ kind: 'UPSERT_STORE_SETTINGS', customLogos: logos, hasCustomLogos: true });
  }

  if (ops.length > 0) {
    enqueuePaketDataSync(safeStore, ops, userId);
  }
  const status = await flushPaketDataOutbox(safeStore, userId);
  return {
    status,
    uploadedCounts: {
      products: local.products.length,
      stockEntries: local.stockEntries.length,
      qrisSales: local.qrisSales.length,
      closings: local.closings.length,
      afterClosingSales: local.afterClosingSales.length,
      auditLogs: local.auditLogs.length,
      logos: Object.keys(logos).length,
    },
  };
}

/**
 * Tarik dataset terbaru toko dari schema `paket_data` Supabase & sinkronkan ke cache lokal.
 * Jika ada antrean lokal yang belum terkirim, flush antrean dulu sebelum menarik agar tidak tertimpa.
 */
export async function pullPaketDataFromCloud(
  storeId: string,
  userId?: string
): Promise<{
  dataset: PaketDataDataset;
  syncedFromCloud: boolean;
  migratedLocalToCloud: boolean;
  status: PaketDataSyncStatus;
}> {
  const safeStore = storeId && storeId.trim() ? storeId.trim() : 'default';
  const localCurrent = loadPaketDataDataset(safeStore);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const offlineStatus: PaketDataSyncStatus = {
      state: 'offline',
      pendingCount: getPaketDataOutboxCount(safeStore),
      lastSyncedAt: getPaketDataLastSync(safeStore),
    };
    emitSyncStatus(safeStore, offlineStatus);
    return {
      dataset: localCurrent,
      syncedFromCloud: false,
      migratedLocalToCloud: false,
      status: offlineStatus,
    };
  }

  // Flush outbox dulu sebelum pull
  const preFlush = await flushPaketDataOutbox(safeStore, userId);
  if (preFlush.state === 'error' || preFlush.state === 'offline') {
    return {
      dataset: localCurrent,
      syncedFromCloud: false,
      migratedLocalToCloud: false,
      status: preFlush,
    };
  }

  emitSyncStatus(safeStore, {
    state: 'syncing',
    pendingCount: 0,
    lastSyncedAt: getPaketDataLastSync(safeStore),
  });

  try {
    const db = schemaClient();
    const [
      prodRes,
      shiftRes,
      entryRes,
      qrisRes,
      closingRes,
      susulanRes,
      logRes,
      settingRes,
    ] = await Promise.all([
      db.from('products').select('*').eq('store_id', safeStore),
      db.from('active_shifts').select('*').eq('store_id', safeStore).maybeSingle(),
      db.from('stock_entries').select('*').eq('store_id', safeStore).order('timestamp', { ascending: false }).limit(500),
      db.from('qris_sales').select('*').eq('store_id', safeStore).order('timestamp', { ascending: false }).limit(500),
      db.from('shift_closings').select('*').eq('store_id', safeStore).order('timestamp', { ascending: false }).limit(365),
      db.from('after_closing_sales').select('*').eq('store_id', safeStore).order('timestamp', { ascending: false }).limit(300),
      db.from('audit_logs').select('*').eq('store_id', safeStore).order('timestamp', { ascending: false }).limit(400),
      db.from('store_settings').select('*').eq('store_id', safeStore).maybeSingle(),
    ]);

    const firstError =
      prodRes.error ||
      shiftRes.error ||
      entryRes.error ||
      qrisRes.error ||
      closingRes.error ||
      susulanRes.error ||
      logRes.error ||
      settingRes.error;

    if (firstError) {
      throw firstError;
    }

    const cloudProducts = (prodRes.data || []).map(mapRowToProduct);
    const cloudShift = shiftRes.data ? mapRowToShift(shiftRes.data) : null;
    const cloudEntries = (entryRes.data || []).map(mapRowToStockEntry);
    const cloudQris = (qrisRes.data || []).map(mapRowToQris);
    const cloudClosings = (closingRes.data || []).map(mapRowToClosing);
    const cloudSusulan = (susulanRes.data || []).map(mapRowToSusulan);
    const cloudLogs = (logRes.data || []).map(mapRowToLog);

    const cloudHasData =
      cloudProducts.length > 0 ||
      Boolean(cloudShift) ||
      cloudEntries.length > 0 ||
      cloudQris.length > 0 ||
      cloudClosings.length > 0 ||
      cloudSusulan.length > 0 ||
      cloudLogs.length > 0;

    const localHasData =
      localCurrent.products.length > 0 ||
      Boolean(localCurrent.activeShift) ||
      localCurrent.stockEntries.length > 0 ||
      localCurrent.qrisSales.length > 0 ||
      localCurrent.closings.length > 0 ||
      localCurrent.afterClosingSales.length > 0 ||
      localCurrent.auditLogs.length > 0;

    // Jika Cloud masih benar-benar kosong sedangkan lokal sudah ada data uji coba -> auto-migrasi ke Cloud
    if (!cloudHasData && localHasData) {
      const { status } = await pushAllLocalPaketDataToCloud(safeStore, userId);
      return {
        dataset: localCurrent,
        syncedFromCloud: false,
        migratedLocalToCloud: status.state === 'synced',
        status,
      };
    }

    // Sinkronkan custom logos jika ada di cloud
    if (settingRes.data?.custom_logos && typeof settingRes.data.custom_logos === 'object') {
      try {
        localStorage.setItem(
          `${STORAGE_PREFIX}_${safeStore}_customLogos`,
          JSON.stringify(settingRes.data.custom_logos)
        );
        window.dispatchEvent(new CustomEvent(PAKET_DATA_LOGO_UPDATED_EVENT, { detail: { storeId: safeStore } }));
      } catch {
        // ignore
      }
    }

    const mergedRaw: PaketDataDataset = {
      products: cloudProducts,
      activeShift: cloudShift,
      stockEntries: cloudEntries,
      qrisSales: cloudQris,
      closings: cloudClosings,
      afterClosingSales: cloudSusulan,
      auditLogs: cloudLogs,
    };

    const { dataset: finalDataset, rolledOver } = rolloverExpiredPaketDataShift(safeStore, mergedRaw);

    savePaketDataBucket(safeStore, 'products', finalDataset.products);
    savePaketDataBucket(safeStore, 'activeShift', finalDataset.activeShift);
    savePaketDataBucket(safeStore, 'stockEntries', finalDataset.stockEntries);
    savePaketDataBucket(safeStore, 'qrisSales', finalDataset.qrisSales);
    savePaketDataBucket(safeStore, 'closings', finalDataset.closings);
    savePaketDataBucket(safeStore, 'afterClosingSales', finalDataset.afterClosingSales);
    savePaketDataBucket(safeStore, 'auditLogs', finalDataset.auditLogs);

    if (rolledOver && finalDataset.activeShift) {
      const rolloverOps: PaketDataOutboxOpPayload[] = [
        { kind: 'UPSERT_ACTIVE_SHIFT', item: finalDataset.activeShift },
      ];
      if (finalDataset.closings[0]) {
        rolloverOps.push({ kind: 'UPSERT_CLOSINGS', items: [finalDataset.closings[0]] });
      }
      if (finalDataset.products.length > 0) {
        rolloverOps.push({ kind: 'UPSERT_PRODUCTS', items: finalDataset.products });
      }
      if (finalDataset.auditLogs[0]) {
        rolloverOps.push({ kind: 'UPSERT_AUDIT_LOGS', items: [finalDataset.auditLogs[0]] });
      }
      enqueuePaketDataSync(safeStore, rolloverOps, userId);
    }

    const nowIso = new Date().toISOString();
    setPaketDataLastSync(safeStore, nowIso);
    const okStatus: PaketDataSyncStatus = {
      state: 'synced',
      pendingCount: getPaketDataOutboxCount(safeStore),
      lastSyncedAt: nowIso,
    };
    emitSyncStatus(safeStore, okStatus);

    return {
      dataset: finalDataset,
      syncedFromCloud: true,
      migratedLocalToCloud: false,
      status: okStatus,
    };
  } catch (err) {
    const errStatus: PaketDataSyncStatus = {
      state: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
      pendingCount: getPaketDataOutboxCount(safeStore),
      lastSyncedAt: getPaketDataLastSync(safeStore),
      errorMessage: formatSupabaseErrorMessage(err),
    };
    emitSyncStatus(safeStore, errStatus);
    return {
      dataset: localCurrent,
      syncedFromCloud: false,
      migratedLocalToCloud: false,
      status: errStatus,
    };
  }
}

/**
 * Dengarkan perubahan realtime pada schema `paket_data` untuk storeId terkait.
 */
export function subscribePaketDataRealtime(
  storeId: string,
  onRemoteUpdate: () => void
): () => void {
  const safeStore = storeId && storeId.trim() ? storeId.trim() : 'default';
  let debounceTimer: number | null = null;

  const scheduleRefresh = () => {
    if (isPaketDataRecentSelfWrite(safeStore)) return;
    if (debounceTimer) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      onRemoteUpdate();
    }, 450);
  };

  const channel = supabase
    .channel(`paket-data-rt-${safeStore}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: PAKET_DATA_SUPABASE_SCHEMA,
        filter: `store_id=eq.${safeStore}`,
      },
      scheduleRefresh
    )
    .subscribe();

  return () => {
    if (debounceTimer) window.clearTimeout(debounceTimer);
    try {
      void supabase.removeChannel(channel);
    } catch {
      // ignore
    }
  };
}

/**
 * Tarik ringkas arsip closing shift Paket Data untuk perhitungan Saldo Laci & Laporan Utama.
 */
export async function fetchPaketDataClosingsFromCloud(
  storeId: string
): Promise<PaketDataClosingRecord[] | null> {
  if (!storeId || storeId === 'all') return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  try {
    const { data, error } = await schemaClient()
      .from('shift_closings')
      .select('*')
      .eq('store_id', storeId)
      .order('timestamp', { ascending: false })
      .limit(365);
    if (error || !data) return null;
    const mapped = data.map(mapRowToClosing);
    savePaketDataBucket(storeId, 'closings', mapped);
    return mapped;
  } catch {
    return null;
  }
}
