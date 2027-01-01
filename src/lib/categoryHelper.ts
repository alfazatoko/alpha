/**
 * categoryHelper.ts
 * Standar Arsitektur Sistem ID vs Display Label untuk Kategori Layanan & Sumber Transfer
 * 
 * 5 ID SISTEM UTAMA:
 * - BANK     : Transfer Bank (Default: Bank UOB)
 * - ewallet  : Dompet Digital (Default: DANA, di Toko 2 bisa dinamai GOPAY)
 * - PPOB     : Server Pulsa/Kuota (Default: Order Kuota)
 * - BANK_2   : Transfer Bank Sekunder (Default: Flip)
 * - PPOB_2   : Server PPOB Sekunder (Default: Sinergi Pulsa)
 * 
 * Logika perhitungan (Laporan, Saldo Keluar, Closing, Kasir, Profit) merujuk ke ID SISTEM.
 * Nama tampilan (Display Label) hanya untuk layer tampilan UI, struk, dan tombol kasir.
 */

export type TransferSystemId =
  | 'BANK'
  | 'ewallet'
  | 'PPOB'
  | 'BANK_2'
  | 'PPOB_2'
  | 'APP_6'
  | 'APP_7'
  | 'APP_8'
  | 'APP_9'
  | 'APP_10';
export const TransferSystemId = {};
export type AppSystemId = TransferSystemId | 'TARIK' | 'AKSESORIS' | 'VOUCHER' | 'OTHER';
export type WalletAppType = 'TRANSFER' | 'PPOB';

export const ALL_TRANSFER_CHANNEL_IDS: TransferSystemId[] = [
  'BANK',
  'ewallet',
  'PPOB',
  'BANK_2',
  'PPOB_2',
  'APP_6',
  'APP_7',
  'APP_8',
  'APP_9',
  'APP_10'
];

export const EXTRA_WALLET_IDS: TransferSystemId[] = ['APP_6', 'APP_7', 'APP_8', 'APP_9', 'APP_10'];
export const STANDARD_ADMIN_KEY = '__STANDARD__';

export interface WalletSlotConfig {
  id: TransferSystemId;
  label: string;
  sub?: string;
  type: WalletAppType;
  icon: string;
  hidden: boolean;
  enabled: boolean;
  order: number;
  autoAdminEnabled: boolean;
}

export interface ConfiguredTransferChannel extends WalletSlotConfig {
  sub: string;
  isExtraSlot: boolean;
}

export interface AdminRuleItem {
  max: number;
  admin: number;
}

export interface PopupListItem {
  id: string;
  name: string;
  icon: string;
  color: string;
  fee?: number;
}

export const DEFAULT_POPUP_ITEMS: Record<string, PopupListItem[]> = {
  'TRANSFER_BANK': [
    { id: 'BANK BRI', name: 'BRI', icon: 'fa-building-columns', color: 'text-blue-600', fee: 0 },
    { id: 'BANK BNI', name: 'BNI', icon: 'fa-building-columns', color: 'text-orange-600', fee: 0 },
    { id: 'BANK BCA', name: 'BCA', icon: 'fa-building-columns', color: 'text-blue-800', fee: 0 },
    { id: 'BANK MANDIRI', name: 'MANDIRI', icon: 'fa-building-columns', color: 'text-yellow-600', fee: 0 },
    { id: 'BANK LAINNYA', name: 'LAINNYA', icon: 'fa-building-columns', color: 'text-slate-600', fee: 0 }
  ],
  'TOPUP_EWALLET': [
    { id: 'DANA', name: 'DANA', icon: 'fa-wallet', color: 'text-blue-500', fee: 200 },
    { id: 'GOPAY', name: 'GOPAY', icon: 'fa-wallet', color: 'text-green-500', fee: 900 },
    { id: 'OVO', name: 'OVO', icon: 'fa-wallet', color: 'text-purple-500', fee: 700 },
    { id: 'SHOPEEPAY', name: 'SHOPEEPAY', icon: 'fa-wallet', color: 'text-orange-500', fee: 100 },
    { id: 'LINKAJA', name: 'LINKAJA', icon: 'fa-wallet', color: 'text-red-500', fee: 800 }
  ],
  'PPOB': [
    { id: 'MAXIM', name: 'MAXIM', icon: 'fa-car', color: 'text-yellow-500', fee: 2200 },
    { id: 'PULSA', name: 'PULSA', icon: 'fa-mobile-screen', color: 'text-amber-500', fee: 0 },
    { id: 'TOKEN LISTRIK', name: 'TOKEN LISTRIK', icon: 'fa-bolt', color: 'text-amber-500', fee: 1850 },
    { id: 'PDAM', name: 'PDAM', icon: 'fa-faucet-drip', color: 'text-blue-400', fee: 0 },
    { id: 'TAGIHAN LAIN', name: 'TAGIHAN LAIN', icon: 'fa-file-invoice', color: 'text-slate-500', fee: 0 }
  ],
  'TARIK_TUNAI': [
    { id: 'EDC / ATM', name: 'EDC/ATM', icon: 'fa-credit-card', color: 'text-slate-600' },
    { id: 'QRIS', name: 'QRIS', icon: 'fa-qrcode', color: 'text-[#0066ff]' },
    { id: 'TRANSFER BANK', name: 'TRANSFER', icon: 'fa-building-columns', color: 'text-blue-600' },
    { id: 'DANA', name: 'DANA', icon: 'fa-wallet', color: 'text-blue-500' },
    { id: 'GOPAY', name: 'GOPAY', icon: 'fa-wallet', color: 'text-green-500' }
  ],
  'AKSESORIS': [
    { id: 'CHARGER', name: 'CHARGER', icon: 'fa-plug', color: 'text-blue-500' },
    { id: 'KABEL DATA', name: 'KABEL DATA', icon: 'fa-bolt', color: 'text-amber-500' },
    { id: 'HEADSET', name: 'HEADSET', icon: 'fa-headphones', color: 'text-purple-500' },
    { id: 'TEMPERED GLASS', name: 'TEMPERED GLASS', icon: 'fa-mobile-screen', color: 'text-emerald-500' },
    { id: 'CASING', name: 'CASING', icon: 'fa-shield-halved', color: 'text-indigo-500' },
    { id: 'POWERBANK', name: 'POWERBANK', icon: 'fa-battery-full', color: 'text-teal-500' },
    { id: 'SPEAKER', name: 'SPEAKER', icon: 'fa-volume-high', color: 'text-rose-500' },
    { id: 'MEMORY / OTG', name: 'MEMORY / OTG', icon: 'fa-hard-drive', color: 'text-cyan-500' },
    { id: 'HOLDER HP', name: 'HOLDER HP', icon: 'fa-mobile', color: 'text-orange-500' },
    { id: 'LAINNYA', name: 'LAINNYA', icon: 'fa-box-open', color: 'text-slate-600' }
  ]
};

export const DEFAULT_POPUP_LISTS: Record<string, PopupListItem[]> = {
  BANK: DEFAULT_POPUP_ITEMS['TRANSFER_BANK'],
  ORDER_KUOTA: [...DEFAULT_POPUP_ITEMS['TOPUP_EWALLET'], ...DEFAULT_POPUP_ITEMS['PPOB']],
  FLIP: [...DEFAULT_POPUP_ITEMS['TRANSFER_BANK'], ...DEFAULT_POPUP_ITEMS['TOPUP_EWALLET']],
  DANA: [],
  SINERGI_PULSA: [...DEFAULT_POPUP_ITEMS['PPOB'], ...DEFAULT_POPUP_ITEMS['TOPUP_EWALLET']],
  AKSESORIS: DEFAULT_POPUP_ITEMS['AKSESORIS']
};

export const mergePopupListWithDefaults = (sourceLists?: Record<string, any[]> | null): Record<string, PopupListItem[]> => {
  if (!sourceLists || typeof sourceLists !== 'object') {
    return Object.fromEntries(
      Object.entries(DEFAULT_POPUP_LISTS).map(([k, v]) => [k, v.map(item => ({ ...item }))])
    );
  }
  const res: Record<string, PopupListItem[]> = {};
  const defaultKeys = ['BANK', 'ORDER_KUOTA', 'FLIP', 'DANA', 'SINERGI_PULSA', 'AKSESORIS'];
  for (const key of defaultKeys) {
    const src = sourceLists[key];
    const def = DEFAULT_POPUP_LISTS[key] || [];
    if (Array.isArray(src)) {
      res[key] = src.length === 0
        ? []
        : src.map(item => {
            const defaultItem = def.find((d) => d.id === item.id || d.name === item.name);
            const hasFee = item.fee !== undefined && item.fee !== null && !isNaN(Number(item.fee));
            const itemFee = hasFee ? Number(item.fee) : (defaultItem?.fee !== undefined ? Number(defaultItem.fee) : 0);
            return {
              ...(defaultItem || {}),
              ...item,
              fee: itemFee
            };
          });
    } else {
      res[key] = def.map(item => ({ ...item }));
    }
  }
  // Preserve extra custom wallet lists (APP_6..APP_10 or custom keys)
  for (const extraKey of Object.keys(sourceLists)) {
    if (defaultKeys.includes(extraKey)) continue;
    const src = sourceLists[extraKey];
    if (Array.isArray(src)) {
      res[extraKey] = src.map(item => ({
        ...item,
        fee: item.fee !== undefined && item.fee !== null && !isNaN(Number(item.fee)) ? Number(item.fee) : 0
      }));
    }
  }
  return res;
};

export const getPopupListKeyForChannel = (channelId: TransferSystemId): string => {
  if (channelId === 'BANK') return 'BANK';
  if (channelId === 'ewallet') return 'DANA';
  if (channelId === 'PPOB') return 'ORDER_KUOTA';
  if (channelId === 'BANK_2') return 'FLIP';
  if (channelId === 'PPOB_2') return 'SINERGI_PULSA';
  return channelId;
};

/**
 * Sinkronisasi dua arah key System ID dan alias legacy untuk custom button labels
 */
export const syncCustomLabelAliases = (labels: Record<string, any>): Record<string, any> => {
  const synced = { ...labels };
  if (synced._WALLET_SLOTS_ && typeof synced._WALLET_SLOTS_ === 'object') {
    for (const [id, rawSlot] of Object.entries(synced._WALLET_SLOTS_ as Record<string, any>)) {
      if (!rawSlot || typeof rawSlot !== 'object') continue;
      if (typeof rawSlot.label === 'string' && rawSlot.label.trim()) {
        synced[id] = rawSlot.label.trim();
      }
      if (rawSlot.hidden !== undefined || rawSlot.enabled === false) {
        synced[`HIDE_${id}`] = rawSlot.enabled === false ? true : !!rawSlot.hidden;
      }
    }
  }
  if (synced.ewallet) synced.DANA = synced.ewallet;
  else if (synced.DANA) synced.ewallet = synced.DANA;

  if (synced.PPOB) synced['ORDER KUOTA'] = synced.PPOB;
  else if (synced['ORDER KUOTA']) synced.PPOB = synced['ORDER KUOTA'];

  if (synced.BANK_2) synced.FLIP = synced.BANK_2;
  else if (synced.FLIP) synced.BANK_2 = synced.FLIP;

  if (synced.PPOB_2) synced['SINERGI PULSA'] = synced.PPOB_2;
  else if (synced['SINERGI PULSA']) synced.PPOB_2 = synced['SINERGI PULSA'];

  if (synced.HIDE_BANK !== undefined && synced['HIDE_Transfer Bank'] === undefined) synced['HIDE_Transfer Bank'] = synced.HIDE_BANK;
  if (synced.HIDE_ewallet !== undefined) synced.HIDE_DANA = synced.HIDE_ewallet;
  if (synced.HIDE_PPOB !== undefined) synced['HIDE_ORDER KUOTA'] = synced.HIDE_PPOB;
  if (synced.HIDE_BANK_2 !== undefined) synced.HIDE_FLIP = synced.HIDE_BANK_2;
  if (synced.HIDE_PPOB_2 !== undefined) synced['HIDE_SINERGI PULSA'] = synced.HIDE_PPOB_2;

  if (synced._TARIK_SLOTS_ && typeof synced._TARIK_SLOTS_ === 'object') {
    for (const [id, rawSlot] of Object.entries(synced._TARIK_SLOTS_ as Record<string, any>)) {
      if (!rawSlot || typeof rawSlot !== 'object') continue;
      const def = (DEFAULT_TARIK_SLOTS as Record<string, TarikSlotConfig>)[id];
      if (!def) continue;
      if (typeof rawSlot.label === 'string' && rawSlot.label.trim()) {
        synced[def.legacyKey] = rawSlot.label.trim();
        synced[id] = rawSlot.label.trim();
      }
      if (rawSlot.hidden !== undefined) {
        synced[def.hideKey] = !!rawSlot.hidden;
        synced[`HIDE_${id}`] = !!rawSlot.hidden;
      }
    }
  }
  return synced;
};

