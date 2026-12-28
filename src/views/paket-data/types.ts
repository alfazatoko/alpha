export type PaketDataTab = 'beranda' | 'produk' | 'stok' | 'riwayat' | 'laporan' | 'notifikasi' | 'setting';

export type PaketDataLogoSlot =
  | 'telkomsel'
  | 'byu'
  | 'indosat'
  | 'im3'
  | 'xl'
  | 'axis'
  | 'tri'
  | 'smartfren'
  | 'lainnya';

export interface PaketDataPendingAbsen {
  date: string;
  cashierName: string;
  shiftName: string;
  timestamp: string;
}

export type PaketDataOperator =
  | 'Telkomsel'
  | 'Indosat'
  | 'XL'
  | 'Tri'
  | 'Axis'
  | 'Smartfren'
  | 'Lainnya';

export type PaketDataCategory =
  | 'Voucher'
  | 'Perdana'
  | 'Pulsa'
  | 'Lainnya';

export interface PaketDataProduct {
  id: string;
  storeId: string;
  name: string;
  operator: PaketDataOperator;
  category: PaketDataCategory;
  costPrice: number;
  sellingPrice: number;
  currentStock: number;
  minStockLevel: number;
  isHidden?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaketDataStockEntry {
  id: string;
  storeId: string;
  productId: string;
  productName: string;
  operator: PaketDataOperator;
  qty: number;
  costPrice: number;
  totalCost: number;
  previousStock: number;
  newStock: number;
  cashierName: string;
  note?: string;
  date: string;
  timestamp: string;
}

export interface PaketDataQrisSale {
  id: string;
  storeId: string;
  shiftId: string;
  productId: string;
  productName: string;
  operator: PaketDataOperator;
  qty: number;
  sellingPrice: number;
  costPrice: number;
  totalAmount: number;
  totalCost: number;
  cashierName: string;
  date: string;
  timestamp: string;
}

export interface PaketDataClosingItem {
  productId: string;
  productName: string;
  operator: PaketDataOperator;
  costPrice: number;
  sellingPrice: number;
  initialStock: number;
  incomingStock: number;
  finalStock: number;
  soldPcs: number;
  qrisPcs: number;
  cashPcs: number;
  qrisAmount: number;
  cashAmount: number;
  totalOmset: number;
  totalCost: number;
  profit: number;
}

export interface PaketDataClosingRecord {
  id: string;
  storeId: string;
  shiftNumber: number;
  shiftName: string;
  date: string;
  timestamp: string;
  cashierFromName: string;
  cashierToName: string;
  totalInitialStock: number;
  totalIncomingStock: number;
  totalFinalStock: number;
  totalSoldPcs: number;
  totalCashPcs: number;
  totalQrisPcs: number;
  totalOmset: number;
  totalModalHpp: number;
  totalLabaBersih: number;
  qrisAmount: number;
  cashExpected: number;
  cashPhysical: number;
  cashDifference: number;
  isLocked: boolean;
  note?: string;
  items: PaketDataClosingItem[];
}

export interface PaketDataAfterClosingSale {
  id: string;
  storeId: string;
  closingId?: string;
  productId: string;
  productName: string;
  operator: PaketDataOperator;
  qty: number;
  sellingPrice: number;
  costPrice: number;
  totalAmount: number;
  totalCost: number;
  paymentMethod: 'CASH' | 'QRIS';
  cashDestination: 'TITIP_LACI' | 'SETOR_OWNER';
  cashierName: string;
  date: string;
  timestamp: string;
  acknowledgedByMorningCashier?: boolean;
}

export type PaketDataAuditCategory =
  | 'produk'
  | 'stok'
  | 'closing'
  | 'qris'
  | 'susulan'
  | 'alert';

export type PaketDataAuditReasonType =
  | 'sale'
  | 'audit_loss'
  | 'adjustment'
  | 'restock';

export interface PaketDataAuditLogMetadata {
  oldStock?: number;
  newStock?: number;
  delta?: number;
  reasonType?: PaketDataAuditReasonType;
  unitCost?: number;
  unitPrice?: number;
  lossAmount?: number;
  isHighRisk?: boolean;
}

export interface PaketDataAuditLog {
  id: string;
  storeId: string;
  category: PaketDataAuditCategory;
  productId?: string;
  title: string;
  detail: string;
  actorName: string;
  date: string;
  timestamp: string;
  metadata?: PaketDataAuditLogMetadata;
}

export interface PaketDataProductTimelineEvent {
  id: string;
  kind: 'RESTOK' | 'SALE_CLOSING' | 'SALE_QRIS' | 'SALE_SUSULAN' | 'REVISI' | 'EDIT' | 'BARU';
  title: string;
  detail: string;
  badgeText: string;
  badgeTone: 'emerald' | 'blue' | 'sky' | 'amber' | 'indigo' | 'rose' | 'slate';
  amountText?: string;
  actorName: string;
  date: string;
  timestamp: string;
}

export interface PaketDataActiveShift {
  id: string;
  storeId: string;
  status: 'OPEN' | 'CLOSED';
  shiftNumber: number;
  shiftName: string;
  date: string;
  openedAt: string;
  openedBy: string;
  initialStocks: Record<string, number>;
  incomingStocks: Record<string, number>;
  finalInputs: Record<string, number | ''>;
  closedAt?: string;
  closingId?: string;
}

export interface PaketDataDataset {
  products: PaketDataProduct[];
  stockEntries: PaketDataStockEntry[];
  qrisSales: PaketDataQrisSale[];
  closings: PaketDataClosingRecord[];
  afterClosingSales: PaketDataAfterClosingSale[];
  auditLogs: PaketDataAuditLog[];
  activeShift: PaketDataActiveShift | null;
}

export interface BulkParsedProductDraft {
  tempId: string;
  selected: boolean;
  name: string;
  operator: PaketDataOperator;
  category: PaketDataCategory;
  costPrice: number;
  sellingPrice: number;
  currentStock: number;
  minStockLevel: number;
}

