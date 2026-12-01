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
  } catch (e) {}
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