export type ModeLayananId = 'DIGITAL' | 'TARIK' | 'AKSESORIS' | 'VOUCHER';

export interface ModeLayananDef {
  id: ModeLayananId;
  defaultLabel: string;
  icon: string;
  fungsiSummary: string;
}

export const MODE_LAYANAN_DEFS: ModeLayananDef[] = [
  { id: 'DIGITAL', defaultLabel: 'Transfer', icon: 'fa-paper-plane', fungsiSummary: 'Transfer / E-Wallet / PPOB' },
  { id: 'TARIK', defaultLabel: 'Tarik Tunai', icon: 'fa-money-bill-transfer', fungsiSummary: 'Tarik Tunai Laci' },
  { id: 'AKSESORIS', defaultLabel: 'Aksesoris', icon: 'fa-headset', fungsiSummary: 'Penjualan Barang / Acc' },
  { id: 'VOUCHER', defaultLabel: 'Paket Data', icon: 'fa-box-open', fungsiSummary: 'Jual Cepat Paket Data' }
];

export const getModeDisplayLabel = (
  modeId: ModeLayananId,
  customLabels?: Record<string, any>
): string => {
  const labels = customLabels || getStoredCustomLabels();
  const raw = labels?.[modeId];
  if (modeId === 'VOUCHER') {
    if (raw && typeof raw === 'string' && raw.trim() && raw.trim().toLowerCase() !== 'voucher') {
      return raw.trim();
    }
    return 'Paket Data';
  }
  const def = MODE_LAYANAN_DEFS.find(m => m.id === modeId);
  if (raw && typeof raw === 'string' && raw.trim()) return raw.trim();
  return def?.defaultLabel || modeId;
};

export type TarikSourceId = 'TARIK_EDC' | 'TARIK_QRIS' | 'TARIK_BANK' | 'TARIK_DANA' | 'TARIK_GOPAY';

export const TARIK_SOURCE_IDS: TarikSourceId[] = [
  'TARIK_EDC',
  'TARIK_QRIS',
  'TARIK_BANK',
  'TARIK_DANA',
  'TARIK_GOPAY'
];

export interface TarikSlotConfig {
  id: TarikSourceId;
  label: string;
  legacyKey: string;
  hideKey: string;
  valueToken: string;
  icon: string;
  color: string;
  hidden: boolean;
  order: number;
}

export const DEFAULT_TARIK_SLOTS: Record<TarikSourceId, TarikSlotConfig> = {
  TARIK_EDC:   { id: 'TARIK_EDC',   label: 'EDC/ATM', legacyKey: 'EDC / ATM',     hideKey: 'HIDE_EDC / ATM',     valueToken: 'ATM/EDC', icon: 'fa-credit-card',      color: 'text-blue-500',    hidden: false, order: 0 },
  TARIK_QRIS:  { id: 'TARIK_QRIS',  label: 'QRIS',    legacyKey: 'QRIS',          hideKey: 'HIDE_QRIS',          valueToken: 'QRIS',    icon: 'fa-qrcode',           color: 'text-purple-500',  hidden: false, order: 1 },
  TARIK_BANK:  { id: 'TARIK_BANK',  label: 'BANK',    legacyKey: 'TRANSFER BANK', hideKey: 'HIDE_TRANSFER BANK', valueToken: 'BANK',    icon: 'fa-building-columns', color: 'text-indigo-500',  hidden: false, order: 2 },
  TARIK_DANA:  { id: 'TARIK_DANA',  label: 'DANA',    legacyKey: 'TARIK_DANA',    hideKey: 'HIDE_TARIK_DANA',    valueToken: 'DANA',    icon: 'fa-wallet',           color: 'text-sky-500',     hidden: false, order: 3 },
  TARIK_GOPAY: { id: 'TARIK_GOPAY', label: 'GOPAY',   legacyKey: 'GOPAY',         hideKey: 'HIDE_GOPAY',         valueToken: 'GOPAY',   icon: 'fa-wallet',           color: 'text-emerald-500', hidden: false, order: 4 }
};

export const getConfiguredTarikSources = (
  customLabels?: Record<string, any>
): TarikSlotConfig[] => {
  const labels = customLabels || getStoredCustomLabels();
  const savedSlots = (labels && typeof labels._TARIK_SLOTS_ === 'object' && labels._TARIK_SLOTS_)
    ? (labels._TARIK_SLOTS_ as Record<string, Partial<TarikSlotConfig>>)
    : {};

  return TARIK_SOURCE_IDS.map((id, idx) => {
    const def = DEFAULT_TARIK_SLOTS[id];
    const saved = savedSlots[id] || {};
    const legacyVal = labels[def.legacyKey];
    const fallbackLabel = (id === 'TARIK_BANK' && (!legacyVal || String(legacyVal).toUpperCase() === 'TRANSFER'))
      ? 'BANK'
      : String(legacyVal || def.label);
    const rawLabel = (saved.label || labels[id] || fallbackLabel).trim() || def.label;
    const hidden = saved.hidden !== undefined
      ? !!saved.hidden
      : labels['HIDE_' + id] !== undefined
        ? !!labels['HIDE_' + id]
        : !!labels[def.hideKey];
    const order = typeof saved.order === 'number' && !isNaN(saved.order) ? saved.order : idx;
    return {
      ...def,
      label: rawLabel,
      hidden,
      order
    };
  }).sort((a, b) => a.order - b.order);
};

export const getVisibleTarikSources = (
  customLabels?: Record<string, any>
): TarikSlotConfig[] => {
  return getConfiguredTarikSources(customLabels).filter(s => !s.hidden);
};

export const resolveTarikSourceId = (
  raw: string | undefined | null,
  customLabels?: Record<string, any>
): TarikSourceId | null => {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  if ((TARIK_SOURCE_IDS as string[]).includes(upper)) return upper as TarikSourceId;
  if (upper.includes('EDC') || upper.includes('ATM')) return 'TARIK_EDC';
  if (upper === 'QRIS') return 'TARIK_QRIS';
  if (upper === 'BANK' || upper === 'TRANSFER' || upper === 'TRANSFER BANK') return 'TARIK_BANK';
  if (upper === 'DANA' || upper === 'TARIK_DANA') return 'TARIK_DANA';
  if (upper === 'GOPAY') return 'TARIK_GOPAY';
  const configured = getConfiguredTarikSources(customLabels);
  const found = configured.find(s => s.label.trim().toUpperCase() === upper);
  return found ? found.id : null;
};

export interface TransferChannelDef {
  id: TransferSystemId;
  defaultLabel: string;
  defaultSub: string;
  icon: string;
  hideKey: string;
  legacyCategoryNames: string[];
  defaultHidden?: boolean;
}

export const TRANSFER_CHANNELS: TransferChannelDef[] = [
  {
    id: 'BANK',
    defaultLabel: 'Bank UOB',
    defaultSub: 'Bank',
    icon: 'fa-building-columns',
    hideKey: 'HIDE_BANK',
    legacyCategoryNames: ['Transfer Bank', 'BANK', 'Bank UOB', 'TRANSFER']
  },
  {
    id: 'ewallet',
    defaultLabel: 'DANA',
    defaultSub: 'E-Wallet',
    icon: 'fa-wallet',
    hideKey: 'HIDE_ewallet',
    legacyCategoryNames: ['DANA', 'Dana', 'ewallet', 'GOPAY', 'OVO', 'SHOPEEPAY']
  },
  {
    id: 'PPOB',
    defaultLabel: 'Order Kuota',
    defaultSub: 'PPOB',
    icon: 'fa-bolt',
    hideKey: 'HIDE_PPOB',
    legacyCategoryNames: ['Order Kuota', 'ORDER KUOTA', 'PPOB', 'Kuota']
  },
  {
    id: 'BANK_2',
    defaultLabel: 'Flip',
    defaultSub: 'Transfer',
    icon: 'fa-arrow-right-arrow-left',
    hideKey: 'HIDE_BANK_2',
    legacyCategoryNames: ['FLIP', 'Flip', 'BANK_2']
  },
  {
    id: 'PPOB_2',
    defaultLabel: 'Sinergi Pulsa',
    defaultSub: 'PPOB',
    icon: 'fa-tower-cell',
    hideKey: 'HIDE_PPOB_2',
    legacyCategoryNames: ['Sinergi Pulsa', 'SINERGI PULSA', 'PPOB_2', 'Sinergi'],
    defaultHidden: true
  },
  {
    id: 'APP_6',
    defaultLabel: 'Aplikasi 6',
    defaultSub: 'Dompet',
    icon: 'fa-wallet',
    hideKey: 'HIDE_APP_6',
    legacyCategoryNames: ['APP_6'],
    defaultHidden: true
  },
  {
    id: 'APP_7',
    defaultLabel: 'Aplikasi 7',
    defaultSub: 'Dompet',
    icon: 'fa-building-columns',
    hideKey: 'HIDE_APP_7',
    legacyCategoryNames: ['APP_7'],
    defaultHidden: true
  },
  {
    id: 'APP_8',
    defaultLabel: 'Aplikasi 8',
    defaultSub: 'Dompet',
    icon: 'fa-mobile-screen',
    hideKey: 'HIDE_APP_8',
    legacyCategoryNames: ['APP_8'],
    defaultHidden: true
  },
  {
    id: 'APP_9',
    defaultLabel: 'Aplikasi 9',
    defaultSub: 'Dompet',
    icon: 'fa-coins',
    hideKey: 'HIDE_APP_9',
    legacyCategoryNames: ['APP_9'],
    defaultHidden: true
  },
  {
    id: 'APP_10',
    defaultLabel: 'Aplikasi 10',
    defaultSub: 'Dompet',
    icon: 'fa-bolt',
    hideKey: 'HIDE_APP_10',
    legacyCategoryNames: ['APP_10'],
    defaultHidden: true
  }
];

