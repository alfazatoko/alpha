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

export type TransferSystemId = 'BANK' | 'ewallet' | 'PPOB' | 'BANK_2' | 'PPOB_2';
export const TransferSystemId = {};
export type AppSystemId = TransferSystemId | 'TARIK' | 'AKSESORIS' | 'VOUCHER' | 'OTHER';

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
  for (const key of ['BANK', 'ORDER_KUOTA', 'FLIP', 'DANA', 'SINERGI_PULSA', 'AKSESORIS']) {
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
  return res;
};

/**
 * Sinkronisasi dua arah key System ID dan alias legacy untuk custom button labels
 */
export const syncCustomLabelAliases = (labels: Record<string, any>): Record<string, any> => {
  const synced = { ...labels };
  if (synced.ewallet) synced.DANA = synced.ewallet;
  else if (synced.DANA) synced.ewallet = synced.DANA;

  if (synced.PPOB) synced['ORDER KUOTA'] = synced.PPOB;
  else if (synced['ORDER KUOTA']) synced.PPOB = synced['ORDER KUOTA'];

  if (synced.BANK_2) synced.FLIP = synced.BANK_2;
  else if (synced.FLIP) synced.BANK_2 = synced.FLIP;

  if (synced.PPOB_2) synced['SINERGI PULSA'] = synced.PPOB_2;
  else if (synced['SINERGI PULSA']) synced.PPOB_2 = synced['SINERGI PULSA'];

  if (synced.HIDE_ewallet !== undefined) synced.HIDE_DANA = synced.HIDE_ewallet;
  if (synced.HIDE_PPOB !== undefined) synced['HIDE_ORDER KUOTA'] = synced.HIDE_PPOB;
  if (synced.HIDE_BANK_2 !== undefined) synced.HIDE_FLIP = synced.HIDE_BANK_2;
  if (synced.HIDE_PPOB_2 !== undefined) synced['HIDE_SINERGI PULSA'] = synced.HIDE_PPOB_2;
  return synced;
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
  }
];

export const DEFAULT_CUSTOM_BUTTON_LABELS: Record<string, string | boolean> = {
  DIGITAL: 'Transfer',
  TARIK: 'Tarik Tunai',
  AKSESORIS: 'Aksesoris',
  VOUCHER: 'Voucher',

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
      return channelId;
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
      return false;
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

  // 1. Cek marker eksplisit di keterangan: [SYS:ewallet], [SYS:BANK], dll
  const sysMatch = ket.match(/\[SYS:(BANK|ewallet|PPOB|BANK_2|PPOB_2|TARIK|AKSESORIS|VOUCHER)\]/i);
  if (sysMatch && sysMatch[1]) {
    const val = sysMatch[1].toUpperCase();
    if (val === 'BANK') return 'BANK';
    if (val === 'EWALLET') return 'ewallet';
    if (val === 'PPOB') return 'PPOB';
    if (val === 'BANK_2') return 'BANK_2';
    if (val === 'PPOB_2') return 'PPOB_2';
    if (val === 'TARIK') return 'TARIK';
    if (val === 'AKSESORIS') return 'AKSESORIS';
    if (val === 'VOUCHER') return 'VOUCHER';
  }

  // 2. Cek apakah kategori cocok dengan System ID langsung
  if (kat === 'BANK') return 'BANK';
  if (kat === 'ewallet') return 'ewallet';
  if (kat === 'PPOB') return 'PPOB';
  if (kat === 'BANK_2') return 'BANK_2';
  if (kat === 'PPOB_2') return 'PPOB_2';

  // 3. Cek apakah kategori cocok dengan nama tampilan aktif di toko
  const labels = customLabels || getStoredCustomLabels();
  const ewalletLabel = (labels.ewallet || labels.DANA || 'DANA').toString().toLowerCase();
  const bankLabel = (labels.BANK || 'Bank UOB').toString().toLowerCase();
  const ppobLabel = (labels.PPOB || labels['ORDER KUOTA'] || 'Order Kuota').toString().toLowerCase();
  const bank2Label = (labels.BANK_2 || labels.FLIP || 'Flip').toString().toLowerCase();
  const ppob2Label = (labels.PPOB_2 || labels['SINERGI PULSA'] || 'Sinergi Pulsa').toString().toLowerCase();

  const lowerKat = kat.toLowerCase();
  if (lowerKat === ewalletLabel) return 'ewallet';
  if (lowerKat === bankLabel) return 'BANK';
  if (lowerKat === ppobLabel) return 'PPOB';
  if (lowerKat === bank2Label) return 'BANK_2';
  if (lowerKat === ppob2Label) return 'PPOB_2';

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
  return ['BANK', 'ewallet', 'PPOB', 'BANK_2', 'PPOB_2'].includes(sysId);
};