export const DEFAULT_WALLET_SLOTS: Record<TransferSystemId, WalletSlotConfig> = {
  BANK: { id: 'BANK', label: 'Bank UOB', sub: 'Bank', type: 'TRANSFER', icon: 'fa-building-columns', hidden: false, enabled: true, order: 0, autoAdminEnabled: true },
  ewallet: { id: 'ewallet', label: 'DANA', sub: 'E-Wallet', type: 'TRANSFER', icon: 'fa-wallet', hidden: false, enabled: true, order: 1, autoAdminEnabled: true },
  PPOB: { id: 'PPOB', label: 'Order Kuota', sub: 'PPOB', type: 'PPOB', icon: 'fa-bolt', hidden: false, enabled: true, order: 2, autoAdminEnabled: false },
  BANK_2: { id: 'BANK_2', label: 'Flip', sub: 'Transfer', type: 'TRANSFER', icon: 'fa-arrow-right-arrow-left', hidden: false, enabled: true, order: 3, autoAdminEnabled: true },
  PPOB_2: { id: 'PPOB_2', label: 'Sinergi Pulsa', sub: 'PPOB', type: 'PPOB', icon: 'fa-tower-cell', hidden: true, enabled: true, order: 4, autoAdminEnabled: false },
  APP_6: { id: 'APP_6', label: 'Aplikasi 6', sub: 'Dompet', type: 'TRANSFER', icon: 'fa-wallet', hidden: true, enabled: false, order: 5, autoAdminEnabled: true },
  APP_7: { id: 'APP_7', label: 'Aplikasi 7', sub: 'Dompet', type: 'TRANSFER', icon: 'fa-building-columns', hidden: true, enabled: false, order: 6, autoAdminEnabled: true },
  APP_8: { id: 'APP_8', label: 'Aplikasi 8', sub: 'Dompet', type: 'TRANSFER', icon: 'fa-mobile-screen', hidden: true, enabled: false, order: 7, autoAdminEnabled: true },
  APP_9: { id: 'APP_9', label: 'Aplikasi 9', sub: 'Dompet', type: 'TRANSFER', icon: 'fa-coins', hidden: true, enabled: false, order: 8, autoAdminEnabled: true },
  APP_10: { id: 'APP_10', label: 'Aplikasi 10', sub: 'Dompet', type: 'PPOB', icon: 'fa-bolt', hidden: true, enabled: false, order: 9, autoAdminEnabled: false }
};

export const getConfiguredTransferChannels = (
  customLabels?: Record<string, any>
): ConfiguredTransferChannel[] => {
  const labels = customLabels || getStoredCustomLabels();
  const savedSlots = (labels && typeof labels._WALLET_SLOTS_ === 'object' && labels._WALLET_SLOTS_)
    ? (labels._WALLET_SLOTS_ as Record<string, Partial<WalletSlotConfig>>)
    : {};

  const legacyLabelLookup = (id: TransferSystemId, fallback: string): string => {
    if (id === 'BANK') return String(labels.BANK || labels['Transfer Bank'] || fallback);
    if (id === 'ewallet') return String(labels.ewallet || labels.DANA || fallback);
    if (id === 'PPOB') return String(labels.PPOB || labels['ORDER KUOTA'] || fallback);
    if (id === 'BANK_2') return String(labels.BANK_2 || labels.FLIP || fallback);
    if (id === 'PPOB_2') return String(labels.PPOB_2 || labels['SINERGI PULSA'] || fallback);
    return String(labels[id] || fallback);
  };

  const legacyHideLookup = (id: TransferSystemId, defHidden: boolean): boolean => {
    if (id === 'BANK') return labels.HIDE_BANK !== undefined ? !!labels.HIDE_BANK : defHidden;
    if (id === 'ewallet') return (labels.HIDE_ewallet ?? labels.HIDE_DANA) !== undefined ? !!(labels.HIDE_ewallet ?? labels.HIDE_DANA) : defHidden;
    if (id === 'PPOB') return (labels.HIDE_PPOB ?? labels['HIDE_ORDER KUOTA']) !== undefined ? !!(labels.HIDE_PPOB ?? labels['HIDE_ORDER KUOTA']) : defHidden;
    if (id === 'BANK_2') return (labels.HIDE_BANK_2 ?? labels.HIDE_FLIP) !== undefined ? !!(labels.HIDE_BANK_2 ?? labels.HIDE_FLIP) : defHidden;
    if (id === 'PPOB_2') return (labels.HIDE_PPOB_2 ?? labels['HIDE_SINERGI PULSA']) !== undefined ? !!(labels.HIDE_PPOB_2 ?? labels['HIDE_SINERGI PULSA']) : defHidden;
    return labels['HIDE_' + id] !== undefined ? !!labels['HIDE_' + id] : defHidden;
  };

  return ALL_TRANSFER_CHANNEL_IDS.map((id, idx) => {
    const def = DEFAULT_WALLET_SLOTS[id];
    const saved = savedSlots[id] || {};
    const isExtraSlot = EXTRA_WALLET_IDS.includes(id);
    const enabled = saved.enabled !== undefined ? !!saved.enabled : def.enabled;
    const type: WalletAppType = saved.type === 'PPOB' || saved.type === 'TRANSFER' ? saved.type : def.type;
    const rawLabel = (saved.label || legacyLabelLookup(id, def.label)).trim() || def.label;
    const hidden = !enabled
      ? true
      : saved.hidden !== undefined
        ? !!saved.hidden
        : legacyHideLookup(id, def.hidden);
    const autoAdminEnabled = saved.autoAdminEnabled !== undefined
      ? !!saved.autoAdminEnabled
      : def.autoAdminEnabled;
    const order = typeof saved.order === 'number' && !isNaN(saved.order) ? saved.order : idx;
    const icon = saved.icon || def.icon;
    const sub = saved.sub || (type === 'PPOB' ? 'PPOB' : (def.sub || 'Transfer'));

    return {
      id,
      label: rawLabel,
      sub,
      type,
      icon,
      hidden,
      enabled,
      order,
      autoAdminEnabled,
      isExtraSlot
    };
  }).sort((a, b) => a.order - b.order);
};

export const getVisibleTransferChannels = (
  customLabels?: Record<string, any>
): ConfiguredTransferChannel[] => {
  return getConfiguredTransferChannels(customLabels).filter(ch => ch.enabled && !ch.hidden);
};

export const isChannelPpob = (
  channelId: TransferSystemId | string | undefined | null,
  customLabels?: Record<string, any>
): boolean => {
  if (!channelId) return false;
  const ch = getConfiguredTransferChannels(customLabels).find(c => c.id === channelId);
  if (ch) return ch.type === 'PPOB';
  return channelId === 'PPOB' || channelId === 'PPOB_2';
};

export const isChannelAutoAdminEnabled = (
  channelId: TransferSystemId | string | undefined | null,
  customLabels?: Record<string, any>
): boolean => {
  if (!channelId) return false;
  if (channelId === 'TARIK') return true;
  const ch = getConfiguredTransferChannels(customLabels).find(c => c.id === channelId);
  return ch ? ch.autoAdminEnabled : false;
};

export const resolveAdminRulesForChannel = (
  adminRules: Record<string, AdminRuleItem[]> | undefined | null,
  channelId: TransferSystemId | 'TARIK' | string | undefined | null,
  customLabels?: Record<string, any>
): AdminRuleItem[] => {
  if (!adminRules || !channelId) return [];
  if (channelId === 'TARIK' || channelId === 'Tarik Tunai') {
    const tarikRules = adminRules['TARIK'] || adminRules['Tarik Tunai'] || [];
    return Array.isArray(tarikRules) ? tarikRules : [];
  }
  const ch = getConfiguredTransferChannels(customLabels).find(c => c.id === channelId);
  if (ch && !ch.autoAdminEnabled) return [];

  const legacyAliases: Record<string, string[]> = {
    BANK: ['Transfer Bank', 'Bank UOB'],
    ewallet: ['DANA', 'Dana'],
    BANK_2: ['FLIP', 'Flip'],
    PPOB: ['Order Kuota'],
    PPOB_2: ['Sinergi Pulsa']
  };

  const candidates = [
    String(channelId),
    ...(ch ? [ch.label] : []),
    ...(legacyAliases[String(channelId)] || [])
  ];

  for (const key of candidates) {
    const list = adminRules[key];
    if (Array.isArray(list) && list.length > 0) {
      return list;
    }
  }

  // Fallback ke Aturan Standar (jika tidak dimatikan khusus untuk channel ini)
  const disableStandardFlag = (adminRules as any)[`__DISABLE_STANDARD_${channelId}`];
  if (!disableStandardFlag) {
    const std = adminRules[STANDARD_ADMIN_KEY];
    if (Array.isArray(std) && std.length > 0) return std;
  }
  return [];
};

export const DEFAULT_CUSTOM_BUTTON_LABELS: Record<string, string | boolean> = {
  DIGITAL: 'Transfer',
  TARIK: 'Tarik Tunai',
  AKSESORIS: 'Aksesoris',
  VOUCHER: 'Paket Data',

  // 5 System IDs Utama
  BANK: 'Bank UOB',
  ewallet: 'DANA',
  PPOB: 'Order Kuota',
  BANK_2: 'Flip',
  PPOB_2: 'Sinergi Pulsa',

  // Hide flags untuk 5 System IDs
  HIDE_BANK: false,
  HIDE_ewallet: false,
  HIDE_PPOB: false,
  HIDE_BANK_2: false,
  HIDE_PPOB_2: true,

  // Legacy key aliases agar kompatibel jika ada data lama yang tersimpan
  DANA: 'DANA',
  'ORDER KUOTA': 'Order Kuota',
  FLIP: 'Flip',
  'SINERGI PULSA': 'Sinergi Pulsa',
  'HIDE_SINERGI PULSA': true,

  // Sumber Masuk / Tarik Tunai
  'EDC / ATM': 'EDC/ATM',
  QRIS: 'QRIS',
  'TRANSFER BANK': 'TRANSFER',
  TARIK_DANA: 'DANA',
  GOPAY: 'GOPAY'
};

/**
 * Membaca custom labels dari localStorage toko aktif
 */
export const getStoredCustomLabels = (storeId?: string): Record<string, any> => {
  try {
    const storeKey = storeId && storeId !== 'all' ? `alphaPro_${storeId}_custom_labels` : 'alphaPro_custom_labels';
    const saved = localStorage.getItem(storeKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      // Sinkronisasi alias ewallet jika salah satu key diubah (ewallet vs DANA)
      if (parsed.DANA && parsed.DANA !== 'DANA' && (!parsed.ewallet || parsed.ewallet === 'DANA')) {
        parsed.ewallet = parsed.DANA;
      } else if (parsed.ewallet && parsed.ewallet !== 'DANA' && (!parsed.DANA || parsed.DANA === 'DANA')) {
        parsed.DANA = parsed.ewallet;
      }
      return { ...DEFAULT_CUSTOM_BUTTON_LABELS, ...parsed };
    }
  } catch (e) { }
  return { ...DEFAULT_CUSTOM_BUTTON_LABELS };
};

/**
 * Mendapatkan Label Tampilan Aktif untuk System ID tertentu
 */
export const getChannelDisplayLabel = (
  channelId: TransferSystemId,
  customLabels?: Record<string, any>
): string => {
  const labels = customLabels || getStoredCustomLabels();
  const slotLabel = labels?._WALLET_SLOTS_?.[channelId]?.label;
  if (slotLabel && String(slotLabel).trim()) return String(slotLabel).trim();
  switch (channelId) {
    case 'BANK':
      return (labels.BANK || labels['Transfer Bank'] || 'Bank UOB') as string;
    case 'ewallet':
      return (labels.ewallet || labels.DANA || 'DANA') as string;
    case 'PPOB':
      return (labels.PPOB || labels['ORDER KUOTA'] || 'Order Kuota') as string;
    case 'BANK_2':
      return (labels.BANK_2 || labels.FLIP || 'Flip') as string;
    case 'PPOB_2':
      return (labels.PPOB_2 || labels['SINERGI PULSA'] || 'Sinergi Pulsa') as string;
    default:
      return String(labels[channelId] || DEFAULT_WALLET_SLOTS[channelId]?.label || channelId);
  }
};

/**
 * Cek apakah sebuah channel disembunyikan
 */
export const isChannelHidden = (
  channelId: TransferSystemId,
  customLabels?: Record<string, any>
): boolean => {
  const labels = customLabels || getStoredCustomLabels();
  const slot = labels?._WALLET_SLOTS_?.[channelId];
  if (slot) {
    if (slot.enabled === false) return true;
    if (slot.hidden !== undefined) return !!slot.hidden;
  }
  switch (channelId) {
    case 'BANK':
      return !!labels.HIDE_BANK;
    case 'ewallet':
      return !!(labels.HIDE_ewallet ?? labels.HIDE_DANA);
    case 'PPOB':
      return !!(labels.HIDE_PPOB ?? labels['HIDE_ORDER KUOTA']);
    case 'BANK_2':
      return !!(labels.HIDE_BANK_2 ?? labels.HIDE_FLIP);
    case 'PPOB_2':
      return !!(labels.HIDE_PPOB_2 ?? labels['HIDE_SINERGI PULSA']);
    default:
      return slot ? !!slot.hidden : (EXTRA_WALLET_IDS.includes(channelId) ? !labels['SHOW_' + channelId] : !!labels['HIDE_' + channelId]);
  }
};

/**
 * Mendapatkan ID SISTEM dari sebuah transaksi.
 * 1. Pertama cek apakah ada tag eksplisit [SYS:xxx] di keterangan transaksi.
 * 2. Jika tidak ada, cek kecocokan kategori dengan System ID atau nama bawaan lama.
 */
export const getTransactionSystemId = (
  tx: { kategori?: string; keterangan?: string } | undefined | null,
  customLabels?: Record<string, any>
): AppSystemId => {
  if (!tx) return 'OTHER';

  const ket = (tx.keterangan || '').trim();
  const kat = (tx.kategori || '').trim();

  // GUARD PRIORITAS PERTAMA:
  // Transaksi 'Isi Saldo Bank', 'Isi Modal Tunai', 'Modal Awal', dll.
  // adalah INJEKSI MODAL, bukan transaksi layanan/penjualan.
  // Harus di-return 'OTHER' SEBELUM logika apapun di bawah ini berjalan.
  const lowerKatGuard = kat.toLowerCase();
  if (
    lowerKatGuard.startsWith('isi ') ||
    lowerKatGuard.startsWith('isi saldo') ||
    lowerKatGuard.startsWith('isi modal') ||
    lowerKatGuard === 'modal awal' ||
    lowerKatGuard === 'saldo awal' ||
    lowerKatGuard === 'isi modal tunai'
  ) return 'OTHER';

  // 1. Cek marker eksplisit di keterangan: [SYS:ewallet], [SYS:BANK], [SYS:APP_6], dll
  const sysMatch = ket.match(/\[SYS:(BANK|ewallet|PPOB|BANK_2|PPOB_2|APP_6|APP_7|APP_8|APP_9|APP_10|TARIK|AKSESORIS|VOUCHER)\]/i);
  if (sysMatch && sysMatch[1]) {
    const val = sysMatch[1].toUpperCase();
    if (val === 'BANK') return 'BANK';
    if (val === 'EWALLET') return 'ewallet';
    if (val === 'PPOB') return 'PPOB';
    if (val === 'BANK_2') return 'BANK_2';
    if (val === 'PPOB_2') return 'PPOB_2';
    if (val === 'APP_6') return 'APP_6';
    if (val === 'APP_7') return 'APP_7';
    if (val === 'APP_8') return 'APP_8';
    if (val === 'APP_9') return 'APP_9';
    if (val === 'APP_10') return 'APP_10';
    if (val === 'TARIK') return 'TARIK';
    if (val === 'AKSESORIS') return 'AKSESORIS';
    if (val === 'VOUCHER') return 'VOUCHER';
  }

  // 2. Cek apakah kategori cocok dengan System ID langsung
  for (const chId of ALL_TRANSFER_CHANNEL_IDS) {
    if (kat.toUpperCase() === chId.toUpperCase()) return chId;
  }

  // 3. Cek apakah kategori cocok dengan nama tampilan aktif di toko (slot 1 s/d 10)
  const labels = customLabels || getStoredCustomLabels();
  const lowerKat = kat.toLowerCase();
  const configured = getConfiguredTransferChannels(labels);
  for (const ch of configured) {
    if (lowerKat === ch.label.toLowerCase()) return ch.id;
  }

  const ewalletLabel = (labels.ewallet || labels.DANA || 'DANA').toString().toLowerCase();
  const bankLabel = (labels.BANK || 'Bank UOB').toString().toLowerCase();
  const ppobLabel = (labels.PPOB || labels['ORDER KUOTA'] || 'Order Kuota').toString().toLowerCase();
  const bank2Label = (labels.BANK_2 || labels.FLIP || 'Flip').toString().toLowerCase();
  const ppob2Label = (labels.PPOB_2 || labels['SINERGI PULSA'] || 'Sinergi Pulsa').toString().toLowerCase();

  if (lowerKat === ewalletLabel) return 'ewallet';
  if (lowerKat === bankLabel) return 'BANK';
  if (lowerKat === ppobLabel) return 'PPOB';
  if (lowerKat === bank2Label) return 'BANK_2';
  if (lowerKat === ppob2Label) return 'PPOB_2';
  if (lowerKat === (labels.TARIK || 'Tarik Tunai').toString().toLowerCase()) return 'TARIK';
  if (lowerKat === (labels.AKSESORIS || 'Aksesoris').toString().toLowerCase()) return 'AKSESORIS';
  if (lowerKat === (labels.VOUCHER || 'Voucher').toString().toLowerCase()) return 'VOUCHER';

  // 4. Cek riwayat lama (backward compatibility data lama di database)
  if (lowerKat.includes('dana') || lowerKat === 'gopay' || lowerKat === 'ovo' || lowerKat === 'shopeepay') return 'ewallet';
  if (lowerKat.includes('order kuota') || lowerKat.includes('kuota')) return 'PPOB';
  if (lowerKat.includes('flip')) return 'BANK_2';
  if (lowerKat.includes('sinergi')) return 'PPOB_2';
  if (lowerKat.includes('transfer') || lowerKat.includes('bank') || lowerKat.includes('uob')) return 'BANK';

  if (lowerKat.includes('tarik') || lowerKat.includes('tunai')) return 'TARIK';
  if (lowerKat.includes('aksesoris')) return 'AKSESORIS';
  if (lowerKat.includes('voucher')) return 'VOUCHER';

  return 'OTHER';
};

/**
 * Menentukan apakah sebuah transaksi termasuk Transfer Saldo Bank / Digital (Keluar Modal Bank)
 * Digunakan untuk: Penjualan Digital & Pengurangan Saldo Bank Kasir.
 */
export const isDigitalTransferTx = (
  tx: { kategori?: string; keterangan?: string } | undefined | null,
  customLabels?: Record<string, any>
): boolean => {
  const sysId = getTransactionSystemId(tx, customLabels);
  return ALL_TRANSFER_CHANNEL_IDS.includes(sysId as TransferSystemId);
};

/**
 * Menentukan apakah transaksi adalah PPOB (Order Kuota / Sinergi / Slot PPOB)
 */
export const isPpobTx = (
  tx: { kategori?: string; keterangan?: string } | undefined | null,
  customLabels?: Record<string, any>
): boolean => {
  const sysId = getTransactionSystemId(tx, customLabels);
  return isChannelPpob(sysId, customLabels);
};

/**
 * Mendapatkan Nama Tampilan Bersih untuk ditampilkan pada baris transaksi / struk
 */
export const getTransactionDisplayTitle = (
  tx: { kategori?: string; keterangan?: string } | undefined | null,
  customLabels?: Record<string, any>
): string => {
  if (!tx) return '-';
  const sysId = getTransactionSystemId(tx, customLabels);
  if (ALL_TRANSFER_CHANNEL_IDS.includes(sysId as TransferSystemId)) {
    return getChannelDisplayLabel(sysId as TransferSystemId, customLabels);
  }
  if (sysId === 'TARIK') return 'Tarik Tunai';
  if (sysId === 'AKSESORIS') return 'Aksesoris';
  if (sysId === 'VOUCHER') return 'Voucher';
  return tx.kategori || '-';
};

/**
 * Normalisasi nama kategori ke nama tampilan aktif per toko
 */
export const getNormalizedCategory = (
  rawCategory: string = '',
  tx?: { kategori?: string; keterangan?: string } | null,
  customLabels?: Record<string, any>
): string => {
  return getTransactionDisplayTitle(tx || { kategori: rawCategory }, customLabels);
};


/**
 * Meresolve nama kategori/label tampilan ke System ID.
 * Kebalikan dari getTransactionDisplayTitle.
 * Digunakan untuk filter kategori di RiwayatView.
 */
export const resolveSystemId = (
  categoryLabel: string,
  customLabels?: Record<string, any>
): AppSystemId => {
  const labels = customLabels || getStoredCustomLabels();
  const lower = categoryLabel.toLowerCase().trim();

  // Cek exact match dengan System ID
  const systemIds: AppSystemId[] = [...ALL_TRANSFER_CHANNEL_IDS, 'TARIK', 'AKSESORIS', 'VOUCHER'];
  for (const sid of systemIds) {
    if (lower === sid.toLowerCase()) return sid;
  }

  // Cek match dengan display label masing-masing channel (slot 1 s/d 10)
  for (const id of ALL_TRANSFER_CHANNEL_IDS) {
    const displayLabel = getChannelDisplayLabel(id, labels).toLowerCase();
    if (lower === displayLabel) return id;
  }

  // Cek match dengan nama Mode Layanan Utama aktif
  if (lower === String(labels.TARIK || 'Tarik Tunai').toLowerCase()) return 'TARIK';
  if (lower === String(labels.AKSESORIS || 'Aksesoris').toLowerCase()) return 'AKSESORIS';
  if (lower === String(labels.VOUCHER || 'Voucher').toLowerCase() || lower === 'paket data') return 'VOUCHER';

  // Fallback label bawaan lama
  if (['transfer bank', 'bank', 'bni', 'bca', 'bri', 'mandiri'].includes(lower)) return 'BANK';
  if (['dana', 'ovo', 'gopay', 'ewallet', 'e-wallet', 'dompet digital'].includes(lower)) return 'ewallet';
  if (['ppob', 'order kuota', 'kuota', 'listrik', 'bpjs'].includes(lower)) return 'PPOB';
  if (['flip', 'bank 2', 'bank2'].includes(lower)) return 'BANK_2';
  if (['sinergi', 'sinergi pulsa', 'ppob 2', 'ppob2'].includes(lower)) return 'PPOB_2';
  if (['tarik', 'tarik tunai', 'penarikan'].includes(lower)) return 'TARIK';
  if (['aksesoris', 'aksesori', 'accessories'].includes(lower)) return 'AKSESORIS';
  if (['voucher', 'voucher fisik'].includes(lower)) return 'VOUCHER';

  return 'OTHER';
};

export interface ParsedTransactionDetails {
  kategoriTransaksi: string;
  sumberTransaksi: string;
  layananProduk: string;
  catatanTambahan: string;
  penerima?: string;
  baris1Judul: string;
  baris2Sub: string;
  baris3Catatan: string;
}

/**
 * Parser Terstandarisasi untuk Seluruh Tampilan Riwayat & Struk
 * Memecah transaksi menjadi hierarki 3 tingkat (Transfer) atau 2 tingkat (Tarik Tunai/Aksesoris/Voucher)
 */