/**
 * Menentukan apakah transaksi adalah PPOB (Order Kuota / Sinergi)
 */
export const isPpobTx = (
  tx: { kategori?: string; keterangan?: string } | undefined | null,
  customLabels?: Record<string, any>
): boolean => {
  const sysId = getTransactionSystemId(tx, customLabels);
  return sysId === 'PPOB' || sysId === 'PPOB_2';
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
  if (sysId === 'BANK') return getChannelDisplayLabel('BANK', customLabels);
  if (sysId === 'ewallet') return getChannelDisplayLabel('ewallet', customLabels);
  if (sysId === 'PPOB') return getChannelDisplayLabel('PPOB', customLabels);
  if (sysId === 'BANK_2') return getChannelDisplayLabel('BANK_2', customLabels);
  if (sysId === 'PPOB_2') return getChannelDisplayLabel('PPOB_2', customLabels);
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
  const systemIds: AppSystemId[] = ['BANK', 'ewallet', 'PPOB', 'BANK_2', 'PPOB_2', 'TARIK', 'AKSESORIS', 'VOUCHER'];
  for (const sid of systemIds) {
    if (lower === sid.toLowerCase()) return sid;
  }

  // Cek match dengan display label masing-masing channel
  const channels: Array<{ id: TransferSystemId }> = [
    { id: 'BANK' }, { id: 'ewallet' }, { id: 'PPOB' }, { id: 'BANK_2' }, { id: 'PPOB_2' }
  ];
  for (const ch of channels) {
    const displayLabel = getChannelDisplayLabel(ch.id, labels).toLowerCase();
    if (lower === displayLabel) return ch.id;
  }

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
    .replace(/\[\s*split:[^\]]+\]/gi, '')
    .trim();

  const lines = cleanKet.split('\n').map(l => l.trim()).filter(Boolean);
  let line1 = lines[0] || '';
  let manualNotes = lines.slice(1).join(' ').trim();

  // Sanitasi karakter pemisah liar di awal / akhir
  const sanitize = (str: string) => str.replace(/^[>:\-=\s]+|[>:\-=\s]+$/g, '').trim();

  line1 = sanitize(line1);

  // 1. KASUS TARIK TUNAI (2 Tingkat: Kategori & Layanan/Metode)
  if (sysId === 'TARIK' || /tarik\s*tunai/i.test(tx.kategori || '') || /tarik\s*tunai/i.test(line1)) {
    let rawSub = line1
      .replace(/tarik[_\s]*tunai/gi, '')
      .replace(/^\|\s*/, '')
      .trim();
    rawSub = sanitize(rawSub);

    let metode = 'QRIS';
    let extraNote = '';
    const upperSub = rawSub.toUpperCase();

    if (upperSub.startsWith('QRIS')) {
      metode = 'QRIS';
      extraNote = sanitize(rawSub.substring(4));
    } else if (upperSub.includes('EDC') || upperSub.includes('ATM')) {
      metode = 'EDC / ATM';
      extraNote = sanitize(rawSub.replace(/^(EDC\s*\/\s*ATM|ATM\s*\/\s*EDC|EDC|ATM)/gi, ''));
    } else if (upperSub.startsWith('DANA')) {
      metode = 'DANA';
      extraNote = sanitize(rawSub.substring(4));
    } else if (upperSub.startsWith('GOPAY')) {
      metode = 'GoPay';
      extraNote = sanitize(rawSub.substring(5));
    } else if (upperSub.startsWith('BANK') || upperSub.startsWith('TRANSFER')) {
      metode = 'Bank';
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
      baris1Judul: katName.toUpperCase(),
      baris2Sub: finalItem,
      baris3Catatan: manualNotes
    };
  }

  // 3. KASUS TRANSFER / DIGITAL (3 Tingkat: Kategori, Sumber Aplikasi, Layanan/Produk)
  // Dapatkan Nama Sumber Aplikasi
  let sumberNama = '';
  if (['BANK', 'ewallet', 'PPOB', 'BANK_2', 'PPOB_2'].includes(sysId)) {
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
  const isDigital = ['BANK', 'ewallet', 'PPOB', 'BANK_2', 'PPOB_2'].includes(sysId);
  const isPpob = sysId === 'PPOB' || sysId === 'PPOB_2';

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
  if (upper === 'UMUM') return 'UMUM';
  if (upper === 'LACI' || upper === 'LACI KASIR' || upper === 'TUNAI LACI') return 'LACI';
  if (upper === 'OWNER_NON_TUNAI' || upper === 'DOMPET OWNER') return 'OWNER_NON_TUNAI';

  const labels = customLabels || getStoredCustomLabels();
  const labelMap: { id: TransferSystemId; words: string[] }[] = [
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

  const channels: Record<TransferSystemId, WalletChannelBalance> = {
    BANK: createChannel('BANK', getChannelDisplayLabel('BANK', labels), 'fa-building-columns', isChannelHidden('BANK', labels)),
    ewallet: createChannel('ewallet', getChannelDisplayLabel('ewallet', labels), 'fa-wallet', isChannelHidden('ewallet', labels)),
    BANK_2: createChannel('BANK_2', getChannelDisplayLabel('BANK_2', labels), 'fa-arrow-right-arrow-left', isChannelHidden('BANK_2', labels)),
    PPOB: createChannel('PPOB', getChannelDisplayLabel('PPOB', labels), 'fa-bolt', isChannelHidden('PPOB', labels)),
    PPOB_2: createChannel('PPOB_2', getChannelDisplayLabel('PPOB_2', labels), 'fa-tower-cell', isChannelHidden('PPOB_2', labels))
  };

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
      const chMatch = ket.match(/\[\s*CH:(BANK|ewallet|PPOB|BANK_2|PPOB_2|UMUM)\s*\]/i);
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
            label: `Pindah ke ${dstName}`,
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
            label: `Pindah ke ${dstName}`,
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

    if (isDigital) {
      const chKey: WalletChannelKey = (['BANK', 'ewallet', 'PPOB', 'BANK_2', 'PPOB_2'].includes(sysId))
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
        // Jika TARIK + [ADMIN_DALAM], nominal (505.000) = pokok cash keluar (500.000) + admin dalam (5.000)
        // sehingga Dompet Owner menerima pokok 500.000 + adminDalamMasuk 5.000 = 505.000, dan Laci keluar 500.000
        dompetOwner.tarikTunaiMasuk += cashKeluar;
        const parsed = parseTransactionDetails(tx, labels);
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
      } else {
        laciKasir.adminTunai += fin.adminBersih;
      }
    }
  }

  // Finalisasi saldo akhir setiap dompet
  let totalAsetBank = 0;
  (['BANK', 'ewallet', 'BANK_2', 'PPOB', 'PPOB_2'] as TransferSystemId[]).forEach(id => {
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