export const parseTransactionDetails = (
  tx: { kategori?: string; keterangan?: string; nominal?: number } | undefined | null,
  customLabels?: Record<string, any>
): ParsedTransactionDetails => {
  if (!tx) {
    return {
      kategoriTransaksi: '-',
      sumberTransaksi: '-',
      layananProduk: '-',
      catatanTambahan: '',
      baris1Judul: '-',
      baris2Sub: '-',
      baris3Catatan: ''
    };
  }

  const labels = customLabels || getStoredCustomLabels();
  const sysId = getTransactionSystemId(tx, labels);
  const rawKet = (tx.keterangan || '').trim();

  // Ekstrak tag penerima [PENERIMA:...]
  const penerimaMatch = rawKet.match(/\[\s*penerima:([^\]]+)\]/i);
  const penerima = penerimaMatch ? penerimaMatch[1].trim() : '';

  // Bersihkan semua technical tags
  const cleanKet = rawKet
    .replace(/\[\s*non[_\s]tunai\s*\]/gi, '')
    .replace(/\[\s*admin[_\s]dalam\s*\]/gi, '')
    .replace(/\[\s*khusus\s*\]/gi, '')
    .replace(/\[\s*fee_app:\d+\s*\]/gi, '')
    .replace(/\[\s*fee_net\s*\]/gi, '')
    .replace(/\[\s*ch:[^\]]+\]/gi, '')
    .replace(/\[\s*pindah:[^\]]+\]/gi, '')
    .replace(/\[\s*admin_pindah:\d+\s*\]/gi, '')
    .replace(/\[\s*ambil_owner\s*\]/gi, '')
    .replace(/\[\s*saldo_awal\s*\]/gi, '')
    .replace(/\[\s*sys:[^\]]+\]/gi, '')
    .replace(/\[\s*masuk_app:[^\]]+\]/gi, '')
    .replace(/\[\s*tarik_id:[^\]]+\]/gi, '')
    .replace(/\[\s*split:[^\]]+\]/gi, '')
    .replace(/\[\s*penerima:[^\]]+\]/gi, '')
    .trim();

  const lines = cleanKet.split('\n').map(l => l.trim()).filter(Boolean);
  let line1 = lines[0] || '';
  let manualNotes = lines.slice(1).join(' ').trim();

  // Sanitasi karakter pemisah liar di awal / akhir
  const sanitize = (str: string) => str.replace(/^[>:\-=\s]+|[>:\-=\s]+$/g, '').trim();

  line1 = sanitize(line1);

  // 1. KASUS TARIK TUNAI (2 Tingkat: Kategori & Layanan/Metode)
  if (sysId === 'TARIK' || /tarik\s*tunai/i.test(tx.kategori || '') || /tarik\s*tunai/i.test(line1)) {
    const customTarikTitle = String(labels.TARIK || 'Tarik Tunai').trim();
    const escTarik = customTarikTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let rawSub = line1
      .replace(/tarik[_\s]*tunai/gi, '')
      .replace(new RegExp(`^${escTarik}\\s*`, 'i'), '')
      .replace(/^\|\s*/, '')
      .trim();
    rawSub = sanitize(rawSub);

    let metode = 'QRIS';
    let extraNote = '';
    const masukAppMatch = rawKet.match(/\[\s*masuk_app:([A-Z0-9_]+)\s*\]/i);
    const matchedMasukAppId = masukAppMatch ? resolveWalletEndpoint(masukAppMatch[1], labels) : null;
    const isMatchedWalletApp = Boolean(
      matchedMasukAppId && ALL_TRANSFER_CHANNEL_IDS.includes(matchedMasukAppId as TransferSystemId)
    );
    const tarikIdMatch = rawKet.match(/\[\s*tarik_id:(TARIK_[A-Z0-9_]+)\s*\]/i);
    const matchedTarikSlot = tarikIdMatch
      ? getConfiguredTarikSources(labels).find(s => s.id === tarikIdMatch[1].toUpperCase())
      : undefined;
    const upperSub = rawSub.toUpperCase();

    if (isMatchedWalletApp) {
      const appDisplay = getChannelDisplayLabel(matchedMasukAppId as TransferSystemId, labels);
      metode = appDisplay;
      if (upperSub.startsWith(appDisplay.toUpperCase())) {
        extraNote = sanitize(rawSub.substring(appDisplay.length));
      } else {
        extraNote = rawSub && rawSub.toUpperCase() !== appDisplay.toUpperCase() ? rawSub : '';
      }
    } else if (matchedTarikSlot) {
      metode = matchedTarikSlot.label;
      if (upperSub.startsWith(matchedTarikSlot.label.toUpperCase())) {
        extraNote = sanitize(rawSub.substring(matchedTarikSlot.label.length));
      } else {
        extraNote = sanitize(rawSub.replace(/^(EDC\s*\/\s*ATM|ATM\s*\/\s*EDC|EDC|ATM|QRIS|BANK|TRANSFER|DANA|GOPAY)/gi, ''));
      }
    } else if (upperSub.startsWith('QRIS')) {
      metode = getConfiguredTarikSources(labels).find(s => s.id === 'TARIK_QRIS')?.label || 'QRIS';
      extraNote = sanitize(rawSub.substring(4));
    } else if (upperSub.includes('EDC') || upperSub.includes('ATM')) {
      metode = getConfiguredTarikSources(labels).find(s => s.id === 'TARIK_EDC')?.label || 'EDC / ATM';
      extraNote = sanitize(rawSub.replace(/^(EDC\s*\/\s*ATM|ATM\s*\/\s*EDC|EDC|ATM)/gi, ''));
    } else if (upperSub.startsWith('DANA')) {
      metode = getConfiguredTarikSources(labels).find(s => s.id === 'TARIK_DANA')?.label || 'DANA';
      extraNote = sanitize(rawSub.substring(4));
    } else if (upperSub.startsWith('GOPAY')) {
      metode = getConfiguredTarikSources(labels).find(s => s.id === 'TARIK_GOPAY')?.label || 'GoPay';
      extraNote = sanitize(rawSub.substring(5));
    } else if (upperSub.startsWith('BANK') || upperSub.startsWith('TRANSFER')) {
      metode = getConfiguredTarikSources(labels).find(s => s.id === 'TARIK_BANK')?.label || 'Bank';
      extraNote = sanitize(rawSub.replace(/^(BANK|TRANSFER)/gi, ''));
    } else if (rawSub) {
      metode = rawSub;
    }

    const note = [extraNote, manualNotes].filter(Boolean).join(' ').trim();

    return {
      kategoriTransaksi: 'Tarik Tunai',
      sumberTransaksi: 'Tunai Laci Kasir',
      layananProduk: metode,
      catatanTambahan: note,
      penerima,
      baris1Judul: 'TARIK TUNAI',
      baris2Sub: metode,
      baris3Catatan: note
    };
  }

  // 2. KASUS AKSESORIS ATAU VOUCHER (2 Tingkat: Kategori & Produk)
  if (sysId === 'AKSESORIS' || sysId === 'VOUCHER' || /aksesoris|voucher/i.test(tx.kategori || '')) {
    const isVoucher = sysId === 'VOUCHER' || /voucher/i.test(tx.kategori || '');
    const katName = isVoucher ? 'Voucher' : 'Aksesoris';
    let rawItem = line1.replace(new RegExp(`^${katName}\\s*>\\s*`, 'i'), '').replace(new RegExp(`^${katName}\\s*`, 'i'), '').trim();
    rawItem = sanitize(rawItem);

    if (!rawItem && manualNotes) {
      rawItem = manualNotes;
      manualNotes = '';
    }

    const finalItem = rawItem || katName;
    return {
      kategoriTransaksi: katName,
      sumberTransaksi: '-',
      layananProduk: finalItem,
      catatanTambahan: manualNotes,
      penerima,
      baris1Judul: katName.toUpperCase(),
      baris2Sub: finalItem,
      baris3Catatan: manualNotes
    };
  }

  // 3. KASUS TRANSFER / DIGITAL (3 Tingkat: Kategori, Sumber Aplikasi, Layanan/Produk)
  // Dapatkan Nama Sumber Aplikasi
  let sumberNama = '';
  if (ALL_TRANSFER_CHANNEL_IDS.includes(sysId as TransferSystemId)) {
    sumberNama = getChannelDisplayLabel(sysId as TransferSystemId, labels);
  } else {
    if (/order\s*kuota/i.test(line1) || /order\s*kuota/i.test(tx.kategori || '')) sumberNama = getChannelDisplayLabel('PPOB', labels);
    else if (/flip/i.test(line1) || /flip/i.test(tx.kategori || '')) sumberNama = getChannelDisplayLabel('BANK_2', labels);
    else if (/dana/i.test(line1) || /dana/i.test(tx.kategori || '')) sumberNama = getChannelDisplayLabel('ewallet', labels);
    else if (/sinergi/i.test(line1) || /sinergi/i.test(tx.kategori || '')) sumberNama = getChannelDisplayLabel('PPOB_2', labels);
    else sumberNama = getChannelDisplayLabel('BANK', labels);
  }

  // Parsing segmen line1 dengan pemisah '>'
  const parts = line1.split('>').map(p => sanitize(p)).filter(Boolean);
  let targetLayanan = '';

  if (parts.length >= 3) {
    // Format standar: "TRANSFER > ORDER KUOTA > LINKAJA" atau "TRANSFER > BANK UOB > BANK BTN"
    targetLayanan = parts.slice(2).join(' > ');
  } else if (parts.length === 2) {
    const p0 = parts[0].toUpperCase();
    const p1 = parts[1].toUpperCase();

    if (p0 === 'TRANSFER' || p0 === 'TRANSFER BANK') {
      const isKnownChannel = /order\s*kuota|flip|bank\s*uob|dana|gopay/i.test(parts[1]);
      if (isKnownChannel && (sysId === 'ewallet' || p1 === 'DANA')) {
        targetLayanan = parts[1];
      } else {
        targetLayanan = parts[1];
      }
    } else {
      // Misal "FLIP > GOPAY" atau "ORDER KUOTA > SHOPEEPAY"
      targetLayanan = parts[1];
    }
  } else if (parts.length === 1) {
    const p0 = parts[0].toUpperCase();
    if (p0 === 'TRANSFER' || p0 === 'TRANSFER BANK') {
      targetLayanan = '';
    } else {
      let cleanP0 = parts[0];
      cleanP0 = cleanP0.replace(new RegExp(`^${sumberNama}\\s*`, 'i'), '').trim();
      cleanP0 = sanitize(cleanP0);
      targetLayanan = cleanP0 || parts[0];
    }
  }

  // Rapikan nama bank singkatan
  if (/^(BRI|BCA|BNI|MANDIRI|BSI|BTN|CIMB|PERMATA|JAGO|SEABANK|NEO)$/i.test(targetLayanan)) {
    targetLayanan = 'Bank ' + targetLayanan.toUpperCase();
  }

  // Jika targetLayanan kosong atau sama dengan 'TRANSFER', fallback ke nama sumber
  if (!targetLayanan || targetLayanan.toUpperCase() === 'TRANSFER' || targetLayanan.toUpperCase() === 'TRANSFER BANK') {
    targetLayanan = sumberNama;
  }

  targetLayanan = sanitize(targetLayanan);

  return {
    kategoriTransaksi: 'Transfer',
    sumberTransaksi: sumberNama,
    layananProduk: targetLayanan,
    catatanTambahan: manualNotes,
    penerima,
    baris1Judul: sumberNama.toUpperCase(),
    baris2Sub: targetLayanan,
    baris3Catatan: manualNotes
  };
};

export interface TransactionFinancials {
  appFee: number;
  isPpob: boolean;
  isNetStored: boolean;
  isLegacyGrossFee: boolean;
  modalPokok: number;
  modalRiil: number;
  adminBersih: number;
  adminKotor: number;
  totalBayar: number;
}

/**
 * Helper Akuntansi Terpusat (Single Source of Truth) untuk Fee Aplikasi & Laba Bersih.
 * - Transaksi PPOB (Order Kuota / Sinergi) dan transaksi baru ber-tag [FEE_NET]:
 *   nominal di DB = Modal Riil (Pokok + Fee App), adminFee di DB = Laba Bersih (Admin - Fee App).
 * - Transaksi lama non-PPOB ber-tag [FEE_APP:xxx] tanpa [FEE_NET]:
 *   otomatis dinormalisasi agar Aset Bank, Uang Masuk, Laci Kasir, dan Admin/Laba 100% sinkron.
 */
export const getTransactionFinancials = (
  tx: { kategori?: string; keterangan?: string; nominal?: number; adminFee?: number; admin_fee?: number } | undefined | null,
  customLabels?: Record<string, any>
): TransactionFinancials => {
  if (!tx) {
    return {
      appFee: 0,
      isPpob: false,
      isNetStored: false,
      isLegacyGrossFee: false,
      modalPokok: 0,
      modalRiil: 0,
      adminBersih: 0,
      adminKotor: 0,
      totalBayar: 0
    };
  }

  const rawNominal = Number(tx.nominal) || 0;
  const rawAdmin = Number(tx.adminFee ?? tx.admin_fee ?? 0) || 0;
  const ket = (tx.keterangan || '');
  const upperKet = ket.toUpperCase();

  const sysId = getTransactionSystemId(tx, customLabels);
  const isDigital = ALL_TRANSFER_CHANNEL_IDS.includes(sysId as TransferSystemId);
  const isPpob = isChannelPpob(sysId, customLabels);

  const lowerKat = (tx.kategori || '').toLowerCase();
  const isNonDigitalGuard =
    !isDigital ||
    sysId === 'TARIK' ||
    sysId === 'AKSESORIS' ||
    sysId === 'VOUCHER' ||
    lowerKat.includes('tarik') ||
    lowerKat.includes('aksesoris') ||
    lowerKat.includes('voucher') ||
    upperKet.includes('TARIK TUNAI') ||
    upperKet.includes('AKSESORIS') ||
    upperKet.includes('VOUCHER');

  let appFee = 0;
  if (!isNonDigitalGuard) {
    const feeMatch = ket.match(/\[\s*FEE_APP:(\d+)\s*\]/i);
    if (feeMatch) {
      appFee = parseInt(feeMatch[1], 10) || 0;
    }
  }

  const hasFeeNetTag = /\[\s*FEE_NET\s*\]/i.test(ket);
  const isNetStored = isPpob || hasFeeNetTag;
  const isLegacyGrossFee = appFee > 0 && !isNetStored;

  const modalPokok = (appFee > 0 && isNetStored)
    ? Math.max(0, rawNominal - appFee)
    : rawNominal;

  const modalRiil = isLegacyGrossFee
    ? rawNominal + appFee
    : rawNominal;

  const adminBersih = isLegacyGrossFee
    ? Math.max(0, rawAdmin - appFee)
    : rawAdmin;

  const adminKotor = (appFee > 0 && isNetStored)
    ? rawAdmin + appFee
    : rawAdmin;

  const hasAdminDalam = upperKet.includes('[ADMIN_DALAM]');
  const totalBayar = hasAdminDalam
    ? modalRiil
    : modalRiil + adminBersih;

  return {
    appFee,
    isPpob,
    isNetStored,
    isLegacyGrossFee,
    modalPokok,
    modalRiil,
    adminBersih,
    adminKotor,
    totalBayar
  };
};

/**
 * Menghitung uang tunai riil yang keluar dari Laci Kasir untuk transaksi Tarik Tunai.
 * Khusus Tarik Tunai Potong Dalam (`[ADMIN_DALAM]`): nominal (misal 505.000) sudah
 * mencakup admin dalam (5.000), sehingga kasir hanya menyerahkan `nominal - admin` (500.000)
 * kepada nasabah (sesuai label `(Kasih Tunai: Rp ...)` di TransactionForm).
 */
export const getTarikCashKeluar = (
  tx: {
    kategori?: string;
    nominal?: number;
    adminFee?: number;
    admin_fee?: number;
    keterangan?: string;
  },
  customLabels?: Record<string, any>
): number => {
  const nominal = Number(tx?.nominal || 0) || 0;
  const upperKet = (tx?.keterangan || '').toUpperCase();
  if (upperKet.includes('[ADMIN_DALAM]')) {
    const fin = getTransactionFinancials(tx, customLabels);
    return Math.max(0, nominal - fin.adminBersih);
  }
  return nominal;
};

export type WalletChannelKey = TransferSystemId | 'UMUM';
export type WalletEndpointId = WalletChannelKey | 'LACI' | 'OWNER_NON_TUNAI';

export interface WalletMutationItem {
  id: string;
  timestamp: string;
  type: 'TOPUP' | 'PINDAH_MASUK' | 'PINDAH_KELUAR' | 'TRANSAKSI_JUAL' | 'TARIK_TUNAI' | 'NON_TUNAI_MASUK' | 'ADMIN_DALAM_MASUK' | 'AMBIL_OWNER';
  label: string;
  amount: number; // positif = menambah saldo dompet ini, negatif = mengurangi
  adminPindah?: number;
  kasirId?: string;
  rawKategori?: string;
  rawKeterangan?: string;
}

export interface WalletChannelBalance {
  id: WalletChannelKey;
  label: string;
  icon: string;
  hidden: boolean;
  saldoAwal: number;
  topupMasuk: number;
  saldoAwalMasuk: number;
  pindahMasuk: number;
  pindahKeluar: number;
  biayaAdminPindah: number;
  transaksiKeluar: number;
  saldoAkhir: number;
  mutations: WalletMutationItem[];
}

export interface WalletBalancesResult {
  channels: Record<TransferSystemId, WalletChannelBalance>;
  umum: WalletChannelBalance;
  totalAsetBank: number;
  dompetOwner: {
    tarikTunaiMasuk: number;
    nonTunaiMasuk: number;
    adminDalamMasuk: number;
    qrisMasuk: number;
    pindahKeluar: number;
    biayaAdminPindah: number;
    saldoAkhir: number;
    mutations: WalletMutationItem[];
  };
  laciKasir: {
    modalTunaiMasuk: number;
    penjualanDigitalTunai: number;
    penjualanAksesorisTunai: number;
    adminTunai: number;
    voucherTunai: number;
    tarikTunaiKeluar: number;
    setorKeAplikasi: number;
    biayaAdminSetor: number;
    ambilTunaiOwner: number;
    saldoAkhir: number;
    ambilOwnerMutations: WalletMutationItem[];
  };
}

/**
 * Mengecek apakah Mode Dompet Digital Per-Aplikasi (Kelola Aset) aktif untuk toko ini.
 * Default awal selalu OFF (false) agar alur lama tidak berubah sebelum diaktifkan Owner.
 */
export const isWalletModeEnabled = (
  financialSettings?: Record<string, any> | null
): boolean => {
  if (!financialSettings) return false;
  return String(financialSettings.walletModeEnabled) === 'true';
};

/**
 * Helper internal: memetakan token nama/ID channel (dari tag [CH:...], [PINDAH:...],
 * atau teks keterangan lama Isi Saldo Bank / Operan Saldo) ke WalletEndpointId.
 */
export const resolveWalletEndpoint = (
  rawToken: string | undefined | null,
  customLabels?: Record<string, any>
): WalletEndpointId => {
  const token = (rawToken || '').trim();
  if (!token) return 'UMUM';
  const upper = token.toUpperCase();

  if (upper === 'BANK') return 'BANK';
  if (upper === 'EWALLET') return 'ewallet';
  if (upper === 'PPOB') return 'PPOB';
  if (upper === 'BANK_2') return 'BANK_2';
  if (upper === 'PPOB_2') return 'PPOB_2';
  if (upper === 'APP_6') return 'APP_6';
  if (upper === 'APP_7') return 'APP_7';
  if (upper === 'APP_8') return 'APP_8';
  if (upper === 'APP_9') return 'APP_9';
  if (upper === 'APP_10') return 'APP_10';
  if (upper === 'UMUM') return 'UMUM';
  if (upper === 'LACI' || upper === 'LACI KASIR' || upper === 'TUNAI LACI') return 'LACI';
  if (upper === 'OWNER_NON_TUNAI' || upper === 'DOMPET OWNER') return 'OWNER_NON_TUNAI';

  const labels = customLabels || getStoredCustomLabels();
  const extraLabelEntries: { id: TransferSystemId; words: string[] }[] = EXTRA_WALLET_IDS
    .filter(id => !isChannelHidden(id, labels))
    .map(id => ({
      id,
      words: [getChannelDisplayLabel(id, labels).toLowerCase(), id.toLowerCase()]
    }));
  const labelMap: { id: TransferSystemId; words: string[] }[] = [
    ...extraLabelEntries,
    {
      id: 'BANK',
      words: [
        getChannelDisplayLabel('BANK', labels).toLowerCase(),
        'bank uob',
        'uob',
        'transfer bank',
        'bri',
        'bca',
        'bni',
        'mandiri'
      ]
    },
    {
      id: 'ewallet',
      words: [
        getChannelDisplayLabel('ewallet', labels).toLowerCase(),
        'dana',
        'gopay',
        'ovo',
        'shopeepay',
        'ewallet',
        'e-wallet'
      ]
    },
    {
      id: 'BANK_2',
      words: [
        getChannelDisplayLabel('BANK_2', labels).toLowerCase(),
        'flip'
      ]
    },
    {
      id: 'PPOB',
      words: [
        getChannelDisplayLabel('PPOB', labels).toLowerCase(),
        'order kuota',
        'orderkuota',
        'ppob'
      ]
    },
    {
      id: 'PPOB_2',
      words: [
        getChannelDisplayLabel('PPOB_2', labels).toLowerCase(),
        'sinergi pulsa',
        'sinergi'
      ]
    }
  ];

  const lower = token.toLowerCase();
  // Jangan anggap 'TAMBAH SALDOBANK' / 'SETORAN SALDO' / 'TOPUP MODAL BY OWNER' sebagai BANK spesifik
  const cleanedLower = lower
    .replace(/tambah\s*saldobank/gi, '')
    .replace(/tambah\s*saldo\s*bank/gi, '')
    .replace(/setoran\s*saldo/gi, '')
    .replace(/topup\s*modal\s*by\s*owner/gi, '')
    .trim();

  if (!cleanedLower) return 'UMUM';

  // Jika cocok tepat 1 channel secara tidak ambigu, arahkan ke channel tsb; jika >1 (misal multi-chip lama), masuk UMUM
  const matchedIds = new Set<TransferSystemId>();
  for (const entry of labelMap) {
    for (const w of entry.words) {
      const cleanWord = (w || '').trim();
      if (!cleanWord) continue;
      if (cleanedLower === cleanWord) {
        return entry.id;
      }
      // Match whole word / boundary agar tidak salah tangkap substring
      const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i');
      if (regex.test(cleanedLower)) {
        matchedIds.add(entry.id);
      }
    }
  }

  if (matchedIds.size === 1) {
    return Array.from(matchedIds)[0];
  }

  return 'UMUM';
};

/** Regex tag channel resmi untuk seluruh 10 slot dompet aplikasi + UMUM */
export const WALLET_CH_TAG_REGEX = /\[\s*CH:(BANK|ewallet|PPOB|BANK_2|PPOB_2|APP_6|APP_7|APP_8|APP_9|APP_10|UMUM)\s*\]/i;

/**
 * Mengekstrak nominal biaya admin pindah saldo dari tag [ADMIN_PINDAH:...] pada transaksi Pindah Saldo.
 */
export const extractAdminPindahFee = (
  txOrKet: { kategori?: string; keterangan?: string } | string | null | undefined
): number => {
  const ket = typeof txOrKet === 'string' ? txOrKet : (txOrKet?.keterangan || '');
  if (typeof txOrKet !== 'string' && txOrKet) {
    const kat = (txOrKet.kategori || '').trim().toLowerCase();
    if (kat !== 'isi pindah saldo' && !/\[\s*PINDAH:/i.test(ket)) return 0;
  }
  const match = ket.match(/\[\s*ADMIN_PINDAH:(\d+)\s*\]/i);
  return match ? (parseInt(match[1], 10) || 0) : 0;
};

/**
 * Mengekstrak channel dompet dari teks keterangan transaksi Closing / Operan Saldo.
 * Prioritas 1: Tag eksplisit [CH:<SYSTEM_ID>] (mendukung BANK..APP_10 & UMUM).
 * Prioritas 2: Fallback ke pencocokan label tampilan / alias lewat resolveWalletEndpoint.
 */
export const resolveClosingChannelEndpoint = (
  rawKeterangan: string | undefined | null,
  customLabels?: Record<string, any>
): WalletEndpointId => {
  const ket = (rawKeterangan || '').trim();
  if (!ket) return 'UMUM';
  const chMatch = ket.match(WALLET_CH_TAG_REGEX);
  if (chMatch && chMatch[1]) {
    return resolveWalletEndpoint(chMatch[1], customLabels);
  }
  const cleanKet = ket.replace(/\[[^\]]+\]/g, ' ').replace(/\s+/g, ' ').trim();
  return resolveWalletEndpoint(cleanKet, customLabels);
};

/**
 * Mesin Hitung Multi-Dompet Harian (Single Source of Truth untuk Kelola Aset Per-Aplikasi).
 * Menghitung saldo real-time:
 * - Setiap dompet aplikasi operasional (BANK, ewallet, BANK_2, PPOB, PPOB_2, + UMUM untuk data lama)
 * - Dompet Owner (Non Tunai / Penampung: Tarik Tunai, [NON_TUNAI], [ADMIN_DALAM])
 * - Laci Kasir (Tunai Fisik dikurangi Tarik Tunai, Setor ke Aplikasi, dan Ambil Tunai Owner)
 *
 * Dijamin Double-Entry Balance:
 * - Pindah saldo antar aplikasi: Total Aset Bank tetap (selisih = 0, kecuali biaya admin pindah jika diisi > 0)
 * - Setor Tunai Laci -> Aplikasi: Laci - (X + adm), Aplikasi +X
 * - Ambil Tunai Owner: Laci - X, tidak mengubah Laba/Omzet maupun Aset Bank
 */
export const calculateWalletBalances = (
  transactions: Array<{
    id?: string;
    kategori?: string;
    nominal?: number;
    adminFee?: number;
    admin_fee?: number;
    keterangan?: string;
    timestamp?: string;
    kasir_id?: string;
  }> = [],
  customLabels?: Record<string, any>,
  options?: { voucherTunai?: number; paketDataQris?: number; posQris?: number }
): WalletBalancesResult => {
  const labels = customLabels || getStoredCustomLabels();
  const voucherTunai = Number(options?.voucherTunai || 0) || 0;
  const paketDataQris = Number(options?.paketDataQris || 0) || 0;
  const posQris = Number(options?.posQris || 0) || 0;
  const qrisMasuk = paketDataQris + posQris;

  const createChannel = (id: WalletChannelKey, label: string, icon: string, hidden: boolean): WalletChannelBalance => ({
    id,
    label,
    icon,
    hidden,
    saldoAwal: 0,
    topupMasuk: 0,
    saldoAwalMasuk: 0,
    pindahMasuk: 0,
    pindahKeluar: 0,
    biayaAdminPindah: 0,
    transaksiKeluar: 0,
    saldoAkhir: 0,
    mutations: []
  });

  const configuredList = getConfiguredTransferChannels(labels);
  const channels = {} as Record<TransferSystemId, WalletChannelBalance>;
  ALL_TRANSFER_CHANNEL_IDS.forEach(id => {
    const cfg = configuredList.find(c => c.id === id);
    channels[id] = createChannel(
      id,
      cfg ? cfg.label : getChannelDisplayLabel(id, labels),
      cfg ? cfg.icon : 'fa-wallet',
      cfg ? (!cfg.enabled || cfg.hidden) : isChannelHidden(id, labels)
    );
  });

  const umum = createChannel('UMUM', 'Saldo Umum', 'fa-piggy-bank', false);

  const getTargetWallet = (id: WalletChannelKey): WalletChannelBalance => {
    if (id === 'UMUM') return umum;
    return channels[id] || umum;
  };

  const dompetOwner = {
    tarikTunaiMasuk: 0,
    nonTunaiMasuk: 0,
    adminDalamMasuk: 0,
    qrisMasuk,
    pindahKeluar: 0,
    biayaAdminPindah: 0,
    saldoAkhir: 0,
    mutations: [] as WalletMutationItem[]
  };

  if (paketDataQris > 0) {
    dompetOwner.mutations.push({
      id: 'virtual-pd-qris',
      timestamp: '',
      type: 'NON_TUNAI_MASUK',
      label: 'Penjualan Paket Data (QRIS)',
      amount: paketDataQris
    });
  }
  if (posQris > 0) {
    dompetOwner.mutations.push({
      id: 'virtual-pos-qris',
      timestamp: '',
      type: 'NON_TUNAI_MASUK',
      label: 'Penjualan POS Kasir (QRIS)',
      amount: posQris
    });
  }

  const laciKasir = {
    modalTunaiMasuk: 0,
    penjualanDigitalTunai: 0,
    penjualanAksesorisTunai: 0,
    adminTunai: 0,
    voucherTunai,
    tarikTunaiKeluar: 0,
    setorKeAplikasi: 0,
    biayaAdminSetor: 0,
    ambilTunaiOwner: 0,
    saldoAkhir: 0,
    ambilOwnerMutations: [] as WalletMutationItem[]
  };

  const getEndpointDisplayName = (ep: WalletEndpointId): string => {
    if (ep === 'LACI') return 'Laci Kasir (Tunai)';
    if (ep === 'OWNER_NON_TUNAI') return 'Dompet Owner (Non Tunai)';
    if (ep === 'UMUM') return 'Saldo Umum';
    return channels[ep]?.label || ep;
  };

  for (const tx of transactions) {
    if (!tx) continue;
    const kat = (tx.kategori || '').trim();
    const lowerKat = kat.toLowerCase();
    const ket = (tx.keterangan || '').trim();
    const upperKet = ket.toUpperCase();
    const nominal = Number(tx.nominal || 0) || 0;
    const txId = tx.id || '';
    const txTime = tx.timestamp || '';

    // 1. Tambah Saldo Bank / Operan Shift
    if (lowerKat === 'isi saldo bank') {
      const chMatch = ket.match(WALLET_CH_TAG_REGEX);
      const targetId: WalletChannelKey = chMatch
        ? (resolveWalletEndpoint(chMatch[1], labels) as WalletChannelKey)
        : (resolveWalletEndpoint(ket, labels) as WalletChannelKey);
      const target = getTargetWallet(targetId === 'UMUM' ? 'UMUM' : targetId);
      const isSaldoAwalEntry =
        upperKet.includes('[SALDO_AWAL]') ||
        /operan\s*saldo/i.test(ket) ||
        /diambil\s*kembali\s*\(batal\s*operan/i.test(ket) ||
        /saldo\s*awal/i.test(ket);
      if (isSaldoAwalEntry) {
        target.saldoAwal += nominal;
      } else {
        target.topupMasuk += nominal;
      }
      target.saldoAwalMasuk += nominal;
      const cleanLabel = ket
        .replace(/\[\s*ch:[^\]]+\]/gi, '')
        .replace(/\[\s*saldo_awal\s*\]/gi, '')
        .trim() || (isSaldoAwalEntry ? 'Saldo Awal' : 'Tambah Saldo');
      target.mutations.push({
        id: txId,
        timestamp: txTime,
        type: 'TOPUP',
        label: cleanLabel,
        amount: nominal,
        kasirId: tx.kasir_id,
        rawKategori: kat,
        rawKeterangan: ket
      });
      continue;
    }

    // 2. Tambah Modal Tunai Laci
    if (lowerKat === 'isi modal tunai kasir') {
      laciKasir.modalTunaiMasuk += nominal;
      continue;
    }

    // 3. Ambil Tunai oleh Owner (Potong Laci Kasir)
    if (lowerKat === 'isi ambil tunai owner' || upperKet.includes('[AMBIL_OWNER]')) {
      laciKasir.ambilTunaiOwner += nominal;
      const cleanLabel = ket.replace(/\[\s*ambil_owner\s*\]/gi, '').trim() || 'Diambil Owner';
      laciKasir.ambilOwnerMutations.push({
        id: txId,
        timestamp: txTime,
        type: 'AMBIL_OWNER',
        label: cleanLabel,
        amount: -nominal,
        kasirId: tx.kasir_id,
        rawKategori: kat,
        rawKeterangan: ket
      });
      continue;
    }

    // 4. Pindah Saldo Antar Aplikasi / Setor Laci -> Aplikasi / Dompet Owner -> Aplikasi
    if (lowerKat === 'isi pindah saldo' || /\[\s*PINDAH:/i.test(ket)) {
      const pindahMatch = ket.match(/\[\s*PINDAH:([A-Z0-9_]+)->([A-Z0-9_]+)\s*\]/i);
      const adminPindahMatch = ket.match(/\[\s*ADMIN_PINDAH:(\d+)\s*\]/i);
      const adminPindah = adminPindahMatch ? (parseInt(adminPindahMatch[1], 10) || 0) : 0;

      if (pindahMatch) {
        const srcId = resolveWalletEndpoint(pindahMatch[1], labels);
        const dstId = resolveWalletEndpoint(pindahMatch[2], labels);
        const srcName = getEndpointDisplayName(srcId);
        const dstName = getEndpointDisplayName(dstId);
        const adminSuffix = adminPindah > 0 ? ` (Admin Rp ${adminPindah.toLocaleString('id-ID')})` : '';

        // Keluar dari sumber
        if (srcId === 'LACI') {
          laciKasir.setorKeAplikasi += nominal;
          laciKasir.biayaAdminSetor += adminPindah;
        } else if (srcId === 'OWNER_NON_TUNAI') {
          dompetOwner.pindahKeluar += nominal;
          dompetOwner.biayaAdminPindah += adminPindah;
          dompetOwner.mutations.push({
            id: txId,
            timestamp: txTime,
            type: 'PINDAH_KELUAR',
            label: `Pindah ke ${dstName}${adminSuffix}`,
            amount: -(nominal + adminPindah),
            adminPindah,
            kasirId: tx.kasir_id,
            rawKategori: kat,
            rawKeterangan: ket
          });
        } else {
          const srcWallet = getTargetWallet(srcId);
          srcWallet.pindahKeluar += nominal;
          srcWallet.biayaAdminPindah += adminPindah;
          srcWallet.mutations.push({
            id: txId,
            timestamp: txTime,
            type: 'PINDAH_KELUAR',
            label: `Pindah ke ${dstName}${adminSuffix}`,
            amount: -(nominal + adminPindah),
            adminPindah,
            kasirId: tx.kasir_id,
            rawKategori: kat,
            rawKeterangan: ket
          });
        }

        // Masuk ke tujuan
        if (dstId !== 'LACI' && dstId !== 'OWNER_NON_TUNAI') {
          const dstWallet = getTargetWallet(dstId);
          dstWallet.pindahMasuk += nominal;
          dstWallet.mutations.push({
            id: txId,
            timestamp: txTime,
            type: 'PINDAH_MASUK',
            label: `Terima dari ${srcName}`,
            amount: nominal,
            kasirId: tx.kasir_id,
            rawKategori: kat,
            rawKeterangan: ket
          });
        }
      }
      continue;
    }

    // 5. Abaikan kategori Isi lainnya (misal Isi Saldo Real Aplikasi, Isi Total Penjualan)
    if (lowerKat.startsWith('isi')) {
      continue;
    }

    // 6. Transaksi Penjualan / Layanan Konsumen
    const isKhusus = upperKet.includes('[KHUSUS]');
    const isNonTunai = upperKet.includes('[NON_TUNAI]');
    const isAdminDalam = upperKet.includes('[ADMIN_DALAM]');
    const fin = getTransactionFinancials(tx, labels);
    const sysId = getTransactionSystemId(tx, labels);

    const isDigital = isDigitalTransferTx(tx, labels);
    const isTarik = kat === 'Tarik Tunai' || sysId === 'TARIK';

    const masukAppMatch = ket.match(/\[\s*MASUK_APP:([A-Z0-9_]+)\s*\]/i);
    const resolvedMasukApp = masukAppMatch ? resolveWalletEndpoint(masukAppMatch[1], labels) : null;
    const tarikMasukAppId = (resolvedMasukApp && resolvedMasukApp !== 'LACI' && resolvedMasukApp !== 'OWNER_NON_TUNAI')
      ? (resolvedMasukApp as WalletChannelKey)
      : null;

    if (isDigital) {
      const chKey: WalletChannelKey = ALL_TRANSFER_CHANNEL_IDS.includes(sysId as TransferSystemId)
        ? (sysId as TransferSystemId)
        : 'UMUM';
      const wallet = getTargetWallet(chKey);
      wallet.transaksiKeluar += fin.modalRiil;

      const parsed = parseTransactionDetails(tx, labels);
      wallet.mutations.push({
        id: txId,
        timestamp: txTime,
        type: 'TRANSAKSI_JUAL',
        label: parsed.baris2Sub ? `${parsed.baris2Sub}${parsed.baris3Catatan ? ` • ${parsed.baris3Catatan}` : ''}` : (parsed.baris1Judul || kat),
        amount: -fin.modalRiil,
        kasirId: tx.kasir_id,
        rawKategori: kat,
        rawKeterangan: ket
      });

      if (!isKhusus && !isNonTunai) {
        laciKasir.penjualanDigitalTunai += fin.modalRiil;
      }
    } else if (kat === 'Aksesoris' || sysId === 'AKSESORIS') {
      if (!isKhusus && !isNonTunai) {
        laciKasir.penjualanAksesorisTunai += nominal;
      }
    } else if (isTarik) {
      if (!isKhusus && !isNonTunai) {
        const cashKeluar = getTarikCashKeluar(tx, labels);
        laciKasir.tarikTunaiKeluar += cashKeluar;
        const parsed = parseTransactionDetails(tx, labels);
        if (tarikMasukAppId) {
          // Tarik Tunai diarahkan ke Dompet Aplikasi:
          // - Admin Luar: pokok masuk ke Dompet Aplikasi, admin masuk Laci Kasir
          // - Admin Dalam: total penuh (pokok + admin) masuk ke Dompet Aplikasi sesuai mutasi riil rekening aplikasi
          const appMasukNominal = isAdminDalam ? (cashKeluar + fin.adminBersih) : cashKeluar;
          const targetWallet = getTargetWallet(tarikMasukAppId);
          targetWallet.pindahMasuk += appMasukNominal;
          targetWallet.mutations.push({
            id: txId,
            timestamp: txTime,
            type: 'TARIK_TUNAI',
            label: `Masuk Tarik Tunai (${parsed.layananProduk || 'Transfer'})`,
            amount: appMasukNominal,
            kasirId: tx.kasir_id,
            rawKategori: kat,
            rawKeterangan: ket
          });
        } else {
          // Jika TARIK + [ADMIN_DALAM], nominal (505.000) = pokok cash keluar (500.000) + admin dalam (5.000)
          // sehingga Dompet Owner menerima pokok 500.000 + adminDalamMasuk 5.000 = 505.000, dan Laci keluar 500.000
          dompetOwner.tarikTunaiMasuk += cashKeluar;
          dompetOwner.mutations.push({
            id: txId,
            timestamp: txTime,
            type: 'TARIK_TUNAI',
            label: `Tarik Tunai (${parsed.layananProduk || 'Transfer'})`,
            amount: cashKeluar,
            kasirId: tx.kasir_id,
            rawKategori: kat,
            rawKeterangan: ket
          });
        }
      }
    }

    // Aliran Admin Fee & Non-Tunai
    if (!isKhusus) {
      if (isNonTunai) {
        const totalNonTunai = (isDigital ? fin.modalRiil : nominal) + fin.adminBersih;
        dompetOwner.nonTunaiMasuk += totalNonTunai;
        dompetOwner.mutations.push({
          id: txId,
          timestamp: txTime,
          type: 'NON_TUNAI_MASUK',
          label: `${kat} (Non Tunai)`,
          amount: totalNonTunai,
          kasirId: tx.kasir_id,
          rawKategori: kat,
          rawKeterangan: ket
        });
      } else if (isAdminDalam) {
        if (!(isTarik && tarikMasukAppId)) {
          dompetOwner.adminDalamMasuk += fin.adminBersih;
          if (fin.adminBersih > 0) {
            dompetOwner.mutations.push({
              id: txId,
              timestamp: txTime,
              type: 'ADMIN_DALAM_MASUK',
              label: `${kat} (Admin Dalam)`,
              amount: fin.adminBersih,
              kasirId: tx.kasir_id,
              rawKategori: kat,
              rawKeterangan: ket
            });
          }
        }
      } else {
        laciKasir.adminTunai += fin.adminBersih;
      }
    }
  }

  // Finalisasi saldo akhir setiap dompet
  let totalAsetBank = 0;
  ALL_TRANSFER_CHANNEL_IDS.forEach(id => {
    const c = channels[id];
    c.saldoAkhir = c.saldoAwalMasuk + c.pindahMasuk - c.pindahKeluar - c.biayaAdminPindah - c.transaksiKeluar;
    totalAsetBank += c.saldoAkhir;
  });
  umum.saldoAkhir = umum.saldoAwalMasuk + umum.pindahMasuk - umum.pindahKeluar - umum.biayaAdminPindah - umum.transaksiKeluar;
  totalAsetBank += umum.saldoAkhir;

  dompetOwner.saldoAkhir =
    dompetOwner.tarikTunaiMasuk +
    dompetOwner.nonTunaiMasuk +
    dompetOwner.adminDalamMasuk +
    dompetOwner.qrisMasuk -
    dompetOwner.pindahKeluar -
    dompetOwner.biayaAdminPindah;

  laciKasir.saldoAkhir =
    laciKasir.modalTunaiMasuk +
    laciKasir.penjualanDigitalTunai +
    laciKasir.penjualanAksesorisTunai +
    laciKasir.adminTunai +
    laciKasir.voucherTunai -
    laciKasir.tarikTunaiKeluar -
    laciKasir.setorKeAplikasi -
    laciKasir.biayaAdminSetor -
    laciKasir.ambilTunaiOwner;

  return {
    channels,
    umum,
    totalAsetBank,
    dompetOwner,
    laciKasir
  };
};

/**
 * Menghitung delta bersih terhadap Total Aset Bank dan Uang Keluar Laci Kasir
 * dari mutasi dompet (`Isi Pindah Saldo` & `Isi Ambil Tunai Owner`) untuk satu atau sekumpulan transaksi.
 * Dipakai agar `App.tsx`, `BerandaView.tsx`, dan `LaporanView.tsx` selalu sinkron tanpa duplikasi logika.
 */
export const sumWalletCashAndBankDeltas = (
  transactions: Array<{
    kategori?: string;
    nominal?: number;
    adminFee?: number;
    admin_fee?: number;
    keterangan?: string;
  }> = [],
  customLabels?: Record<string, any>
): { bankDelta: number; laciOutDelta: number } => {
  let bankDelta = 0;
  let laciOutDelta = 0;

  for (const tx of transactions) {
    if (!tx) continue;
    const kat = (tx.kategori || '').trim().toLowerCase();
    const ket = (tx.keterangan || '').trim();
    const upperKet = ket.toUpperCase();
    const nominal = Number(tx.nominal || 0) || 0;

    if (kat === 'isi ambil tunai owner' || upperKet.includes('[AMBIL_OWNER]')) {
      laciOutDelta += nominal;
      continue;
    }

    if (kat === 'isi pindah saldo' || /\[\s*PINDAH:/i.test(ket)) {
      const pindahMatch = ket.match(/\[\s*PINDAH:([A-Z0-9_]+)->([A-Z0-9_]+)\s*\]/i);
      if (!pindahMatch) continue;
      const adminMatch = ket.match(/\[\s*ADMIN_PINDAH:(\d+)\s*\]/i);
      const adminPindah = adminMatch ? (parseInt(adminMatch[1], 10) || 0) : 0;

      const srcId = resolveWalletEndpoint(pindahMatch[1], customLabels);
      const dstId = resolveWalletEndpoint(pindahMatch[2], customLabels);
      const dstIsApp = dstId !== 'LACI' && dstId !== 'OWNER_NON_TUNAI';

      if (srcId === 'LACI') {
        laciOutDelta += nominal + adminPindah;
        if (dstIsApp) bankDelta += nominal;
      } else if (srcId === 'OWNER_NON_TUNAI') {
        if (dstIsApp) bankDelta += nominal;
      } else {
        if (dstIsApp) bankDelta -= adminPindah;
        else bankDelta -= (nominal + adminPindah);
      }
      continue;
    }

    const isKhusus = upperKet.includes('[KHUSUS]');
    const isNonTunai = upperKet.includes('[NON_TUNAI]');
    if (!isKhusus && !isNonTunai && /\[\s*MASUK_APP:/i.test(ket)) {
      const sysId = getTransactionSystemId(tx, customLabels);
      if (kat === 'tarik tunai' || sysId === 'TARIK') {
        const masukAppMatch = ket.match(/\[\s*MASUK_APP:([A-Z0-9_]+)\s*\]/i);
        const dstId = masukAppMatch ? resolveWalletEndpoint(masukAppMatch[1], customLabels) : null;
        if (dstId && dstId !== 'LACI' && dstId !== 'OWNER_NON_TUNAI') {
          const cashKeluar = getTarikCashKeluar(tx, customLabels);
          const isAdminDalam = upperKet.includes('[ADMIN_DALAM]');
          const fin = getTransactionFinancials(tx, customLabels);
          bankDelta += isAdminDalam ? (cashKeluar + fin.adminBersih) : cashKeluar;
        }
      }
    }
  }

  return { bankDelta, laciOutDelta };
};

/**
 * Mencocokkan handover voucher terhadap target kasir (username / c_<username> / nama tampilan).
 * Jika targetKasir kosong atau 'Semua', seluruh handover di toko akan ikut terhitung.
 */
export const matchVoucherHandoverKasir = (
  handover: { cashierFromId?: string; cashierFromName?: string } | null | undefined,
  targetKasir: string | null | undefined,
  kasirList?: Record<string, { name?: string }>,
  fallbackName?: string
): boolean => {
  if (!handover) return false;
  if (!targetKasir || targetKasir === 'Semua') return true;
  const targetLower = targetKasir.trim().toLowerCase();
  const displayName = (kasirList?.[targetKasir]?.name || fallbackName || '').trim().toLowerCase();
  const hId = (handover.cashierFromId || '').trim().toLowerCase();
  const hName = (handover.cashierFromName || '').trim().toLowerCase();

  return (
    (hId !== '' && (hId === `c_${targetLower}` || hId === targetLower)) ||
    (hName !== '' && (hName === targetLower || (displayName !== '' && hName === displayName)))
  );
};
