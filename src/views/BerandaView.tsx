import { KasSummary } from '../components/KasSummary';
import { WalletBreakdownModal } from '../components/WalletBreakdownModal';
import { OwnerSettingsPanel } from '../components/OwnerSettingsPanel';
import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { GlobalHeader } from '../components/GlobalHeader';
import { formatRupiah, formatInputRupiah, cn, getLocalISOString, getLocalDateString, parseLocalISO, getShiftInfo, ABSEN_FORGIVEN_TAG, getCleanAlasanTelat, isAbsenLateForgiven, APP_VERSION, formatLocalISO, compressImage } from '../lib/utils'
import { supabase } from '../lib/supabase'
import TransactionForm from '../components/TransactionForm'
import SummaryCards from '../components/SummaryCards'
import PosKasirView from './PosKasirView'
import type { Transaction, Store } from '../types'
import { saveKasirAccounts, type KasirAccount } from '../components/LoginScreen'
import ProfitOwnerView, { getCategoryColor } from './ProfitOwnerView'
import { printThermalReceipt, isAndroidBridgeAvailable } from '../lib/printerService'
import { AbsenSelfieGalleryModal } from '../components/AbsenSelfieGalleryModal'
import { isDigitalTransferTx, getStoredCustomLabels, getTransactionDisplayTitle, parseTransactionDetails, getTransactionFinancials, sumWalletCashAndBankDeltas, calculateWalletBalances, isWalletModeEnabled, getTarikCashKeluar, extractAdminPindahFee, type TransferSystemId, type WalletEndpointId, type WalletChannelKey } from '../lib/categoryHelper'
interface BerandaViewProps {
  active: boolean
  activeView: string
  setIsSidePanelOpen: (v: boolean) => void
  setActiveView: (v: string) => void
  saldoBank: number
  totalPenjualan: number
  lastTx?: Transaction
  formKategori?: string
  setFormKategori?: (v: string) => void
  formNominal?: string
  setFormNominal?: (v: string) => void
  formAdmin?: string
  setFormAdmin?: (v: string) => void
  formKeterangan?: string
  setFormKeterangan?: (v: string) => void
  handleSimpanTransaksi: () => void
  handleSimpanIsiSaldo?: (
    bypassDuplicateCheck?: any,
    override?: {
      jenis: 'Saldo Bank' | 'Modal Tunai Kasir'
      channelId?: TransferSystemId
      nominal: number
      keterangan: string
      targetKasirId?: string
      isLegacyFlow?: boolean
      isSaldoAwal?: boolean
      onSuccess?: () => void
    }
  ) => void
  onSimpanPindahSaldo?: (payload: {
    fromId: WalletEndpointId
    toId: WalletChannelKey
    nominal: number
    adminPindah: number
    keterangan: string
    targetKasirId?: string
    onSuccess?: () => void
  }) => void
  handleSyncPast30Days?: () => void
  transactions: Transaction[]
  allTransactions?: Transaction[]
  isSaving: boolean
  totalAdmin: number
  totalVolume: number
  totalAksesoris: number
  totalTarik: number
  totalSaldoKas: number
  penjualanDigital: number
  kasModal: number
  penjualanVoucherTunai?: number
  penjualanPaketDataQris?: number
  penjualanPosTunai?: number
  penjualanPosQris?: number
  kasirName: string
  kasirRole: string
  filterKasir: string
  setFilterKasir: (v: string) => void
  setFilterTanggal?: (v: string) => void
  onLogout: () => void
  kasirList: Record<string, KasirAccount>
  refreshKasirList: (newList?: Record<string, KasirAccount>) => void
  jamAbsen?: string
  absensiList: any[]
  runningTexts: string[]
  mainAnnouncement: string
  storeName: string
  storeSubtext: string
  storePhoto?: string
  handleOwnerTambahModal: (kId: string, nom: number, kategori: string) => void
  kasLainnya: number
  totalKhusus: number
  totalNonTunai: number
  totalAdminDalam?: number
  username: string
  showToast: (m: string) => void
  onConfirm: (t: string, m: string, c: () => void) => void
  presets?: any[]
  adminRules?: Record<string, any>
  activeStoreId?: string | 'all'
  pantauStoreId?: string | 'all'
  targetTrx?: number
  gajiBonusList?: any[]
  fetchGajiBonus?: () => void
  setPantauStoreId?: (id: string | 'all') => void
  stores?: Store[]
  isPc?: boolean
  userId: string
  financialSettings?: Record<string, string>
  onSaveFinancial?: (settings: Record<string, string>) => void
  onSaveCashierSelf?: (username: string, updatedAccount: { name: string, pin: string, [key: string]: any }) => Promise<void>
  onJurnalClick?: () => void
  googleEmail?: string
  onUploadToCloud?: () => Promise<void>
  onDownloadFromCloud?: (silent?: boolean) => Promise<void>
}

const BannerCarousel: React.FC<{ texts: { text: string, isMain: boolean }[] }> = ({ texts }) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (texts.length <= 1) return;
    const interval = setInterval(() => {
      const el = document.getElementById('promo-carousel');
      if (el) {
        if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 10) {
          el.scrollTo({ left: 0, behavior: 'smooth' });
        } else {
          el.scrollBy({ left: el.clientWidth, behavior: 'smooth' });
        }
      }
    }, 4000); 
    return () => clearInterval(interval);
  }, [texts.length]);

  const gradients = [
    "from-[#004A8B] to-[#0069BA]", 
    "from-purple-700 to-fuchsia-600",
    "from-rose-700 to-pink-600",
    "from-emerald-700 to-teal-600",
    "from-orange-700 to-amber-600",
    "from-cyan-700 to-cyan-600",
    "from-indigo-700 to-blue-700",
    "from-red-700 to-rose-600",
    "from-slate-700 to-slate-600",
    "from-green-700 to-emerald-600"
  ];

  if (texts.length === 0) return null;

  return (
    <div className="relative mx-1.5 mb-1.5 mt-1 overflow-hidden shadow-sm border border-white/20 rounded-[1.25rem]">
      {/* Dots Indicator */}
      {texts.length > 1 && (
        <div className="absolute top-2 right-3 flex gap-1 z-20">
          {texts.map((_, i) => (
            <div 
              key={i} 
              className={cn("h-1 rounded-full transition-all", index === i ? "w-3 bg-white" : "w-1.5 bg-white/40")}
            />
          ))}
        </div>
      )}
      
      {/* Carousel Container */}
      <div 
        id="promo-carousel" 
        onScroll={(e) => { 
          const el = e.currentTarget; 
          setIndex(Math.round(el.scrollLeft / el.clientWidth)); 
        }} 
        className="flex overflow-x-auto snap-x snap-mandatory hide-scrollbar w-full"
        style={{ scrollBehavior: 'smooth' }}
      >
        {texts.map((t, i) => (
          <div key={i} className={cn("snap-center min-w-full px-5 pt-5 pb-3 flex items-center justify-center bg-gradient-to-r", gradients[i % gradients.length])}>
            <p className="text-white text-center font-bold text-[11px] leading-relaxed drop-shadow-md whitespace-pre-wrap">{t.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const GajiPanel: React.FC<{
  kasirList: Record<string, KasirAccount>
  absensiList?: any[]
  storeName?: string
  showToast: (m: string) => void
  activeStoreId: string
  transactions?: any[]
  gajiBonusList?: any[]
  fetchGajiBonus?: () => void
  onConfirm?: (t: string, m: string, c: () => void) => void
  onOpenSettingGajiKasir?: (kasirId: string) => void
}> = ({ kasirList, absensiList, storeName, showToast, activeStoreId, transactions, gajiBonusList, fetchGajiBonus, onConfirm, onOpenSettingGajiKasir }) => {
  if (activeStoreId === 'all') {
    return (
      <div className="p-6 text-center bg-amber-50 border border-amber-100 rounded-2xl">
        <i className="fa-solid fa-store-slash text-amber-500 text-3xl mb-3"></i>
        <p className="text-xs font-black text-amber-800 uppercase tracking-widest">PILIH TOKO TERLEBIH DAHULU</p>
        <p className="text-[10px] text-amber-600/80 font-bold uppercase mt-1">Silakan pilih salah satu toko untuk mengelola data gajih.</p>
      </div>
    );
  }

  const [selectedKasir, setSelectedKasir] = useState<string>('')
  const [month, setMonth] = useState<string>(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })
  const [mode, setMode] = useState<'harian' | 'bulanan'>('harian')
  const [gajiPerHari, setGajiPerHari] = useState(() => localStorage.getItem(`alfaza_${activeStoreId}_gaji_per_hari`) || "50000")
  const [gajiBulanan, setGajiBulanan] = useState(() => localStorage.getItem(`alfaza_${activeStoreId}_gaji_bulanan`) || "0")
  const [bonus, setBonus] = useState("0")
  const [potonganLain, setPotonganLain] = useState("0")
  const [ketPotongan, setKetPotongan] = useState("")
  const [editHariKerja, setEditHariKerja] = useState(false)
  const [hariKerjaManual, setHariKerjaManual] = useState("")
  const [editLibur, setEditLibur] = useState(false)
  const [liburManual, setLiburManual] = useState("")
  const [editLemburHari, setEditLemburHari] = useState(false)
  const [lemburHariManual, setLemburHariManual] = useState("")
  const [editUangLembur, setEditUangLembur] = useState(false)
  const [uangLemburManual, setUangLemburManual] = useState("")
  const [editIzin, setEditIzin] = useState(false)
  const [izinManual, setIzinManual] = useState("")
  const [catatan, setCatatan] = useState("")
  const [selectedTermin, setSelectedTermin] = useState<number>(1)
  const slipRef = React.useRef<HTMLDivElement>(null)
  const receiptVisualRef = React.useRef<HTMLDivElement>(null)

  const [izinList, setIzinList] = useState<any[]>([])

  // State untuk Tab Gaji Panel
  const [gajiTab, setGajiTab] = useState<'form-gaji' | 'riwayat-gaji' | 'bonus'>('form-gaji')
  const [expandedRiwayatGaji, setExpandedRiwayatGaji] = useState<string | null>(null)
  const [editingGaji, setEditingGaji] = useState<{
    id: any;
    kasir_id: string;
    nominal: string;
    tanggal: string;
    keterangan: string;
  } | null>(null)
  const [isSavingGajiEdit, setIsSavingGajiEdit] = useState(false)
  
  // Filter state for riwayat
  const [filterGajiKasir, setFilterGajiKasir] = useState<string>('semua')
  const [filterBonusKasir, setFilterBonusKasir] = useState<string>('semua')
  
  const DAFTAR_BULAN = [
    { val: '01', label: 'Januari' },
    { val: '02', label: 'Februari' },
    { val: '03', label: 'Maret' },
    { val: '04', label: 'April' },
    { val: '05', label: 'Mei' },
    { val: '06', label: 'Juni' },
    { val: '07', label: 'Juli' },
    { val: '08', label: 'Agustus' },
    { val: '09', label: 'September' },
    { val: '10', label: 'Oktober' },
    { val: '11', label: 'November' },
    { val: '12', label: 'Desember' }
  ];
  const DAFTAR_TAHUN = ['2023', '2024', '2025', '2026', '2027', '2028', '2029', '2030'];

  // State untuk Form Bonus
  const [bonusKasir, setBonusKasir] = useState<string>('')
  // bonusPeriodeBulan: 'YYYY-MM' = bulan hak bonus (mis. '2026-03' utk Maret 2026)
  const [bonusPeriodeBulan, setBonusPeriodeBulan] = useState<string>(() => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  })
  // bonusTanggalBayar: 'YYYY-MM-DD' = tanggal uang riil diserahkan ke kasir
  const [bonusTanggalBayar, setBonusTanggalBayar] = useState<string>(() => {
    return new Date().toISOString().split('T')[0];
  })
  const [bonusNominal, setBonusNominal] = useState<string>('')
  const [bonusIsPaid, setBonusIsPaid] = useState<boolean>(true)

  // State untuk Edit Riwayat Bonus
  const [editingBonus, setEditingBonus] = useState<{
    id: any;
    kasir_id: string;
    periode: string;     // 'YYYY-MM' bulan hak bonus
    tglBayar: string;   // 'YYYY-MM-DD' tanggal riil dibayar
    nominal: string;
    isPaid: boolean;
  } | null>(null);
  const [isSavingBonus, setIsSavingBonus] = useState(false);

  // Jadwal kelipatan 6 bulan untuk kasir terpilih di Form Bonus
  const jadwalBonusKasir = useMemo(() => {
    const kData = kasirList[bonusKasir];
    if (!kData || !kData.tanggalJoin) return null;
    try {
      const joinDateObj = new Date(kData.tanggalJoin);
      const joinDay = joinDateObj.getDate();
      const now = new Date();
      let targetBonus = new Date(joinDateObj.getFullYear(), joinDateObj.getMonth() + 6, joinDay);
      while (targetBonus.getTime() < now.getTime() - (15 * 1000 * 3600 * 24)) {
        targetBonus.setMonth(targetBonus.getMonth() + 6);
      }
      const y = String(targetBonus.getFullYear());
      const m = String(targetBonus.getMonth() + 1).padStart(2, '0');
      const bObj = DAFTAR_BULAN.find(b => b.val === m);
      return {
        ym: `${y}-${m}`,
        label: `${bObj ? bObj.label : m} ${y}`
      };
    } catch (e) {
      return null;
    }
  }, [bonusKasir]);

  // Otomatis arahkan bulan bonus ke jadwal kelipatan 6 bulan kasir saat kasir dipilih
  useEffect(() => {
    if (jadwalBonusKasir?.ym) {
      setBonusPeriodeBulan(jadwalBonusKasir.ym);
    }
  }, [bonusKasir, jadwalBonusKasir]);

  const [selectedBonusYear, selectedBonusMonth] = useMemo(() => {
    const parts = (bonusPeriodeBulan || '').split('-');
    const y = parts[0] || String(new Date().getFullYear());
    const m = parts[1] || String(new Date().getMonth() + 1).padStart(2, '0');
    return [y, m];
  }, [bonusPeriodeBulan]);

  const currentBonusMonthLabel = useMemo(() => {
    return DAFTAR_BULAN.find(b => b.val === selectedBonusMonth)?.label || 'Bulan';
  }, [selectedBonusMonth]);

  // State untuk Live Sync Absensi Instan
  const [liveAbsensiData, setLiveAbsensiData] = useState<any[] | null>(null);
  const [isSyncingAbsensi, setIsSyncingAbsensi] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>('Live');

  const activeAbsensiList = liveAbsensiData || absensiList || [];

  // State untuk Review & Print Struk Gaji
  const [reviewReceiptText, setReviewReceiptText] = useState<string | null>(null);
  const [reviewViewMode, setReviewViewMode] = useState<'visual' | 'raw'>('visual');
  const [autoPrintSetting, setAutoPrintSetting] = useState<boolean>(() => localStorage.getItem('auto_print_gaji') === 'true');

  const handleSyncAbsensiLive = useCallback(async (showNotification = true) => {
    try {
      setIsSyncingAbsensi(true);
      const q = supabase
        .from('absensi')
        .select('*')
        .gte('tanggal', `${month}-01`)
        .lte('tanggal', `${month}-31`);

      const { data, error } = await q.order('tanggal', { ascending: false });
      if (!error && data) {
        setLiveAbsensiData(data);
        const now = new Date();
        setLastSyncTime(now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
        if (showNotification) {
          showToast(`Absensi live tersinkron (${data.length} data)`);
        }
      }
    } catch (e) {
      console.error('Gagal sync absensi live:', e);
    } finally {
      setIsSyncingAbsensi(false);
    }
  }, [month, showToast]);

  useEffect(() => {
    handleSyncAbsensiLive(false);
  }, [month, selectedKasir, handleSyncAbsensiLive]);

  useEffect(() => {
    const channel = supabase
      .channel(`gaji-live-sync-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'absensi' }, () => {
        handleSyncAbsensiLive(false);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [handleSyncAbsensiLive]);

  useEffect(() => {
    const saved = localStorage.getItem(`alphaPro_${activeStoreId}_catatanIzin`)
    if (saved) {
      setIzinList(JSON.parse(saved))
    }
  }, [month, activeStoreId])

  useEffect(() => {
    localStorage.setItem(`alfaza_${activeStoreId}_gaji_per_hari`, gajiPerHari.replace(/\D/g, ''))
  }, [gajiPerHari, activeStoreId])
  useEffect(() => {
    localStorage.setItem(`alfaza_${activeStoreId}_gaji_bulanan`, gajiBulanan.replace(/\D/g, ''))
  }, [gajiBulanan, activeStoreId])

  const kasirArr = Object.entries(kasirList).filter(([id]) => id !== 'owner')
  useEffect(() => {
    if (!selectedKasir && kasirArr.length > 0) {
      setSelectedKasir(kasirArr[0][0])
    }
    if (!bonusKasir && kasirArr.length > 0) {
      setBonusKasir(kasirArr[0][0])
    }
  }, [kasirArr, selectedKasir, bonusKasir])

  const selectedName = kasirList[selectedKasir]?.name || ''
  const selectedKasirGajiConfig = kasirList[selectedKasir]?.gajiConfig

  // Filter ketat riwayat gaji & bonus khusus toko aktif saja (anti tercampur antar toko)
  const storeGajiBonusList = useMemo(() => {
    return (gajiBonusList || []).filter((t: any) => t.store_id === activeStoreId)
  }, [gajiBonusList, activeStoreId])

  // Sinkronisasi data absensi bulan ini untuk kasir terpilih
  const [yyyy, mm] = month.split("-").map(Number)
  const today = new Date()
  const isCurrentMonth = today.getFullYear() === yyyy && (today.getMonth() + 1) === mm
  const totalDaysInMonth = new Date(yyyy, mm, 0).getDate()

  // Bangun daftar termin penggajian (1x, 2x, atau 3x sebulan sesuai setting kasir di Akun Karyawan)
  const gajiFrekuensi: 1 | 2 | 3 = selectedKasirGajiConfig?.frekuensi === 2 ? 2 : selectedKasirGajiConfig?.frekuensi === 3 ? 3 : 1
  const terminOptions = useMemo(() => {
    const tglCfg = selectedKasirGajiConfig?.tanggalGajian || []
    if (gajiFrekuensi === 1) {
      const customEnd = Number(tglCfg[0]) || 0
      const endDay = customEnd > 0 && customEnd <= totalDaysInMonth ? customEnd : totalDaysInMonth
      return [{ index: 1, startDay: 1, endDay, rangeLabel: `1–${endDay}`, label: customEnd > 0 ? `Tgl 1–${endDay}` : '1 Bulan Penuh' }]
    }
    if (gajiFrekuensi === 2) {
      const c1 = Math.max(2, Math.min(totalDaysInMonth - 2, Number(tglCfg[0]) || 15))
      return [
        { index: 1, startDay: 1, endDay: c1, rangeLabel: `1–${c1}`, label: `Termin 1 (1–${c1})` },
        { index: 2, startDay: c1 + 1, endDay: totalDaysInMonth, rangeLabel: `${c1 + 1}–${totalDaysInMonth}`, label: `Termin 2 (${c1 + 1}–${totalDaysInMonth})` },
      ]
    }
    const c1 = Math.max(2, Math.min(totalDaysInMonth - 4, Number(tglCfg[0]) || 10))
    const c2 = Math.max(c1 + 2, Math.min(totalDaysInMonth - 2, Number(tglCfg[1]) || 20))
    return [
      { index: 1, startDay: 1, endDay: c1, rangeLabel: `1–${c1}`, label: `Termin 1 (1–${c1})` },
      { index: 2, startDay: c1 + 1, endDay: c2, rangeLabel: `${c1 + 1}–${c2}`, label: `Termin 2 (${c1 + 1}–${c2})` },
      { index: 3, startDay: c2 + 1, endDay: totalDaysInMonth, rangeLabel: `${c2 + 1}–${totalDaysInMonth}`, label: `Termin 3 (${c2 + 1}–${totalDaysInMonth})` },
    ]
  }, [gajiFrekuensi, selectedKasirGajiConfig, totalDaysInMonth])

  // Cek termin mana saja di bulan terpilih yang sudah disimpan/dibayar
  const paidTerminIndexes = useMemo(() => {
    const paid = new Set<number>()
    if (!selectedKasir) return paid
    storeGajiBonusList
      .filter((t: any) => t.jenis === 'Gaji' && t.kasir_id === selectedKasir)
      .forEach((t: any) => {
        const ket = String(t.keterangan || '')
        terminOptions.forEach(opt => {
          const exactTag = `Termin: ${opt.index}/${gajiFrekuensi} (${month})`
          if (ket.includes(exactTag)) {
            paid.add(opt.index)
          }
        })
      })
    return paid
  }, [storeGajiBonusList, selectedKasir, terminOptions, gajiFrekuensi, month])

  // Otomatis pilih termin pertama yang belum dibayar saat ganti kasir/bulan atau setelah simpan gaji
  useEffect(() => {
    if (gajiFrekuensi === 1) {
      setSelectedTermin(1)
      return
    }
    const firstUnpaid = terminOptions.find(opt => !paidTerminIndexes.has(opt.index))
    setSelectedTermin(firstUnpaid ? firstUnpaid.index : gajiFrekuensi)
  }, [selectedKasir, month, gajiFrekuensi, paidTerminIndexes.size])

  const activeTermin = terminOptions.find(t => t.index === selectedTermin) || terminOptions[0]
  const terminStartStr = `${month}-${String(activeTermin.startDay).padStart(2, '0')}`
  const terminEndStr = `${month}-${String(activeTermin.endDay).padStart(2, '0')}`

  let daysPassedInTermin = activeTermin.endDay - activeTermin.startDay + 1
  if (isCurrentMonth) {
    const curDay = today.getDate()
    if (curDay < activeTermin.startDay) {
      daysPassedInTermin = 0
    } else {
      daysPassedInTermin = Math.min(curDay, activeTermin.endDay) - activeTermin.startDay + 1
    }
  } else if (new Date(yyyy, mm - 1) > today) {
    daysPassedInTermin = 0
  }

  // Filter absensi kasir terpilih khusus pada rentang tanggal termin aktif
  const cashierMonthAbsensi = useMemo(() => {
    const sKasirLower = (selectedKasir || '').toLowerCase().trim();
    const sNameLower = (selectedName || '').toLowerCase().trim();
    return (activeAbsensiList || []).filter(a => {
      if (!a.tanggal || a.tanggal < terminStartStr || a.tanggal > terminEndStr) return false;
      const aUsername = (a.username || '').toLowerCase().trim();
      const aNama = (a.nama || a.nama_kasir || '').toLowerCase().trim();
      return (
        (sKasirLower && aUsername === sKasirLower) ||
        (sNameLower && aNama === sNameLower) ||
        (sNameLower && aUsername === sNameLower) ||
        (sKasirLower && aNama === sKasirLower)
      );
    });
  }, [activeAbsensiList, selectedKasir, selectedName, terminStartStr, terminEndStr])

  // 1. Hari Lembur: absensi dengan status 'Lembur'
  const autoLemburDays = useMemo(() => {
    const lemburEntries = cashierMonthAbsensi.filter(a => a.status === 'Lembur')
    return new Set(lemburEntries.map(a => a.tanggal)).size
  }, [cashierMonthAbsensi])

  // 2. Hari Hadir (Hari Kerja): Lembur TETAP dihitung kerja! (status !== 'Libur' && status !== 'Izin')
  const autoHadirDays = useMemo(() => {
    const hadirEntries = cashierMonthAbsensi.filter(a => a.status !== 'Libur' && a.status !== 'Izin')
    return new Set(hadirEntries.map(a => a.tanggal)).size
  }, [cashierMonthAbsensi])

  const autoRegulerDays = Math.max(0, autoHadirDays - autoLemburDays)

  // 3. Hari Libur (Off) khusus di rentang termin aktif
  const autoLiburDays = useMemo(() => {
    const explicitLibur = new Set(cashierMonthAbsensi.filter(a => a.status === 'Libur').map(a => a.tanggal)).size
    const attendedDates = new Set(cashierMonthAbsensi.filter(a => a.status !== 'Libur' && a.status !== 'Izin').map(a => a.tanggal))
    
    const todayStr = getLocalDateString()
    const isTodayInTermin = isCurrentMonth && todayStr >= terminStartStr && todayStr <= terminEndStr
    const hasAttendedToday = attendedDates.has(todayStr)
    let effectiveDaysPassed = daysPassedInTermin
    if (isTodayInTermin && !hasAttendedToday) {
      effectiveDaysPassed = Math.max(0, daysPassedInTermin - 1)
    }
    const unrecordedDays = Math.max(0, effectiveDaysPassed - attendedDates.size)
    return Math.max(explicitLibur, unrecordedDays)
  }, [cashierMonthAbsensi, daysPassedInTermin, isCurrentMonth, terminStartStr, terminEndStr])

  const izinCount = izinList.filter(iz => iz.nama === selectedName && iz.tanggal >= terminStartStr && iz.tanggal <= terminEndStr).length

  const hariKerja = editHariKerja ? (isNaN(parseInt(hariKerjaManual)) ? 0 : Math.max(0, parseInt(hariKerjaManual))) : autoHadirDays
  const hariLibur = editLibur ? (isNaN(parseInt(liburManual)) ? 0 : Math.max(0, parseInt(liburManual))) : autoLiburDays
  const hariLembur = editLemburHari ? (isNaN(parseInt(lemburHariManual)) ? 0 : Math.max(0, parseInt(lemburHariManual))) : autoLemburDays
  const currentIzin = editIzin ? (isNaN(parseInt(izinManual)) ? 0 : Math.max(0, parseInt(izinManual))) : izinCount

  const parseNum = (val: any) => {
    if (typeof val === 'number') return val;
    return parseInt(String(val || '').replace(/\D/g, '')) || 0;
  };
  const formatNum = (val: any) => {
    if (typeof val === 'number') return val.toLocaleString('id-ID');
    const num = parseInt(String(val || '').replace(/\D/g, '')) || 0;
    return num.toLocaleString('id-ID');
  };

  // Muat setting awal gaji per kasir (bila Owner sudah mengaturnya di Akun Karyawan)
  useEffect(() => {
    if (!selectedKasirGajiConfig) return
    setMode(selectedKasirGajiConfig.mode)
    if (selectedKasirGajiConfig.mode === 'harian') {
      setGajiPerHari(formatNum(selectedKasirGajiConfig.gajiPokok || 50000))
    } else {
      const terminNom =
        gajiFrekuensi > 1 && Array.isArray(selectedKasirGajiConfig.nominalTermin)
          ? (selectedKasirGajiConfig.nominalTermin[activeTermin.index - 1] ?? Math.round((selectedKasirGajiConfig.gajiPokok || 0) / gajiFrekuensi))
          : (selectedKasirGajiConfig.gajiPokok || 0)
      setGajiBulanan(formatNum(terminNom))
    }
  }, [selectedKasir, selectedKasirGajiConfig, gajiFrekuensi, activeTermin.index])

  const fullMonthlySalary = selectedKasirGajiConfig?.mode === 'bulanan'
    ? (selectedKasirGajiConfig.gajiPokok || parseNum(gajiBulanan))
    : parseNum(gajiBulanan)
  const ratePerHari = mode === "harian" ? parseNum(gajiPerHari) : Math.round(fullMonthlySalary / 30)
  const lemburRatePerHari = (selectedKasirGajiConfig?.lemburPerHari && selectedKasirGajiConfig.lemburPerHari > 0)
    ? selectedKasirGajiConfig.lemburPerHari
    : (ratePerHari || 50000)
  const izinRatePerHari = selectedKasirGajiConfig?.potongIzin === false
    ? 0
    : ((selectedKasirGajiConfig?.potonganIzinPerHari && selectedKasirGajiConfig.potonganIzinPerHari > 0)
      ? selectedKasirGajiConfig.potonganIzinPerHari
      : ratePerHari)
  const tunjanganTetapVal = selectedKasirGajiConfig?.tunjanganTetap || 0

  const defaultUangLembur = hariLembur * lemburRatePerHari
  const uangLemburVal = editUangLembur ? parseNum(uangLemburManual) : defaultUangLembur

  const gajiPokok = mode === "harian" ? hariKerja * ratePerHari : parseNum(gajiBulanan)
  const potonganIzinVal = currentIzin * izinRatePerHari
  const totalGaji = gajiPokok + uangLemburVal + tunjanganTetapVal + parseNum(bonus) - potonganIzinVal - parseNum(potonganLain)

  const monthDate = new Date(yyyy, mm - 1)
  const monthLabel = monthDate.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  const periodeDisplayLabel = gajiFrekuensi > 1
    ? `${monthLabel} • Termin ${activeTermin.index}/${gajiFrekuensi} (Tgl ${activeTermin.rangeLabel})`
    : monthLabel

  // Reset mode edit saat ganti kasir, periode bulan, atau termin
  useEffect(() => {
    setEditHariKerja(false)
    setEditLibur(false)
    setEditLemburHari(false)
    setEditUangLembur(false)
    setEditIzin(false)
    setHariKerjaManual(String(autoHadirDays))
    setLiburManual(String(autoLiburDays))
    setLemburHariManual(String(autoLemburDays))
    setIzinManual(String(izinCount))
    const calcDefaultLembur = autoLemburDays * lemburRatePerHari
    setUangLemburManual(calcDefaultLembur > 0 ? calcDefaultLembur.toLocaleString('id-ID') : "0")
  }, [selectedKasir, month, activeTermin.index])

  // Sinkronkan default manual jika belum diaktifkan edit manual
  useEffect(() => {
    if (!editHariKerja) setHariKerjaManual(String(autoHadirDays))
  }, [autoHadirDays, editHariKerja])

  useEffect(() => {
    if (!editLibur) setLiburManual(String(autoLiburDays))
  }, [autoLiburDays, editLibur])

  useEffect(() => {
    if (!editLemburHari) setLemburHariManual(String(autoLemburDays))
  }, [autoLemburDays, editLemburHari])

  useEffect(() => {
    if (!editIzin) setIzinManual(String(izinCount))
  }, [izinCount, editIzin])

  useEffect(() => {
    if (!editUangLembur) {
      const calcDefaultLembur = hariLembur * lemburRatePerHari
      setUangLemburManual(calcDefaultLembur > 0 ? calcDefaultLembur.toLocaleString('id-ID') : "0")
    }
  }, [hariLembur, lemburRatePerHari, editUangLembur])

  const generateSlipGajiReceiptText = () => {
    const w = 32;
    const center = (s: string) => {
      const txt = (s || '').trim().substring(0, w);
      return ' '.repeat(Math.max(0, Math.floor((w - txt.length) / 2))) + txt;
    };
    const right = (left: string, rightVal: string) => {
      const l = (left || '').trim();
      const r = (rightVal || '').trim();
      const space = w - l.length - r.length;
      return l + (space > 0 ? ' '.repeat(space) : ' ') + r;
    };

    const wrapText = (text: string, maxWidth: number = 32): string[] => {
      const words = (text || '').split(' ');
      const lines: string[] = [];
      let cur = '';
      for (const word of words) {
        if (!cur) {
          cur = word;
        } else if ((cur + ' ' + word).length <= maxWidth) {
          cur += ' ' + word;
        } else {
          lines.push(cur);
          cur = word;
        }
      }
      if (cur) lines.push(cur);
      return lines;
    };

    const now = new Date();
    const dateStr = now.toLocaleDateString('id-ID');
    const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace(':', '.');

    let t = '';
    t += center(storeName || 'ALFAZA CELL') + '\n';
    t += center('SLIP GAJI KARYAWAN') + '\n';
    t += '='.repeat(w) + '\n';
    t += right('Kasir', selectedName) + '\n';
    t += right('Periode', (gajiFrekuensi > 1 ? `${monthLabel} (${activeTermin.rangeLabel})` : monthLabel).toUpperCase()) + '\n';
    t += right('Waktu Cetak', `${dateStr} ${timeStr}`) + '\n';
    t += '-'.repeat(w) + '\n';
    t += center('RINCIAN KEHADIRAN') + '\n';
    t += right('Hadir (Kerja)', `${hariKerja} hari`) + '\n';
    t += right('Libur (Off)', `${hariLibur} hari`) + '\n';
    if (hariLembur > 0) {
      t += right('Lembur', `${hariLembur} hri`) + '\n';
    }
    if (currentIzin > 0) {
      t += right('Izin / Alpha', `${currentIzin} hari`) + '\n';
    }
    t += '-'.repeat(w) + '\n';
    t += center('RINCIAN PENGGAJIAN') + '\n';
    t += right('Gaji Pokok', `Rp ${formatNum(gajiPokok)}`) + '\n';
    if (uangLemburVal > 0) {
      t += right('Uang Lembur', `+Rp ${formatNum(uangLemburVal)}`) + '\n';
    }
    if (tunjanganTetapVal > 0) {
      t += right('Tunjangan', `+Rp ${formatNum(tunjanganTetapVal)}`) + '\n';
    }
    if (parseNum(bonus) > 0) {
      t += right('Bonus', `+Rp ${formatNum(parseNum(bonus))}`) + '\n';
    }
    if (currentIzin > 0 && potonganIzinVal > 0) {
      t += right('Potongan Izin', `-Rp ${formatNum(potonganIzinVal)}`) + '\n';
    }
    if (parseNum(potonganLain) > 0) {
      const val = `-Rp ${formatNum(parseNum(potonganLain))}`;
      const ket = ketPotongan?.trim();
      if (ket) {
        const fullLabel = `Potongan (${ket})`;
        // Jika muat dalam 1 baris (dengan minimal 1 spasi antar kolom)
        if (fullLabel.length + val.length + 1 <= w) {
          t += right(fullLabel, val) + '\n';
        } else {
          // Atur menjadi 2 baris agar keterangan lengkap tidak terpotong
          const lines = wrapText(fullLabel, w);
          lines.forEach(l => {
            t += l + '\n';
          });
          t += right('  Jumlah Potongan', val) + '\n';
        }
      } else {
        t += right('Potongan Lain', val) + '\n';
      }
    }
    t += '='.repeat(w) + '\n';
    t += right('TOTAL DITERIMA', `Rp ${formatNum(totalGaji)}`) + '\n';
    t += '='.repeat(w) + '\n';
    
    if (catatan) {
      t += `Catatan:\n${catatan}\n`;
      t += '-'.repeat(w) + '\n';
    }
    
    t += '\n';
    t += center('Tanda Tangan / Penerima') + '\n\n\n';
    t += center(`( ${selectedName} )`) + '\n';
    t += '\n\n\n';

    return t;
  };
  const executePrintReceipt = async (text: string) => {
    showToast('Mengirim ke printer...');
    const result = await printThermalReceipt(text);
    if (result.success) {
      showToast('Cetak struk gaji berhasil!');
      setReviewReceiptText(null);
    }
  };

  const handlePrintGajihClick = () => {
    try {
      const text = generateSlipGajiReceiptText();
      const isAutoPrint = localStorage.getItem('auto_print_gaji') === 'true';
      const btMac = localStorage.getItem('bluetooth_printer_mac');

      if (isAutoPrint && (btMac || isAndroidBridgeAvailable())) {
        executePrintReceipt(text);
      } else {
        setReviewReceiptText(text);
      }
    } catch (e: any) {
      console.error("Gagal memproses struk gaji:", e);
      showToast("Gagal memproses struk gaji: " + (e?.message || e));
    }
  };

  const handleCopyWAFromModal = async () => {
    if (!reviewReceiptText) return;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(reviewReceiptText);
        showToast("Teks struk berhasil disalin!");
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = reviewReceiptText;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        showToast("Teks struk berhasil disalin!");
      }
    } catch {
      showToast("Gagal menyalin teks.");
    }
  };

  const handleShareReceiptPhoto = async () => {
    try {
      if (!reviewReceiptText) return;
      showToast("Menyiapkan foto struk...");

      if (reviewViewMode !== 'visual') {
        setReviewViewMode('visual');
        await new Promise((r) => setTimeout(r, 80));
      }

      if (!receiptVisualRef.current) {
        showToast("Gagal memproses tampilan struk");
        return;
      }

      const html2canvasModule = await import('html2canvas');
      const html2canvas = html2canvasModule.default;
      const canvas = await html2canvas(receiptVisualRef.current, {
        scale: 2.5,
        useCORS: false,
        logging: false,
        backgroundColor: '#ffffff'
      });

      const timestamp = Date.now();
      const filename = `struk-gaji-${(selectedName || 'kasir').replace(/\s+/g, '-')}-${month || new Date().toISOString().slice(0, 7)}-${timestamp}.jpg`;
      const { Capacitor } = await import('@capacitor/core');

      if (Capacitor.isNativePlatform()) {
        const { Filesystem, Directory } = await import('@capacitor/filesystem');
        const { Share } = await import('@capacitor/share');

        // Bersihkan cache struk/slip lama agar Android tidak menumpuk file
        try {
          const { files } = await Filesystem.readdir({ path: '', directory: Directory.Cache });
          for (const f of files) {
            const fname = typeof f === 'string' ? f : (f as any).name;
            if (fname && (fname.startsWith('struk-gaji-') || fname.startsWith('slip-gaji-'))) {
              await Filesystem.deleteFile({ path: fname, directory: Directory.Cache }).catch(() => {});
            }
          }
        } catch (_) {}

        const base64Data = canvas.toDataURL("image/jpeg", 0.95).split(',')[1];
        const result = await Filesystem.writeFile({
          path: filename,
          data: base64Data,
          directory: Directory.Cache
        });

        await Share.share({
          title: `Struk Gaji ${selectedName || 'Kasir'}`,
          url: result.uri
        });
      } else {
        const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

        const triggerDownload = (blob: Blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        };

        canvas.toBlob(async (blob) => {
          if (!blob) return;

          // Jika di browser HP, coba gunakan navigator.share
          if (isMobile && navigator.share && navigator.canShare) {
            try {
              const file = new File([blob], filename, { type: "image/jpeg" });
              if (navigator.canShare({ files: [file] })) {
                await navigator.share({
                  title: `Struk Gaji ${selectedName || 'Kasir'}`,
                  files: [file]
                });
                return;
              }
            } catch (err: any) {
              if (err?.name === 'AbortError') return; // User batalkan dialog share
            }
          }

          // Di PC (atau jika share HP tidak didukung/gagal), langsung download file
          triggerDownload(blob);
          showToast('Foto struk berhasil diunduh');

          // Coba salin gambar ke clipboard di PC agar bisa langsung di-Paste (Ctrl+V) ke WhatsApp Web / Telegram
          if (!isMobile && navigator.clipboard && (window as any).ClipboardItem) {
            canvas.toBlob(async (pngBlob) => {
              if (pngBlob) {
                try {
                  await navigator.clipboard.write([
                    new (window as any).ClipboardItem({ 'image/png': pngBlob })
                  ]);
                  showToast('Foto struk diunduh & disalin ke clipboard! (Bisa langsung Ctrl+V di WA)');
                } catch (_) {}
              }
            }, 'image/png');
          }
        }, 'image/jpeg', 0.95);
      }
    } catch (e: any) {
      console.error("Gagal share struk photo:", e);
      showToast("Gagal membagikan foto struk: " + (e?.message || e));
    }
  };

  const printHistorySlip = (tx: any) => {
    try {
      const w = 32;
      const center = (s: string) => {
        const txt = (s || '').trim().substring(0, w);
        return ' '.repeat(Math.max(0, Math.floor((w - txt.length) / 2))) + txt;
      };
      const right = (left: string, rightVal: string) => {
        const l = (left || '').trim();
        const r = (rightVal || '').trim();
        const space = w - l.length - r.length;
        return l + (space > 0 ? ' '.repeat(space) : ' ') + r;
      };

      const kasirName = kasirList[tx.kasir_id || '']?.name || 'Kasir';
      const txDate = new Date(tx.timestamp);
      const dateStr = txDate.toLocaleDateString('id-ID');
      const timeStr = txDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace(':', '.');

      let t = '';
      t += center(storeName || 'ALFAZA CELL') + '\n';
      t += center('SLIP GAJI KARYAWAN') + '\n';
      t += '='.repeat(w) + '\n';
      t += right('Kasir', kasirName) + '\n';
      t += right('Waktu Cetak', `${dateStr} ${timeStr}`) + '\n';
      t += '-'.repeat(w) + '\n';

      const details = tx.keterangan.replace('[GAJI] ', '').split(', ');
      details.forEach((item: string) => {
        const parts = item.split(': ');
        if (parts.length >= 2) {
          const lbl = parts[0].trim();
          const val = parts.slice(1).join(': ').trim();
          if (lbl.length + val.length + 1 <= w) {
            t += right(lbl, val) + '\n';
          } else {
            t += lbl + '\n';
            t += right('  Jumlah', val) + '\n';
          }
        }
      });

      t += '='.repeat(w) + '\n';
      t += right('TOTAL DITERIMA', `Rp ${formatNum(tx.nominal)}`) + '\n';
      t += '='.repeat(w) + '\n';
      t += '\n';
      t += center('Tanda Tangan / Penerima') + '\n\n\n';
      t += center(`( ${kasirName} )`) + '\n';
      t += '\n\n\n';

      const isAutoPrint = localStorage.getItem('auto_print_gaji') === 'true';
      const btMac = localStorage.getItem('bluetooth_printer_mac');
      if (isAutoPrint && (btMac || isAndroidBridgeAvailable())) {
        executePrintReceipt(t);
      } else {
        setReviewReceiptText(t);
      }
    } catch (e: any) {
      console.error("Gagal print struk riwayat:", e);
      showToast("Gagal memproses struk: " + (e?.message || e));
    }
  };

  const handleSharePDF = async () => {
    if (!slipRef.current) return
    try {
      const html2canvasModule = await import('html2canvas')
      const html2canvas = html2canvasModule.default
      const canvas = await html2canvas(slipRef.current, { scale: 2, useCORS: true, backgroundColor: null })
      const imgData = canvas.toDataURL("image/png")
      const { default: jsPDF } = await import("jspdf")
      
      const pdf = new jsPDF("p", "mm", "a5")
      const pdfWidth = pdf.internal.pageSize.getWidth()
      const imgWidth = pdfWidth - 20
      const imgHeight = (canvas.height * imgWidth) / canvas.width
      
      pdf.addImage(imgData, "PNG", 10, 15, imgWidth, imgHeight)
      
      pdf.setFontSize(8)
      pdf.setFont("helvetica", "italic")
      pdf.setTextColor(150, 150, 150)
      pdf.text(`Dicetak pada: ${new Date().toLocaleString("id-ID")}`, pdfWidth / 2, imgHeight + 25, { align: "center" })

      const filename = `slip-gaji-${selectedName.replace(/\s+/g, '-')}-${month}.pdf`

      const { Capacitor } = await import('@capacitor/core')
      
      if (Capacitor.isNativePlatform()) {
        const { Filesystem, Directory } = await import('@capacitor/filesystem')
        const { Share } = await import('@capacitor/share')
        
        const pdfBase64 = pdf.output("datauristring").split(',')[1]
        
        const result = await Filesystem.writeFile({
          path: filename,
          data: pdfBase64,
          directory: Directory.Cache
        })
        
        await Share.share({
          title: `Slip Gaji ${selectedName}`,
          url: result.uri
        })
      } else {
        const blob = pdf.output("blob")
        const file = new File([blob], filename, { type: "application/pdf" })
        
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title: `Slip Gaji ${selectedName}`, files: [file] }).catch(() => {})
        } else {
          const url = URL.createObjectURL(blob)
          const a = document.createElement("a")
          a.href = url
          a.download = filename
          a.click()
          URL.revokeObjectURL(url)
        }
      }
    } catch (e: any) {
      showToast("Gagal share PDF: " + (e?.message || "Error unknown"))
      console.error(e)
    }
  }

  // Parser detail riwayat gaji (tahan format lama koma, format baru pipe, dan otomatis bersihkan bug 'Rp Rp')
  const parseGajiDetails = (rawText: string) => {
    if (!rawText) return { items: [] as { label: string; value: string }[], catatan: '' };
    let clean = rawText.replace(/^\[GAJI\]\s*/i, '').trim();

    let catatan = '';
    // Ekstrak catatan jika ada (mendukung "Catatan: ...", "Catatan : ...")
    const catatanMatch = clean.match(/(?:^|[\n\|,]|\s+)Catatan\s*:\s*([\s\S]+)$/i);
    if (catatanMatch) {
      catatan = catatanMatch[1].trim();
      clean = clean.substring(0, clean.lastIndexOf(catatanMatch[0])).trim();
    }

    // Tentukan pemisah: pipe ' | ', newline '\n', atau koma ', '
    let segments: string[] = [];
    if (clean.includes(' | ')) {
      segments = clean.split(' | ');
    } else if (clean.includes('\n')) {
      segments = clean.split('\n');
    } else {
      segments = clean.split(', ');
    }

    const items: { label: string; value: string }[] = [];
    segments.forEach(seg => {
      const colonIdx = seg.indexOf(':');
      if (colonIdx > 0) {
        const lbl = seg.substring(0, colonIdx).trim();
        let val = seg.substring(colonIdx + 1).trim();
        // Bersihkan bug duplikasi awalan "Rp Rp" atau "Rp Rp " -> "Rp "
        val = val.replace(/^Rp\s*Rp\s*/i, 'Rp ').trim();
        if (lbl.toLowerCase() !== 'catatan') {
          items.push({ label: lbl, value: val });
        }
      }
    });

    return { items, catatan };
  };

  const handleSimpanGaji = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        showToast("Gagal: Anda belum login!");
        return;
      }

      // Bangun rincian gaji yang lengkap dan persis sama dengan form pencatatan
      const parts: string[] = [];
      parts.push(`Periode: ${periodeDisplayLabel}`);
      if (gajiFrekuensi > 1) {
        parts.push(`Termin: ${activeTermin.index}/${gajiFrekuensi} (${month})`);
      }
      parts.push(`Mode: ${mode === 'harian' ? `Harian (${formatRupiah(ratePerHari)}/hari)` : (gajiFrekuensi > 1 ? `Bulanan ${gajiFrekuensi}x` : 'Bulanan')}`);
      parts.push(`Hadir: ${hariKerja} hari${autoLemburDays > 0 ? ` (${autoRegulerDays} Reg + ${autoLemburDays} Lembur)` : ''}`);
      parts.push(`Libur: ${hariLibur} hari`);
      if (hariLembur > 0 || autoLemburDays > 0) {
        parts.push(`Lembur: ${hariLembur} hari`);
      }
      parts.push(`Pokok: ${formatRupiah(gajiPokok)}`);
      if (uangLemburVal > 0) {
        parts.push(`Uang Lembur: ${formatRupiah(uangLemburVal)}`);
      }
      if (tunjanganTetapVal > 0) {
        parts.push(`Tunjangan: ${formatRupiah(tunjanganTetapVal)}`);
      }
      if (parseNum(bonus) > 0) {
        parts.push(`Bonus: ${formatRupiah(parseNum(bonus))}`);
      }
      if (currentIzin > 0) {
        parts.push(`Izin: ${currentIzin} hari (-${formatRupiah(potonganIzinVal)})`);
      }
      const totalPotongan = potonganIzinVal + parseNum(potonganLain);
      const ketPot = ketPotongan?.trim();
      parts.push(`Potongan: ${formatRupiah(totalPotongan)}${ketPot ? ` (${ketPot})` : ''}`);
      if (catatan?.trim()) {
        parts.push(`Catatan: ${catatan.trim()}`);
      }

      const newRecord = {
        user_id: user.id,
        store_id: activeStoreId,
        kasir_id: selectedKasir,
        jenis: 'Gaji',
        nominal: totalGaji,
        keterangan: parts.join(' | '),
        timestamp: new Date().toISOString()
      };
      const { error } = await supabase.from('gaji_bonus').insert([newRecord]);
      if (error) throw error;
      showToast(
        gajiFrekuensi > 1 && activeTermin.index < gajiFrekuensi
          ? `Gaji Termin ${activeTermin.index}/${gajiFrekuensi} tersimpan! Lanjut hitung Termin ${activeTermin.index + 1}.`
          : "Berhasil menyimpan riwayat gaji lengkap ke server!"
      );
      if (fetchGajiBonus) fetchGajiBonus();
    } catch (e: any) {
      showToast("Gagal simpan: " + e.message);
    }
  };

  const handleOpenEditGaji = (tx: any) => {
    setEditingGaji({
      id: tx.id,
      kasir_id: tx.kasir_id || '',
      nominal: formatNum(tx.nominal || 0),
      tanggal: tx.timestamp ? String(tx.timestamp).split('T')[0] : new Date().toISOString().split('T')[0],
      keterangan: String(tx.keterangan || '')
    });
  };

  const handleSaveEditGaji = async () => {
    if (!editingGaji) return;
    if (!editingGaji.kasir_id) {
      showToast("Pilih kasir terlebih dahulu!");
      return;
    }
    setIsSavingGajiEdit(true);
    try {
      const numNominal = parseNum(editingGaji.nominal);
      const originalDatePart = editingGaji.tanggal || new Date().toISOString().split('T')[0];
      const updatedTimestamp = `${originalDatePart}T12:00:00.000Z`;
      const { error } = await supabase
        .from('gaji_bonus')
        .update({
          kasir_id: editingGaji.kasir_id,
          nominal: numNominal,
          timestamp: updatedTimestamp,
          keterangan: editingGaji.keterangan.trim()
        })
        .eq('id', editingGaji.id);
      if (error) throw error;
      showToast("Riwayat gaji berhasil diperbarui!");
      setEditingGaji(null);
      if (fetchGajiBonus) fetchGajiBonus();
    } catch (e: any) {
      showToast("Gagal memperbarui riwayat gaji: " + e.message);
    } finally {
      setIsSavingGajiEdit(false);
    }
  };

  const handleDeleteGaji = (tx: any) => {
    const kName = kasirList[tx.kasir_id || '']?.name || 'Kasir';
    const nomStr = formatRupiah(tx.nominal);
    const executeDelete = async () => {
      try {
        const { error } = await supabase.from('gaji_bonus').delete().eq('id', tx.id);
        if (error) throw error;
        showToast("Riwayat gaji berhasil dihapus!");
        if (fetchGajiBonus) fetchGajiBonus();
      } catch (e: any) {
        showToast("Gagal menghapus riwayat gaji: " + e.message);
      }
    };
    if (onConfirm) {
      onConfirm(
        "Hapus Riwayat Gajih",
        `Yakin ingin menghapus riwayat gaji ${kName} sebesar ${nomStr}? Tindakan ini tidak dapat dibatalkan.`,
        executeDelete
      );
    } else if (window.confirm(`Yakin ingin menghapus riwayat gaji ${kName} sebesar ${nomStr}?`)) {
      executeDelete();
    }
  };

  const handleShareJPG = async () => {
    try {
      if (!slipRef.current) return;
      showToast("Memproses gambar...");
      const html2canvasModule = await import('html2canvas');
      const html2canvas = html2canvasModule.default;
      const canvas = await html2canvas(slipRef.current, { scale: 3, useCORS: true, backgroundColor: '#ffffff' });
      
      const timestamp = Date.now();
      const filename = `slip-gaji-${selectedName.replace(/\s+/g, '-')}-${month}-${timestamp}.jpg`;
      const { Capacitor } = await import('@capacitor/core');
      
      if (Capacitor.isNativePlatform()) {
        const { Filesystem, Directory } = await import('@capacitor/filesystem');
        const { Share } = await import('@capacitor/share');
        
        // Hapus file cache slip/struk lama agar Android OS Sharesheet tidak menampilkan thumbnail cache usang
        try {
          const { files } = await Filesystem.readdir({ path: '', directory: Directory.Cache });
          for (const f of files) {
            const fname = typeof f === 'string' ? f : (f as any).name;
            if (fname && (fname.startsWith('slip-gaji-') || fname.startsWith('struk-gaji-'))) {
              await Filesystem.deleteFile({ path: fname, directory: Directory.Cache }).catch(() => {});
            }
          }
        } catch (_) {}

        const base64Data = canvas.toDataURL("image/jpeg", 0.95).split(',')[1];
        
        const result = await Filesystem.writeFile({
          path: filename,
          data: base64Data,
          directory: Directory.Cache
        });
        
        await Share.share({
          title: `Slip Gaji ${selectedName}`,
          url: result.uri
        });
      } else {
        canvas.toBlob((blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          showToast('Gambar berhasil diunduh.');
        }, 'image/jpeg', 0.95);
      }
    } catch (e: any) {
      showToast("Gagal share JPG: " + (e?.message || "Error unknown"));
      console.error(e);
    }
  }

  const shareHistoryData = async (tx: any, format: 'jpg' | 'pdf') => {
    try {
      showToast(`Memproses ${format.toUpperCase()}...`);
      const kasirName = kasirList[tx.kasir_id || '']?.name || 'Kasir';
      const dateStr = new Date(tx.timestamp).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
      
      const { items, catatan } = parseGajiDetails(tx.keterangan);
      
      const el = document.createElement('div');
      el.style.width = "400px";
      el.style.background = "linear-gradient(to bottom right, #15803d, #10b981)";
      el.style.padding = "24px";
      el.style.color = "white";
      el.style.fontFamily = "system-ui, -apple-system, sans-serif";
      el.style.position = "absolute";
      el.style.left = "-9999px"; // hide offscreen
      
      el.innerHTML = `
        <div style="position:relative; z-index:10;">
          <h2 style="text-align:center; font-weight:900; font-size:18px; margin:0 0 2px 0; letter-spacing:2px;">SLIP GAJI</h2>
          <p style="text-align:center; color:#d1fae5; font-size:10px; font-weight:700; letter-spacing:2px; margin:0 0 16px 0;">TANGGAL ${dateStr}</p>
          <div style="background:rgba(0,0,0,0.1); padding:16px; border-radius:16px; border:1px solid rgba(255,255,255,0.1);">
            <div style="display:flex; justify-content:space-between; margin-bottom:8px; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:8px;">
              <span style="font-size:10px; font-weight:bold; color:#d1fae5;">NAMA</span>
              <span style="font-size:14px; font-weight:900; text-transform:uppercase;">${kasirName}</span>
            </div>
            ${items.map((item) => {
              return '<div style="display:flex; justify-content:space-between; font-size:11px; margin-bottom:4px;">' +
                '<span style="color:#d1fae5; font-weight:bold; text-transform:uppercase;">' + item.label + '</span>' +
                '<span style="font-weight:900; text-align:right; white-space:pre-wrap; max-width:65%;">' + item.value + '</span>' +
              '</div>';
            }).join('')}
            ${catatan ? `
              <div style="margin-top:10px; padding:8px 10px; background:rgba(0,0,0,0.15); border-radius:10px; border:1px solid rgba(255,255,255,0.15); text-align:left;">
                <span style="font-size:8px; font-weight:bold; color:#a7f3d0; text-transform:uppercase; display:block; margin-bottom:2px;">Catatan:</span>
                <span style="font-size:10px; font-weight:700; white-space:pre-wrap; color:#ffffff;">${catatan}</span>
              </div>
            ` : ''}
          </div>
          <div style="margin-top:16px; display:flex; justify-content:space-between; align-items:flex-end;">
            <div>
               <p style="font-size:9px; font-weight:bold; color:#a7f3d0; margin:0 0 2px 0;">TOTAL DITERIMA</p>
               <span style="font-weight:900; font-size:24px; margin:0;">Rp ${tx.nominal.toLocaleString('id-ID')}</span>
            </div>
            <div style="text-align:right;">
               <p style="font-size:7px; font-weight:bold; color:#a7f3d0; margin:0;">${storeName || 'ALFAZA CELL'}</p>
            </div>
          </div>
        </div>
      `;
      
      document.body.appendChild(el);
      
      const html2canvasModule = await import('html2canvas');
      const html2canvas = html2canvasModule.default;
      const canvas = await html2canvas(el, { scale: 3, useCORS: true, backgroundColor: '#ffffff' });
      document.body.removeChild(el);

      const filename = `riwayat-gaji-${kasirName.replace(/\s+/g, '-')}-${tx.id}.${format}`;
      const { Capacitor } = await import('@capacitor/core');
      
      if (format === 'jpg') {
        if (Capacitor.isNativePlatform()) {
          const { Filesystem, Directory } = await import('@capacitor/filesystem');
          const { Share } = await import('@capacitor/share');
          const base64Data = canvas.toDataURL("image/jpeg", 0.9).split(',')[1];
          const result = await Filesystem.writeFile({ path: filename, data: base64Data, directory: Directory.Cache });
          await Share.share({ title: `Slip Gaji ${kasirName}`, url: result.uri });
        } else {
          canvas.toBlob((blob) => {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('Gambar berhasil diunduh.');
          }, 'image/jpeg', 0.9);
        }
      } else {
        const imgData = canvas.toDataURL("image/png");
        const { default: jsPDF } = await import("jspdf");
        const pdf = new jsPDF("p", "mm", "a5");
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const imgWidth = pdfWidth - 20;
        const imgHeight = (canvas.height * imgWidth) / canvas.width;
        pdf.addImage(imgData, "PNG", 10, 15, imgWidth, imgHeight);
        
        if (Capacitor.isNativePlatform()) {
          const { Filesystem, Directory } = await import('@capacitor/filesystem');
          const { Share } = await import('@capacitor/share');
          const pdfBase64 = pdf.output("datauristring").split(',')[1];
          const result = await Filesystem.writeFile({ path: filename, data: pdfBase64, directory: Directory.Cache });
          await Share.share({ title: `Slip Gaji ${kasirName}`, url: result.uri });
        } else {
          const blob = pdf.output("blob");
          const file = new File([blob], filename, { type: "application/pdf" });
          if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ title: `Slip Gaji ${kasirName}`, files: [file] }).catch(() => {});
          } else {
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
          }
        }
      }
    } catch (e: any) {
      showToast(`Gagal share ${format.toUpperCase()}: ` + (e?.message || "Error unknown"));
      console.error(e);
    }
  };

  const printHistoryReceipt = (tx: any) => {
    try {
      const kasirName = kasirList[tx.kasir_id || '']?.name || 'Kasir';
      const dateStr = new Date(tx.timestamp).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
      const timeStr = new Date(tx.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace(':', '.');
      const { items, catatan } = parseGajiDetails(tx.keterangan);

      const w = 32;
      const center = (s: string) => {
        const txt = (s || '').trim().substring(0, w);
        return ' '.repeat(Math.max(0, Math.floor((w - txt.length) / 2))) + txt;
      };
      const right = (left: string, rightVal: string) => {
        const l = (left || '').trim();
        const r = (rightVal || '').trim();
        const space = w - l.length - r.length;
        return l + (space > 0 ? ' '.repeat(space) : ' ') + r;
      };

      let t = '';
      t += center(storeName || 'ALFAZA CELL') + '\n';
      t += center('SLIP GAJI KARYAWAN') + '\n';
      t += '='.repeat(w) + '\n';
      t += right('Kasir', kasirName) + '\n';
      t += right('Waktu Simpan', `${dateStr} ${timeStr}`) + '\n';
      t += '-'.repeat(w) + '\n';
      t += center('RINCIAN GAJI') + '\n';

      items.forEach(item => {
        if (item.label.length + item.value.length + 1 <= w) {
          t += right(item.label, item.value) + '\n';
        } else {
          t += item.label + '\n';
          t += right('  Jumlah', item.value) + '\n';
        }
      });

      t += '='.repeat(w) + '\n';
      t += right('TOTAL DITERIMA', `Rp ${formatNum(tx.nominal)}`) + '\n';
      t += '='.repeat(w) + '\n';

      if (catatan) {
        t += `Catatan:\n${catatan}\n`;
        t += '-'.repeat(w) + '\n';
      }

      t += '\n';
      t += center('Tanda Tangan / Penerima') + '\n\n\n';
      t += center(`( ${kasirName} )`) + '\n\n\n';

      const isAutoPrint = localStorage.getItem('auto_print_gaji') === 'true';
      const btMac = localStorage.getItem('bluetooth_printer_mac');
      if (isAutoPrint && (btMac || isAndroidBridgeAvailable())) {
        executePrintReceipt(t);
      } else {
        setReviewReceiptText(t);
      }
    } catch (e: any) {
      console.error("Gagal print struk riwayat:", e);
      showToast("Gagal print struk riwayat: " + (e?.message || e));
    }
  };

  const handleSimpanBonus = async () => {
    try {
      if (!bonusKasir || !bonusPeriodeBulan || !bonusNominal) {
         showToast("Harap lengkapi semua kolom form bonus!"); return;
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        showToast("Gagal: Anda belum login!");
        return;
      }
      const numBonus = parseNum(bonusNominal);
      // Format bulan hak bonus: "Maret 2026"
      const [byear, bmon] = bonusPeriodeBulan.split('-');
      const periodeLabel = new Date(Number(byear), Number(bmon) - 1, 1)
        .toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
      const newRecord = {
        user_id: user.id,
        store_id: activeStoreId,
        kasir_id: bonusKasir,
        jenis: 'Bonus',
        nominal: bonusIsPaid ? numBonus : 0,
        keterangan: `BonusBulan: ${bonusPeriodeBulan}, PeriodeLabel: ${periodeLabel}, TglBayar: ${bonusIsPaid ? bonusTanggalBayar : '-'}, Nominal Target: Rp ${formatRupiah(numBonus)}, Status: ${bonusIsPaid ? 'Sudah Dibayar' : 'Belum Dibayar'}`,
        timestamp: new Date().toISOString()
      };
      const { error } = await supabase.from('gaji_bonus').insert([newRecord]);
      if (error) throw error;
      showToast("Berhasil menyimpan data bonus ke server!");
      setBonusPeriodeBulan(new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2, '0'));
      setBonusTanggalBayar(new Date().toISOString().split('T')[0]);
      setBonusNominal('');
      if (fetchGajiBonus) fetchGajiBonus();
    } catch (e: any) {
      showToast("Gagal simpan bonus: " + e.message);
    }
  }

  const handleTandaiDibayar = async (tx: any) => {
    try {
       const match = tx.keterangan.match(/Nominal Target:\s*Rp\s*([\d\.,]+)/);
       let targetNominal = 0;
       if (match) {
         targetNominal = parseNum(match[1]);
       }
       const todayStr = new Date().toISOString().split('T')[0];
       let newKeterangan = tx.keterangan.replace('Belum Dibayar', 'Sudah Dibayar');
       // Update TglBayar jika sebelumnya '-'
       newKeterangan = newKeterangan.replace('TglBayar: -', 'TglBayar: ' + todayStr);
       // Jika format lama (tidak ada TglBayar), tambahkan
       if (!newKeterangan.includes('TglBayar:')) {
         newKeterangan += ', TglBayar: ' + todayStr;
       }
       const { error } = await supabase.from('gaji_bonus').update({
          nominal: targetNominal,
          keterangan: newKeterangan
       }).eq('id', tx.id);
       if (error) throw error;
       showToast("Bonus berhasil ditandai lunas!");
       if (fetchGajiBonus) fetchGajiBonus();
    } catch(e: any) {
       showToast("Gagal update bonus: " + e.message);
    }
  }

  const handleOpenEditBonus = (tx: any) => {
    const targetMatch = tx.keterangan.match(/Nominal Target:\s*Rp\s*([\d\.,]+)/);
    const nominalVal = targetMatch ? targetMatch[1].replace(/\D/g, '') : String(tx.nominal || 0);
    // Coba parse BonusBulan baru dulu, fallback ke format lama
    const bonusBulanMatch = tx.keterangan.match(/BonusBulan:\s*([\d]{4}-[\d]{2})/);
    const periodeMatchLama = tx.keterangan.match(/Periode:\s*([^,]+)/);
    let periodeVal = '';
    if (bonusBulanMatch) {
      periodeVal = bonusBulanMatch[1].trim(); // 'YYYY-MM'
    } else if (periodeMatchLama) {
      // Format lama: tanggal penuh "YYYY-MM-DD" -> ambil YYYY-MM
      const rawPeriode = periodeMatchLama[1].trim();
      periodeVal = rawPeriode.length >= 7 ? rawPeriode.substring(0, 7) : rawPeriode;
    } else {
      periodeVal = tx.timestamp ? tx.timestamp.substring(0, 7) : '';
    }
    const tglBayarMatch = tx.keterangan.match(/TglBayar:\s*([\d]{4}-[\d]{2}-[\d]{2})/);
    const tglBayarVal = tglBayarMatch ? tglBayarMatch[1] : (tx.timestamp ? tx.timestamp.split('T')[0] : new Date().toISOString().split('T')[0]);
    const isPaid = tx.keterangan.includes('Sudah Dibayar') || (tx.nominal && tx.nominal > 0);

    setEditingBonus({
      id: tx.id,
      kasir_id: tx.kasir_id || '',
      periode: periodeVal,
      tglBayar: tglBayarVal,
      nominal: parseInt(nominalVal || '0').toLocaleString('id-ID'),
      isPaid: !!isPaid
    });
  };

  const handleSaveEditBonus = async () => {
    if (!editingBonus) return;
    if (!editingBonus.kasir_id || !editingBonus.periode || !editingBonus.nominal) {
      showToast("Harap lengkapi semua data bonus!");
      return;
    }
    setIsSavingBonus(true);
    try {
      const numBonus = parseNum(editingBonus.nominal);
      const [byear, bmon] = (editingBonus.periode || '').split('-');
      const periodeLabel = (byear && bmon)
        ? new Date(Number(byear), Number(bmon) - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
        : editingBonus.periode;
      const tglBayarStr = editingBonus.tglBayar || new Date().toISOString().split('T')[0];
      const updatedKeterangan = `BonusBulan: ${editingBonus.periode}, PeriodeLabel: ${periodeLabel}, TglBayar: ${editingBonus.isPaid ? tglBayarStr : '-'}, Nominal Target: Rp ${formatRupiah(numBonus)}, Status: ${editingBonus.isPaid ? 'Sudah Dibayar' : 'Belum Dibayar'}`;
      
      const { error } = await supabase.from('gaji_bonus').update({
        kasir_id: editingBonus.kasir_id,
        nominal: editingBonus.isPaid ? numBonus : 0,
        keterangan: updatedKeterangan
      }).eq('id', editingBonus.id);

      if (error) throw error;
      showToast("Riwayat bonus berhasil diperbarui!");
      setEditingBonus(null);
      if (fetchGajiBonus) fetchGajiBonus();
    } catch (e: any) {
      showToast("Gagal update bonus: " + e.message);
    } finally {
      setIsSavingBonus(false);
    }
  };

  const handleDeleteBonus = (tx: any) => {
    const kasirName = kasirList[tx.kasir_id || '']?.name || 'Kasir';
    const targetMatch = tx.keterangan.match(/Nominal Target:\s*Rp\s*([\d\.,]+)/);
    const nomStr = targetMatch ? targetMatch[1].replace(/^Rp\s*/i, '') : formatRupiah(tx.nominal).replace(/^Rp\s*/i, '');
    
    const executeDelete = async () => {
      try {
        const { error } = await supabase.from('gaji_bonus').delete().eq('id', tx.id);
        if (error) throw error;
        showToast("Riwayat bonus berhasil dihapus!");
        if (fetchGajiBonus) fetchGajiBonus();
      } catch (e: any) {
        showToast("Gagal menghapus bonus: " + e.message);
      }
    };

    if (onConfirm) {
      onConfirm(
        "Hapus Riwayat Bonus",
        `Yakin ingin menghapus data bonus kasir ${kasirName} sebesar Rp ${nomStr}? Tindakan ini tidak dapat dibatalkan.`,
        executeDelete
      );
    } else {
      if (window.confirm(`Yakin ingin menghapus data bonus kasir ${kasirName} sebesar Rp ${nomStr}?`)) {
        executeDelete();
      }
    }
  };

  return (
    <div className="space-y-3 pb-10">
      {/* TABS (KOLOM BERWARNA BIRU) */}
      <div className="bg-gradient-to-br from-blue-600 to-sky-500 p-2.5 sm:p-3 rounded-2xl mb-3 shadow-lg border border-blue-400/30">
        <h3 className="text-[10px] font-black text-white/90 uppercase tracking-widest text-center mb-2.5 drop-shadow-sm">
          Menu Pengelolaan Gaji & Bonus
        </h3>
        <div className="flex gap-1.5 sm:gap-2">
          <button 
            onClick={() => setGajiTab('form-gaji')}
            className={cn("flex-1 py-3 rounded-xl text-[9px] font-black uppercase whitespace-nowrap transition-all shadow-sm flex flex-col items-center justify-center gap-1", gajiTab === 'form-gaji' ? "bg-white text-blue-600 ring-2 ring-white/50 scale-105" : "bg-white/20 text-white hover:bg-white/30")}
          >
            <i className="fa-solid fa-file-invoice text-sm mb-1"></i>
            Form Gajih
          </button>
          <button 
            onClick={() => setGajiTab('riwayat-gaji')}
            className={cn("flex-1 py-3 rounded-xl text-[9px] font-black uppercase whitespace-nowrap transition-all shadow-sm flex flex-col items-center justify-center gap-1", gajiTab === 'riwayat-gaji' ? "bg-white text-blue-600 ring-2 ring-white/50 scale-105" : "bg-white/20 text-white hover:bg-white/30")}
          >
            <i className="fa-solid fa-clock-rotate-left text-sm mb-1"></i>
            Riwayat Gajih
          </button>
          <button 
            onClick={() => setGajiTab('bonus')}
            className={cn("flex-1 py-3 rounded-xl text-[9px] font-black uppercase whitespace-nowrap transition-all shadow-sm flex flex-col items-center justify-center gap-1", gajiTab === 'bonus' ? "bg-white text-blue-600 ring-2 ring-white/50 scale-105" : "bg-white/20 text-white hover:bg-white/30")}
          >
            <i className="fa-solid fa-gift text-sm mb-1"></i>
            Form Bonus
          </button>
        </div>
      </div>

      {gajiTab === 'form-gaji' && (
        <div className="space-y-2.5 animate-in fade-in slide-in-from-left-4 duration-300">
      <div className="p-0">
        {onOpenSettingGajiKasir && (
          <button
            type="button"
            onClick={() => onOpenSettingGajiKasir(selectedKasir)}
            className="w-full mb-2.5 py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[10px] font-black uppercase tracking-wider flex items-center justify-between gap-2 active:scale-[0.99] transition-all cursor-pointer shadow-2xs"
          >
            <span className="flex items-center gap-2 min-w-0">
              <i className="fa-solid fa-sliders text-emerald-600 shrink-0"></i>
              <span className="truncate">Setting Gajih Kasir {selectedName ? `(${selectedName})` : ''}</span>
            </span>
            <span className="flex items-center gap-1 text-[9px] text-emerald-700 shrink-0">
              <span>Atur di Akun Kasir</span>
              <i className="fa-solid fa-chevron-right text-[8px]"></i>
            </span>
          </button>
        )}
        <div className="grid grid-cols-2 gap-1.5 mb-2">
          <div>
            <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1">PILIH KASIR</label>
            <div className="relative">
              <select
                value={selectedKasir}
                onChange={e => setSelectedKasir(e.target.value)}
                className="w-full text-xs py-2 pl-2 pr-7 rounded-lg border border-gray-200 outline-none font-bold bg-white focus:border-green-400 appearance-none cursor-pointer"
              >
                {kasirArr.map(([id, k]) => <option key={id} value={id}>{k.name.toUpperCase()}</option>)}
              </select>
              <i className="fa-solid fa-chevron-down absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 pointer-events-none"></i>
            </div>
          </div>
          <div>
            <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1">PERIODE BULAN</label>
            <input
              type="month"
              value={month}
              onChange={e => setMonth(e.target.value)}
              className="w-full text-xs py-2 px-2 rounded-lg border border-gray-200 outline-none font-bold bg-white focus:border-green-400"
            />
          </div>
        </div>

        {/* PEMILIH TERMIN OTOMATIS (KHUSUS KASIR YANG DIATUR 2x / 3x SEBULAN) */}
        {gajiFrekuensi > 1 && (
          <div className="mb-2 bg-emerald-50/80 border border-emerald-200 rounded-xl p-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[9px] font-black text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
                <i className="fa-solid fa-calendar-check text-emerald-600"></i>
                Jadwal Gaji {gajiFrekuensi}x Sebulan
              </span>
              <span className="text-[8.5px] font-black text-emerald-700 bg-white px-2 py-0.5 rounded-full border border-emerald-200">
                {paidTerminIndexes.size >= gajiFrekuensi
                  ? '✓ Semua Termin Lunas'
                  : `Aktif: Termin ${activeTermin.index} (Tgl ${activeTermin.rangeLabel})`}
              </span>
            </div>
            <div className={cn("grid gap-1.5", gajiFrekuensi === 2 ? "grid-cols-2" : "grid-cols-3")}>
              {terminOptions.map(opt => {
                const isPaidTermin = paidTerminIndexes.has(opt.index)
                const isActiveTermin = activeTermin.index === opt.index
                return (
                  <button
                    key={opt.index}
                    type="button"
                    onClick={() => setSelectedTermin(opt.index)}
                    className={cn(
                      "py-1.5 px-2 rounded-lg text-[9.5px] font-black border transition-all cursor-pointer flex items-center justify-center gap-1",
                      isActiveTermin
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                        : isPaidTermin
                          ? "bg-white text-emerald-700 border-emerald-300"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50"
                    )}
                  >
                    {isPaidTermin && <i className="fa-solid fa-circle-check text-[9px]"></i>}
                    <span className="truncate">{opt.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* LIVE SYNC STATUS & REFRESH BAR */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-2 py-2 bg-white rounded-xl border border-gray-200/80 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-[10px] font-bold text-gray-700">
              Absen: <strong className="text-emerald-700 font-black">{autoHadirDays} Hari Kerja</strong>
              {autoLemburDays > 0 ? (
                <span className="ml-1 text-[9px] text-amber-700 font-bold bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                  ({autoRegulerDays} Reguler + {autoLemburDays} Lembur)
                </span>
              ) : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleSyncAbsensiLive(true)}
            disabled={isSyncingAbsensi}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-700 text-[10px] font-black active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            title="Klik untuk menyinkronkan data absensi terbaru secara live dari server"
          >
            <i className={cn("fa-solid fa-arrows-rotate text-[9px]", isSyncingAbsensi && "animate-spin text-blue-600")}></i>
            <span>{isSyncingAbsensi ? 'Menyinkronkan...' : `Sinkronkan Live (${lastSyncTime})`}</span>
          </button>
        </div>

        <div className="mb-2">
          <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1.5">MODE PENGHITUNGAN</label>
          <div className="flex gap-1.5">
            <button
              onClick={() => setMode("harian")}
              className={cn("flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all", mode === "harian" ? "bg-green-600 text-white shadow-sm" : "bg-white text-gray-500 border border-gray-200")}
            >
              {mode === "harian" && <i className="fa-solid fa-check mr-1"></i>} Gajih / Hari
            </button>
            <button
              onClick={() => setMode("bulanan")}
              className={cn("flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all", mode === "bulanan" ? "bg-green-600 text-white shadow-sm" : "bg-white text-gray-500 border border-gray-200")}
            >
              {mode === "bulanan" && <i className="fa-solid fa-check mr-1"></i>} {gajiFrekuensi > 1 ? `Gajih Termin (${gajiFrekuensi}x/Bln)` : 'Gajih Full 1 Bulan'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 mb-2">
          <div>
            <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1">
              {mode === "harian" ? "GAJI / HARI" : gajiFrekuensi > 1 ? `GAJI POKOK TERMIN ${activeTermin.index}` : "GAJI FULL BULAN"}
            </label>
            <div className="relative">
              <span className="absolute left-2 top-2 text-xs font-bold text-gray-400">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                value={mode === "harian" ? gajiPerHari : gajiBulanan}
                onChange={e => mode === "harian" ? setGajiPerHari(formatNum(e.target.value)) : setGajiBulanan(formatNum(e.target.value))}
                className="w-full text-xs py-2 pl-7 pr-2 rounded-lg border border-gray-200 outline-none font-bold bg-white focus:border-green-400"
              />
            </div>
          </div>
          <div>
            <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1">BONUS</label>
            <div className="relative">
              <span className="absolute left-2 top-2 text-xs font-bold text-gray-400">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                value={bonus}
                onChange={e => setBonus(formatNum(e.target.value))}
                className="w-full text-xs py-2 pl-7 pr-2 rounded-lg border border-gray-200 outline-none font-bold bg-white focus:border-green-400"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 mb-2">
          <div>
            <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1">POTONGAN LAIN</label>
            <div className="relative">
              <span className="absolute left-2 top-2 text-xs font-bold text-red-400">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                value={potonganLain}
                onChange={e => setPotonganLain(formatNum(e.target.value))}
                className="w-full text-xs py-2 pl-7 pr-2 rounded-lg border border-red-200 outline-none font-bold bg-red-50 text-red-700 focus:border-red-400"
              />
            </div>
          </div>
          <div>
            <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1">KET POTONGAN</label>
            <input
              type="text"
              value={ketPotongan}
              onChange={e => setKetPotongan(e.target.value)}
              placeholder="Kasbon, dll"
              className="w-full text-xs py-2 px-2 rounded-lg border border-gray-200 outline-none font-bold bg-white focus:border-green-400"
            />
          </div>
        </div>

        {/* ROW KEHADIRAN (HADIR & LIBUR) */}
        <div className="grid grid-cols-2 gap-1.5 mb-2">
          <div>
            <div className="flex justify-between items-center mb-1">
              <span className="text-[9px] font-black text-gray-500 uppercase tracking-widest">HARI KERJA (HADIR)</span>
              <label className="flex items-center gap-1 cursor-pointer select-none py-0.5 px-1 rounded hover:bg-blue-50 transition-colors">
                <input
                  type="checkbox"
                  checked={editHariKerja}
                  onChange={e => {
                    const checked = e.target.checked
                    setEditHariKerja(checked)
                    if (checked && (!hariKerjaManual || hariKerjaManual === "0")) {
                      setHariKerjaManual(String(autoHadirDays))
                    }
                  }}
                  className="w-3.5 h-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer accent-blue-600"
                />
                <span className="text-[8px] text-blue-600 font-bold">EDIT</span>
              </label>
            </div>
            {editHariKerja ? (
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  value={hariKerjaManual}
                  onChange={e => setHariKerjaManual(e.target.value)}
                  className="w-full text-xs py-2 px-2 rounded-lg border border-blue-300 outline-none font-bold bg-blue-50 text-blue-700 focus:border-blue-500 pr-12"
                  placeholder="0"
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold text-blue-500 bg-blue-100/80 px-1.5 py-0.5 rounded">hari</span>
              </div>
            ) : (
              <div className="w-full text-xs py-2 px-2 rounded-lg border border-gray-200 bg-gray-100 font-bold text-gray-700 flex justify-between items-center gap-1">
                <span className="whitespace-nowrap">{hariKerja} hari</span>
                <span className="text-[8.5px] text-teal-700 font-bold bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200 truncate">
                  {autoLemburDays > 0 ? `${autoRegulerDays} Reg + ${autoLemburDays} Lembur` : 'Auto Absen'}
                </span>
              </div>
            )}
          </div>
          <div>
            <div className="flex justify-between items-center mb-1">
              <span className="text-[9px] font-black text-gray-500 uppercase tracking-widest">HARI LIBUR (OFF)</span>
              <label className="flex items-center gap-1 cursor-pointer select-none py-0.5 px-1 rounded hover:bg-rose-50 transition-colors">
                <input
                  type="checkbox"
                  checked={editLibur}
                  onChange={e => {
                    const checked = e.target.checked
                    setEditLibur(checked)
                    if (checked && (!liburManual || liburManual === "0")) {
                      setLiburManual(String(autoLiburDays))
                    }
                  }}
                  className="w-3.5 h-3.5 rounded border-gray-300 text-rose-600 focus:ring-rose-500 cursor-pointer accent-rose-600"
                />
                <span className="text-[8px] text-blue-600 font-bold">EDIT</span>
              </label>
            </div>
            {editLibur ? (
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  value={liburManual}
                  onChange={e => setLiburManual(e.target.value)}
                  className="w-full text-xs py-2 px-2 rounded-lg border border-rose-300 outline-none font-bold bg-rose-50 text-rose-700 focus:border-rose-500 pr-12"
                  placeholder="0"
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold text-rose-500 bg-rose-100/80 px-1.5 py-0.5 rounded">hari</span>
              </div>
            ) : (
              <div className="w-full text-xs py-2 px-2 rounded-lg border border-gray-200 bg-gray-100 font-bold text-gray-700 flex justify-between items-center gap-1">
                <span className="whitespace-nowrap">{hariLibur} hari</span>
                <span className="text-[8.5px] text-rose-600 font-bold bg-rose-50 px-1.5 py-0.5 rounded border border-rose-100 truncate">Auto Absen</span>
              </div>
            )}
          </div>
        </div>

        {/* KOLOM KHUSUS LEMBUR DENGAN TEKS 'Lembur (X hri) = total Rp ...' */}
        <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-2 mb-2 shadow-xs">
          <div className="flex justify-between items-center mb-2">
            <div className="flex items-center gap-1.5">
              <i className="fa-solid fa-bolt text-amber-500 text-xs"></i>
              <span className="text-[10px] font-black text-amber-900 uppercase tracking-wide">
                Lembur ({hariLembur} hri) = total {formatRupiah(uangLemburVal)}
              </span>
            </div>
            <span className="text-[8px] font-bold text-amber-700 bg-amber-100/90 px-2 py-0.5 rounded-full border border-amber-200">
              Bisa Diedit
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <label className="text-[8px] font-black text-amber-800 uppercase tracking-wider block mb-1">
                JML HARI LEMBUR
              </label>
              <input
                type="number"
                min="0"
                value={editLemburHari ? lemburHariManual : String(hariLembur)}
                onChange={e => {
                  setEditLemburHari(true)
                  const h = e.target.value
                  setLemburHariManual(h)
                  if (!editUangLembur) {
                    const newNom = (parseInt(h) || 0) * (ratePerHari || 50000)
                    setUangLemburManual(newNom > 0 ? newNom.toLocaleString('id-ID') : "0")
                  }
                }}
                placeholder="0"
                className="w-full text-xs p-2 rounded-lg border border-amber-300 outline-none font-bold bg-white text-amber-900 focus:border-amber-500"
              />
            </div>
            <div>
              <label className="text-[8px] font-black text-amber-800 uppercase tracking-wider block mb-1">
                TOTAL UPAH LEMBUR (RP)
              </label>
              <div className="relative">
                <span className="absolute left-2 top-2 text-[11px] font-bold text-amber-600">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={editUangLembur ? uangLemburManual : (uangLemburVal > 0 ? uangLemburVal.toLocaleString('id-ID') : "0")}
                  onChange={e => {
                    setEditUangLembur(true)
                    setUangLemburManual(formatNum(e.target.value))
                  }}
                  className="w-full text-xs py-2 pl-7 pr-2 rounded-lg border border-amber-300 outline-none font-bold bg-white text-amber-900 focus:border-amber-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* ROW IZIN / ALPHA JIKA ADA */}
        <div className="mb-2">
          <div className="flex justify-between items-center mb-1">
            <span className="text-[9px] font-black text-gray-500 uppercase tracking-widest">IZIN / ALPHA</span>
            <label className="flex items-center gap-1 cursor-pointer select-none py-0.5 px-1 rounded hover:bg-orange-50 transition-colors">
              <input
                type="checkbox"
                checked={editIzin}
                onChange={e => {
                  const checked = e.target.checked
                  setEditIzin(checked)
                  if (checked && (!izinManual || izinManual === "0")) {
                    setIzinManual(String(izinCount))
                  }
                }}
                className="w-3.5 h-3.5 rounded border-gray-300 text-orange-600 focus:ring-orange-500 cursor-pointer accent-orange-600"
              />
              <span className="text-[8px] text-blue-600 font-bold">EDIT</span>
            </label>
          </div>
          {editIzin ? (
            <div className="relative">
              <input
                type="number"
                min="0"
                value={izinManual}
                onChange={e => setIzinManual(e.target.value)}
                className="w-full text-xs py-2 px-2 rounded-lg border border-orange-300 outline-none font-bold bg-orange-50 text-orange-700 focus:border-orange-500 pr-12"
                placeholder="0"
              />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold text-orange-500 bg-orange-100/80 px-1.5 py-0.5 rounded">hari</span>
            </div>
          ) : (
            <div className="w-full text-xs py-2 px-2 rounded-lg border border-gray-200 bg-gray-100 font-bold text-gray-700 flex justify-between items-center">
              <span>{currentIzin} hari</span>
              <span className="text-[9px] text-amber-600 font-bold bg-amber-50 px-1.5 py-0.5 rounded border border-amber-100">Auto Absen</span>
            </div>
          )}
        </div>

        <div>
          <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1">CATATAN TAMBAHAN</label>
          <textarea
            value={catatan}
            onChange={e => setCatatan(e.target.value)}
            rows={2}
            placeholder="Pesan untuk karyawan..."
            className="w-full text-xs py-2 px-2 rounded-lg border border-gray-200 outline-none font-bold bg-white resize-none focus:border-green-400"
          ></textarea>
        </div>
      </div>

      <div ref={slipRef} className="bg-gradient-to-br from-green-700 to-emerald-500 p-3.5 sm:p-5 rounded-2xl text-white shadow-lg relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none"></div>
        <div className="absolute bottom-0 left-0 w-24 h-24 bg-black/10 rounded-full blur-xl -ml-5 -mb-5 pointer-events-none"></div>

        <div className="relative z-10">
          <h2 className="text-center font-black text-lg tracking-widest uppercase mb-0.5 drop-shadow-sm">SLIP GAJI</h2>
          <p className="text-center text-green-100 text-[10px] font-bold uppercase tracking-widest mb-3.5">PERIODE {periodeDisplayLabel}</p>

          <div className="space-y-2.5 bg-black/10 p-3 sm:p-4 rounded-2xl backdrop-blur-sm border border-white/10">
            <div className="flex justify-between items-center text-sm border-b border-white/10 pb-2">
              <span className="text-[10px] font-bold text-green-100 uppercase tracking-widest">NAMA</span>
              <span className="font-black uppercase tracking-widest">{selectedName}</span>
            </div>
            <div className="flex justify-between text-[11px]">
              <span className="text-green-100 font-bold uppercase">Hadir (Hari Kerja)</span>
              <span className="font-black">{hariKerja} hari</span>
            </div>
            <div className="flex justify-between text-[11px]">
              <span className="text-green-100 font-bold uppercase">Libur (Off)</span>
              <span className="font-black">{hariLibur} hari</span>
            </div>
            {hariLembur > 0 && (
              <div className="flex justify-between text-[11px]">
                <span className="text-green-100 font-bold uppercase">Lembur ({hariLembur} hri)</span>
                <span className="font-black text-amber-200">total {formatRupiah(uangLemburVal)}</span>
              </div>
            )}
            <div className="flex justify-between text-[11px] pt-1 border-t border-white/10">
              <span className="text-green-100 font-bold uppercase">Gaji Pokok</span>
              <span className="font-black">{formatRupiah(gajiPokok)}</span>
            </div>
            {uangLemburVal > 0 && (
              <div className="flex justify-between text-[11px]">
                <span className="text-green-100 font-bold uppercase">Uang Lembur</span>
                <span className="font-black text-amber-200">+{formatRupiah(uangLemburVal)}</span>
              </div>
            )}
            {tunjanganTetapVal > 0 && (
              <div className="flex justify-between text-[11px]">
                <span className="text-green-100 font-bold uppercase">Tunjangan Tetap</span>
                <span className="font-black text-green-200">+{formatRupiah(tunjanganTetapVal)}</span>
              </div>
            )}
            <div className="flex justify-between text-[11px]">
              <span className="text-green-100 font-bold uppercase">Bonus</span>
              <span className="font-black text-green-200">{formatRupiah(parseNum(bonus))}</span>
            </div>
            {currentIzin > 0 && potonganIzinVal > 0 && (
              <div className="flex justify-between text-[11px]">
                <span className="text-red-200 font-bold uppercase">Potongan Izin ({currentIzin} hari)</span>
                <span className="font-black text-red-200">-{formatRupiah(potonganIzinVal)}</span>
              </div>
            )}
            {parseNum(potonganLain) > 0 && (
              <div className="flex justify-between text-[11px]">
                <span className="text-red-200 font-bold uppercase">Potongan {ketPotongan ? `(${ketPotongan})` : ""}</span>
                <span className="font-black text-red-200">-{formatRupiah(parseNum(potonganLain))}</span>
              </div>
            )}
            {catatan && (
              <div className="flex flex-col text-[10px] pt-2 border-t border-white/10 mt-2">
                <span className="text-green-100 font-bold uppercase mb-1">Catatan Tambahan</span>
                <span className="font-bold opacity-90 whitespace-pre-wrap">{catatan}</span>
              </div>
            )}
          </div>

          <div className="mt-4 flex justify-between items-end">
            <div>
              <p className="text-[9px] font-bold text-green-200 uppercase tracking-widest mb-0.5">TOTAL DITERIMA</p>
              <span className="font-black text-2xl tracking-tighter drop-shadow-md">{formatRupiah(totalGaji)}</span>
            </div>
            <div className="text-right">
              <p className="text-[7px] font-bold text-green-200 uppercase tracking-widest">{storeName || 'ALFAZA CELL'}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex gap-1.5 sm:gap-2 mt-3 flex-wrap">
        <button
          onClick={handleSimpanGaji}
          className="flex-[1_1_45%] bg-blue-600 text-white py-3.5 rounded-2xl font-black text-[9px] uppercase tracking-widest shadow-lg active:scale-95 transition-all flex items-center justify-center gap-1.5"
        >
          <i className="fa-solid fa-cloud-arrow-up text-[10px]"></i> SIMPAN GAJIH
        </button>
        <button
          onClick={handleShareJPG}
          className="flex-[1_1_45%] bg-[#0066FF] text-white py-3.5 rounded-2xl font-black text-[9px] uppercase tracking-widest shadow-lg active:scale-95 transition-all flex items-center justify-center gap-1.5"
        >
          <i className="fa-solid fa-download text-[10px]"></i> UNDUH JPG
        </button>
        <button
          onClick={handlePrintGajihClick}
          className="flex-[1_1_45%] bg-slate-900 text-white py-3.5 rounded-2xl font-black text-[9px] uppercase tracking-widest shadow-lg active:scale-95 hover:bg-slate-800 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <i className="fa-solid fa-print text-[10px]"></i> PRINT GAJIH
        </button>
        <button
          onClick={handleSharePDF}
          className="flex-[1_1_45%] bg-green-600 text-white py-3.5 rounded-2xl font-black text-[9px] uppercase tracking-widest shadow-lg active:scale-95 transition-all flex items-center justify-center gap-1.5"
        >
          <i className="fa-solid fa-file-pdf text-[10px]"></i> PDF
        </button>
      </div>
      </div>
      )}

      {gajiTab === 'riwayat-gaji' && (
        <div className="space-y-3 animate-in fade-in slide-in-from-right-4 duration-300">
          <div className="flex justify-between items-center px-1">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Daftar Riwayat Gajih</p>
            <select
              value={filterGajiKasir}
              onChange={e => setFilterGajiKasir(e.target.value)}
              className="text-[9px] p-1.5 rounded-lg border border-gray-200 outline-none font-bold bg-white text-gray-600 focus:border-green-400"
            >
              <option value="semua">SEMUA KASIR</option>
              {kasirArr.map(([id, k]) => <option key={id} value={id}>{k.name.toUpperCase()}</option>)}
            </select>
          </div>
          {storeGajiBonusList.filter((t: any) => t.jenis === 'Gaji' && (filterGajiKasir === 'semua' || t.kasir_id === filterGajiKasir)).sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).map((tx: any) => {
            const isExpanded = expandedRiwayatGaji === tx.id;
            const kasirName = kasirList[tx.kasir_id || '']?.name || 'Kasir Terhapus';
            const dateStr = new Date(tx.timestamp).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
            return (
              <div key={tx.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                 <div 
                   className="p-3 sm:p-4 flex items-center justify-between gap-2 cursor-pointer hover:bg-gray-50 transition-colors"
                   onClick={() => setExpandedRiwayatGaji(isExpanded ? null : tx.id)}
                 >
                   <div className="min-w-0 flex-1">
                     <p className="text-xs font-black text-gray-800 uppercase tracking-widest truncate">{kasirName}</p>
                     <p className="text-[10px] text-gray-500 font-bold mt-0.5"><i className="fa-regular fa-calendar text-green-500 mr-1"></i> {dateStr}</p>
                   </div>
                   <div className="flex items-center gap-2 shrink-0">
                     <div className="text-right">
                       <p className="text-[11px] font-black text-green-600 tabular-nums">{formatRupiah(tx.nominal)}</p>
                       <i className={`fa-solid fa-chevron-${isExpanded ? 'up' : 'down'} text-[10px] text-gray-400 mt-1`}></i>
                     </div>
                     <button
                       type="button"
                       onClick={(e) => { e.stopPropagation(); handleOpenEditGaji(tx); }}
                       className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                       title="Edit Riwayat Gajih"
                     >
                       <i className="fa-solid fa-pen-to-square text-[10px]"></i>
                     </button>
                     <button
                       type="button"
                       onClick={(e) => { e.stopPropagation(); handleDeleteGaji(tx); }}
                       className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                       title="Hapus Riwayat Gajih"
                     >
                       <i className="fa-solid fa-trash-can text-[10px]"></i>
                     </button>
                   </div>
                 </div>
                 {isExpanded && (
                   <div className="p-2.5 sm:p-4 bg-gray-50 border-t border-gray-100 text-[10px] font-bold text-gray-600 leading-relaxed space-y-2">
                     <p className="text-green-700 font-black text-[9px] uppercase tracking-widest mb-1 border-b border-green-200/50 pb-1">Rincian Slip Gaji:</p>
                     {(() => {
                       const { items, catatan } = parseGajiDetails(tx.keterangan);
                       return (
                         <>
                           <div className="space-y-1.5 bg-white p-2.5 sm:p-3 rounded-xl border border-gray-200/70 shadow-2xs">
                             {items.map((item, idx) => (
                               <div key={idx} className="flex justify-between items-center py-0.5 border-b border-gray-100 last:border-b-0">
                                 <span className="text-gray-500 uppercase text-[9px] font-bold tracking-wider">{item.label}</span>
                                 <span className="font-black text-gray-800 text-[10px]">{item.value}</span>
                               </div>
                             ))}
                           </div>

                           {catatan && (
                             <div className="p-3 bg-amber-50/90 rounded-xl border border-amber-200 shadow-2xs">
                               <span className="text-[8px] font-black uppercase text-amber-800 tracking-wider flex items-center gap-1.5 mb-1">
                                 <i className="fa-solid fa-note-sticky text-amber-600"></i> CATATAN / KETERANGAN:
                               </span>
                               <p className="text-[11px] font-bold text-amber-950 whitespace-pre-wrap leading-relaxed">{catatan}</p>
                             </div>
                           )}

                           <div className="flex justify-between items-center p-3 bg-emerald-50/80 rounded-xl border border-emerald-200">
                             <span className="text-[10px] font-black text-emerald-800 uppercase tracking-wider">TOTAL DITERIMA</span>
                             <span className="text-sm font-black text-emerald-700 tabular-nums">{formatRupiah(tx.nominal)}</span>
                           </div>

                           <div className="flex gap-1.5 sm:gap-2 mt-3 pt-2 border-t border-gray-200/80 flex-wrap">
                              <button onClick={() => shareHistoryData(tx, 'jpg')} className="flex-1 py-2.5 bg-[#0066FF] text-white rounded-xl text-[9px] font-black uppercase tracking-widest hover:bg-blue-700 active:scale-95 transition-all flex items-center justify-center gap-1 cursor-pointer shadow-xs">
                                <i className="fa-solid fa-download"></i> UNDUH JPG
                              </button>
                              <button onClick={() => shareHistoryData(tx, 'pdf')} className="flex-1 py-2.5 bg-green-600 text-white rounded-xl text-[9px] font-black uppercase tracking-widest hover:bg-green-700 active:scale-95 transition-all flex items-center justify-center gap-1 cursor-pointer shadow-xs">
                                <i className="fa-solid fa-file-pdf"></i> UNDUH PDF
                              </button>
                              <button onClick={() => printHistoryReceipt(tx)} className="flex-1 py-2.5 bg-slate-800 text-white rounded-xl text-[9px] font-black uppercase tracking-widest hover:bg-slate-900 active:scale-95 transition-all flex items-center justify-center gap-1 cursor-pointer shadow-xs">
                                <i className="fa-solid fa-print"></i> PRINT
                              </button>
                              <button onClick={() => handleOpenEditGaji(tx)} className="py-2.5 px-3 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl text-[9px] font-black uppercase tracking-widest hover:bg-blue-100 active:scale-95 transition-all flex items-center justify-center gap-1 cursor-pointer shadow-xs">
                                <i className="fa-solid fa-pen-to-square"></i> EDIT
                              </button>
                              <button onClick={() => handleDeleteGaji(tx)} className="py-2.5 px-3 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-[9px] font-black uppercase tracking-widest hover:bg-rose-100 active:scale-95 transition-all flex items-center justify-center gap-1 cursor-pointer shadow-xs">
                                <i className="fa-solid fa-trash-can"></i> HAPUS
                              </button>
                           </div>
                         </>
                       );
                     })()}
                   </div>
                 )}
              </div>
            )
          })}
          {storeGajiBonusList.filter((t: any) => t.jenis === 'Gaji' && (filterGajiKasir === 'semua' || t.kasir_id === filterGajiKasir)).length === 0 && (
             <div className="text-center py-10 bg-white/50 rounded-3xl border border-white border-dashed">
               <i className="fa-solid fa-box-open text-3xl text-gray-200 mb-2"></i>
               <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Belum ada riwayat gajih</p>
             </div>
          )}
        </div>
      )}

      {gajiTab === 'bonus' && (
        <div className="space-y-3 animate-in fade-in slide-in-from-right-4 duration-300">
          <div className="p-0">
            <h4 className="text-[10px] font-black text-blue-800 uppercase tracking-widest mb-3 flex items-center gap-2">
              <i className="fa-solid fa-gift"></i> Form Bonus Kasir
            </h4>
            <div className="space-y-3">
              <div>
                <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1">PILIH KASIR</label>
                <div className="relative">
                  <select
                    value={bonusKasir}
                    onChange={e => setBonusKasir(e.target.value)}
                    className="w-full text-xs p-2.5 pr-8 rounded-lg border border-gray-200 outline-none font-bold bg-white focus:border-blue-400 appearance-none cursor-pointer"
                  >
                    <option value="">-- Pilih Kasir --</option>
                    {kasirArr.map(([id, k]) => <option key={id} value={id}>{k.name.toUpperCase()}</option>)}
                  </select>
                  <i className="fa-solid fa-chevron-down absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 pointer-events-none"></i>
                </div>
              </div>
              
              {(() => {
                const kData = kasirList[bonusKasir];
                if (!kData) return null;
                const tglJoin = kData.tanggalJoin;
                if (!tglJoin) {
                  return (
                    <div className="p-3 bg-slate-100 rounded-xl border border-slate-200 text-[10px] font-bold text-slate-500 flex items-center gap-2 mt-1">
                      <i className="fa-solid fa-circle-exclamation text-slate-400 text-sm"></i> 
                      <span>Tanggal join kasir belum diatur. Setel di menu <strong>Akun Karyawan</strong> agar pengingat jadwal bonus otomatis aktif.</span>
                    </div>
                  );
                }
                const joinDateObj = new Date(tglJoin);
                const joinDay = joinDateObj.getDate();
                const now = new Date();
                
                // Atur target bonus per 6 bulan
                let targetBonus = new Date(joinDateObj.getFullYear(), joinDateObj.getMonth() + 6, joinDay);
                
                // Terus tambah 6 bulan sampai target jadwalnya adalah masa depan atau belum lewat dari 15 hari yang lalu
                while (targetBonus.getTime() < now.getTime() - (15 * 1000 * 3600 * 24)) {
                   targetBonus.setMonth(targetBonus.getMonth() + 6);
                }

                const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                const targetDay = new Date(targetBonus.getFullYear(), targetBonus.getMonth(), targetBonus.getDate());
                const selisihHari = Math.floor((targetDay.getTime() - today.getTime()) / (1000 * 3600 * 24));
                
                let statusBonus = "";
                let statusColor = "";
                let icon = "";

                if (selisihHari === 0) {
                  statusBonus = "HARI INI JADWAL BONUS 6 BULANAN!";
                  statusColor = "text-emerald-800 bg-emerald-100 border-emerald-300";
                  icon = "fa-solid fa-party-horn animate-bounce text-emerald-600";
                } else if (selisihHari < 0 && selisihHari >= -15) {
                  statusBonus = `TERLEWAT ${Math.abs(selisihHari)} HARI DARI JADWAL (Tgl ${targetBonus.getDate()} ${targetBonus.toLocaleDateString('id-ID', {month: 'long'})})`;
                  statusColor = "text-rose-800 bg-rose-50 border-rose-200";
                  icon = "fa-solid fa-clock-rotate-left text-rose-500";
                } else if (selisihHari <= 14 && selisihHari > 0) {
                  statusBonus = `MENGHITUNG HARI: ${selisihHari} HARI LAGI (Tgl ${targetBonus.getDate()} ${targetBonus.toLocaleDateString('id-ID', {month: 'long'})})`;
                  statusColor = "text-amber-800 bg-amber-50 border-amber-200";
                  icon = "fa-solid fa-hourglass-half text-amber-500";
                } else {
                  const formatter = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
                  statusBonus = `JADWAL BONUS BERIKUTNYA: ${formatter.format(targetDay)}`;
                  statusColor = "text-blue-800 bg-blue-50 border-blue-200/50";
                  icon = "fa-regular fa-calendar-check text-blue-500";
                }

                return (
                  <div className={`mt-2 p-3 rounded-xl border-2 ${statusColor} text-[10px] font-black uppercase tracking-widest flex items-center gap-3 shadow-sm`}>
                    <i className={`${icon} text-xl shrink-0`}></i>
                    <div className="flex flex-col gap-0.5 leading-tight">
                      <span className="opacity-70 text-[8px]">TGL BERGABUNG: {joinDateObj.toLocaleDateString('id-ID', {day: 'numeric', month: 'long', year: 'numeric'})}</span>
                      <span>{statusBonus}</span>
                    </div>
                  </div>
                );
              })()}
              
              {/* KOLOM 2: Bonus Bulan Sekian (Periode Hak) */}
              <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-2.5 sm:p-3.5 space-y-2.5 shadow-2xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-[9px] font-black text-amber-900 uppercase tracking-widest flex items-center gap-1.5">
                    <i className="fa-solid fa-gift text-amber-600 text-xs"></i>
                    BONUS BULAN SEKIAN (PERIODE HAK)
                  </label>
                  {jadwalBonusKasir && (
                    <button
                      type="button"
                      onClick={() => setBonusPeriodeBulan(jadwalBonusKasir.ym)}
                      className="text-[8px] font-black bg-amber-500 hover:bg-amber-600 text-white px-2 py-1 rounded-lg active:scale-95 transition-all shadow-xs cursor-pointer flex items-center gap-1"
                      title="Klik untuk memilih sesuai jadwal kelipatan 6 bulan kasir ini"
                    >
                      <i className="fa-solid fa-wand-magic-sparkles"></i> Jadwal: {jadwalBonusKasir.label}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[8px] font-black text-amber-800/80 uppercase tracking-wider block mb-1">Pilih Bulan</label>
                    <select
                      value={selectedBonusMonth}
                      onChange={e => setBonusPeriodeBulan(`${selectedBonusYear}-${e.target.value}`)}
                      className="w-full text-xs p-2.5 rounded-xl border border-amber-200 font-black bg-white text-slate-800 outline-none focus:border-amber-400 cursor-pointer shadow-2xs"
                    >
                      {DAFTAR_BULAN.map(b => (
                        <option key={b.val} value={b.val}>{b.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[8px] font-black text-amber-800/80 uppercase tracking-wider block mb-1">Pilih Tahun</label>
                    <select
                      value={selectedBonusYear}
                      onChange={e => setBonusPeriodeBulan(`${e.target.value}-${selectedBonusMonth}`)}
                      className="w-full text-xs p-2.5 rounded-xl border border-amber-200 font-black bg-white text-slate-800 outline-none focus:border-amber-400 cursor-pointer shadow-2xs"
                    >
                      {DAFTAR_TAHUN.map(y => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* KOTAK DISPLAY TEKS EKSPLISIT */}
                <div className="p-3 bg-gradient-to-r from-amber-100 to-amber-50 rounded-xl border border-amber-300 flex items-center gap-3 text-amber-950 shadow-xs">
                  <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs text-sm">
                    🎁
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black uppercase tracking-wide leading-tight text-amber-950">
                      🎁 Bonus Bulan: <span className="text-amber-800 underline decoration-amber-500 font-black">{currentBonusMonthLabel} {selectedBonusYear}</span>
                    </p>
                                      </div>
                </div>
              </div>

              {/* KOLOM 3: Jumlah Bonus */}
              <div>
                <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1">
                  <i className="fa-solid fa-money-bill-wave text-green-500 mr-1"></i>JUMLAH BONUS
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-2.5 text-xs font-bold text-gray-400">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={bonusNominal}
                    onChange={e => setBonusNominal(formatNum(e.target.value))}
                    className="w-full text-xs py-2.5 pl-8 pr-3 rounded-lg border border-gray-200 outline-none font-bold bg-white focus:border-blue-400"
                    placeholder="0"
                  />
                </div>
              </div>

              {/* KOLOM 4: Status + Tanggal Dibayar */}
              <div>
                <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1.5">
                  <i className="fa-solid fa-calendar-check text-blue-500 mr-1"></i>STATUS PEMBAYARAN
                </label>
                <div className="flex gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => setBonusIsPaid(true)}
                    className={cn(
                      "flex-1 py-2 px-2 rounded-lg text-center font-black text-[10px] uppercase tracking-wider transition-all cursor-pointer border",
                      bonusIsPaid
                        ? "bg-green-600 text-white border-green-600 shadow-sm"
                        : "bg-slate-50 hover:bg-slate-100 text-slate-500 border-slate-200"
                    )}
                  >
                    <i className="fa-solid fa-check mr-1"></i>Sudah Dibayar
                  </button>
                  <button
                    type="button"
                    onClick={() => setBonusIsPaid(false)}
                    className={cn(
                      "flex-1 py-2 px-2 rounded-lg text-center font-black text-[10px] uppercase tracking-wider transition-all cursor-pointer border",
                      !bonusIsPaid
                        ? "bg-red-500 text-white border-red-500 shadow-sm"
                        : "bg-slate-50 hover:bg-slate-100 text-slate-500 border-slate-200"
                    )}
                  >
                    <i className="fa-solid fa-clock mr-1"></i>Belum Dibayar
                  </button>
                </div>
                {bonusIsPaid && (
                  <div>
                    <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1">
                      TANGGAL DIBAYAR
                    </label>
                    <input
                      type="date"
                      value={bonusTanggalBayar}
                      onChange={e => setBonusTanggalBayar(e.target.value)}
                      className="w-full text-xs p-2.5 rounded-lg border border-blue-200 outline-none font-bold bg-blue-50 focus:border-blue-400 focus:bg-white"
                    />
                    <p className="text-[8px] text-blue-500 font-bold mt-1 pl-0.5">
                      Tanggal uang riil diserahkan ke kasir
                    </p>
                  </div>
                )}
              </div>
              
              <button
                onClick={handleSimpanBonus}
                className="w-full bg-blue-600 text-white py-3 rounded-xl font-black text-[9px] uppercase tracking-widest shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <i className="fa-solid fa-cloud-arrow-up text-xs"></i> SIMPAN DATA BONUS
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between items-center px-1">
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Daftar Riwayat Bonus</p>
              <select
                value={filterBonusKasir}
                onChange={e => setFilterBonusKasir(e.target.value)}
                className="text-[9px] p-1.5 rounded-lg border border-gray-200 outline-none font-bold bg-white text-gray-600 focus:border-blue-400"
              >
                <option value="semua">SEMUA KASIR</option>
                {kasirArr.map(([id, k]) => <option key={id} value={id}>{k.name.toUpperCase()}</option>)}
              </select>
            </div>
            {storeGajiBonusList.filter((t: any) => t.jenis === 'Bonus' && (filterBonusKasir === 'semua' || t.kasir_id === filterBonusKasir)).sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).map((tx: any) => {
              const kasirName = kasirList[tx.kasir_id || '']?.name || 'Kasir Terhapus';
              const tglInputStr = new Date(tx.timestamp).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
              const isPaid = tx.keterangan.includes('Sudah Dibayar');
              const targetMatch = tx.keterangan.match(/Nominal Target:\s*Rp\s*([\d\.,]+)/);
              const targetNominal = targetMatch ? targetMatch[1] : formatRupiah(tx.nominal);
              const cleanNominal = targetNominal.replace(/^Rp\s*/i, '');
              // Parse bonus bulan (format baru BonusBulan atau lama Periode)
              const bonusBulanMatch = tx.keterangan.match(/BonusBulan:\s*([\d]{4}-[\d]{2})/);
              const periodeLabelMatch = tx.keterangan.match(/PeriodeLabel:\s*([^,]+)/);
              const periodeMatchLama = tx.keterangan.match(/Periode:\s*([^,]+)/);
              let bonusBulanLabel = '-';
              if (periodeLabelMatch) {
                bonusBulanLabel = periodeLabelMatch[1].trim();
              } else if (bonusBulanMatch) {
                const [by, bm] = bonusBulanMatch[1].split('-');
                bonusBulanLabel = new Date(Number(by), Number(bm) - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
              } else if (periodeMatchLama) {
                bonusBulanLabel = periodeMatchLama[1].trim();
              }
              // Parse tanggal dibayar
              const tglBayarMatch = tx.keterangan.match(/TglBayar:\s*([\d]{4}-[\d]{2}-[\d]{2})/);
              const tglBayarStr = tglBayarMatch
                ? new Date(tglBayarMatch[1]).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
                : (isPaid ? tglInputStr : '—');
              
              return (
                <div key={tx.id} className="bg-white rounded-2xl border border-gray-100 p-2.5 sm:p-4 shadow-sm flex items-start justify-between gap-2 sm:gap-3">
                   <div className="flex-1 min-w-0">
                     <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                       <p className="text-xs font-black text-gray-800 uppercase tracking-widest">{kasirName}</p>
                       <span className={cn("px-2 py-0.5 rounded text-[7px] font-black uppercase tracking-widest", isPaid ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700")}>
                         {isPaid ? "✓ LUNAS" : "BELUM DIBAYAR"}
                       </span>
                     </div>
                     <p className="text-[11px] text-amber-900 font-black flex items-center gap-1.5 mb-0.5">
                       <span className="text-sm">🎁</span>
                       Bonus Bulan: <span className="underline decoration-amber-400 font-black text-amber-800">{bonusBulanLabel}</span>
                     </p>
                                          <p className="text-[10px] text-gray-600 font-bold flex items-center gap-1 mb-0.5">
                       <i className="fa-solid fa-calendar-check text-blue-500 text-[10px]"></i>
                       Tanggal Dibayar: <span className="font-semibold text-gray-800">{tglBayarStr}</span>
                     </p>
                     <p className="text-[9px] text-gray-400 font-bold mt-0.5">Tgl Input: {tglInputStr}</p>
                   </div>
                   <div className="text-right flex flex-col items-end shrink-0">
                     <p className="text-xs font-black text-blue-600 tabular-nums mb-2">Rp {cleanNominal}</p>
                     <div className="flex items-center gap-1.5 flex-wrap justify-end">
                       {!isPaid && (
                         <button
                           onClick={() => handleTandaiDibayar(tx)}
                           className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-lg text-[8px] font-black uppercase tracking-wider active:scale-95 hover:bg-emerald-100 transition-all flex items-center gap-1 shadow-2xs cursor-pointer"
                           title="Tandai Sudah Dibayar"
                         >
                           <i className="fa-solid fa-check text-[9px]"></i> Lunas
                         </button>
                       )}
                       <button
                         onClick={() => handleOpenEditBonus(tx)}
                         className="bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-lg text-[8px] font-black uppercase tracking-wider active:scale-95 hover:bg-blue-100 transition-all flex items-center gap-1 shadow-2xs cursor-pointer"
                         title="Edit Data Bonus"
                       >
                         <i className="fa-solid fa-pen-to-square text-[9px]"></i> Edit
                       </button>
                       <button
                         onClick={() => handleDeleteBonus(tx)}
                         className="bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-1 rounded-lg text-[8px] font-black uppercase tracking-wider active:scale-95 hover:bg-rose-100 transition-all flex items-center gap-1 shadow-2xs cursor-pointer"
                         title="Hapus Riwayat Bonus"
                       >
                         <i className="fa-solid fa-trash-can text-[9px]"></i> Hapus
                       </button>
                     </div>
                   </div>
                </div>
              )
            })}
            {storeGajiBonusList.filter((t: any) => t.jenis === 'Bonus' && (filterBonusKasir === 'semua' || t.kasir_id === filterBonusKasir)).length === 0 && (
               <div className="text-center py-10 bg-white/50 rounded-3xl border border-white border-dashed">
                 <i className="fa-solid fa-gift text-3xl text-gray-200 mb-2"></i>
                 <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Belum ada riwayat bonus</p>
               </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL EDIT RIWAYAT BONUS */}
      {editingBonus && (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => setEditingBonus(null)}
        >
          <div 
            className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50/50 to-white">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center text-sm shadow-xs">
                  <i className="fa-solid fa-pen-to-square"></i>
                </div>
                <div>
                  <h3 className="font-black text-slate-900 text-sm leading-tight">Edit Riwayat Bonus</h3>
                  <p className="text-[10px] text-slate-500 font-bold mt-0.5">Perbarui rincian bonus kasir</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingBonus(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                <i className="fa-solid fa-xmark text-sm"></i>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 space-y-3.5 text-left">
              <div>
                <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider block mb-1">Pilih Kasir</label>
                <div className="relative">
                  <select
                    value={editingBonus.kasir_id}
                    onChange={e => setEditingBonus(prev => prev ? { ...prev, kasir_id: e.target.value } : null)}
                    className="w-full text-xs p-2.5 pr-8 rounded-xl border border-slate-200 font-bold bg-white outline-none focus:border-blue-400 appearance-none cursor-pointer"
                  >
                    {kasirArr.map(([id, k]) => <option key={id} value={id}>{k.name.toUpperCase()}</option>)}
                  </select>
                  <i className="fa-solid fa-chevron-down absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 pointer-events-none"></i>
                </div>
              </div>

              {/* Bulan Hak Bonus */}
              <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-3 space-y-2">
                <label className="text-[9px] font-black text-amber-900 uppercase tracking-widest flex items-center gap-1.5">
                  <i className="fa-solid fa-gift text-amber-600 text-xs"></i>
                  Bonus Bulan (Periode Hak)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[8px] font-black text-amber-800 uppercase tracking-wider block mb-1">Pilih Bulan</label>
                    <select
                      value={(editingBonus.periode || '').split('-')[1] || '01'}
                      onChange={e => {
                        const y = (editingBonus.periode || '').split('-')[0] || String(new Date().getFullYear());
                        setEditingBonus(prev => prev ? { ...prev, periode: `${y}-${e.target.value}` } : null);
                      }}
                      className="w-full text-xs p-2 rounded-xl border border-amber-200 font-black bg-white outline-none cursor-pointer"
                    >
                      {DAFTAR_BULAN.map(b => (
                        <option key={b.val} value={b.val}>{b.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[8px] font-black text-amber-800 uppercase tracking-wider block mb-1">Pilih Tahun</label>
                    <select
                      value={(editingBonus.periode || '').split('-')[0] || String(new Date().getFullYear())}
                      onChange={e => {
                        const m = (editingBonus.periode || '').split('-')[1] || '01';
                        setEditingBonus(prev => prev ? { ...prev, periode: `${e.target.value}-${m}` } : null);
                      }}
                      className="w-full text-xs p-2 rounded-xl border border-amber-200 font-black bg-white outline-none cursor-pointer"
                    >
                      {DAFTAR_TAHUN.map(y => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="p-2 bg-amber-100 rounded-lg border border-amber-300 text-amber-950">
                  <p className="text-[10px] font-black">
                    🎁 Bonus Bulan: {DAFTAR_BULAN.find(b => b.val === (editingBonus.periode || '').split('-')[1])?.label || ''} {(editingBonus.periode || '').split('-')[0]}
                  </p>
                                  </div>
              </div>
              {editingBonus.isPaid && (
                <div>
                  <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider block mb-1">
                    <i className="fa-solid fa-calendar-check text-blue-500 mr-1"></i>Tanggal Dibayar
                  </label>
                  <input
                    type="date"
                    value={editingBonus.tglBayar || ''}
                    onChange={e => setEditingBonus(prev => prev ? { ...prev, tglBayar: e.target.value } : null)}
                    className="w-full text-xs p-2.5 rounded-xl border border-blue-200 font-bold bg-blue-50 outline-none focus:border-blue-400"
                  />
                  <p className="text-[8px] text-blue-500 font-bold mt-0.5">Tanggal riil uang diserahkan</p>
                </div>
              )}

              <div>
                <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider block mb-1">Nominal Bonus</label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-gray-400">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={editingBonus.nominal}
                    onChange={e => setEditingBonus(prev => prev ? { ...prev, nominal: formatNum(e.target.value) } : null)}
                    className="w-full text-xs py-2.5 pl-9 pr-3 rounded-xl border border-slate-200 font-bold bg-white outline-none focus:border-blue-400"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider block mb-1.5">Status Pembayaran</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingBonus(prev => prev ? { ...prev, isPaid: true } : null)}
                    className={cn(
                      "flex-1 py-2 px-2 rounded-xl text-center font-black text-[10px] uppercase tracking-wider transition-all cursor-pointer border",
                      editingBonus.isPaid 
                        ? "bg-green-600 text-white border-green-600 shadow-sm" 
                        : "bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200"
                    )}
                  >
                    <i className="fa-solid fa-check mr-1"></i> Lunas
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingBonus(prev => prev ? { ...prev, isPaid: false } : null)}
                    className={cn(
                      "flex-1 py-2 px-2 rounded-xl text-center font-black text-[10px] uppercase tracking-wider transition-all cursor-pointer border",
                      !editingBonus.isPaid 
                        ? "bg-rose-600 text-white border-rose-600 shadow-sm" 
                        : "bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200"
                    )}
                  >
                    <i className="fa-solid fa-clock mr-1"></i> Belum Bayar
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                disabled={isSavingBonus}
                onClick={() => setEditingBonus(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSavingBonus}
                onClick={handleSaveEditBonus}
                className="px-4 py-2 text-xs font-black text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-sm active:scale-95 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSavingBonus ? (
                  <i className="fa-solid fa-circle-notch fa-spin text-xs"></i>
                ) : (
                  <i className="fa-solid fa-check text-xs"></i>
                )}
                <span>Simpan Perubahan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL REVIEW STRUK GAJI SEBELUM PRINT */}
      {reviewReceiptText && (
        <div 
          className="fixed inset-0 z-[250] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 pb-24 sm:pb-6 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => setReviewReceiptText(null)}
        >
          <div 
            className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200 flex flex-col max-h-[82vh] mb-6 sm:mb-0"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 to-white shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center text-xs shadow-xs">
                  <i className="fa-solid fa-receipt"></i>
                </div>
                <div>
                  <h3 className="font-black text-slate-900 text-xs uppercase tracking-wide leading-tight">Review Struk Gaji</h3>
                  <p className="text-[9px] text-slate-400 font-bold">Thermal POS 58mm (Rata Kolom 32)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReviewReceiptText(null)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                <i className="fa-solid fa-xmark text-xs"></i>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-3.5 space-y-2.5 overflow-y-auto flex-1 custom-scrollbar">
              {/* Status Printer, Tab Switch & Salin ke WA */}
              <div className="flex items-center justify-between bg-slate-50 p-2 rounded-xl border border-slate-200/80">
                <div className="flex items-center gap-1.5">
                  <div className={`w-2 h-2 rounded-full ${localStorage.getItem('bluetooth_printer_mac') ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'}`}></div>
                  <span className="text-[9px] font-black text-slate-600 uppercase tracking-wider">
                    {localStorage.getItem('bluetooth_printer_mac') ? 'Printer Siap' : 'Printer Offline'}
                  </span>
                </div>
                
                <div className="flex items-center gap-1.5">
                  <div className="flex bg-slate-200/70 p-0.5 rounded-lg text-[8px] font-bold select-none">
                    <button
                      type="button"
                      onClick={() => setReviewViewMode('visual')}
                      className={cn("px-2 py-0.5 rounded-md transition-all cursor-pointer", reviewViewMode === 'visual' ? "bg-white text-slate-900 shadow-2xs font-black" : "text-slate-500 hover:text-slate-800")}
                    >
                      Visual
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewViewMode('raw')}
                      className={cn("px-2 py-0.5 rounded-md transition-all cursor-pointer", reviewViewMode === 'raw' ? "bg-white text-slate-900 shadow-2xs font-black" : "text-slate-500 hover:text-slate-800")}
                    >
                      Raw 32
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyWAFromModal}
                    className="bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center gap-1 transition-all shadow-2xs active:scale-95 cursor-pointer"
                    title="Salin teks struk untuk dikirim ke WhatsApp"
                  >
                    <i className="fa-brands fa-whatsapp text-emerald-600 text-xs"></i>
                    <span>Salin WA</span>
                  </button>
                </div>
              </div>

              {/* Thermal Paper Preview Container */}
              <div className="bg-slate-100/80 p-2.5 rounded-2xl border border-slate-200 flex justify-center">
                {reviewViewMode === 'visual' ? (
                  <div ref={receiptVisualRef} className="w-full max-w-[285px] bg-white rounded-xl shadow-md border border-slate-200/90 p-3.5 font-mono select-all text-left">
                    <div className="flex flex-col">
                      {reviewReceiptText.split('\n').map((line, idx) => {
                        const trimmed = line.trim();
                        if (!trimmed) {
                          return <div key={idx} className="h-1.5 w-full" style={{ minHeight: '6px' }} />;
                        }

                        // Separator lines - dibuat dengan container BFC (overflow-hidden) dan minHeight agar html2canvas tidak menimpa baris teks di atasnya
                        if (/^={4,}$/.test(trimmed)) {
                          return (
                            <div key={idx} className="w-full my-1.5 flex items-center overflow-hidden" style={{ minHeight: '8px' }}>
                              <div className="w-full border-b-2 border-slate-900" style={{ height: '0px' }} />
                            </div>
                          );
                        }
                        if (/^-{4,}$/.test(trimmed)) {
                          return (
                            <div key={idx} className="w-full my-1 flex items-center overflow-hidden" style={{ minHeight: '6px' }}>
                              <div className="w-full border-b border-dashed border-slate-400" style={{ height: '0px' }} />
                            </div>
                          );
                        }

                        // Centered items
                        const isSignature = trimmed.startsWith('(') && trimmed.endsWith(')');
                        const isSectionHeader = trimmed === 'RINCIAN KEHADIRAN' || trimmed === 'RINCIAN PENGGAJIAN' || trimmed === 'SLIP GAJI KARYAWAN' || trimmed === 'Tanda Tangan / Penerima' || trimmed === (storeName || 'ALFAZA CELL').toUpperCase();
                        const isCenter = isSignature || isSectionHeader || (line.startsWith('   ') && !line.includes('Rp ') && !line.trimEnd().endsWith('hari'));

                        if (isCenter) {
                          const isStoreOrTitle = trimmed === 'SLIP GAJI KARYAWAN' || trimmed === (storeName || 'ALFAZA CELL').toUpperCase();
                          return (
                            <div 
                              key={idx} 
                              className={cn(
                                "text-center uppercase tracking-wide",
                                isStoreOrTitle ? "font-black text-slate-900 text-[11px] leading-tight py-0.5" : 
                                isSectionHeader ? "font-black text-slate-800 text-[10px] my-1" :
                                isSignature ? "font-black text-slate-900 text-[10px] mt-2.5" : "font-semibold text-slate-500 text-[9px] py-0.5"
                              )}
                            >
                              {trimmed}
                            </div>
                          );
                        }

                        // Two-column Left - Right split
                        const parts = trimmed.split(/\s{2,}/);
                        if (parts.length >= 2) {
                          const left = parts[0].trim();
                          const right = parts.slice(1).join(' ').trim();
                          const isTotal = left.toUpperCase().includes('TOTAL');

                          return (
                            <div 
                              key={idx} 
                              className={cn(
                                "flex justify-between items-center text-[10.5px] leading-tight py-0.5",
                                isTotal ? "font-black text-slate-900 text-[11.5px] py-0.5" : "text-slate-800 font-semibold"
                              )}
                            >
                              <span className={cn("text-left shrink-0", isTotal ? "text-slate-900 font-black" : "text-slate-600 font-bold")}>
                                {left}
                              </span>
                              <span className={cn("text-right tabular-nums", isTotal ? "text-slate-900 font-black text-[12px]" : "font-black text-slate-900")}>
                                {right}
                              </span>
                            </div>
                          );
                        }

                        // Single line (e.g. Catatan atau Keterangan Potongan 2-baris)
                        const isPotonganHeader = trimmed.startsWith('Potongan (');
                        return (
                          <div 
                            key={idx} 
                            className={cn(
                              "text-left leading-tight py-0.5 break-words",
                              isPotonganHeader 
                                ? "text-[10px] text-slate-800 font-bold" 
                                : "text-[9.5px] text-slate-700 font-medium"
                            )}
                          >
                            {trimmed}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="w-full bg-white p-3 rounded-xl border border-dashed border-slate-300 shadow-inner overflow-x-auto text-left">
                    <pre className="font-mono text-[10px] leading-tight text-slate-800 whitespace-pre select-all">
                      {reviewReceiptText}
                    </pre>
                  </div>
                )}
              </div>

              {/* Checkbox Auto-Print Toggle */}
              <label className="flex items-center gap-2 cursor-pointer bg-slate-50 p-2 rounded-xl border border-slate-200 select-none">
                <input
                  type="checkbox"
                  checked={autoPrintSetting}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAutoPrintSetting(checked);
                    localStorage.setItem('auto_print_gaji', String(checked));
                  }}
                  className="w-3.5 h-3.5 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                />
                <div className="text-left">
                  <span className="text-[9.5px] font-black text-slate-800 uppercase tracking-wide block leading-none">
                    Cetak Otomatis Selanjutnya
                  </span>
                  <span className="text-[8px] text-slate-400 font-medium block mt-0.5">
                    Langsung cetak ke printer bluetooth tanpa buka review struk
                  </span>
                </div>
              </label>
            </div>

            {/* Modal Footer */}
            <div className="px-3.5 sm:px-4 py-2.5 border-t border-slate-100 bg-slate-50/90 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setReviewReceiptText(null)}
                className="px-3 sm:px-3.5 py-2 text-[11px] sm:text-xs font-bold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
              >
                Tutup
              </button>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={handleShareReceiptPhoto}
                  className="px-3 sm:px-3.5 py-2 text-[11px] sm:text-xs font-black text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition-all shadow-2xs active:scale-95 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title="Bagikan struk gaji sebagai foto"
                >
                  <i className="fa-solid fa-share-nodes text-xs"></i>
                  <span>Bagikan</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    executePrintReceipt(reviewReceiptText);
                    setReviewReceiptText(null);
                  }}
                  className="px-3.5 sm:px-4 py-2 text-[11px] sm:text-xs font-black text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-all shadow-sm active:scale-95 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <i className="fa-solid fa-print text-xs"></i>
                  <span>Cetak Struk Sekarang</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT RIWAYAT GAJIH */}
      {editingGaji && (
        <div
          className="fixed inset-0 z-[260] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => setEditingGaji(null)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-emerald-50/60 to-white">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center text-sm shadow-xs">
                  <i className="fa-solid fa-pen-to-square"></i>
                </div>
                <div>
                  <h3 className="font-black text-slate-900 text-sm leading-tight">Edit Riwayat Gajih</h3>
                  <p className="text-[10px] text-slate-500 font-bold mt-0.5">Koreksi data gaji tersimpan</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingGaji(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                <i className="fa-solid fa-xmark text-sm"></i>
              </button>
            </div>

            <div className="p-4 space-y-3 text-left">
              <div>
                <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider block mb-1">Kasir</label>
                <div className="relative">
                  <select
                    value={editingGaji.kasir_id}
                    onChange={e => setEditingGaji(prev => prev ? { ...prev, kasir_id: e.target.value } : null)}
                    className="w-full text-xs p-2.5 pr-8 rounded-xl border border-slate-200 font-bold bg-white outline-none focus:border-emerald-500 appearance-none cursor-pointer"
                  >
                    {kasirArr.map(([id, k]) => <option key={id} value={id}>{k.name.toUpperCase()}</option>)}
                  </select>
                  <i className="fa-solid fa-chevron-down absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 pointer-events-none"></i>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider block mb-1">Tanggal</label>
                  <input
                    type="date"
                    value={editingGaji.tanggal}
                    onChange={e => setEditingGaji(prev => prev ? { ...prev, tanggal: e.target.value } : null)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 font-bold bg-white outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider block mb-1">Total Diterima</label>
                  <div className="relative">
                    <span className="absolute left-2.5 top-2.5 text-xs font-bold text-gray-400">Rp</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={editingGaji.nominal}
                      onChange={e => setEditingGaji(prev => prev ? { ...prev, nominal: formatNum(e.target.value) } : null)}
                      className="w-full text-xs py-2.5 pl-8 pr-2 rounded-xl border border-slate-200 font-black bg-white outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider block mb-1">Rincian / Keterangan</label>
                <textarea
                  rows={3}
                  value={editingGaji.keterangan}
                  onChange={e => setEditingGaji(prev => prev ? { ...prev, keterangan: e.target.value } : null)}
                  className="w-full text-[11px] p-2.5 rounded-xl border border-slate-200 font-medium bg-slate-50 focus:bg-white outline-none focus:border-emerald-500 resize-y"
                />
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSavingGajiEdit}
                onClick={() => setEditingGaji(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSavingGajiEdit}
                onClick={handleSaveEditGaji}
                className="px-4 py-2 text-xs font-black text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-all shadow-sm active:scale-95 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSavingGajiEdit ? (
                  <i className="fa-solid fa-circle-notch fa-spin text-xs"></i>
                ) : (
                  <i className="fa-solid fa-check text-xs"></i>
                )}
                <span>Simpan Perubahan</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const PengaturanPanel: React.FC<{ 
  transactions: Transaction[], 
  absensiList?: any[],
  storeName?: string,
  showToast: (m: string) => void,
  onConfirm: (t: string, m: string, c: () => void) => void,
  activeStoreId: string,
  onSaveCashierSelf?: (username: string, updatedAccount: { name: string, pin: string, [key: string]: any }) => Promise<void>,
  kasirList?: Record<string, KasirAccount>,
  userId?: string,
  googleEmail?: string,
  stores?: Store[],
  onUploadToCloud?: () => Promise<void>,
  onDownloadFromCloud?: (silent?: boolean) => Promise<void>,
  onOpenCustomAplikasi?: () => void
}> = (panelProps) => <OwnerSettingsPanel {...panelProps} />;

// Extra panels removed to resolve duplicate declaration error

export interface Catatan {
  id: string;
  store_id: string;
  judul: string;
  isi: string;
  kategori: string;
  tanggal: string;
  selesai: boolean;
  favorit?: boolean;
  foto?: string;
  created_at?: string;
  updated_at?: string;
}

const CatatanPanel: React.FC<{
  showToast: (m: string) => void;
  onConfirm: (t: string, m: string, c: () => void) => void;
  activeStoreId?: string;
  isPc?: boolean;
  storeLabel?: string;
}> = ({ showToast, onConfirm, activeStoreId = 'all', isPc = false, storeLabel }) => {
  const [catatanList, setCatatanList] = useState<Catatan[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [detailCatatan, setDetailCatatan] = useState<Catatan | null>(null);
  const [activeFolder, setActiveFolder] = useState<'semua' | 'favorit' | 'done'>('semua');

  // Modal Buat Catatan Baru
  const [isModalBaruOpen, setIsModalBaruOpen] = useState(false);
  const [baruJudul, setBaruJudul] = useState('');
  const [baruIsi, setBaruIsi] = useState('');
  const [baruKategori, setBaruKategori] = useState('Penting');
  const [baruFavorit, setBaruFavorit] = useState(false);
  const [baruFoto, setBaruFoto] = useState('');

  // Modal Edit Catatan
  const [modalEditCatatan, setModalEditCatatan] = useState<Catatan | null>(null);
  const [editJudul, setEditJudul] = useState('');
  const [editIsi, setEditIsi] = useState('');
  const [editKategori, setEditKategori] = useState('Penting');
  const [editFavorit, setEditFavorit] = useState(false);
  const [editFoto, setEditFoto] = useState('');

  // Modal Lightbox Foto Layar Penuh
  const [lightboxFotoUrl, setLightboxFotoUrl] = useState<string | null>(null);

  // Bagikan Sebagai Foto (Capture Element Ref)
  const shareCardRef = React.useRef<HTMLDivElement>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [shareNoteData, setShareNoteData] = useState<Catatan | null>(null);

  // File Input Refs
  const fileInputBaruRef = React.useRef<HTMLInputElement>(null);
  const fileInputEditRef = React.useRef<HTMLInputElement>(null);

  const targetSid = activeStoreId && activeStoreId !== 'all' ? activeStoreId : 'all';

  // 1. Memuat Catatan Langsung Online dari Supabase
  const loadOnlineNotes = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    else setIsSyncing(true);

    try {
      // Ambil SEMUA catatan dari tabel online Supabase owner_notes
      const { data: sqlNotes, error: sqlErr } = await supabase
        .from('owner_notes')
        .select('*')
        .order('tanggal', { ascending: false });

      if (sqlErr) {
        console.warn("Gagal memuat owner_notes dari Supabase:", sqlErr.message);
        const local = localStorage.getItem('alphaPro_global_catatanOwner') || localStorage.getItem(`alphaPro_${targetSid}_catatan_owner`);
        if (local) {
          try {
            setCatatanList(JSON.parse(local));
          } catch (_) {}
        }
      } else if (Array.isArray(sqlNotes)) {
        const mapped: Catatan[] = sqlNotes.map((item: any) => ({
          id: String(item.id),
          store_id: item.store_id || 'all',
          judul: item.judul || '',
          isi: item.isi || '',
          kategori: item.kategori || 'Penting',
          tanggal: item.tanggal || new Date().toISOString(),
          selesai: !!item.selesai,
          favorit: !!item.favorit,
          foto: item.foto || ''
        }));
        setCatatanList(mapped);

        // Cache lokal untuk cadangan
        localStorage.setItem(`alphaPro_${targetSid}_catatan_owner`, JSON.stringify(mapped));
        localStorage.setItem('alphaPro_global_catatanOwner', JSON.stringify(mapped));
      }
    } catch (err: any) {
      console.warn("Fetch notes exception:", err?.message || err);
      const local = localStorage.getItem('alphaPro_global_catatanOwner');
      if (local) {
        try { setCatatanList(JSON.parse(local)); } catch (_) {}
      }
    } finally {
      setIsLoading(false);
      setIsSyncing(false);
    }
  }, [targetSid]);

  // Efek inisialisasi & Realtime Supabase (tanpa loop rekursif)
  useEffect(() => {
    loadOnlineNotes();

    const channel = supabase
      .channel('realtime_owner_notes_channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'owner_notes' }, () => {
        loadOnlineNotes(true);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadOnlineNotes]);

  // Helper hitung perkiraan ukuran Base64 dalam KB
  const getApproxKb = (base64Str?: string) => {
    if (!base64Str) return 0;
    return Math.round((base64Str.length * 3 / 4) / 1024);
  };

  // Handle Upload & Kompresi Foto Otomatis sebelum simpan ke database
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>, isEdit: boolean) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      return showToast('Format file harus berupa gambar/foto');
    }

    try {
      showToast('Mengompres foto agar sangat ringan...');
      const compressed = await compressImage(file, 720, 720, 0.6);
      const kb = getApproxKb(compressed);

      if (isEdit) {
        setEditFoto(compressed);
      } else {
        setBaruFoto(compressed);
      }
      showToast(`Foto berhasil dikompres super ringan (${kb} KB) ✓`);
    } catch (err: any) {
      showToast('Gagal memproses foto: ' + (err?.message || 'Error'));
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  // 2. Simpan Catatan Baru ke Supabase Online
  const handleSimpanBaru = async () => {
    if (!baruJudul.trim() || !baruIsi.trim()) {
      return showToast('Judul dan rincian catatan harus diisi!');
    }

    const baru: Catatan = {
      id: `note_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      store_id: targetSid,
      judul: baruJudul.trim(),
      isi: baruIsi.trim(),
      kategori: baruKategori,
      tanggal: new Date().toISOString(),
      selesai: false,
      favorit: baruFavorit,
      foto: baruFoto || undefined
    };

    setCatatanList(prev => {
      const next = [baru, ...prev];
      localStorage.setItem('alphaPro_global_catatanOwner', JSON.stringify(next));
      return next;
    });
    setIsModalBaruOpen(false);
    setBaruJudul('');
    setBaruIsi('');
    setBaruKategori('Penting');
    setBaruFavorit(false);
    setBaruFoto('');
    showToast('Menyimpan ke cloud Supabase...');

    try {
      const { error } = await supabase.from('owner_notes').insert({
        id: baru.id,
        store_id: baru.store_id,
        judul: baru.judul,
        isi: baru.isi,
        kategori: baru.kategori,
        tanggal: baru.tanggal,
        selesai: baru.selesai,
        favorit: baru.favorit,
        foto: baru.foto || null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
      if (error) {
        console.error('Supabase insert error:', error);
        showToast('Catatan tersimpan lokal (Gagal cloud: ' + error.message + ')');
      } else {
        showToast('Catatan berhasil disimpan online ✓');
      }
    } catch (err: any) {
      console.warn('Network catch error:', err);
      showToast('Catatan tersimpan di perangkat ✓');
    }
  };

  // Buka Modal Edit
  const openEditModal = (c: Catatan) => {
    setModalEditCatatan(c);
    setEditJudul(c.judul);
    setEditIsi(c.isi);
    setEditKategori(c.kategori);
    setEditFavorit(!!c.favorit);
    setEditFoto(c.foto || '');
  };

  // 3. Simpan Perubahan Edit ke Supabase Online
  const handleSimpanEdit = async () => {
    if (!modalEditCatatan) return;
    if (!editJudul.trim() || !editIsi.trim()) {
      return showToast('Judul dan isi catatan tidak boleh kosong!');
    }

    const updatedItem: Catatan = {
      ...modalEditCatatan,
      judul: editJudul.trim(),
      isi: editIsi.trim(),
      kategori: editKategori,
      favorit: editFavorit,
      foto: editFoto || undefined,
      updated_at: new Date().toISOString()
    };

    // Update UI seketika & simpan ke cache lokal
    setCatatanList(prev => {
      const next = prev.map(c => c.id === updatedItem.id ? updatedItem : c);
      localStorage.setItem('alphaPro_global_catatanOwner', JSON.stringify(next));
      return next;
    });
    setModalEditCatatan(null);
    showToast('Memperbarui catatan ke cloud Supabase...');

    try {
      const payload = {
        id: updatedItem.id,
        store_id: updatedItem.store_id || 'all',
        judul: updatedItem.judul,
        isi: updatedItem.isi,
        kategori: updatedItem.kategori,
        tanggal: updatedItem.tanggal ? new Date(updatedItem.tanggal).toISOString() : new Date().toISOString(),
        selesai: !!updatedItem.selesai,
        favorit: !!updatedItem.favorit,
        foto: updatedItem.foto || null,
        updated_at: new Date().toISOString()
      };

      const { error } = await supabase.from('owner_notes').upsert(payload);
      if (error) {
        console.error('Supabase upsert error:', error);
        showToast('Catatan diperbarui lokal (Cloud error: ' + error.message + ')');
      } else {
        showToast('Catatan berhasil diperbarui di cloud ✓');
      }
    } catch (err: any) {
      console.warn('Network catch error:', err);
      showToast('Catatan diperbarui di perangkat ✓');
    }
  };

  // 4. Toggle Tampil / Sembunyikan (Tombol Tampil/Sembunyikan)
  const toggleSelesai = async (c: Catatan) => {
    const nextSelesai = !c.selesai;
    setCatatanList(prev => {
      const next = prev.map(item => item.id === c.id ? { ...item, selesai: nextSelesai } : item);
      localStorage.setItem('alphaPro_global_catatanOwner', JSON.stringify(next));
      return next;
    });
    showToast(nextSelesai ? 'Catatan disembunyikan (masuk ke Ceklis Done) ✓' : 'Catatan kembali ditampilkan di Semua Aktif ✓');

    try {
      await supabase.from('owner_notes').update({
        selesai: nextSelesai,
        updated_at: new Date().toISOString()
      }).eq('id', c.id);
    } catch (_) {}
  };

  // 5. Hapus Catatan Permanen (Dari dalam Modal Edit)
  const hapusCatatan = (id: string) => {
    onConfirm('HAPUS CATATAN', 'Apakah Anda yakin ingin menghapus catatan ini secara permanen dari server online?', async () => {
      setCatatanList(prev => {
        const next = prev.filter(c => c.id !== id);
        localStorage.setItem('alphaPro_global_catatanOwner', JSON.stringify(next));
        return next;
      });
      if (modalEditCatatan?.id === id) {
        setModalEditCatatan(null);
      }
      showToast('Menghapus dari cloud...');

      try {
        const { error } = await supabase.from('owner_notes').delete().eq('id', id);
        if (error) throw error;
        showToast('Catatan berhasil dihapus dari cloud ✓');
      } catch (err: any) {
        showToast('Catatan dihapus dari perangkat ✓');
      }
    });
  };

  // 6. Salin Catatan ke Clipboard (Dari dalam Modal Edit)
  const copyCatatan = async (c: Catatan) => {
    const statusText = c.selesai ? '[CEKLIS DONE / DISEMBUNYIKAN]' : '[SEMUA AKTIF]';
    const text = `*${c.judul.toUpperCase()}* ${statusText}\nKategori: ${c.kategori}\nTanggal: ${new Date(c.tanggal).toLocaleDateString('id-ID', { dateStyle: 'long' })}\n\n${c.isi}`;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        showToast('Rincian catatan berhasil disalin ke clipboard ✓');
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand('copy');
        textArea.remove();
        showToast('Rincian catatan berhasil disalin ke clipboard ✓');
      }
    } catch (_) {
      showToast('Gagal menyalin teks catatan');
    }
  };

  // 7. Bagikan Catatan Menjadi Foto / Gambar
  const handleBagikanFoto = async (c: Catatan) => {
    setShareNoteData(c);
    setIsSharing(true);
    showToast('Merender gambar catatan...');

    setTimeout(async () => {
      try {
        if (!shareCardRef.current) {
          throw new Error('Elemen render gambar tidak ditemukan');
        }

        const html2canvasModule = await import('html2canvas');
        const html2canvas = html2canvasModule.default;
        const canvas = await html2canvas(shareCardRef.current, {
          scale: 2.5,
          useCORS: true,
          backgroundColor: '#ffffff'
        });

        const filename = `catatan-owner-${c.judul.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 20)}-${Date.now()}.jpg`;
        const { Capacitor } = await import('@capacitor/core');

        if (Capacitor.isNativePlatform()) {
          const { Filesystem, Directory } = await import('@capacitor/filesystem');
          const { Share } = await import('@capacitor/share');

          const base64Data = canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
          const result = await Filesystem.writeFile({
            path: filename,
            data: base64Data,
            directory: Directory.Cache
          });

          await Share.share({
            title: `Catatan Owner: ${c.judul}`,
            text: `${c.judul} - ${c.isi.substring(0, 80)}...`,
            url: result.uri
          });
          showToast('Gambar siap dibagikan ✓');
        } else {
          canvas.toBlob((blob) => {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('Foto catatan berhasil diunduh ke perangkat ✓');
          }, 'image/jpeg', 0.95);
        }
      } catch (err: any) {
        showToast('Gagal memproses gambar: ' + (err?.message || 'Error'));
      } finally {
        setIsSharing(false);
      }
    }, 250);
  };

  // Helper Ikon & Warna Kategori
  const getCatStyle = (kat: string) => {
    switch (kat) {
      case 'Belanja': return { icon: 'fa-cart-shopping', color: 'bg-blue-50 text-blue-600 border-blue-200' };
      case 'Ide': return { icon: 'fa-lightbulb', color: 'bg-amber-50 text-amber-600 border-amber-200' };
      case 'Keuangan': return { icon: 'fa-money-bill-wave', color: 'bg-emerald-50 text-emerald-600 border-emerald-200' };
      case 'Pribadi': return { icon: 'fa-user-lock', color: 'bg-purple-50 text-purple-600 border-purple-200' };
      default: return { icon: 'fa-triangle-exclamation', color: 'bg-rose-50 text-rose-600 border-rose-200' };
    }
  };

  // Filter 3 Kolom
  // 1. Catatan Biasa / Semua Aktif (belum diceklis, dibedakan icon favorit jika favorit)
  const catatanBiasaList = catatanList.filter(c => !c.selesai);
  // 2. Catatan Favorit Aktif
  const catatanFavoritList = catatanList.filter(c => c.favorit && !c.selesai);
  // 3. Catatan Selesai / Tersembunyi (Ceklis Done)
  const catatanSelesaiList = catatanList.filter(c => c.selesai);

  // Render Tabel Catatan (Mode Tabel Rapi)
  const renderCatatanTable = (items: Catatan[], emptyMessage: string) => {
    if (items.length === 0) {
      return (
        <div className="py-8 px-4 text-center bg-white rounded-2xl border border-dashed border-slate-200 text-slate-400 text-xs font-semibold">
          {emptyMessage}
        </div>
      );
    }

    return (
      <div className="overflow-x-auto rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black text-slate-500 uppercase tracking-wider">
              <th className="py-2 px-1.5 w-7 text-center">No</th>
              <th className="py-2 px-2">Catatan & Rincian</th>
              <th className="py-2 px-1.5 w-[88px] sm:w-24 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {items.map((c, idx) => {
              const cat = getCatStyle(c.kategori);

              return (
                <tr
                  key={c.id}
                  className={cn(
                    "transition-colors hover:bg-slate-50/80",
                    c.selesai
                      ? "bg-slate-50/50"
                      : c.favorit
                      ? "bg-amber-50/25"
                      : "bg-white"
                  )}
                >
                  {/* Kolom 1: No Urut */}
                  <td className="py-2.5 px-1 text-center align-top">
                    <div className="flex flex-col items-center justify-center gap-1">
                      <span className="font-black text-xs text-slate-400">
                        {idx + 1}
                      </span>
                      {c.favorit && (
                        <i className="fa-solid fa-star text-[9px] text-amber-500" title="Catatan Favorit"></i>
                      )}
                    </div>
                  </td>

                  {/* Kolom 2: Catatan, Rincian, Kategori & Foto */}
                  <td className="py-2.5 px-2 align-top space-y-1.5 min-w-0">
                    {/* Header Baris: Kategori & Tanggal (Tanda Lunas dihapus sesuai permintaan) */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={cn("text-[8.5px] font-bold px-1.5 py-0.5 rounded-md border flex items-center gap-1", cat.color)}>
                        <i className={`fa-solid ${cat.icon} text-[7.5px]`}></i>
                        <span>{c.kategori}</span>
                      </span>

                      {c.favorit && (
                        <span className="bg-amber-100 text-amber-800 text-[8.5px] font-bold px-1.5 py-0.5 rounded-md border border-amber-300 flex items-center gap-1">
                          <i className="fa-solid fa-star text-[7.5px] text-amber-500"></i>
                          <span>Favorit</span>
                        </span>
                      )}

                      <span className="text-[9.5px] font-medium text-slate-400 ml-auto whitespace-nowrap">
                        {new Date(c.tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                      </span>
                    </div>

                    {/* Judul Catatan */}
                    <h4
                      onClick={() => setDetailCatatan(c)}
                      className={cn(
                        "font-black text-sm tracking-tight leading-snug break-words cursor-pointer hover:text-amber-600 transition-colors",
                        c.selesai ? "text-slate-400 line-through" : "text-slate-800"
                      )}
                      title="Ketuk untuk buka popup rincian"
                    >
                      {c.judul}
                    </h4>

                    {/* Isi Rincian (Ringkas — Ketuk untuk buka Popup) */}
                    <div
                      onClick={() => setDetailCatatan(c)}
                      className={cn(
                        "text-xs leading-relaxed cursor-pointer break-words line-clamp-2",
                        c.selesai ? "text-slate-400 line-through font-normal" : "text-slate-600 font-medium"
                      )}
                      title="Ketuk untuk buka popup rincian"
                    >
                      {c.isi}
                    </div>

                    <button
                      type="button"
                      onClick={() => setDetailCatatan(c)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 text-[10px] font-bold transition-all active:scale-95"
                    >
                      <i className="fa-solid fa-up-right-from-square text-[8.5px]"></i>
                      <span>Detail Rincian</span>
                    </button>

                    {/* Thumbnail Foto (jika ada) */}
                    {c.foto && (
                      <div className="pt-1 flex items-center gap-2">
                        <div
                          onClick={() => setLightboxFotoUrl(c.foto || null)}
                          className="w-11 h-11 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 cursor-pointer shrink-0 hover:scale-105 transition-transform"
                          title="Ketuk untuk memperbesar foto"
                        >
                          <img src={c.foto} alt="Lampiran" className="w-full h-full object-cover" />
                        </div>
                        <span 
                          onClick={() => setLightboxFotoUrl(c.foto || null)}
                          className="text-[10px] text-amber-600 font-bold cursor-pointer hover:underline flex items-center gap-1"
                        >
                          <i className="fa-solid fa-camera"></i>
                          <span>Lihat Foto ({getApproxKb(c.foto)} KB)</span>
                        </span>
                      </div>
                    )}
                  </td>

                  {/* Kolom 3: Dua Tombol Aksi (Tampil/Sembunyikan & Edit) */}
                  <td className="py-2.5 px-1.5 align-top text-center">
                    <div className="flex flex-col gap-1.5 w-full">
                      {/* Tombol 1: Tampil / Sembunyikan */}
                      <button
                        type="button"
                        onClick={() => toggleSelesai(c)}
                        className={cn(
                          "w-full py-1.5 px-2 rounded-lg font-bold text-[10px] flex items-center justify-center gap-1 transition-all active:scale-95 whitespace-nowrap",
                          c.selesai
                            ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white border border-emerald-200"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200"
                        )}
                        title={c.selesai ? "Tampilkan kembali ke Semua Aktif" : "Sembunyikan catatan (masuk ke Ceklis Done)"}
                      >
                        <i className={cn("fa-solid text-[9px]", c.selesai ? "fa-eye" : "fa-eye-slash")}></i>
                        <span>{c.selesai ? 'Tampilkan' : 'Sembunyikan'}</span>
                      </button>

                      {/* Tombol 2: Edit */}
                      <button
                        type="button"
                        onClick={() => openEditModal(c)}
                        className="w-full py-1.5 px-2 rounded-lg font-bold text-[10px] flex items-center justify-center gap-1 transition-all active:scale-95 bg-amber-50 text-amber-700 hover:bg-amber-600 hover:text-white border border-amber-200/80 whitespace-nowrap"
                        title="Edit rincian, kelola foto, salin & bagikan"
                      >
                        <i className="fa-solid fa-pen-to-square text-[9px]"></i>
                        <span>Edit</span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-3 pb-16">
      {/* Hidden File Input untuk Unggah Foto */}
      <input
        ref={fileInputBaruRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFileChange(e, false)}
      />
      <input
        ref={fileInputEditRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFileChange(e, true)}
      />

      {/* Header Aksi Atas: Buat Catatan Baru, Status Cloud Sync, & Refresh (Rapi, Tidak Terpotong) */}
      <div className="flex flex-col gap-2.5 bg-white p-2.5 rounded-2xl border border-slate-100 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-sm shrink-0">
              <i className="fa-solid fa-clipboard-list text-base"></i>
            </div>
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="font-black text-xs sm:text-sm text-slate-800 uppercase tracking-tight">CATATAN OWNER</h3>
                <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
                  Cloud
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-bold">
                Toko: <span className="text-slate-600 uppercase font-black">{storeLabel || targetSid}</span>
                {isSyncing && <span className="ml-2 text-amber-500 font-black animate-pulse">Menyinkronkan...</span>}
              </p>
            </div>
          </div>

          {/* Tombol Reload Data */}
          <button
            type="button"
            onClick={() => loadOnlineNotes(false)}
            disabled={isLoading || isSyncing}
            className="p-2 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 active:scale-90 transition-all font-bold text-xs shrink-0"
            title="Muat Ulang Data Online"
          >
            <i className={cn("fa-solid fa-rotate", (isLoading || isSyncing) && "animate-spin text-amber-500")}></i>
          </button>
        </div>

        {/* Tombol Buat Catatan Baru (Lebar Penuh, Tidak Akan Terpotong di HP!) */}
        <button
          type="button"
          onClick={() => {
            setBaruJudul('');
            setBaruIsi('');
            setBaruKategori('Penting');
            setBaruFavorit(false);
            setBaruFoto('');
            setIsModalBaruOpen(true);
          }}
          className="w-full bg-gradient-to-r from-amber-500 to-orange-500 text-white py-2.5 px-4 rounded-xl font-black text-xs uppercase tracking-wider shadow-sm shadow-amber-200 active:scale-98 transition-all flex items-center justify-center gap-2"
        >
          <i className="fa-solid fa-plus text-xs"></i>
          <span>+ Buat Catatan Baru</span>
        </button>
      </div>

      {/* ======================================================== */}
      {/* 3 PILIHAN FOLDER MENYAMPING                              */}
      {/* 1. Semua Aktif                                           */}
      {/* 2. Favorit                                               */}
      {/* 3. Ceklis Done                                           */}
      {/* ======================================================== */}
      <div className="grid grid-cols-3 gap-1 sm:gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200">
        {/* 1. Folder: Semua Aktif */}
        <button
          type="button"
          onClick={() => setActiveFolder('semua')}
          className={cn(
            "py-2.5 px-1 rounded-xl text-[11px] font-black transition-all flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95",
            activeFolder === 'semua'
              ? "bg-white text-slate-800 shadow-sm border border-slate-200"
              : "text-slate-500 hover:text-slate-800"
          )}
        >
          <i className="fa-solid fa-folder-open text-[10px] text-amber-500"></i>
          <span>Semua Aktif</span>
          <span className={cn(
            "text-[9px] px-1.5 py-0.2 rounded-full font-bold",
            activeFolder === 'semua' ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-600"
          )}>
            {catatanBiasaList.length}
          </span>
        </button>

        {/* 2. Folder: Favorit */}
        <button
          type="button"
          onClick={() => setActiveFolder('favorit')}
          className={cn(
            "py-2.5 px-1 rounded-xl text-[11px] font-black transition-all flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95",
            activeFolder === 'favorit'
              ? "bg-white text-amber-600 shadow-sm border border-amber-200"
              : "text-slate-500 hover:text-slate-800"
          )}
        >
          <i className="fa-solid fa-star text-[10px] text-amber-500"></i>
          <span>Favorit</span>
          <span className={cn(
            "text-[9px] px-1.5 py-0.2 rounded-full font-bold",
            activeFolder === 'favorit' ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-600"
          )}>
            {catatanFavoritList.length}
          </span>
        </button>

        {/* 3. Folder: Ceklis Done */}
        <button
          type="button"
          onClick={() => setActiveFolder('done')}
          className={cn(
            "py-2.5 px-1 rounded-xl text-[11px] font-black transition-all flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95",
            activeFolder === 'done'
              ? "bg-white text-emerald-600 shadow-sm border border-emerald-200"
              : "text-slate-500 hover:text-slate-800"
          )}
        >
          <i className="fa-solid fa-circle-check text-[10px] text-emerald-500"></i>
          <span>Ceklis Done</span>
          <span className={cn(
            "text-[9px] px-1.5 py-0.2 rounded-full font-bold",
            activeFolder === 'done' ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"
          )}>
            {catatanSelesaiList.length}
          </span>
        </button>
      </div>

      {/* ======================================================== */}
      {/* KONTEN TABEL SESUAI FOLDER AKTIF                         */}
      {/* ======================================================== */}
      {isLoading ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-slate-100">
          <i className="fa-solid fa-spinner text-3xl text-amber-500 animate-spin mb-3"></i>
          <p className="text-xs font-black text-slate-600 uppercase tracking-wider">Memuat Catatan dari Cloud Supabase...</p>
        </div>
      ) : activeFolder === 'semua' ? (
        renderCatatanTable(catatanBiasaList, "Belum ada catatan aktif di folder Semua Aktif")
      ) : activeFolder === 'favorit' ? (
        renderCatatanTable(catatanFavoritList, "Belum ada catatan favorit. Beri tanda bintang ⭐ saat buat/edit catatan.")
      ) : (
        renderCatatanTable(catatanSelesaiList, "Belum ada catatan di folder Ceklis Done")
      )}

      {/* ======================================================== */}
      {/* POPUP MODAL: BUAT CATATAN BARU                           */}
      {/* Diatur posisinya lebih tinggi dengan pb-20 agar tidak     */}
      {/* bertabrakan atau terlindung oleh navbar bawah             */}
      {/* ======================================================== */}
      {isModalBaruOpen && (
        <div className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 pt-3 sm:pt-6 pb-20 sm:pb-24 animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[calc(100vh-80px)] sm:max-h-[82vh] border border-slate-100">
            {/* Header Modal */}
            <div className="p-3.5 sm:p-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-amber-500 to-orange-500 text-white shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                  <i className="fa-solid fa-plus text-xs"></i>
                </div>
                <div>
                  <h3 className="font-black text-xs sm:text-sm tracking-wide uppercase">BUAT CATATAN OWNER</h3>
                  <p className="text-[8.5px] text-white/80 font-bold uppercase">Disimpan langsung ke Cloud Supabase</p>
                </div>
              </div>

              {/* Toggle Favorit Star */}
              <button
                type="button"
                onClick={() => setBaruFavorit(!baruFavorit)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all",
                  baruFavorit ? "bg-amber-400 text-amber-950 shadow-md" : "bg-white/20 text-white hover:bg-white/30"
                )}
                title="Tandai sebagai Favorit"
              >
                <i className={cn("fa-solid fa-star", baruFavorit ? "text-amber-900" : "text-white")}></i>
                <span>{baruFavorit ? 'Favorit ⭐' : 'Jadikan Favorit'}</span>
              </button>
            </div>

            {/* Body Form */}
            <div className="p-3.5 sm:p-4 overflow-y-auto space-y-3 custom-scrollbar flex-1">
              {/* Judul Catatan */}
              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1">Judul Catatan</label>
                <input
                  type="text"
                  placeholder="Contoh: Belanja Stok Voucher & Perdana"
                  value={baruJudul}
                  onChange={e => setBaruJudul(e.target.value)}
                  className="w-full text-xs p-2.5 sm:p-3 rounded-2xl border border-slate-200 font-bold bg-slate-50 focus:bg-white focus:border-amber-500 outline-none transition-all"
                />
              </div>

              {/* Kategori Catatan */}
              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1">Kategori</label>
                <div className="grid grid-cols-5 gap-1.5">
                  {['Penting', 'Belanja', 'Ide', 'Keuangan', 'Pribadi'].map(kat => (
                    <button
                      type="button"
                      key={kat}
                      onClick={() => setBaruKategori(kat)}
                      className={cn(
                        "py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all border text-center",
                        baruKategori === kat
                          ? "bg-amber-50 border-amber-500 text-amber-700 shadow-sm"
                          : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50"
                      )}
                    >
                      {kat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Lampiran Foto */}
              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1">Lampiran Foto (Opsional)</label>
                {baruFoto ? (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 p-2 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <img src={baruFoto} alt="Lampiran" className="w-12 h-12 object-cover rounded-xl border" />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-black text-slate-800">Foto Terlampir</p>
                          <span className="text-[8px] font-black bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-md">
                            {getApproxKb(baruFoto)} KB
                          </span>
                        </div>
                        <p className="text-[8.5px] text-emerald-600 font-bold">✓ Terkompresi ringan untuk database</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputBaruRef.current?.click()}
                        className="p-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold"
                        title="Ganti Foto"
                      >
                        <i className="fa-solid fa-camera"></i>
                      </button>
                      <button
                        type="button"
                        onClick={() => setBaruFoto('')}
                        className="p-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-600 text-xs font-bold"
                        title="Hapus Foto"
                      >
                        <i className="fa-solid fa-trash-can"></i>
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputBaruRef.current?.click()}
                    className="w-full py-2.5 px-3 border-2 border-dashed border-slate-200 hover:border-amber-400 rounded-2xl bg-slate-50 hover:bg-amber-50/50 flex items-center justify-center gap-2 text-slate-500 hover:text-amber-700 transition-all font-bold text-xs"
                  >
                    <i className="fa-solid fa-camera text-amber-500"></i>
                    <span>+ Tambah Foto Bukti / Dokumen Penting</span>
                  </button>
                )}
              </div>

              {/* Isi Rincian Catatan */}
              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1">Isi Rincian Catatan</label>
                <textarea
                  placeholder="Ketik rincian pengingat atau daftar di sini..."
                  value={baruIsi}
                  onChange={e => setBaruIsi(e.target.value)}
                  rows={3}
                  className="w-full text-xs p-2.5 sm:p-3 rounded-2xl border border-slate-200 font-bold bg-slate-50 focus:bg-white focus:border-amber-500 outline-none resize-none transition-all min-h-[70px]"
                ></textarea>
              </div>
            </div>

            {/* Footer Modal */}
            <div className="p-3 sm:p-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsModalBaruOpen(false)}
                className="px-3.5 py-2 rounded-xl font-black text-xs text-slate-500 hover:bg-slate-200 active:scale-95 transition-all"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSimpanBaru}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-xl font-black text-xs uppercase tracking-wider shadow-md shadow-emerald-200 active:scale-95 transition-all flex items-center gap-1.5"
              >
                <i className="fa-solid fa-floppy-disk"></i>
                <span>Simpan ke Cloud</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* POPUP MODAL: EDIT CATATAN OWNER (PUSAT KONTROL)         */}
      {/* Diatur posisinya lebih tinggi dengan pb-20 agar tidak     */}
      {/* bertabrakan atau terlindung oleh navbar bawah             */}
      {/* ======================================================== */}
      {modalEditCatatan && (
        <div className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 pt-3 sm:pt-6 pb-20 sm:pb-24 animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[calc(100vh-80px)] sm:max-h-[82vh] border border-slate-100">
            {/* Header Modal Edit */}
            <div className="p-3.5 sm:p-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-amber-600 to-orange-600 text-white shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                  <i className="fa-solid fa-pen-to-square text-xs"></i>
                </div>
                <div>
                  <h3 className="font-black text-xs sm:text-sm tracking-wide uppercase">EDIT CATATAN OWNER</h3>
                  <p className="text-[8.5px] text-white/80 font-bold uppercase">
                    ID: {modalEditCatatan.id.substring(0, 14)}...
                  </p>
                </div>
              </div>

              {/* Toggle Favorit Star */}
              <button
                type="button"
                onClick={() => setEditFavorit(!editFavorit)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all",
                  editFavorit ? "bg-amber-400 text-amber-950 shadow-md" : "bg-white/20 text-white hover:bg-white/30"
                )}
                title="Tandai sebagai Favorit"
              >
                <i className={cn("fa-solid fa-star", editFavorit ? "text-amber-900" : "text-white")}></i>
                <span>{editFavorit ? 'Favorit ⭐' : 'Jadikan Favorit'}</span>
              </button>
            </div>

            {/* Body Form Edit */}
            <div className="p-3.5 sm:p-4 overflow-y-auto space-y-3 custom-scrollbar flex-1">
              {/* Judul Catatan */}
              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1">Judul Catatan</label>
                <input
                  type="text"
                  value={editJudul}
                  onChange={e => setEditJudul(e.target.value)}
                  className="w-full text-xs p-2.5 sm:p-3 rounded-2xl border border-slate-200 font-bold bg-slate-50 focus:bg-white focus:border-amber-500 outline-none transition-all"
                />
              </div>

              {/* Kategori Catatan */}
              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1">Kategori</label>
                <div className="grid grid-cols-5 gap-1.5">
                  {['Penting', 'Belanja', 'Ide', 'Keuangan', 'Pribadi'].map(kat => (
                    <button
                      type="button"
                      key={kat}
                      onClick={() => setEditKategori(kat)}
                      className={cn(
                        "py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all border text-center",
                        editKategori === kat
                          ? "bg-amber-50 border-amber-500 text-amber-700 shadow-sm"
                          : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50"
                      )}
                    >
                      {kat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Lampiran Foto */}
              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1">Foto Terlampir</label>
                {editFoto ? (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 p-2 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <img src={editFoto} alt="Lampiran" className="w-12 h-12 object-cover rounded-xl border cursor-pointer" onClick={() => setLightboxFotoUrl(editFoto)} />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-black text-slate-800">Foto Terlampir</p>
                          <span className="text-[8px] font-black bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-md">
                            {getApproxKb(editFoto)} KB
                          </span>
                        </div>
                        <p className="text-[8.5px] text-emerald-600 font-bold">✓ Terkompresi ringan untuk database</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputEditRef.current?.click()}
                        className="p-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold"
                        title="Ganti Foto"
                      >
                        <i className="fa-solid fa-camera"></i>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditFoto('')}
                        className="p-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-600 text-xs font-bold"
                        title="Hapus Foto"
                      >
                        <i className="fa-solid fa-trash-can"></i>
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputEditRef.current?.click()}
                    className="w-full py-2.5 px-3 border-2 border-dashed border-slate-200 hover:border-amber-400 rounded-2xl bg-slate-50 hover:bg-amber-50/50 flex items-center justify-center gap-2 text-slate-500 hover:text-amber-700 transition-all font-bold text-xs"
                  >
                    <i className="fa-solid fa-camera text-amber-500"></i>
                    <span>+ Tambah Foto Bukti / Dokumen Penting</span>
                  </button>
                )}
              </div>

              {/* Isi Rincian Catatan */}
              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1">Isi Rincian Catatan</label>
                <textarea
                  value={editIsi}
                  onChange={e => setEditIsi(e.target.value)}
                  rows={3}
                  className="w-full text-xs p-2.5 sm:p-3 rounded-2xl border border-slate-200 font-bold bg-slate-50 focus:bg-white focus:border-amber-500 outline-none resize-none transition-all min-h-[70px]"
                ></textarea>
              </div>
            </div>

            {/* ======================================================== */}
            {/* ACTION FOOTER DI DALAM MODAL:                           */}
            {/* 1. HAPUS  2. SALIN  3. BAGIKAN FOTO  4. SIMPAN          */}
            {/* ======================================================== */}
            <div className="p-3 sm:p-3.5 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5">
                {/* 1. Tombol Hapus */}
                <button
                  type="button"
                  onClick={() => hapusCatatan(modalEditCatatan.id)}
                  className="p-2 sm:p-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 font-black text-[11px] sm:text-xs active:scale-95 transition-all flex items-center gap-1 border border-rose-200"
                  title="Hapus Catatan Permanen"
                >
                  <i className="fa-solid fa-trash-can text-xs"></i>
                  <span className="hidden sm:inline">Hapus</span>
                </button>

                {/* 2. Tombol Salin Teks */}
                <button
                  type="button"
                  onClick={() => copyCatatan({ ...modalEditCatatan, judul: editJudul, isi: editIsi, kategori: editKategori })}
                  className="p-2 sm:p-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-600 font-black text-[11px] sm:text-xs active:scale-95 transition-all flex items-center gap-1 border border-blue-200"
                  title="Salin Rincian Teks Catatan"
                >
                  <i className="fa-regular fa-copy text-xs"></i>
                  <span className="hidden sm:inline">Salin</span>
                </button>

                {/* 3. Tombol Bagikan Menjadi Foto */}
                <button
                  type="button"
                  disabled={isSharing}
                  onClick={() => handleBagikanFoto({ ...modalEditCatatan, judul: editJudul, isi: editIsi, kategori: editKategori, foto: editFoto, favorit: editFavorit })}
                  className="p-2 sm:p-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-black text-[11px] sm:text-xs active:scale-95 transition-all flex items-center gap-1 border border-indigo-200"
                  title="Bagikan Catatan Sebagai Gambar Foto"
                >
                  <i className={cn("fa-solid text-xs", isSharing ? "fa-spinner animate-spin" : "fa-share-nodes")}></i>
                  <span>{isSharing ? '...' : 'Bagikan'}</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setModalEditCatatan(null)}
                  className="px-3 py-2 rounded-xl font-black text-xs text-slate-500 hover:bg-slate-200 active:scale-95 transition-all"
                >
                  Tutup
                </button>

                {/* 4. Tombol Simpan Perubahan */}
                <button
                  type="button"
                  onClick={handleSimpanEdit}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 sm:px-5 py-2 rounded-xl font-black text-xs uppercase tracking-wider shadow-md shadow-emerald-200 active:scale-95 transition-all flex items-center gap-1.5"
                >
                  <i className="fa-solid fa-floppy-disk text-xs"></i>
                  <span>Simpan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL POPUP DETAIL RINCIAN CATATAN OWNER                 */}
      {/* ======================================================== */}
      {detailCatatan && createPortal(
        (() => {
          const cat = getCatStyle(detailCatatan.kategori);
          return (
            <div
              onClick={() => setDetailCatatan(null)}
              className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white w-full max-w-md max-h-[88vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-slate-100 animate-in zoom-in-95 text-left"
              >
                {/* Header */}
                <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 px-5 py-4 text-white flex items-start justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/20 text-white text-[9.5px] font-black uppercase tracking-wider">
                        <i className={`fa-solid ${cat.icon} text-[8.5px]`}></i>
                        <span>{detailCatatan.kategori}</span>
                      </span>
                      {detailCatatan.favorit && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-yellow-300/30 text-yellow-50 text-[9.5px] font-black uppercase tracking-wider">
                          <i className="fa-solid fa-star text-[8.5px]"></i>
                          <span>Favorit</span>
                        </span>
                      )}
                      {detailCatatan.selesai && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-400/30 text-white text-[9.5px] font-black uppercase tracking-wider">
                          <i className="fa-solid fa-check text-[8.5px]"></i>
                          <span>Selesai</span>
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm sm:text-base font-black tracking-tight leading-snug break-words">
                      {detailCatatan.judul}
                    </h3>
                    <p className="text-[10.5px] text-amber-100 font-bold mt-1">
                      <i className="fa-regular fa-calendar mr-1"></i>
                      {new Date(detailCatatan.tanggal).toLocaleDateString('id-ID', {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailCatatan(null)}
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors shrink-0"
                    title="Tutup popup"
                  >
                    <i className="fa-solid fa-xmark text-sm"></i>
                  </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
                  <div className="bg-slate-50 border border-slate-100 rounded-2xl p-3.5 sm:p-4">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                      Isi Rincian Catatan
                    </p>
                    <div
                      className={cn(
                        "text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words",
                        detailCatatan.selesai ? "text-slate-400 line-through" : "text-slate-700 font-medium"
                      )}
                    >
                      {detailCatatan.isi || '-'}
                    </div>
                  </div>

                  {detailCatatan.foto && (
                    <div className="bg-amber-50/40 border border-amber-100 rounded-2xl p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black text-amber-700 uppercase tracking-wider flex items-center gap-1.5">
                          <i className="fa-solid fa-image"></i> Lampiran Foto ({getApproxKb(detailCatatan.foto)} KB)
                        </span>
                        <button
                          type="button"
                          onClick={() => setLightboxFotoUrl(detailCatatan.foto || null)}
                          className="text-[10px] font-bold text-amber-600 hover:underline"
                        >
                          Perbesar 🔍
                        </button>
                      </div>
                      <img
                        src={detailCatatan.foto}
                        alt="Lampiran Catatan"
                        onClick={() => setLightboxFotoUrl(detailCatatan.foto || null)}
                        className="w-full max-h-56 object-contain rounded-xl border border-amber-200/70 bg-white cursor-pointer"
                      />
                    </div>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="bg-slate-50 px-4 py-3 border-t border-slate-100 shrink-0 space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const target = detailCatatan;
                        setDetailCatatan(null);
                        openEditModal(target);
                      }}
                      className="py-2 px-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95"
                    >
                      <i className="fa-solid fa-pen-to-square"></i>
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        const target = detailCatatan;
                        await toggleSelesai(target);
                        setDetailCatatan(prev => prev ? { ...prev, selesai: !prev.selesai } : null);
                      }}
                      className={cn(
                        "py-2 px-2.5 rounded-xl font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95 border",
                        detailCatatan.selesai
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                      )}
                    >
                      <i className={cn("fa-solid", detailCatatan.selesai ? "fa-eye" : "fa-eye-slash")}></i>
                      <span>{detailCatatan.selesai ? 'Tampilkan' : 'Sembunyikan'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => copyCatatan(detailCatatan)}
                      className="py-2 px-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95"
                    >
                      <i className="fa-regular fa-copy"></i>
                      <span>Salin</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleBagikanFoto(detailCatatan)}
                      className="py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95"
                    >
                      <i className="fa-solid fa-share-nodes"></i>
                      <span>Bagikan</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = detailCatatan.id;
                        setDetailCatatan(null);
                        hapusCatatan(targetId);
                      }}
                      className="px-3 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 font-black text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all"
                    >
                      <i className="fa-solid fa-trash-can"></i>
                      <span>Hapus Catatan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailCatatan(null)}
                      className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-black text-[10px] uppercase tracking-wider transition-all active:scale-95"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })(),
        document.body
      )}

      {/* ======================================================== */}
      {/* MODAL LIGHTBOX FOTO PENUH (PREVIEW GAMBAR)               */}
      {/* ======================================================== */}
      {lightboxFotoUrl && createPortal(
        <div
          onClick={() => setLightboxFotoUrl(null)}
          className="fixed inset-0 z-[10000] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
        >
          <div className="relative max-w-3xl max-h-[90vh] flex flex-col items-center">
            <button
              onClick={() => setLightboxFotoUrl(null)}
              className="absolute -top-12 right-0 w-10 h-10 rounded-full bg-white/20 text-white flex items-center justify-center text-lg hover:bg-white/40 active:scale-90 transition-all"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
            <img
              src={lightboxFotoUrl}
              alt="Preview Penuh"
              className="max-w-full max-h-[82vh] object-contain rounded-2xl shadow-2xl border border-white/10"
              onClick={e => e.stopPropagation()}
            />
          </div>
        </div>,
        document.body
      )}

      {/* ======================================================== */}
      {/* ELEMEN RENDERING GAMBAR (SHARE CATATAN JADI FOTO)        */}
      {/* Disembunyikan di luar layar, dipakai oleh html2canvas     */}
      {/* ======================================================== */}
      <div style={{ position: 'fixed', top: '-9999px', left: '-9999px', width: '480px' }}>
        {shareNoteData && (
          <div
            ref={shareCardRef}
            className="bg-white p-7 rounded-[2rem] border-4 border-amber-500 shadow-2xl font-sans"
            style={{ width: '480px' }}
          >
            {/* Header Slip Catatan */}
            <div className="flex items-center justify-between pb-4 border-b-2 border-amber-100 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white flex items-center justify-center text-xl font-black shadow-md shadow-amber-200">
                  <i className="fa-solid fa-clipboard-list"></i>
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-800 uppercase tracking-tight">CATATAN OWNER</h2>
                  <p className="text-[10px] font-black text-amber-600 uppercase tracking-wider">
                    {storeLabel || targetSid || 'ALFA PRO'}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                  {new Date(shareNoteData.tanggal).toLocaleDateString('id-ID', { dateStyle: 'long' })}
                </span>
                <span className={cn(
                  "inline-block mt-1 text-[9px] font-black uppercase px-2 py-0.5 rounded-md",
                  shareNoteData.selesai ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                )}>
                  {shareNoteData.selesai ? 'LUNAS / SELESAI' : 'CATATAN AKTIF'}
                </span>
              </div>
            </div>

            {/* Badge Kategori & Bintang */}
            <div className="flex items-center gap-2 mb-3">
              <span className="bg-slate-100 text-slate-700 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg border border-slate-200">
                Kategori: {shareNoteData.kategori}
              </span>
              {shareNoteData.favorit && (
                <span className="bg-amber-100 text-amber-800 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg border border-amber-300 flex items-center gap-1">
                  ⭐ Catatan Favorit
                </span>
              )}
            </div>

            {/* Judul Catatan */}
            <h3 className="text-lg font-black text-slate-900 tracking-tight leading-snug mb-3">
              {shareNoteData.judul}
            </h3>

            {/* Foto Lampiran Jika Ada */}
            {shareNoteData.foto && (
              <div className="mb-4 rounded-2xl overflow-hidden border border-slate-200 shadow-sm max-h-64 flex items-center justify-center bg-slate-50">
                <img
                  src={shareNoteData.foto}
                  alt={shareNoteData.judul}
                  className="w-full h-56 object-cover"
                />
              </div>
            )}

            {/* Isi Catatan */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 text-xs text-slate-700 leading-relaxed font-semibold whitespace-pre-wrap mb-4">
              {shareNoteData.isi}
            </div>

            {/* Footer Slip Catatan */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[9px] font-bold text-slate-400 uppercase tracking-widest">
              <span>ALPHA PRO • OWNER MANAGEMENT</span>
              <span>{new Date().toLocaleDateString('id-ID')}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export interface OwnerNotificationItem {
  id: string
  title: string
  message: string
  date: string
  type: 'bonus' | 'briefing' | 'audit' | 'anomaly' | 'system'
  isRead: boolean
  actionView?: string
  actionLabel?: string
  targetDate?: string
  targetKasir?: string
}

const NotificationLogPanel: React.FC<{
  activeStoreId: string | 'all'
  showToast?: (msg: string) => void
  onConfirm?: (title: string, msg: string, onOk: () => void) => void
  bonusKasirList?: string[]
  ownerLateKasirs?: { date: string, name: string, lateMins: number, shift: string, time: string, alasan_telat?: string }[]
  auditHistory?: any[]
  onViewAuditDetail?: (tanggalAsli: string, kasirId: string) => void
}> = ({ activeStoreId, showToast, onConfirm, bonusKasirList = [], ownerLateKasirs = [], auditHistory = [], onViewAuditDetail }) => {
  const [filterType, setFilterType] = useState<string>('all')
  const [notifList, setNotifList] = useState<OwnerNotificationItem[]>([])

  const syncToCloud = (items: OwnerNotificationItem[] | null) => {
    const storeKey = activeStoreId || 'all'
    if (storeKey !== 'all') {
      if (items === null || items.length === 0) {
        supabase.from('owner_notifications').delete().eq('store_id', storeKey).then();
      } else {
        const sqlItems = items.map(n => ({
          id: n.id,
          store_id: storeKey,
          title: n.title,
          message: n.message,
          date: n.date,
          type: n.type,
          is_read: n.isRead,
          action_view: n.actionView || null,
          action_label: n.actionLabel || null
        }));
        supabase.from('owner_notifications').upsert(sqlItems).then();
      }
    }
  }

  useEffect(() => {
    const storeKey = activeStoreId || 'all'
    const raw = localStorage.getItem(`alphaPro_${storeKey}_notification_history`)
    let items: OwnerNotificationItem[] = []
    if (raw) {
      try { items = JSON.parse(raw) } catch(e) {}
    }

    // AUTO-PRUNING: Batasi maksimal 100 notifikasi terbaru agar tidak menyebabkan lag
    if (items.length > 100) {
      items = items.slice(0, 100);
    }

    const todayStr = new Date().toISOString().split('T')[0]
    const nowISO = new Date().toISOString()
    let hasChanges = false

    // Bersihkan notifikasi briefing otomatis agar tidak muncul lagi
    if (items.some(i => i.type === 'briefing' || i.id.startsWith('briefing_'))) {
      items = items.filter(i => i.type !== 'briefing' && !i.id.startsWith('briefing_'))
      hasChanges = true
    }

    // 2. Bonus 6 Bulan Kasir
    if (bonusKasirList.length > 0) {
      bonusKasirList.forEach(name => {
        const bonusId = `bonus_${name}_6m_${todayStr.substring(0,7)}`
        if (!items.some(i => i.id === bonusId)) {
          items.unshift({
            id: bonusId,
            title: `🎉 Bonus 6 Bulan Kasir ${name}`,
            message: `Kasir ${name} telah mencapai kelipatan 6 bulan kerja! Berikan bonus apresiasi.`,
            date: nowISO,
            type: 'bonus',
            isRead: false
          })
          hasChanges = true
        }
      })
    }

    // 3. Late Kasirs (Absen Telat)
    if (ownerLateKasirs.length > 0) {
      ownerLateKasirs.forEach(late => {
        const lateId = `late_${late.name}_${late.date}`
        if (!items.some(i => i.id === lateId)) {
          // Buat date object tiruan untuk tanggal + waktu terlambat
          let notifDate = new Date().toISOString();
          if (late.date && late.time) {
            const safeTime = late.time.substring(0, 5).replace(/\./g, ':');
            const parsed = new Date(`${late.date}T${safeTime}:00`);
            if (!isNaN(parsed.getTime())) notifDate = parsed.toISOString();
          }
          
          items.unshift({
            id: lateId,
            title: `⏰ Kasir Telat: ${late.name}`,
            message: `${late.name} (Shift ${late.shift}) absen masuk pukul ${late.time} (Telat ${late.lateMins} menit).${late.alasan_telat ? `\n\nAlasan: ${late.alasan_telat}` : ''}`,
            date: notifDate,
            type: 'anomaly',
            isRead: false
          })
          hasChanges = true
        }
      })
    }

    // 4. Audit Selisih Shift Kasir (Digital / M-Banking)
    // Hapus log audit lama yang ternyata setelah dihitung ulang sudah klop / tidak ada selisih >= 50.000
    const validAuditIds = new Set(
      auditHistory.filter(a => Math.abs(a.selisih) >= 50000).map(a => `audit_${a.kasirId}_${a.tanggalAsli}`)
    );
    if (items.some(i => i.type === 'audit' && !validAuditIds.has(i.id))) {
      items = items.filter(i => i.type !== 'audit' || validAuditIds.has(i.id));
      hasChanges = true;
    }

    if (auditHistory.length > 0) {
      auditHistory.forEach(audit => {
        // Rekam audit yang memiliki selisih nyata (misal |selisih| >= 50000)
        if (Math.abs(audit.selisih) >= 50000) {
          const auditId = `audit_${audit.kasirId}_${audit.tanggalAsli}`;
          if (!items.some(i => i.id === auditId)) {
            const isMinus = audit.selisih < 0;
            const statusStr = isMinus 
              ? `KURANG ${formatRupiah(Math.abs(audit.selisih))}` 
              : `SURPLUS ${formatRupiah(audit.selisih)}`;
            
            items.unshift({
              id: auditId,
              title: `⚖️ Audit Saldo: ${audit.kasirName} (${isMinus ? 'Minus' : 'Lebih'})`,
              message: `Pada closing ${audit.dayContext || audit.tanggal}, tercatat selisih saldo digital: ${statusStr}. (Fisik Real HP: ${formatRupiah(audit.saldoReal || 0)} vs Catatan Sistem: ${formatRupiah(audit.saldoBuku || 0)}).`,
              date: `${audit.tanggalAsli}T23:59:59.000Z`,
              type: 'audit',
              isRead: false,
              actionView: 'view-laporan',
              targetDate: audit.tanggalAsli,
              targetKasir: audit.kasirId
            });
            hasChanges = true;
          }
        }
      });
    }

    if (hasChanges) {
      // Sort ulang berdasarkan date descending
      items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      localStorage.setItem(`alphaPro_${storeKey}_notification_history`, JSON.stringify(items))
      syncToCloud(items)
    }
    setNotifList(items)
  }, [activeStoreId, bonusKasirList, ownerLateKasirs, auditHistory])

  const handleMarkAllRead = () => {
    const storeKey = activeStoreId || 'all'
    const updated = notifList.map(item => ({ ...item, isRead: true }))
    setNotifList(updated)
    localStorage.setItem(`alphaPro_${storeKey}_notification_history`, JSON.stringify(updated))
    syncToCloud(updated)
    if (showToast) showToast('Semua notifikasi ditandai sudah dibaca')
  }

  const handleClearHistory = () => {
    const storeKey = activeStoreId || 'all'
    if (onConfirm) {
      onConfirm('Hapus Riwayat', 'Apakah Anda yakin ingin menghapus seluruh riwayat notifikasi?', () => {
        setNotifList([])
        localStorage.removeItem(`alphaPro_${storeKey}_notification_history`)
        syncToCloud(null)
        if (showToast) showToast('Riwayat notifikasi berhasil dibersihkan')
      })
    } else {
      setNotifList([])
      localStorage.removeItem(`alphaPro_${storeKey}_notification_history`)
      syncToCloud(null)
      if (showToast) showToast('Riwayat notifikasi berhasil dibersihkan')
    }
  }

  const handleToggleRead = (id: string) => {
    const storeKey = activeStoreId || 'all'
    const updated = notifList.map(item => item.id === id ? { ...item, isRead: !item.isRead } : item)
    setNotifList(updated)
    localStorage.setItem(`alphaPro_${storeKey}_notification_history`, JSON.stringify(updated))
    syncToCloud(updated)
  }

  const filteredItems = useMemo(() => {
    if (filterType === 'unread') return notifList.filter(i => !i.isRead)
    if (filterType !== 'all') return notifList.filter(i => i.type === filterType)
    return notifList
  }, [notifList, filterType])

  const unreadCount = useMemo(() => notifList.filter(i => !i.isRead).length, [notifList])

  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 space-y-4">
      {/* Stat Summary */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-indigo-50 border border-indigo-100 p-3 rounded-xl">
          <p className="text-[9px] font-black text-indigo-600 uppercase tracking-widest">Total Catatan</p>
          <p className="text-lg font-black text-indigo-900">{notifList.length}</p>
        </div>
        <div className="bg-rose-50 border border-rose-100 p-3 rounded-xl">
          <p className="text-[9px] font-black text-rose-600 uppercase tracking-widest">Belum Dibaca</p>
          <p className="text-lg font-black text-rose-900">{unreadCount}</p>
        </div>
        <div className="bg-emerald-50 border border-emerald-100 p-3 rounded-xl">
          <p className="text-[9px] font-black text-emerald-600 uppercase tracking-widest">Status Sistem</p>
          <p className="text-lg font-black text-emerald-900">Aktif</p>
        </div>
      </div>

      {/* Control Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 max-w-full">
          {[
            { key: 'all', label: 'Semua' },
            { key: 'unread', label: `Belum Dibaca (${unreadCount})` },
            { key: 'bonus', label: 'Bonus' },
            { key: 'anomaly', label: 'Absen/Telat' },
            { key: 'audit', label: 'Audit' }
          ].map(f => (
            <button
              key={f.key}
              onClick={() => setFilterType(f.key)}
              className={cn(
                "px-2.5 py-1 rounded-xl text-[10px] font-black whitespace-nowrap transition-all cursor-pointer",
                filterType === f.key
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="text-[9px] font-black text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-2 py-1 rounded-lg border border-indigo-200 transition-all flex items-center gap-1 cursor-pointer"
            >
              <i className="fa-solid fa-check-double text-[8px]"></i> Tandai Dibaca
            </button>
          )}
          {notifList.length > 0 && (
            <button
              onClick={handleClearHistory}
              className="text-[9px] font-black text-rose-600 bg-rose-50 hover:bg-rose-100 px-2 py-1 rounded-lg border border-rose-200 transition-all flex items-center gap-1 cursor-pointer"
            >
              <i className="fa-solid fa-trash text-[8px]"></i> Hapus Riwayat
            </button>
          )}
        </div>
      </div>

      {/* Notification Timeline List */}
      <div className="space-y-2.5 max-h-[550px] overflow-y-auto pr-1">
        {filteredItems.map(item => {
          const dateObj = new Date(item.date)
          const formattedDate = isNaN(dateObj.getTime())
            ? item.date
            : dateObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

          return (
            <div
              key={item.id}
              className={cn(
                "p-3.5 rounded-2xl border transition-all relative overflow-hidden flex items-start justify-between gap-3",
                !item.isRead
                  ? "bg-indigo-50/50 border-indigo-200 shadow-sm"
                  : "bg-slate-50/60 border-slate-200/70 opacity-80 hover:opacity-100"
              )}
            >
              {!item.isRead && (
                <div className="absolute top-0 right-0 w-3 h-3 bg-rose-500 rounded-bl-lg shadow-sm"></div>
              )}

              <div className="flex items-start gap-3 min-w-0">
                <div className={cn(
                  "w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm text-white font-bold text-sm",
                  item.type === 'bonus' ? "bg-emerald-600" :
                  item.type === 'audit' ? "bg-rose-600" : "bg-amber-500"
                )}>
                  <i className={cn("fa-solid",
                    item.type === 'bonus' ? "fa-gift" :
                    item.type === 'audit' ? "fa-triangle-exclamation" : "fa-bell"
                  )}></i>
                </div>

                <div 
                  className={cn("min-w-0 flex-1", item.targetDate ? "cursor-pointer group" : "")}
                  onClick={() => {
                    if (item.targetDate && onViewAuditDetail) {
                      onViewAuditDetail(item.targetDate, item.targetKasir || 'Semua');
                    }
                  }}
                >
                  <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                    <p className="text-[11px] font-black text-slate-800 tracking-tight group-hover:text-indigo-600 transition-colors">{item.title}</p>
                    <span className="text-[8px] font-extrabold text-slate-400 bg-white px-1.5 py-0.5 rounded-md border border-slate-200">
                      {formattedDate}
                    </span>
                  </div>
                  <p className="text-[10px] font-semibold text-slate-600 leading-snug">{item.message}</p>
                  {item.targetDate && (
                    <div className="mt-1.5 inline-flex items-center gap-1 text-[9px] font-black text-indigo-600 group-hover:text-indigo-800 bg-white px-2 py-0.5 rounded-md border border-indigo-100 shadow-2xs">
                      <i className="fa-solid fa-arrow-up-right-from-square text-[8px]"></i>
                      <span>Lihat Laporan Shift Tanggal Ini</span>
                    </div>
                  )}
                </div>
              </div>

              <button
                onClick={() => handleToggleRead(item.id)}
                title={item.isRead ? "Tandai Belum Dibaca" : "Tandai Sudah Dibaca"}
                className={cn(
                  "w-7 h-7 rounded-xl flex items-center justify-center shrink-0 text-xs transition-all active:scale-90 cursor-pointer border",
                  item.isRead
                    ? "bg-slate-100 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 border-slate-200"
                    : "bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 border-indigo-600"
                )}
              >
                <i className={cn("fa-solid", item.isRead ? "fa-envelope-open" : "fa-check")}></i>
              </button>
            </div>
          )
        })}

        {filteredItems.length === 0 && (
          <div className="text-center py-10 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
            <i className="fa-solid fa-bell-slash text-2xl text-slate-300 mb-2 block"></i>
            <p className="text-xs font-black text-slate-500">Belum ada riwayat notifikasi tersimpan.</p>
            <p className="text-[10px] font-semibold text-slate-400 mt-0.5">Semua pesan notifikasi sistem dan audit akan dicatat otomatis di sini.</p>
          </div>
        )}
      </div>
    </div>
  )
}

const DEFAULT_OWNER_MENU = [
  { id: 'view-owner-monitor', title: 'Kasir', desc: 'Kelola data kasir', icon: 'fa-users', color: 'bg-blue-600' },
  { id: 'view-owner-profit', title: 'Notifikasi', desc: 'Riwayat notifikasi toko', icon: 'fa-bell', color: 'bg-indigo-600' },
  { id: 'view-owner-audit', title: 'Audit', desc: 'Audit uang laci', icon: 'fa-file-signature', color: 'bg-purple-600' },
  { id: 'view-owner-gaji', title: 'Gajih', desc: 'Data gaji kasir', icon: 'fa-dollar-sign', color: 'bg-green-600' },
  { id: 'view-owner-absen', title: 'Absen', desc: 'Kehadiran kasir', icon: 'fa-fingerprint', color: 'bg-teal-500' },
  { id: 'view-owner-izin', title: 'Izin', desc: 'Kelola izin', icon: 'fa-calendar-day', color: 'bg-orange-500' },
  { id: 'view-owner-performa', title: 'Performa', desc: 'Performa kasir', icon: 'fa-chart-line', color: 'bg-purple-600' },
  { id: 'view-owner-catatan', title: 'Catatan', desc: 'Catatan & belanja', icon: 'fa-clipboard-list', color: 'bg-amber-500' },
  { id: 'view-owner-saldo', title: 'Saldo', desc: 'Atur modal kasir', icon: 'fa-wallet', color: 'bg-emerald-600' },
  { id: 'view-owner-backup', title: 'Pengaturan', desc: 'Sistem & Backup', icon: 'fa-gear', color: 'bg-slate-600' },
  { id: 'view-owner-grafik', title: 'Grafik', desc: 'Grafik transaksi', icon: 'fa-chart-simple', color: 'bg-emerald-500' },
  { id: 'view-owner-laporan', title: 'Profit', desc: 'Laba admin fee', icon: 'fa-hand-holding-dollar', color: 'bg-emerald-600' },
];

function calculateTenure(joinDateStr: string) {
  if (!joinDateStr) return null;
  const joinDate = new Date(joinDateStr);
  const today = new Date();
  
  if (isNaN(joinDate.getTime())) return null;

  let months = (today.getFullYear() - joinDate.getFullYear()) * 12;
  months -= joinDate.getMonth();
  months += today.getMonth();

  let days = today.getDate() - joinDate.getDate();
  if (days < 0) {
    months--;
    const tempDate = new Date(today.getFullYear(), today.getMonth(), 0);
    days += tempDate.getDate();
  }

  return { months, days, totalMonths: months };
}


const BerandaView: React.FC<BerandaViewProps> = (props) => {
  const [posMode, setPosMode] = React.useState<'DIGITAL' | 'TARIK' | 'AKSESORIS' | 'VOUCHER'>('DIGITAL')
  const [blueCardIndex, setBlueCardIndex] = useState(0);
  const [whiteCardIndex, setWhiteCardIndex] = useState(0);
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const currentTargetStoreId = props.activeStoreId === 'all' ? (props.pantauStoreId || 'all') : (props.activeStoreId || 'all');
  const financialSettings = useMemo(() => {
    let stored: Record<string, string> = {};
    try {
      const key = currentTargetStoreId !== 'all' ? `alphaPro_${currentTargetStoreId}_financial` : 'alphaPro_financial';
      const raw = localStorage.getItem(key);
      if (raw) stored = JSON.parse(raw);
    } catch(e) {}
    return {
      ...(props.financialSettings || {}),
      ...stored
    };
  }, [currentTargetStoreId, props.financialSettings]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])


  const [showRincian, setShowRincian] = useState(false)
  const [showLainnya, setShowLainnya] = useState(false)
  const [showKasirNotif, setShowKasirNotif] = useState(false)
  const [dismissedLatePopup, setDismissedLatePopup] = useState(false)
  const [dismissedPesanPopup, setDismissedPesanPopup] = useState(() => {
    return sessionStorage.getItem('alphaPro_pesan_dismissed') === 'true'
  })

  const activePesanMendadak = useMemo(() => {
    if (!financialSettings.pesanMendadak) return null;
    if (financialSettings.pesanDurasi === 'selamanya') return financialSettings.pesanMendadak;
    if (!financialSettings.pesanStartDate) return financialSettings.pesanMendadak;
    
    const todayStr = getLocalDateString();
    const startStr = financialSettings.pesanStartDate;
    if (todayStr === startStr) return financialSettings.pesanMendadak;
    
    const today = new Date(todayStr);
    const start = new Date(startStr);
    const diffDays = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    
    if (diffDays < 0) return financialSettings.pesanMendadak; 
    const durasi = parseInt(financialSettings.pesanDurasi) || 1;
    if (diffDays >= durasi) return null; 
    
    return financialSettings.pesanMendadak;
  }, [financialSettings]);


  const [dismissedLateNotifs, setDismissedLateNotifs] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(`alphaPro_${props.username}_dismissed_lates`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const handleClearLateNotifs = () => {
    if (kasirLateHistory.length === 0) return;
    const dates = kasirLateHistory.map(l => l.tanggal);
    setDismissedLateNotifs(prev => {
      const newSet = Array.from(new Set([...prev, ...dates]));
      localStorage.setItem(`alphaPro_${props.username}_dismissed_lates`, JSON.stringify(newSet));
      return newSet;
    });
  };

  const kasirLateHistory = useMemo(() => {
    if (props.kasirRole === 'owner') return [];
    const entries = (props.absensiList || []).filter(a => a.username === props.username);
    const byDate: Record<string, any> = {};
    entries.forEach(e => {
      if (!byDate[e.tanggal] || (e.jam_masuk && e.jam_masuk < byDate[e.tanggal].jam_masuk)) {
        byDate[e.tanggal] = e;
      }
    });

    const lates: any[] = [];
    Object.values(byDate).forEach(e => {
      const explicitShift = (e.shift === 'PAGI' || e.shift === 'SIANG' || e.shift === 'MALAM') ? e.shift : undefined;
      const info = getShiftInfo(e.jam_masuk, financialSettings, explicitShift, e);
      if (info.isLate) {
        lates.push({
          tanggal: e.tanggal,
          jam: e.jam_masuk,
          lateMins: info.lateMins,
          shiftName: info.shiftName,
          alasan_telat: getCleanAlasanTelat(e.alasan_telat)
        });
      }
    });
    return lates.sort((a, b) => b.tanggal.localeCompare(a.tanggal)).filter(l => !dismissedLateNotifs.includes(l.tanggal));
  }, [props.absensiList, props.username, props.kasirRole, financialSettings, dismissedLateNotifs]);

  const todayLateness = useMemo(() => {
    const todayStr = getLocalDateString();
    return kasirLateHistory.find(l => l.tanggal === todayStr) || null;
  }, [kasirLateHistory]);

  const ownerLateKasirs = useMemo(() => {
    if (props.kasirRole !== 'owner') return [];
    
    // Group attendance by date and cashier
    const lateEntries: { date: string, name: string, lateMins: number, shift: string, time: string, alasan_telat?: string }[] = [];
    const entries = props.absensiList || [];
    
    // Get unique dates per cashier (first login of the day)
    const firstLogins: Record<string, any> = {};
    entries.forEach(e => {
      if (e.username === 'owner' || e.nama === 'Owner' || e.username?.toLowerCase() === 'owner') return;
      if (e.status === 'Libur' || e.status === 'Izin') return;
      const k = `${e.username}_${e.tanggal}`;
      if (!firstLogins[k] || (e.jam_masuk && e.jam_masuk < firstLogins[k].jam_masuk)) {
        firstLogins[k] = e;
      }
    });

    Object.values(firstLogins).forEach(e => {
      const explicitShift = (e.shift === 'PAGI' || e.shift === 'SIANG' || e.shift === 'MALAM') ? e.shift : undefined;
      const info = getShiftInfo(e.jam_masuk, financialSettings, explicitShift, e);
      if (info.isLate) {
        lateEntries.push({
          date: e.tanggal,
          name: props.kasirList?.[e.username]?.name || e.nama || e.username || 'Kasir',
          lateMins: info.lateMins,
          shift: info.shiftName,
          time: e.jam_masuk,
          alasan_telat: getCleanAlasanTelat(e.alasan_telat)
        });
      }
    });
    
    return lateEntries.sort((a, b) => b.date.localeCompare(a.date));
  }, [props.absensiList, props.kasirRole, props.kasirList, financialSettings]);

  const bonusKasirList = useMemo(() => {
    if (props.kasirRole !== 'owner' || !props.kasirList) return []
    const list: string[] = []
    const currentYearMonth = new Date().toISOString().substring(0, 7); // 'YYYY-MM'
    Object.entries(props.kasirList).forEach(([username, kData]) => {
      if (username === 'owner') return
      const tenure = kData.tanggalJoin ? calculateTenure(kData.tanggalJoin) : null
      if (tenure && tenure.totalMonths > 0 && tenure.totalMonths % 6 === 0) {
        // Cek apakah bonus bulan ini sudah ada yang lunas di riwayat
        const sudahLunas = (props.gajiBonusList || []).some((tx: any) => {
          if (!tx.kasir_id) return false;
          if (props.kasirList[tx.kasir_id]?.name !== kData.name && tx.kasir_id !== username) return false;
          if (!tx.keterangan?.includes('Sudah Dibayar')) return false;
          // Cek apakah bonus bulan ini (periode kelipatan 6 bln) sudah tercatat lunas
          const bonusBulanMatch = tx.keterangan.match(/BonusBulan:\s*([\d]{4}-[\d]{2})/);
          if (bonusBulanMatch) {
            return bonusBulanMatch[1] === currentYearMonth;
          }
          // Fallback: cek Periode lama (berdasarkan bulan input)
          const periodeMatchLama = tx.keterangan.match(/Periode:\s*([\d]{4}-[\d]{2})/);
          if (periodeMatchLama) return periodeMatchLama[1] === currentYearMonth;
          return false;
        });
        if (!sudahLunas) {
          list.push(kData.name)
        }
      }
    })
    return list
  }, [props.kasirList, props.kasirRole, props.gajiBonusList])
  const [currentTime, setCurrentTime] = useState(new Date())

  // Controls for Owner Notification Banners (Minimize '_' & Dismiss 'X')
  const [isNotificationsHidden, setIsNotificationsHidden] = useState(() => {
    return localStorage.getItem('alphaPro_owner_notifications_hidden') === 'true'
  })
  const [showNotifModal, setShowNotifModal] = useState(false)

  const [isBonusMinimized, setIsBonusMinimized] = useState(() => {
    return localStorage.getItem('alphaPro_owner_bonus_minimized') === 'true'
  })
  const [isBonusDismissed, setIsBonusDismissed] = useState(() => {
    return localStorage.getItem('alphaPro_owner_bonus_dismissed') === 'true'
  })

  // Rent Reminder State
  const [rentReminder, setRentReminder] = useState<{ isDueSoon: boolean, amount: number, dueDateStr: string, diffDays: number } | null>(null)
  const [isRentMinimized, setIsRentMinimized] = useState(() => {
    return localStorage.getItem('alphaPro_owner_rent_minimized') === 'true'
  })
  const [isRentDismissed, setIsRentDismissed] = useState(() => {
    return localStorage.getItem('alphaPro_owner_rent_dismissed') === 'true'
  })

  const [localAbsensiOverrides, setLocalAbsensiOverrides] = useState<Record<string | number, string>>({})
  const [localAlasanOverrides, setLocalAlasanOverrides] = useState<Record<string | number, string | null>>({})
  const [forgivingAbsenId, setForgivingAbsenId] = useState<string | number | null>(null)
  const [updatingLemburIds, setUpdatingLemburIds] = useState<Record<string | number, boolean>>({})
  const [absensiRefreshKey, setAbsensiRefreshKey] = useState(0)
  const [isSelfieGalleryOpen, setIsSelfieGalleryOpen] = useState(false)

  // State modal edit absensi untuk owner
  const [editingAbsen, setEditingAbsen] = useState<{
    entry?: any
    cashierId: string
    cashierName: string
    dateStr: string
    selectedCashierId: string
    status: 'Hadir' | 'Lembur' | 'Libur' | 'Izin'
    shift: 'PAGI' | 'SIANG' | 'MALAM'
    jamMasuk: string
    alasanTelat: string
    forgiveLate: boolean
  } | null>(null)
  const [isSavingAbsen, setIsSavingAbsen] = useState(false)

  // Sinkronisasi absensiList dengan perubahan status & maafkan telat secara instan (Zero Lag)
  const effectiveAbsensiList = useMemo(() => {
    const list = props.absensiList || [];
    if (Object.keys(localAbsensiOverrides).length === 0 && Object.keys(localAlasanOverrides).length === 0) return list;
    return list.map(a => {
      if (!a.id) return a;
      const hasStatus = localAbsensiOverrides[a.id] !== undefined;
      const hasAlasan = localAlasanOverrides[a.id] !== undefined;
      if (!hasStatus && !hasAlasan) return a;
      return {
        ...a,
        ...(hasStatus ? { status: localAbsensiOverrides[a.id] } : {}),
        ...(hasAlasan ? { alasan_telat: localAlasanOverrides[a.id] } : {})
      };
    });
  }, [props.absensiList, localAbsensiOverrides, localAlasanOverrides, absensiRefreshKey]);

  const handleOpenEditAbsen = (cashierId: string, acc: KasirAccount, dateStr: string, entry?: any) => {
    let initialShift: 'PAGI' | 'SIANG' | 'MALAM' = 'PAGI';
    if (entry && entry.jam_masuk) {
      const info = getShiftInfo(entry.jam_masuk, financialSettings, entry.shift, entry);
      initialShift = (info.shiftName as any) || 'PAGI';
    }
    const forgiven = isAbsenLateForgiven(entry);
    setEditingAbsen({
      entry: entry || null,
      cashierId,
      cashierName: acc.name,
      dateStr,
      selectedCashierId: cashierId,
      status: (entry?.status as any) || 'Hadir',
      shift: initialShift,
      jamMasuk: entry?.jam_masuk || (entry ? '' : '07:30:00'),
      alasanTelat: forgiven ? '' : getCleanAlasanTelat(entry?.alasan_telat),
      forgiveLate: forgiven
    })
  }

  const handleForgiveLate = async (entryId: any, entryObj?: any) => {
    const targetId = entryId ?? entryObj?.id;
    if (!targetId) {
      if (props.showToast) props.showToast('Data absensi belum memiliki ID server. Gunakan tombol Edit Absensi.');
      return;
    }
    setForgivingAbsenId(targetId);
    try {
      const { error } = await supabase
        .from('absensi')
        .update({ alasan_telat: ABSEN_FORGIVEN_TAG })
        .eq('id', targetId);
      if (error) throw error;

      if (Array.isArray(props.absensiList)) {
        const target = props.absensiList.find(a => String(a.id) === String(targetId));
        if (target) target.alasan_telat = ABSEN_FORGIVEN_TAG;
      }
      if (entryObj) entryObj.alasan_telat = ABSEN_FORGIVEN_TAG;
      setLocalAlasanOverrides(prev => ({ ...prev, [targetId]: ABSEN_FORGIVEN_TAG }));
      setAbsensiRefreshKey(k => k + 1);
      if (props.showToast) props.showToast('Keterlambatan dimaafkan! Status menjadi tepat waktu tanpa keterangan telat.');
    } catch (err: any) {
      console.error('Gagal memaafkan telat:', err);
      if (props.showToast) props.showToast('Gagal memaafkan keterlambatan: ' + (err?.message || 'Error'));
    } finally {
      setForgivingAbsenId(null);
    }
  };

  const handleSaveEditAbsen = async () => {
    if (!editingAbsen) return
    setIsSavingAbsen(true)
    
    const { entry, dateStr, selectedCashierId, status, shift, jamMasuk, alasanTelat, forgiveLate } = editingAbsen
    const newAccount = props.kasirList[selectedCashierId]
    const newCashierName = newAccount?.name || selectedCashierId
    const finalAlasanTelat = forgiveLate ? ABSEN_FORGIVEN_TAG : (getCleanAlasanTelat(alasanTelat) || null)

    try {
      if (entry && entry.id) {
        // Update existing record (catatan: kolom 'shift' dihitung dari jam_masuk, tidak ada di skema absensi Supabase)
        const updatePayload: any = {
          username: selectedCashierId,
          nama: newCashierName,
          status,
          shift,
          jam_masuk: jamMasuk || (status === 'Libur' ? '-' : entry.jam_masuk || '07:30:00'),
          alasan_telat: finalAlasanTelat
        }

        let { error } = await supabase
          .from('absensi')
          .update(updatePayload)
          .eq('id', entry.id)

        // Resilient fallback: jika ada kolom yang belum ada di schema cache Supabase pengguna
        if (error) {
          const match = (error.message || '').match(/Could not find the '([^']+)' column/i);
          if (match && match[1] && updatePayload[match[1]] !== undefined) {
            delete updatePayload[match[1]];
            const retry = await supabase.from('absensi').update(updatePayload).eq('id', entry.id);
            error = retry.error;
          }
        }

        if (error) throw error

        if (Array.isArray(props.absensiList)) {
          const target = props.absensiList.find(a => String(a.id) === String(entry.id))
          if (target) {
            Object.assign(target, updatePayload)
          }
        }
        setLocalAbsensiOverrides(prev => ({
          ...prev,
          [entry.id]: status
        }))
        setLocalAlasanOverrides(prev => ({
          ...prev,
          [entry.id]: finalAlasanTelat
        }))
      } else {
        // Insert new record (misal: tandai Libur atau absensi manual oleh Owner)
        const activeSid = props.activeStoreId === 'all' ? (props.pantauStoreId === 'all' ? null : props.pantauStoreId) : props.activeStoreId
        const insertPayload: any = {
          user_id: props.userId,
          store_id: activeSid,
          username: selectedCashierId,
          nama: newCashierName,
          tanggal: dateStr,
          status,
          shift,
          jam_masuk: jamMasuk || (status === 'Libur' ? '-' : '07:30:00'),
          alasan_telat: finalAlasanTelat
        }

        let { data, error } = await supabase
          .from('absensi')
          .insert(insertPayload)
          .select()
          .maybeSingle()

        // Resilient fallback: jika ada kolom yang belum ada di schema cache Supabase pengguna
        if (error) {
          const match = (error.message || '').match(/Could not find the '([^']+)' column/i);
          if (match && match[1] && insertPayload[match[1]] !== undefined) {
            delete insertPayload[match[1]];
            const retry = await supabase.from('absensi').insert(insertPayload).select().maybeSingle();
            data = retry.data;
            error = retry.error;
          }
        }

        if (error) throw error

        if (data && Array.isArray(props.absensiList)) {
          props.absensiList.unshift(data)
        }
      }

      setAbsensiRefreshKey(k => k + 1)
      if (props.showToast) props.showToast("Data absensi berhasil diperbarui!")
      setEditingAbsen(null)
    } catch (err: any) {
      console.error("Error saving absensi:", err)
      if (props.showToast) props.showToast("Gagal menyimpan absensi: " + (err.message || 'Error'))
    } finally {
      setIsSavingAbsen(false)
    }
  }

  const handleDeleteAbsen = async () => {
    if (!editingAbsen || !editingAbsen.entry?.id) return
    props.onConfirm(
      "Hapus Absensi",
      "Yakin ingin menghapus data absensi ini? Kasir akan kembali berstatus BELUM ABSEN pada tanggal tersebut.",
      async () => {
        setIsSavingAbsen(true)
        try {
          const { error } = await supabase
            .from('absensi')
            .delete()
            .eq('id', editingAbsen.entry.id)

          if (error) throw error

          if (Array.isArray(props.absensiList)) {
            const idx = props.absensiList.findIndex(a => String(a.id) === String(editingAbsen.entry.id))
            if (idx !== -1) {
              props.absensiList.splice(idx, 1)
            }
          }

          setLocalAbsensiOverrides(prev => {
            const copy = { ...prev }
            delete copy[editingAbsen.entry.id]
            return copy
          })

          setAbsensiRefreshKey(k => k + 1)
          if (props.showToast) props.showToast("Data absensi berhasil dihapus!")
          setEditingAbsen(null)
        } catch (err: any) {
          console.error("Error deleting absensi:", err)
          if (props.showToast) props.showToast("Gagal menghapus absensi: " + (err.message || 'Error'))
        } finally {
          setIsSavingAbsen(false)
        }
      }
    )
  }

  const handleToggleLembur = async (entryId: number | string, currentStatus: string) => {
    const newStatus = currentStatus === 'Lembur' ? 'Hadir' : 'Lembur';

    // 1. Instan Optimistic Update: Langsung ubah di UI tanpa menunggu respons server
    setLocalAbsensiOverrides(prev => ({ ...prev, [entryId]: newStatus }));
    setUpdatingLemburIds(prev => ({ ...prev, [entryId]: true }));

    // Update in-place ke referensi props.absensiList agar sinkron ke seluruh tab/komponen
    if (Array.isArray(props.absensiList)) {
      const target = props.absensiList.find(a => String(a.id) === String(entryId));
      if (target) target.status = newStatus;
    }

    try {
      const { error } = await supabase.from('absensi').update({ status: newStatus }).eq('id', entryId);
      if (error) throw error;
      if (props.showToast) props.showToast(`Status berhasil diubah menjadi ${newStatus}`);
    } catch (e: any) {
      // Rollback jika terjadi kesalahan server / jaringan
      setLocalAbsensiOverrides(prev => {
        const copy = { ...prev };
        delete copy[entryId];
        return copy;
      });
      if (Array.isArray(props.absensiList)) {
        const target = props.absensiList.find(a => String(a.id) === String(entryId));
        if (target) target.status = currentStatus;
      }
      if (props.showToast) props.showToast("Gagal mengubah status: " + e.message);
    } finally {
      setUpdatingLemburIds(prev => {
        const copy = { ...prev };
        delete copy[entryId];
        return copy;
      });
    }
  };

  useEffect(() => {
    if (props.kasirRole !== 'owner') return;
    try {
      const activeSid = props.activeStoreId === 'all' ? (props.pantauStoreId === 'all' ? null : props.pantauStoreId) : props.activeStoreId
      if (!activeSid) return;
      const key = `alphaPro_${activeSid}_financial`
      const saved = localStorage.getItem(key)
      if (saved) {
        const fin = JSON.parse(saved)
        if (fin.rentDueDate && fin.rentAmount) {
          const dueDay = parseInt(fin.rentDueDate)
          const today = new Date()
          const currentDay = today.getDate()
          const currentMonth = today.getMonth()
          const currentYear = today.getFullYear()
          
          let targetDate = new Date(currentYear, currentMonth, dueDay)
          
          if (fin.startDate && fin.rentPeriod !== 'bulanan') {
            let monthStep = 1;
            if (fin.rentPeriod === 'tahunan') monthStep = 12;
            else if (fin.rentPeriod === 'per6bulan') monthStep = 6;
            else if (fin.rentPeriod === 'per3bulan') monthStep = 3;
            else if (fin.rentPeriod === 'per2bulan') monthStep = 2;

            const startD = new Date(fin.startDate)
            let dueMonth = startD.getMonth()
            let dueYear = startD.getFullYear()
            
            targetDate = new Date(dueYear, dueMonth, dueDay)
            const todayReset = new Date(currentYear, currentMonth, currentDay).getTime()
            
            while (targetDate.getTime() < todayReset) {
              dueMonth += monthStep;
              targetDate = new Date(dueYear, dueMonth, dueDay);
            }
          } else {
            if (currentDay > dueDay) {
              targetDate = new Date(currentYear, currentMonth + 1, dueDay)
            }
          }

          const diffTime = targetDate.getTime() - today.getTime()
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
          
          if (diffDays <= 7 && diffDays >= 0) {
            setRentReminder({
              isDueSoon: true,
              amount: parseInt(fin.rentAmount),
              dueDateStr: targetDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
              diffDays
            })
            // Reset dismiss status if it's a new month/year
            const savedDismissDate = localStorage.getItem('alphaPro_owner_rent_dismissed_date')
            if (savedDismissDate !== targetDate.toISOString()) {
              setIsRentDismissed(false)
              localStorage.setItem('alphaPro_owner_rent_dismissed', 'false')
              localStorage.setItem('alphaPro_owner_rent_dismissed_date', targetDate.toISOString())
            }
          } else {
            setRentReminder(null)
          }
        }
      }
    } catch (e) {}
  }, [props.kasirRole, props.activeStoreId, props.pantauStoreId])

  // Read status tracking for notifications (auto-disappears bell badge on click)
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('alphaPro_owner_read_notif_ids')
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })

  const markNotifAsRead = (id: string) => {
    setReadNotifIds(prev => {
      if (prev.includes(id)) return prev
      const updated = [...prev, id]
      localStorage.setItem('alphaPro_owner_read_notif_ids', JSON.stringify(updated))
      return updated
    })
  }

  const markAllNotifsAsRead = () => {
    const todayStr = new Date().toISOString().split('T')[0]
    const bonusIds = bonusKasirList.map(name => `bonus_${name}_6m_${todayStr.substring(0, 7)}`)
    const rentId = rentReminder ? `rent_${rentReminder.dueDateStr}` : ''
    const allIds = Array.from(new Set([...readNotifIds, ...bonusIds, rentId].filter(Boolean)))
    setReadNotifIds(allIds)
    localStorage.setItem('alphaPro_owner_read_notif_ids', JSON.stringify(allIds))
  }

  const currentTodayStr = new Date().toISOString().split('T')[0]
  const unreadBonusKasirList = bonusKasirList.filter(name => {
    const bonusId = `bonus_${name}_6m_${currentTodayStr.substring(0, 7)}`
    return !readNotifIds.includes(bonusId)
  })
  const currentRentId = `rent_${rentReminder?.dueDateStr}`
  const isRentUnread = rentReminder && !isRentDismissed && !readNotifIds.includes(currentRentId)
  const totalUnreadCount = unreadBonusKasirList.length + (isRentUnread ? 1 : 0)

  // STATE: Owner Menu Reordering
  const [isEditMenuMode, setIsEditMenuMode] = useState(false)
  const [menuOrder, setMenuOrder] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('alphaPro_owner_menu_order')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Pastikan semua default items tetap ada walaupun ada update
          const validSaved = parsed.filter(id => DEFAULT_OWNER_MENU.find(m => m.id === id))
          const missing = DEFAULT_OWNER_MENU.filter(m => !validSaved.includes(m.id)).map(m => m.id)
          return [...validSaved, ...missing]
        }
      }
    } catch {}
    return DEFAULT_OWNER_MENU.map(m => m.id)
  })
  const [selectedForSwap, setSelectedForSwap] = useState<string | null>(null)

  const handleMenuClick = (id: string) => {
    if (isEditMenuMode) {
      if (!selectedForSwap) {
        setSelectedForSwap(id)
      } else if (selectedForSwap === id) {
        setSelectedForSwap(null) // Batal pilih
      } else {
        // Lakukan Swap
        const newOrder = [...menuOrder]
        const idx1 = newOrder.indexOf(selectedForSwap)
        const idx2 = newOrder.indexOf(id)
        if (idx1 !== -1 && idx2 !== -1) {
          const temp = newOrder[idx1]
          newOrder[idx1] = newOrder[idx2]
          newOrder[idx2] = temp
          setMenuOrder(newOrder)
          localStorage.setItem('alphaPro_owner_menu_order', JSON.stringify(newOrder))
        }
        setSelectedForSwap(null)
      }
    } else {
      props.setActiveView(id)
    }
  }

  // --- AUTO SYNC PERFORMA HARIAN ---
  useEffect(() => {
    // Only run this for kasir role when online to sync today's performance snapshot
    if (!props.userId || props.kasirRole === 'owner' || !isOnline || !props.transactions || props.transactions.length === 0) return;

    const timeout = setTimeout(async () => {
      try {
        const todayStr = getLocalDateString();
        // Calculate today's performance for this kasir
        let omset = 0, laba = 0, pengeluaran = 0, count = 0;
        
        props.transactions.forEach(t => {
          if (t.kasir_id === props.username && t.timestamp.startsWith(todayStr)) {
            const isKhusus = (t.keterangan || '').includes('[KHUSUS]');
            const isIsi = String(t.kategori).startsWith('Isi');
            
            if (!isIsi && !isKhusus) {
              const fin = getTransactionFinancials(t, getStoredCustomLabels(t.store_id || (props.activeStoreId !== 'all' ? props.activeStoreId : undefined)));
              count++;
              laba += fin.adminBersih;
              if (t.kategori === 'Tarik Tunai') {
                pengeluaran += Number(t.nominal) || 0;
              } else {
                omset += fin.modalRiil;
              }
            }
          }
        });

        if (count === 0) return; // Nothing to sync

        // Check existing
        const { data: existing } = await supabase
          .from('performa_harian')
          .select('id')
          .eq('user_id', props.userId)
          .eq('kasir_id', props.username)
          .eq('tanggal', todayStr)
          .single();

        const payload = {
          user_id: props.userId,
          store_id: props.activeStoreId === 'all' ? null : props.activeStoreId,
          kasir_id: props.username,
          tanggal: todayStr,
          omset,
          laba,
          laba_admin: laba,
          pengeluaran,
          total_transaksi: count,
          timestamp: new Date().toISOString()
        };

        if (existing) {
          const { error: updErr } = await supabase.from('performa_harian').update(payload).eq('id', existing.id);
          if (updErr) console.error('Failed auto-sync update:', updErr);
        } else {
          const { error: insErr } = await supabase.from('performa_harian').insert([payload]);
          if (insErr) console.error('Failed auto-sync insert:', insErr);
        }
      } catch (e) {
        console.error('Auto-sync performa harian failed:', e)
      }
    }, 5000); // 5 seconds debounce

    return () => clearTimeout(timeout);
  }, [props.transactions, props.userId, props.username, isOnline]);
  // ---------------------------------

  // Kasir Management State (Form inputs remain local)
  const [kasirFormId, setKasirFormId] = useState('')
  const [kasirFormName, setKasirFormName] = useState('')
  const [kasirFormPin, setKasirFormPin] = useState('')
  const [kasirFormTargetTrx, setKasirFormTargetTrx] = useState('')
  const [editKasirId, setEditKasirId] = useState<string | null>(null)

  // Izin State
  const [izinNamaKasir, setIzinNamaKasir] = useState('')
  const [izinTanggal, setIzinTanggal] = useState(getLocalDateString())
  const [izinAlasan, setIzinAlasan] = useState('')
  const [catatanIzin, setCatatanIzin] = useState<any[]>([])
  const STORAGE_KEY_IZIN = `alphaPro_${currentTargetStoreId}_catatanIzin`
  const [expandedMonthIzin, setExpandedMonthIzin] = useState<string | null>(null)

  // Pantau State


  // Absensi Modal State
  const [absenTab, setAbsenTab] = useState<'summary' | 'full'>('summary')
  const [absenLiburHistoryId, setAbsenLiburHistoryId] = useState<string | null>(null)
  const [detailedSummaryKasirId, setDetailedSummaryKasirId] = useState<string | null>(null)
  const [detailedSummaryFilter, setDetailedSummaryFilter] = useState<'ringkasan' | 'telat' | 'lembur' | 'libur' | 'log'>('ringkasan')
  const [lateShiftFilter, setLateShiftFilter] = useState<'all' | 'Pagi' | 'Siang' | 'Malam'>('all')
  const [absenFilterMonth, setAbsenFilterMonth] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })

  // Grafik State
  const [grafikFilterKasir, setGrafikFilterKasir] = useState('Semua')
  const [grafikRange, setGrafikRange] = useState<'harian'|'mingguan'|'bulanan'>('harian')
  const [grafikType, setGrafikType] = useState<'bar'|'line'|'pie'>('bar')
  const [grafikRefreshKey, setGrafikRefreshKey] = useState(0)
  const [showAllGrafikCategories, setShowAllGrafikCategories] = useState(false)

  // Performa State
  const [performaRange, setPerformaRange] = useState<'harian'|'mingguan'|'bulanan'>('bulanan')

  // Helper filter transaksi penjualan riil (100% identik dengan ProfitOwnerView & PerformaKasirView)
  const isPureSalesTx = (t: any) => {
    if (!t) return false;
    const kat = (t.kategori || '').toLowerCase().trim();
    if (!kat) return false;
    if (
      kat.startsWith('isi') ||
      kat.includes('isi saldo') ||
      kat.includes('isi modal') ||
      kat.includes('setor modal') ||
      kat.includes('tambah saldo') ||
      kat.includes('topup saldo') ||
      kat.includes('real aplikasi')
    ) {
      return false;
    }
    const ket = (t.keterangan || '').toUpperCase();
    if (ket.includes('[KHUSUS]')) {
      return false;
    }
    return true;
  };

  // Analytics State
  const [analyticsData, setAnalyticsData] = useState<any[]>([])
  const [analyticsRawData, setAnalyticsRawData] = useState<any[]>([])
  const [analyticsAdminPindahTxs, setAnalyticsAdminPindahTxs] = useState<any[]>([])
  const [isAnalyticsLoading, setIsAnalyticsLoading] = useState(false)

  const activeOwnerSubView = (props.activeView?.startsWith('view-owner-') && props.activeView !== 'view-owner-paket-data') ? props.activeView.replace('view-owner-', '') : null
  const isOwnerSubView = !!activeOwnerSubView

  useEffect(() => {
    if (activeOwnerSubView === 'performa' || activeOwnerSubView === 'grafik') {
      let isSubscribed = true
      const fetchAnalytics = async () => {
        setIsAnalyticsLoading(true)
        try {
          const now = new Date()
          let days = 30
          
          if (activeOwnerSubView === 'performa') {
            if (performaRange === 'harian') days = 0
            else if (performaRange === 'mingguan') days = 7
            else days = 31
          } else {
            if (grafikRange === 'harian') days = 7
            else if (grafikRange === 'mingguan') days = 30
            else days = 366 // 1 Tahun penuh (365/366 hari)
          }

          const cutoffDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days)
          const fmt = (d: Date) => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0')
          const startStr = fmt(cutoffDate)
          const storeId = (props.pantauStoreId && props.pantauStoreId !== 'all') 
            ? props.pantauStoreId 
            : (props.activeStoreId && props.activeStoreId !== 'all' ? props.activeStoreId : 'all')

          // Helper to process and aggregate rows safely
          const processTransactions = (rows: any[]) => {
            const adminPindahRows = rows.filter(r => {
              if (!r) return false
              if (storeId !== 'all' && r.store_id && r.store_id !== storeId) return false
              const txDay = typeof r.timestamp === 'string' ? r.timestamp.substring(0, 10) : ''
              if (startStr && txDay < startStr) return false
              return extractAdminPindahFee(r) > 0
            })

            const valid = rows.filter(r => {
              if (!isPureSalesTx(r)) return false
              if (storeId !== 'all' && r.store_id && r.store_id !== storeId) return false
              const txDay = typeof r.timestamp === 'string' ? r.timestamp.substring(0, 10) : ''
              return !startStr || txDay >= startStr
            })

            const aggregated = valid.reduce((acc, row) => {
              const day = typeof row.timestamp === 'string' ? row.timestamp.substring(0, 10) : ''
              if (!day) return acc
              const kId = row.kasir_id || 'Unknown'
              const key = `${day}_${kId}`
              if (!acc[key]) {
                acc[key] = { kasir_id: kId, tanggal: day, total_omzet: 0, total_transaksi: 0, total_admin: 0 }
              }
              const txStoreId = row.store_id || (storeId !== 'all' ? storeId : undefined)
              const txLabels = txStoreId ? getStoredCustomLabels(txStoreId) : ownerCustomLabels
              const fin = getTransactionFinancials(row, txLabels)
              const isTarik = (row.kategori || '').toLowerCase() === 'tarik tunai'
              if (!isTarik) {
                acc[key].total_omzet += fin.modalRiil
              }
              acc[key].total_transaksi += 1
              acc[key].total_admin += fin.adminBersih
              return acc
            }, {} as Record<string, any>)

            return {
              grouped: Object.values(aggregated),
              raw: valid,
              adminPindahRows
            }
          }

          // 1. Process from local props.allTransactions / props.transactions first as immediate fallback
          const localPool = (props.allTransactions && props.allTransactions.length > 0)
            ? props.allTransactions
            : (props.transactions || [])
          
          const localResult = processTransactions(localPool)
          if (localResult.grouped.length > 0 && isSubscribed) {
            setAnalyticsData(localResult.grouped)
            setAnalyticsRawData(localResult.raw)
          }
          if (isSubscribed) {
            setAnalyticsAdminPindahTxs(localResult.adminPindahRows)
          }

          // 2. Muat langsung dari tabel rekap instan database (profit_harian)
          let loadedFromDatabase = false;
          let effectiveUid = props.userId;
          if (!effectiveUid) {
            try {
              const { data: authData } = await supabase.auth.getUser();
              effectiveUid = authData.user?.id || '';
            } catch (e) {
              // fallback
            }
          }

          try {
            // Prioritas 2A: Cek tabel profit_harian (tabel resmi Supabase)
            let phQuery = supabase
              .from('profit_harian')
              .select('*')
              .neq('kasir_id', 'Semua')
              .gte('tanggal', startStr)
              .order('tanggal', { ascending: false });

            if (storeId && storeId !== 'all') {
              phQuery = phQuery.eq('store_id', storeId);
            }

            const { data: phData, error: phError } = await phQuery;
            const distinctDates = new Set((phData || []).map((r: any) => typeof r.tanggal === 'string' ? r.tanggal.substring(0, 10) : String(r.tanggal))).size;
            const minDatesRequired = grafikRange === 'harian' ? 2 : grafikRange === 'mingguan' ? 5 : 10;

            if (!phError && phData && phData.length > 0 && distinctDates >= minDatesRequired) {
              loadedFromDatabase = true;
              const convertedGrouped = phData.map((r: any) => ({
                kasir_id: r.kasir_id,
                tanggal: typeof r.tanggal === 'string' ? r.tanggal.substring(0, 10) : String(r.tanggal),
                total_omzet: Number(r.total_omzet || 0),
                total_transaksi: Number(r.total_transaksi || 0),
                total_admin: Number(r.total_profit_admin || 0),
                omzet_penjualan: Number(r.total_omzet || 0),
                kategori_breakdown: {}
              }));

              // Gabungkan live data hari ini dari memory lokal jika ada
              const todayISO = formatLocalISO(now);
              const todayLocalTxs = localPool.filter((t: any) => {
                if (!t || !t.timestamp || !t.timestamp.startsWith(todayISO)) return false;
                if (!isPureSalesTx(t)) return false;
                if (storeId !== 'all' && t.store_id && t.store_id !== storeId) return false;
                return true;
              });

              if (todayLocalTxs.length > 0) {
                const todayAggregated: Record<string, any> = {};
                todayLocalTxs.forEach((t: any) => {
                  const kId = (t.kasir_id || 'Unknown').trim();
                  const key = `${todayISO}_${kId}`;
                  if (!todayAggregated[key]) {
                    todayAggregated[key] = {
                      kasir_id: kId,
                      tanggal: todayISO,
                      total_omzet: 0,
                      total_transaksi: 0,
                      total_admin: 0,
                      omzet_penjualan: 0,
                      kategori_breakdown: {}
                    };
                  }
                  todayAggregated[key].total_omzet += Number(t.nominal || 0);
                  todayAggregated[key].total_transaksi += 1;
                  todayAggregated[key].total_admin += Number(t.adminFee ?? t.admin_fee ?? 0);
                  if ((t.kategori || '').toLowerCase() !== 'tarik tunai') {
                    todayAggregated[key].omzet_penjualan += Number(t.nominal || 0);
                  }
                  const cat = getTransactionDisplayTitle(t, ownerCustomLabels);
                  todayAggregated[key].kategori_breakdown[cat] = (todayAggregated[key].kategori_breakdown[cat] || 0) + Number(t.nominal || 0);
                });

                const withoutToday = convertedGrouped.filter((g: any) => g.tanggal !== todayISO);
                setAnalyticsData([...withoutToday, ...Object.values(todayAggregated)]);
              } else {
                setAnalyticsData(convertedGrouped);
              }
            }
          } catch (e) {
            console.warn('Gagal muat profit_harian:', e);
          }

          // Prioritas 2B: Cek tabel daily_analytics jika profit_harian belum ada/kosong
          if (!loadedFromDatabase) {
            try {
              let analyticsQuery = supabase
                .from('daily_analytics')
                .select('*')
                .gte('tanggal', startStr)
                .order('tanggal', { ascending: false });

              if (effectiveUid) analyticsQuery = analyticsQuery.eq('user_id', effectiveUid);
              if (storeId !== 'all') analyticsQuery = analyticsQuery.eq('store_id', storeId);

              const { data: summaryData, error: summaryError } = await analyticsQuery;
              const distinctDailyDates = new Set((summaryData || []).map((r: any) => typeof r.tanggal === 'string' ? r.tanggal.substring(0, 10) : String(r.tanggal))).size;
              const minDatesRequired = grafikRange === 'harian' ? 2 : grafikRange === 'mingguan' ? 5 : 10;

              if (!summaryError && summaryData && summaryData.length > 0 && distinctDailyDates >= minDatesRequired) {
                loadedFromDatabase = true;
                const convertedGrouped = summaryData.map((r: any) => ({
                  kasir_id: r.kasir_id,
                  tanggal: r.tanggal,
                  total_omzet: Number(r.total_omzet || 0),
                  total_transaksi: Number(r.total_transaksi || 0),
                  total_admin: Number(r.total_laba || 0),
                  omzet_penjualan: Number(r.omzet_penjualan || 0),
                  kategori_breakdown: r.kategori_breakdown || {}
                }));

                const todayISO = formatLocalISO(now);
                const todayLocalTxs = localPool.filter((t: any) => {
                  if (!t || !t.timestamp || !t.timestamp.startsWith(todayISO)) return false;
                  if (!isPureSalesTx(t)) return false;
                  if (storeId !== 'all' && t.store_id && t.store_id !== storeId) return false;
                  return true;
                });

                if (todayLocalTxs.length > 0) {
                  const todayAggregated: Record<string, any> = {};
                  todayLocalTxs.forEach((t: any) => {
                    const kId = (t.kasir_id || 'Unknown').trim();
                    const key = `${todayISO}_${kId}`;
                    if (!todayAggregated[key]) {
                      todayAggregated[key] = {
                        kasir_id: kId,
                        tanggal: todayISO,
                        total_omzet: 0,
                        total_transaksi: 0,
                        total_admin: 0,
                        omzet_penjualan: 0,
                        kategori_breakdown: {}
                      };
                    }
                    todayAggregated[key].total_omzet += Number(t.nominal || 0);
                    todayAggregated[key].total_transaksi += 1;
                    todayAggregated[key].total_admin += Number(t.adminFee ?? t.admin_fee ?? 0);
                    if ((t.kategori || '').toLowerCase() !== 'tarik tunai') {
                      todayAggregated[key].omzet_penjualan += Number(t.nominal || 0);
                    }
                    const cat = getTransactionDisplayTitle(t, ownerCustomLabels);
                    todayAggregated[key].kategori_breakdown[cat] = (todayAggregated[key].kategori_breakdown[cat] || 0) + Number(t.nominal || 0);
                  });

                  const withoutToday = convertedGrouped.filter((g: any) => g.tanggal !== todayISO);
                  setAnalyticsData([...withoutToday, ...Object.values(todayAggregated)]);
                } else {
                  setAnalyticsData(convertedGrouped);
                }
              }
            } catch (e) {
              console.warn('Gagal muat daily_analytics:', e);
            }
          }

          // 3. Muat data transaksi mentah untuk melengkapi rincian kategori & jam sibuk (dan fallback jika SQL cache belum ada)
          try {
            const queryLimit = grafikRange === 'bulanan' ? 10000 : grafikRange === 'mingguan' ? 5000 : 2000;
            const pageSize = 1000;
            let from = 0;
            let hasMore = true;
            let allRemoteRows: any[] = [];

            while (hasMore && isSubscribed) {
              let query = supabase
                .from('transactions')
                .select('id, kasir_id, nominal, admin_fee, timestamp, kategori, store_id, keterangan')
                .gte('timestamp', `${startStr}T00:00:00`)
                .order('timestamp', { ascending: false })
                .range(from, from + pageSize - 1);

              if (effectiveUid) {
                query = query.eq('user_id', effectiveUid);
              }
              if (storeId !== 'all') {
                query = query.eq('store_id', storeId);
              }

              const { data, error } = await query;

              if (error) {
                console.warn('Analytics remote fetch warning:', error.message || error);
                hasMore = false;
              } else if (data && data.length > 0) {
                allRemoteRows.push(...data);
                if (data.length < pageSize || allRemoteRows.length >= queryLimit) {
                  hasMore = false;
                } else {
                  from += pageSize;
                }
              } else {
                hasMore = false;
              }
            }

            if (allRemoteRows.length > 0 && isSubscribed) {
              // Deduplicate remote + local by id
              const mapById = new Map<string, any>();
              allRemoteRows.forEach(r => { if (r.id) mapById.set(r.id, r); });
              localPool.forEach(r => {
                if (r.id && !mapById.has(r.id)) {
                  mapById.set(r.id, {
                    id: r.id,
                    kasir_id: r.kasir_id,
                    nominal: r.nominal,
                    admin_fee: r.adminFee ?? (r as any).admin_fee ?? 0,
                    timestamp: r.timestamp,
                    kategori: r.kategori,
                    store_id: r.store_id,
                    keterangan: r.keterangan
                  });
                }
              });
              const combinedList = Array.from(mapById.values());
              const remoteResult = processTransactions(combinedList.length > 0 ? combinedList : allRemoteRows);
              // Selalu perbarui analyticsData dengan hasil transaksi mentah agar semua hari terisi 100%
              if (remoteResult.grouped.length > 0) {
                setAnalyticsData(remoteResult.grouped);
              }
              setAnalyticsRawData(remoteResult.raw);
              setAnalyticsAdminPindahTxs(remoteResult.adminPindahRows);
            }
          } catch (e) {
            console.warn('Raw fetch error:', e);
          }
        } catch (err) {
          console.error('Error fetching analytics:', err)
        } finally {
          if (isSubscribed) setIsAnalyticsLoading(false)
        }
      }
      fetchAnalytics()
      return () => { isSubscribed = false }
    }
  }, [activeOwnerSubView, performaRange, grafikRange, props.activeStoreId, props.pantauStoreId, props.userId, props.allTransactions, grafikRefreshKey])

  const [ownerSaldoKasirId, setOwnerSaldoKasirId] = useState('')
  const [ownerSaldoNominal, setOwnerSaldoNominal] = useState('')
  const [ownerSaldoKategori, setOwnerSaldoKategori] = useState('Isi Saldo Bank')

  const [auditFilterDate, setAuditFilterDate] = useState('')

  const auditHistory = useMemo(() => {
    if (!props.allTransactions) return []
    
    // Kelompokkan berdasarkan tanggal -> kasirId
    const groups: Record<string, Record<string, Transaction[]>> = {}
    
    props.allTransactions.forEach(t => {
      const dateStr = t.timestamp.split('T')[0]
      const kasir = t.kasir_id || 'Unknown'
      if (!groups[dateStr]) groups[dateStr] = {}
      if (!groups[dateStr][kasir]) groups[dateStr][kasir] = []
      groups[dateStr][kasir].push(t)
    })

    const results = []
    
    // Sort tanggal dari terbaru ke terlama
    const sortedDates = Object.keys(groups).sort((a, b) => b.localeCompare(a))
    
    for (const dateStr of sortedDates) {
      for (const kasir of Object.keys(groups[dateStr])) {
        const txs = groups[dateStr][kasir]
        
        // Cari transaksi closing / Isi Saldo Real
        const saldoRealTxs = txs.filter(t => t.kategori === 'Isi Saldo Real Aplikasi')
        if (saldoRealTxs.length === 0) continue // Belum closing / tidak ada data
        
        // Asumsi saldo real diambil dari total, atau mungkin cuma 1 row saat closing
        const saldoReal = saldoRealTxs.reduce((s, t) => s + t.nominal, 0)
        
        // Custom labels untuk toko kasir ini agar support ganti nama channel/kategori transfer apapun
        const storeId = txs[0]?.store_id || props.activeStoreId
        const customLabels = getStoredCustomLabels(storeId)

        // Hitung saldo sistem secara akurat persis seperti Jurnal Penyesuaian
        const isiBank = txs.filter(t => t.kategori === 'Isi Saldo Bank').reduce((s, t) => s + t.nominal, 0)
        const totalDigitalKeluar = txs.filter(t => isDigitalTransferTx(t, customLabels)).reduce((s, t) => s + t.nominal, 0)
        
        const currentSaldoBank = isiBank - totalDigitalKeluar
        const selisih = saldoReal - currentSaldoBank
        
        const kasirName = props.kasirList[kasir]?.name || kasir
        
        // Format tanggal (misal: "22 Agustus 2026")
        const dateObj = parseLocalISO(dateStr)
        const tglFormatted = dateObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
        
        // Tambahkan konteks "Hari Ini" atau "Kemarin"
        const today = new Date()
        const todayStr = getLocalDateString()
        const yesterdayDate = new Date(today)
        yesterdayDate.setDate(yesterdayDate.getDate() - 1)
        const yesterdayStr = yesterdayDate.toISOString().split('T')[0]
        
        let dayContext = ''
        if (dateStr === todayStr) dayContext = 'Hari Ini'
        else if (dateStr === yesterdayStr) dayContext = 'Kemarin'
        else dayContext = dateObj.toLocaleDateString('id-ID', { weekday: 'long' })
        
        results.push({
          tanggal: tglFormatted,
          tanggalAsli: dateStr,
          dayContext,
          kasirId: kasir,
          kasirName: kasirName,
          saldoReal,
          saldoBuku: currentSaldoBank,
          selisih: selisih,
          storeId: storeId
        })
      }
    }
    
    return results
  }, [props.allTransactions, props.kasirList, props.activeStoreId])

  const handleViewAuditDetail = (tanggalAsli: string, kasirId: string) => {
    if (props.setFilterTanggal) props.setFilterTanggal(tanggalAsli);
    if (props.setFilterKasir) props.setFilterKasir(kasirId);
    props.setActiveView(props.isPc ? 'view-owner-laporan' : 'view-laporan');
  };


  // Auto-close sub-panels when navigating away to any other view
  useEffect(() => {
    setShowRincian(false)
    setShowLainnya(false)
  }, [props.activeView])

  useEffect(() => {
    if (activeOwnerSubView === 'izin') {
      try {
        const saved = localStorage.getItem(STORAGE_KEY_IZIN)
        if (saved) setCatatanIzin(JSON.parse(saved))
        else setCatatanIzin([])
      } catch (e) {
        console.error('Failed to load izin', e)
      }
    }
  }, [activeOwnerSubView, STORAGE_KEY_IZIN])

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])


  const simpanIzin = () => {
    if (!izinNamaKasir || !izinTanggal || !izinAlasan.trim()) return props.showToast('Lengkapi semua data!')
    const baru = { nama: izinNamaKasir, tanggal: izinTanggal, alasan: izinAlasan.trim(), dicatatPada: getLocalISOString() }
    const updated = [baru, ...catatanIzin]
    setCatatanIzin(updated)
    localStorage.setItem(STORAGE_KEY_IZIN, JSON.stringify(updated))
    setIzinNamaKasir(''); setIzinAlasan('')
  }

  const hapusIzin = (index: number) => {
    props.onConfirm('HAPUS IZIN', 'Hapus catatan izin ini?', () => {
      const updated = catatanIzin.filter((_, i) => i !== index)
      setCatatanIzin(updated)
      localStorage.setItem(STORAGE_KEY_IZIN, JSON.stringify(updated))
      props.showToast("Berhasil Dihapus")
    })
  }

  const dayName = currentTime.toLocaleDateString('id-ID', { weekday: 'long' })
  const fullDate = currentTime.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
  const clockStr = currentTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  
  const totalPendapatanBersih = props.totalSaldoKas
  const penjualanDigital = props.penjualanDigital
  const kasModal = props.kasModal


  // Recalculate Owner Control stats to match RiwayatView behavior
  const todayISO = getLocalDateString()
  const ownerDisplayTxs = props.kasirRole === 'owner' 
    ? (props.filterKasir && props.filterKasir !== 'Semua' ? props.transactions.filter(t => t.kasir_id === props.filterKasir) : props.transactions)
    : props.transactions.filter(t => t.kasir_id === props.username);
  
  const ownerTodayTxs = ownerDisplayTxs.filter(t => t.timestamp.startsWith(todayISO) && !t.kategori.startsWith('Isi'))
  
  const currentMonthISO = todayISO.substring(0, 7);
  const ownerMonthTxs = ownerDisplayTxs.filter(t => t.timestamp.startsWith(currentMonthISO) && !t.kategori.startsWith('Isi'));
  
  const ownerMonthSalesTxs = ownerDisplayTxs.filter(t => {
    if (!t.timestamp.startsWith(currentMonthISO)) return false;
    const c = (t.kategori || '').toLowerCase();
    const k = (t.keterangan || '').toUpperCase();
    if (k.includes('[KHUSUS]') || k.includes('[NON_TUNAI]') || k.includes('[ADMIN_DALAM]')) return false;
    if (c.includes('isi saldo bank') || c.includes('isi modal') || c.includes('setor modal') || c.includes('tambah saldo') || c.includes('topup saldo') || c.includes('tarik tunai')) return false;
    return true;
  });

  const ownerEffectiveStoreId = (props.pantauStoreId && props.pantauStoreId !== 'all') ? props.pantauStoreId : (props.activeStoreId && props.activeStoreId !== 'all' ? props.activeStoreId : undefined);
  const [ownerLabelsTick, setOwnerLabelsTick] = useState(0);
  const ownerCustomLabels = useMemo(() => getStoredCustomLabels(ownerEffectiveStoreId), [ownerEffectiveStoreId, ownerLabelsTick]);

  const kasirFilterStorageKey = ownerEffectiveStoreId && ownerEffectiveStoreId !== 'all'
    ? `alphaPro_${ownerEffectiveStoreId}_showKasirFilter`
    : 'alphaPro_showKasirFilter';
  const [showBerandaKasirFilter, setShowBerandaKasirFilter] = useState<boolean>(
    () => localStorage.getItem(kasirFilterStorageKey) !== 'false'
  );
  useEffect(() => {
    const syncFilterPref = () => {
      const enabled = localStorage.getItem(kasirFilterStorageKey) !== 'false';
      setShowBerandaKasirFilter(enabled);
      if (!enabled && props.filterKasir && props.filterKasir !== 'Semua' && props.setFilterKasir) {
        props.setFilterKasir('Semua');
      }
    };
    syncFilterPref();
    window.addEventListener('storage', syncFilterPref);
    window.addEventListener('alphaShowKasirFilterChanged', syncFilterPref);
    return () => {
      window.removeEventListener('storage', syncFilterPref);
      window.removeEventListener('alphaShowKasirFilterChanged', syncFilterPref);
    };
  }, [kasirFilterStorageKey, props.filterKasir, props.setFilterKasir]);

  const ownerMonthTotalAdmin = ownerMonthSalesTxs.reduce((s, t) => s + getTransactionFinancials(t, ownerCustomLabels).adminBersih, 0);
  const ownerMonthTotalTrx = ownerMonthSalesTxs.length;

  const ownerMonthTotalUangMasuk = ownerMonthSalesTxs.reduce((s, t) => s + getTransactionFinancials(t, ownerCustomLabels).modalRiil, 0);

  const ownerTotalUangMasuk = ownerTodayTxs
    .filter(t => t.kategori !== 'Tarik Tunai' && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]'))
    .reduce((s, t) => s + getTransactionFinancials(t, ownerCustomLabels).modalRiil, 0);

  useEffect(() => {
    const handleLabelsUpdate = () => {
      setOwnerLabelsTick(prev => prev + 1);
    };
    window.addEventListener('alphaCustomLabelsUpdated', handleLabelsUpdate);
    return () => window.removeEventListener('alphaCustomLabelsUpdated', handleLabelsUpdate);
  }, []);

  useEffect(() => {
    if (ownerEffectiveStoreId) {
      supabase
        .from('store_custom_labels')
        .select('labels')
        .eq('store_id', ownerEffectiveStoreId)
        .maybeSingle()
        .then(({ data }) => {
          if (data?.labels) {
            localStorage.setItem(`alphaPro_${ownerEffectiveStoreId}_custom_labels`, JSON.stringify(data.labels));
            setOwnerLabelsTick(prev => prev + 1);
          }
        });
    }
  }, [ownerEffectiveStoreId]);

  const [showAdminDetail, setShowAdminDetail] = useState(false);
  const [showWalletBreakdownModal, setShowWalletBreakdownModal] = useState(false);

  const ownerTotalAdminTunai = ownerTodayTxs.filter(t => 
    !(t.keterangan || '').includes('[ADMIN_DALAM]') &&
    !(t.keterangan || '').includes('[KHUSUS]') && 
    !(t.keterangan || '').includes('[NON_TUNAI]')
  ).reduce((s, t) => s + getTransactionFinancials(t, ownerCustomLabels).adminBersih, 0)

  const ownerTotalAdminNonTunai = ownerTodayTxs.filter(t => 
    !(t.keterangan || '').includes('[KHUSUS]') && 
    ((t.keterangan || '').includes('[ADMIN_DALAM]') || (t.keterangan || '').includes('[NON_TUNAI]'))
  ).reduce((s, t) => s + getTransactionFinancials(t, ownerCustomLabels).adminBersih, 0)

  // Total Admin Gabungan untuk display Laba (Tunai + Non Tunai)
  const ownerTotalAdmin = ownerTotalAdminTunai + ownerTotalAdminNonTunai
  
  const ownerTotalTrx = ownerTodayTxs.length
  const ownerTotalVolume = ownerTodayTxs.reduce((s, t) => s + getTransactionFinancials(t, ownerCustomLabels).modalRiil, 0)

  // Recalculate other stats for the 'Ringkasan Harian' modal consistency
  const ownerTotalAksesoris = ownerTodayTxs.filter(t => 
    t.kategori === 'Aksesoris' && 
    !(t.keterangan || '').includes('[KHUSUS]') && 
    !(t.keterangan || '').includes('[NON_TUNAI]')
  ).reduce((s, t) => s + t.nominal, 0)
  
  const ownerTotalTarik = ownerTodayTxs.filter(t => 
    t.kategori === 'Tarik Tunai' && 
    !(t.keterangan || '').includes('[KHUSUS]') && 
    !(t.keterangan || '').includes('[NON_TUNAI]')
  ).reduce((s, t) => s + getTarikCashKeluar(t, ownerCustomLabels), 0)
  
  const ownerPenjualanDigital = ownerTodayTxs.filter(t => 
    isDigitalTransferTx(t, ownerCustomLabels) && 
    !(t.keterangan || '').includes('[KHUSUS]') && 
    !(t.keterangan || '').includes('[NON_TUNAI]')
  ).reduce((s, t) => s + getTransactionFinancials(t, ownerCustomLabels).modalRiil, 0)
  
  const ownerKasModal = ownerDisplayTxs.filter(t => t.timestamp.startsWith(todayISO) && t.kategori === 'Isi Modal Tunai Kasir').reduce((s, t) => s + t.nominal, 0)
  
  // Kas Lain Nya Calculations (Matching LaporanView logic)
  const ownerAdminDalam = ownerDisplayTxs.filter(t => t.timestamp.startsWith(todayISO) && (t.keterangan || '').includes('[ADMIN_DALAM]')).reduce((s, t) => s + getTransactionFinancials(t, ownerCustomLabels).adminBersih, 0)
  const ownerNonTunai = ownerDisplayTxs.filter(t => t.timestamp.startsWith(todayISO) && (t.keterangan || '').includes('[NON_TUNAI]')).reduce((s, t) => {
    const fin = getTransactionFinancials(t, ownerCustomLabels);
    return s + fin.modalRiil + fin.adminBersih;
  }, 0)
  const ownerKhusus = ownerDisplayTxs.filter(t => t.timestamp.startsWith(todayISO) && (t.keterangan || '').includes('[KHUSUS]')).reduce((s, t) => {
    const fin = getTransactionFinancials(t, ownerCustomLabels);
    return s + fin.modalRiil + fin.adminBersih;
  }, 0)

  const kasirAdminDalam = props.totalAdminDalam !== undefined
    ? props.totalAdminDalam
    : (props.transactions || [])
        .filter(t => (t.keterangan || '').includes('[ADMIN_DALAM]'))
        .reduce((s, t) => s + getTransactionFinancials(t, ownerCustomLabels).adminBersih, 0)

  const ownerTodayAllTxs = useMemo(
    () => ownerDisplayTxs.filter(t => t.timestamp.startsWith(todayISO)),
    [ownerDisplayTxs, todayISO]
  )
  const ownerWalletDeltas = sumWalletCashAndBankDeltas(ownerTodayAllTxs, ownerCustomLabels)
  const ownerTotalLaci = ownerKasModal + ownerPenjualanDigital + ownerTotalAksesoris + ownerTotalAdminTunai + (props.penjualanVoucherTunai || 0) + (props.penjualanPosTunai || 0) - ownerTotalTarik - ownerWalletDeltas.laciOutDelta
  
  // ownerSaldoBank calculation (Contribution to bank balance/plafon)
  const ownerTotalBankOut = ownerTodayTxs.filter(t => 
    isDigitalTransferTx(t, ownerCustomLabels)
  ).reduce((s, t) => s + getTransactionFinancials(t, ownerCustomLabels).modalRiil, 0)
  
  const ownerIsiBank = ownerDisplayTxs.filter(t => t.timestamp.startsWith(todayISO) && t.kategori === 'Isi Saldo Bank').reduce((s, t) => s + t.nominal, 0)
  const ownerSaldoBank = ownerIsiBank - ownerTotalBankOut + ownerWalletDeltas.bankDelta
  const berandaWalletMode = isWalletModeEnabled(props.financialSettings || financialSettings)
  const berandaWalletBalances = useMemo(
    () =>
      calculateWalletBalances(ownerTodayAllTxs, ownerCustomLabels, {
        voucherTunai: (props.penjualanVoucherTunai || 0) + (props.penjualanPosTunai || 0),
        paketDataQris: props.penjualanPaketDataQris || 0,
        posQris: props.penjualanPosQris || 0
      }),
    [ownerTodayAllTxs, ownerCustomLabels, props.penjualanVoucherTunai, props.penjualanPosTunai, props.penjualanPaketDataQris, props.penjualanPosQris]
  )
  const ownerDompetNonTunai = berandaWalletMode ? berandaWalletBalances.dompetOwner.saldoAkhir : 0
  const ownerTotalAsetLikuid = props.saldoBank + ownerTotalLaci + ownerDompetNonTunai
  const ownerTotalModalDisetor = ownerIsiBank + ownerKasModal
  const kasirLaciBreakdown = berandaWalletBalances.laciKasir

  const renderWalletBreakdownModal = () => {
    if (!showWalletBreakdownModal || !berandaWalletMode) return null
    return (
      <WalletBreakdownModal
        open={showWalletBreakdownModal && berandaWalletMode}
        onClose={() => setShowWalletBreakdownModal(false)}
        walletBalances={berandaWalletBalances}
        isSaving={props.isSaving}
        kasirRole={props.kasirRole}
        filterKasir={props.filterKasir}
        kasirList={props.kasirList}
        effectiveStoreId={ownerEffectiveStoreId}
        showToast={props.showToast}
        onManageAssetClick={() => props.setActiveView('view-isi-saldo')}
        handleSimpanIsiSaldo={props.handleSimpanIsiSaldo}
        onSimpanPindahSaldo={props.onSimpanPindahSaldo}
      />
    )
  }

  if (props.isPc && !isOwnerSubView) {
    if (!props.active) return null;

    const targetTrx = (props.kasirRole !== 'owner')
      ? (props.kasirList[props.username]?.targetTrx || (financialSettings?.defaultTargetTrx ? parseInt(financialSettings.defaultTargetTrx) : 0))
      : 0;
    const targetPct = targetTrx > 0 ? Math.min(Math.round((ownerTotalTrx / targetTrx) * 100), 100) : 0;
    const isTargetDone = targetPct >= 100;

    return (
      <div className="flex-1 flex flex-col h-full bg-slate-50 dark:bg-slate-900 p-6 overflow-y-auto hide-scrollbar gap-6 animate-in fade-in duration-200">
        {renderWalletBreakdownModal()}
        {/* TOP BAR / HEADER BERANDA PC */}
        <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 shadow-sm border border-slate-100 dark:border-slate-700/50 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-4">
            {props.storePhoto ? (
              <img src={props.storePhoto} className="w-14 h-14 rounded-2xl object-cover border-2 border-slate-200 dark:border-slate-700 shadow-md" alt="Store Logo" />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center text-2xl shadow-md">
                <i className="fa-solid fa-store"></i>
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black text-slate-800 dark:text-white uppercase tracking-tight">{props.storeName || 'ALFAZA CELL'}</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block mr-1.5 animate-pulse"></span>
                  SISTEM AKTIF
                </span>
              </div>
              <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mt-0.5">{props.storeSubtext || 'Agen Brilink & Konter Pulsa'}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Filter Toko & Filter Kasir (Model Persis Mode HP) */}
            {props.kasirRole === 'owner' && (
              <div className="flex items-center bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl px-3 py-1.5 shadow-sm gap-2">
                {/* Select Toko */}
                <div className="relative flex items-center gap-1.5">
                  <i className="fa-solid fa-store text-blue-600 dark:text-blue-400 text-xs"></i>
                  <select
                    value={props.pantauStoreId || 'all'}
                    onChange={(e) => props.setPantauStoreId && props.setPantauStoreId(e.target.value)}
                    className="bg-transparent text-slate-800 dark:text-white text-xs font-black outline-none border-none cursor-pointer appearance-none pr-5 uppercase tracking-wider font-sans py-1 max-w-[130px] truncate"
                  >
                    <option value="all" className="text-slate-800 dark:text-slate-900">SEMUA TOKO</option>
                    {(props.stores || []).map((store) => (
                      <option key={store.id} value={store.id} className="text-slate-800 dark:text-slate-900">{store.name}</option>
                    ))}
                  </select>
                  <i className="fa-solid fa-chevron-down absolute right-0 top-1/2 -translate-y-1/2 text-[8px] text-slate-400 pointer-events-none"></i>
                </div>

                {/* Select Kasir */}
                {showBerandaKasirFilter && (
                  <>
                    <div className="w-[1px] h-5 bg-slate-200 dark:bg-slate-700 shrink-0"></div>
                    <div className="relative flex items-center gap-1.5">
                      <i className="fa-solid fa-user-tie text-indigo-600 dark:text-indigo-400 text-xs"></i>
                      <select
                        value={props.filterKasir || 'Semua'}
                        onChange={(e) => props.setFilterKasir && props.setFilterKasir(e.target.value)}
                        disabled={props.pantauStoreId === 'all'}
                        className={cn(
                          "bg-transparent text-xs font-black outline-none border-none cursor-pointer appearance-none pr-5 uppercase tracking-wider font-sans py-1 max-w-[130px] truncate",
                          props.pantauStoreId === 'all' ? "text-slate-400 cursor-not-allowed" : "text-slate-800 dark:text-white"
                        )}
                      >
                        <option value="Semua" className="text-slate-800 dark:text-slate-900">SEMUA KASIR</option>
                        {props.kasirList && Object.entries(props.kasirList)
                          .filter(([id, acc]) => id.toLowerCase() !== 'owner' && (acc?.role || '').toLowerCase() !== 'owner')
                          .map(([id, acc]) => (
                            <option key={id} value={id} className="text-slate-800 dark:text-slate-900">{acc.name}</option>
                          ))}
                      </select>
                      <i className="fa-solid fa-chevron-down absolute right-0 top-1/2 -translate-y-1/2 text-[8px] text-slate-400 pointer-events-none"></i>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Jam & Tanggal Digital */}
            <div className="bg-slate-50 dark:bg-slate-900 px-4 py-2 rounded-2xl border border-slate-100 dark:border-slate-700/50 text-right">
              <p className="text-xs font-black text-slate-800 dark:text-slate-100 tabular-nums">{dayName}, {fullDate}</p>
              <p className="text-[10px] font-bold text-blue-600 dark:text-blue-400 tabular-nums uppercase tracking-widest mt-0.5"><i className="fa-regular fa-clock mr-1"></i> {clockStr}</p>
            </div>

            {/* Tombol Lonceng Notifikasi */}
            <div className="relative">
              <button
                onClick={() => {
                  if (props.kasirRole === 'owner') {
                    setShowNotifModal(true);
                  } else {
                    setShowKasirNotif(!showKasirNotif);
                  }
                }}
                className={cn(
                  "w-11 h-11 rounded-2xl flex items-center justify-center transition-all relative active:scale-95 border",
                  (props.kasirRole === 'owner' ? totalUnreadCount > 0 : (kasirLateHistory.length > 0 || activePesanMendadak))
                    ? "bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100 animate-pulse"
                    : "bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:text-slate-800 dark:hover:text-white"
                )}
                title="Pemberitahuan & Notifikasi"
              >
                <i className="fa-solid fa-bell text-sm"></i>
                {(props.kasirRole === 'owner' ? totalUnreadCount > 0 : (kasirLateHistory.length > 0 || activePesanMendadak)) && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center shadow-md">
                    {props.kasirRole === 'owner' ? totalUnreadCount : (kasirLateHistory.length + (activePesanMendadak ? 1 : 0))}
                  </span>
                )}
              </button>
            </div>

            {/* Tombol Closing Shift / Tutup Shift */}
            {props.onJurnalClick && (
              <button
                onClick={props.onJurnalClick}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 active:scale-95 transition-all shadow-md shadow-indigo-500/20"
                title="Buka Closing & Setoran Kasir"
              >
                <i className="fa-solid fa-scale-balanced text-xs"></i>
                <span>CLOSING</span>
              </button>
            )}

            {/* Tombol Langsung ke Mesin Kasir / Input Transaksi */}
            <button
              onClick={() => props.setActiveView('view-input-transaksi')}
              className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white px-5 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 active:scale-95 transition-all shadow-md shadow-blue-500/20"
            >
              <i className="fa-solid fa-cash-register text-xs"></i>
              <span>Input Transaksi</span>
            </button>
          </div>
        </div>

        {/* SECTION 1: 4 KARTU ASET LIKUID & FISIK (LEGA & INFORMATIF) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 shrink-0">
          {/* Card 1: Saldo Bank */}
          <div
            onClick={() => berandaWalletMode && setShowWalletBreakdownModal(true)}
            className={cn(
              "bg-gradient-to-br from-blue-600 to-indigo-700 p-6 rounded-3xl shadow-sm text-white relative overflow-hidden flex flex-col justify-between",
              berandaWalletMode && "cursor-pointer hover:brightness-105 transition-all active:scale-[0.99]"
            )}
          >
            <div className="absolute right-3 bottom-2 text-white/10 text-6xl font-bold"><i className="fa-solid fa-building-columns"></i></div>
            <div className="flex items-center justify-between z-10">
              <span className="text-[10px] font-black uppercase tracking-widest text-blue-100 flex items-center gap-2">
                <i className="fa-solid fa-building-columns text-blue-200"></i> Saldo Bank (Plafon)
              </span>
              <span className="text-[9px] bg-white/20 px-2 py-0.5 rounded-full font-bold">
                {berandaWalletMode ? 'RINCIAN ▾' : 'DIGITAL'}
              </span>
            </div>
            <div className="my-4 z-10">
              <p className="text-2xl font-black tracking-tight drop-shadow-sm">{formatRupiah(props.saldoBank)}</p>
              <p className="text-[9px] text-blue-100/90 font-medium mt-1">Plafon modal bank terdaftar</p>
            </div>
            <div className="pt-2 border-t border-white/20 flex justify-between items-center text-[9px] font-bold text-blue-100 z-10">
              <span>Mutasi Keluar Hari Ini</span>
              <span>{ownerTotalBankOut > 0 ? `-${formatRupiah(ownerTotalBankOut)}` : 'Stabil'}</span>
            </div>
          </div>

          {/* Card 2: Saldo Laci Kasir */}
          <div className="bg-gradient-to-br from-emerald-600 to-teal-700 p-6 rounded-3xl shadow-sm text-white relative overflow-hidden flex flex-col justify-between">
            <div className="absolute right-3 bottom-2 text-white/10 text-6xl font-bold"><i className="fa-solid fa-cash-register"></i></div>
            <div className="flex items-center justify-between z-10">
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-100 flex items-center gap-2">
                <i className="fa-solid fa-cash-register text-emerald-200"></i> Laci Kasir (Fisik)
              </span>
              <span className="text-[9px] bg-white/20 px-2 py-0.5 rounded-full font-bold">TUNAI</span>
            </div>
            <div className="my-4 z-10">
              <p className="text-2xl font-black tracking-tight drop-shadow-sm">{formatRupiah(ownerTotalLaci)}</p>
              <p className="text-[9px] text-emerald-100/90 font-medium mt-1">Uang cash fisik di laci kasir</p>
            </div>
            <div className="pt-2 border-t border-white/20 flex justify-between items-center text-[9px] font-bold text-emerald-100 z-10">
              <span>Modal Awal Kasir</span>
              <span>{formatRupiah(props.kasModal)}</span>
            </div>
          </div>

          {/* Card 3: Total Aset Likuid */}
          <div className="bg-gradient-to-br from-purple-600 to-violet-700 p-6 rounded-3xl shadow-sm text-white relative overflow-hidden flex flex-col justify-between">
            <div className="absolute right-3 bottom-2 text-white/10 text-6xl font-bold"><i className="fa-solid fa-vault"></i></div>
            <div className="flex items-center justify-between z-10">
              <span className="text-[10px] font-black uppercase tracking-widest text-purple-100 flex items-center gap-2">
                <i className="fa-solid fa-vault text-purple-200"></i> Total Aset Likuid
              </span>
              <span className="text-[9px] bg-white/20 px-2 py-0.5 rounded-full font-bold">TOTAL</span>
            </div>
            <div className="my-4 z-10">
              <p className="text-2xl font-black tracking-tight drop-shadow-sm">{formatRupiah(ownerTotalAsetLikuid)}</p>
              <p className="text-[9px] text-purple-100/90 font-medium mt-1">
                {berandaWalletMode ? 'Total uang konter (Bank + Tunai Laci + Dompet Owner)' : 'Total uang kasir (Bank + Tunai Laci)'}
              </p>
            </div>
            <div className="pt-2 border-t border-white/20 flex justify-between items-center text-[9px] font-bold text-purple-100 z-10">
              <span>Keamanan Saldo</span>
              <span className="text-emerald-300">Tercatat</span>
            </div>
          </div>

          {/* Card 4: Total Aset Masuk / Laba */}
          <div className="bg-gradient-to-br from-amber-500 to-orange-600 p-6 rounded-3xl shadow-sm text-white relative overflow-hidden flex flex-col justify-between">
            <div className="absolute right-3 bottom-2 text-white/10 text-6xl font-bold"><i className="fa-solid fa-hand-holding-dollar"></i></div>
            <div className="flex items-center justify-between z-10">
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-100 flex items-center gap-2">
                <i className="fa-solid fa-hand-holding-dollar text-amber-200"></i> Admin & Omset Masuk
              </span>
              <span className="text-[9px] bg-white/20 px-2 py-0.5 rounded-full font-bold">LABA</span>
            </div>
            <div className="my-4 z-10">
              <p className="text-2xl font-black tracking-tight drop-shadow-sm">{formatRupiah(ownerTotalAdmin)}</p>
              <p className="text-[9px] text-amber-100/90 font-medium mt-1">Total Admin Fee ({ownerTotalTrx} Transaksi)</p>
            </div>
            <div className="pt-2 border-t border-white/20 flex justify-between items-center text-[9px] font-bold text-amber-100 z-10">
              <span>Total Volume</span>
              <span>{formatRupiah(ownerTotalVolume).replace(',00', '')}</span>
            </div>
          </div>
        </div>

        {/* SECTION 2: GRID TENGAH (Kiri 7 Kolom: Pengumuman & Target & 5 Kategori; Kanan 5 Kolom: KasSummary & Akses Cepat) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* KOLOM KIRI (7 Kolom) */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            
            {/* Pengumuman & Running Text */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-5 shadow-sm border border-slate-100 dark:border-slate-700/50 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-2">
                  <i className="fa-solid fa-bullhorn text-blue-600"></i> Pengumuman Toko
                </span>
                <span className="text-[9px] font-black text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-0.5 rounded-full uppercase">Update</span>
              </div>
              
              <div className="p-3 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/20 dark:to-indigo-950/20 rounded-2xl border border-blue-100 dark:border-blue-900/30">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-relaxed">
                  {props.mainAnnouncement || 'Selamat datang di Sistem Kasir Alfaza Pro. Pastikan selalu cek fisik laci kasir dan sisa saldo m-banking sebelum pergantian shift.'}
                </p>
              </div>

              {(() => {
                const cleanTexts = (props.runningTexts || []).map(t => typeof t === 'string' ? t.trim() : '').filter(Boolean);
                if (cleanTexts.length === 0) return null;

                const unit = cleanTexts.join('   •••   ') + '   •••   ';
                let fullTrack = unit;
                while (fullTrack.length < 250) {
                  fullTrack += unit;
                }

                return (
                  <div 
                    className="overflow-hidden bg-slate-50 dark:bg-slate-900/50 py-2 px-3 rounded-xl border border-slate-100 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 relative group cursor-default select-none"
                    title="Arahkan kursor ke sini untuk menjeda teks"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="shrink-0 text-amber-500 dark:text-amber-400 text-xs flex items-center gap-1.5 pr-2.5 border-r border-slate-200 dark:border-slate-700 font-black uppercase text-[10px] tracking-wider">
                        <i className="fa-solid fa-sparkles text-amber-500 animate-pulse"></i> Motivasi
                      </span>
                      <div className="overflow-hidden relative flex-1 mask-fade-edges">
                        <div className="inline-flex shrink-0 animate-marquee items-center group-hover:[animation-play-state:paused]">
                          <span>{fullTrack}&nbsp;</span>
                          <span>{fullTrack}&nbsp;</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Target Transaksi Kasir Hari Ini */}
            {targetTrx > 0 && (
              <div className="bg-white dark:bg-slate-800 rounded-3xl p-5 shadow-sm border border-slate-100 dark:border-slate-700/50">
                <div className="flex justify-between items-center mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 flex items-center justify-center text-sm font-bold">
                      <i className="fa-solid fa-bullseye"></i>
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest">Target Transaksi Hari Ini</h4>
                      <p className="text-[10px] text-slate-400 font-medium">Performa kasir: {props.kasirName || 'Kasir'}</p>
                    </div>
                  </div>
                  {isTargetDone ? (
                    <span className="text-xs font-black text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-1 rounded-xl flex items-center gap-1.5 shadow-sm">
                      <i className="fa-solid fa-circle-check"></i> Target Tercapai!
                    </span>
                  ) : (
                    <span className="text-xs font-black text-slate-700 dark:text-slate-300 tabular-nums bg-slate-50 dark:bg-slate-900 px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700">
                      {ownerTotalTrx} / {targetTrx} TRX ({targetPct}%)
                    </span>
                  )}
                </div>
                <div className="h-3 w-full bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden p-0.5">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-1000",
                      isTargetDone ? "bg-gradient-to-r from-emerald-500 to-teal-400" : targetPct >= 70 ? "bg-gradient-to-r from-amber-400 to-orange-500" : "bg-gradient-to-r from-blue-500 to-indigo-600"
                    )}
                    style={{ width: `${targetPct}%` }}
                  ></div>
                </div>
              </div>
            )}

            {/* 5 Kategori Transaksi Hari Ini */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 shadow-sm border border-slate-100 dark:border-slate-700/50">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest flex items-center gap-2">
                  <i className="fa-solid fa-layer-group text-indigo-600"></i> Rincian Transaksi 5 Kategori
                </h4>
                <button
                  onClick={() => props.setActiveView('view-transaksi')}
                  className="text-[10px] font-black text-blue-600 dark:text-blue-400 hover:underline uppercase tracking-wider"
                >
                  Lihat Riwayat
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { label: 'Transfer Bank', color: 'border-blue-200 bg-blue-50/50 text-blue-700 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/30', icon: 'fa-building-columns' },
                  { label: 'DANA', color: 'border-cyan-200 bg-cyan-50/50 text-cyan-700 dark:bg-cyan-950/20 dark:text-cyan-400 dark:border-cyan-900/30', icon: 'fa-wallet' },
                  { label: 'FLIP', color: 'border-orange-200 bg-orange-50/50 text-orange-700 dark:bg-orange-950/20 dark:text-orange-400 dark:border-orange-900/30', icon: 'fa-arrow-right-arrow-left' },
                  { label: 'Order Kuota', color: 'border-emerald-200 bg-emerald-50/50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/30', icon: 'fa-mobile-screen' },
                  { label: 'Tarik Tunai', color: 'border-rose-200 bg-rose-50/50 text-rose-700 dark:bg-rose-950/20 dark:text-rose-400 dark:border-rose-900/30', icon: 'fa-money-bill-wave' },
                  { label: 'Aksesoris', color: 'border-fuchsia-200 bg-fuchsia-50/50 text-fuchsia-700 dark:bg-fuchsia-950/20 dark:text-fuchsia-400 dark:border-fuchsia-900/30', icon: 'fa-headphones' },
                ].map(cat => {
                  const txs = ownerTodayTxs.filter(t => t.kategori === cat.label);
                  const vol = txs.reduce((s, t) => s + getTransactionFinancials(t, ownerCustomLabels).modalRiil, 0);
                  const adm = txs.reduce((s, t) => s + getTransactionFinancials(t, ownerCustomLabels).adminBersih, 0);
                  return (
                    <div key={cat.label} className={cn("p-3.5 rounded-2xl border flex flex-col justify-between transition-all hover:scale-[1.02]", cat.color)}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider truncate">{cat.label}</span>
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 shadow-xs tabular-nums">{txs.length} Trx</span>
                      </div>
                      <div>
                        <p className="text-sm font-black text-slate-800 dark:text-white tabular-nums truncate">{formatRupiah(vol)}</p>
                        <p className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">Admin: +{formatRupiah(adm)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* KOLOM KANAN (5 Kolom: Kas Laci & Akses Cepat) */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            
            {/* Rincian Kas Laci (KasSummary Kasir) */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 shadow-sm border border-slate-100 dark:border-slate-700/50">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest flex items-center gap-2">
                  <i className="fa-solid fa-cash-register text-emerald-600"></i> Rincian Kas Laci Hari Ini
                </h4>
                <span className="text-[9px] font-black bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 px-2 py-0.5 rounded-full uppercase">Fisik</span>
              </div>

              <div className="space-y-2.5">
                <div className="flex justify-between items-center p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-700/50">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2"><i className="fa-solid fa-vault text-[11px] text-slate-400"></i> Modal Awal Kasir</span>
                  <span className="text-xs font-black text-slate-800 dark:text-white">{formatRupiah(props.kasModal)}</span>
                </div>
                {penjualanDigital !== 0 && (
                  <div className="flex justify-between items-center p-3 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/30">
                    <span className="text-xs font-bold text-blue-700 dark:text-blue-400 flex items-center gap-2"><i className="fa-solid fa-globe text-[11px]"></i> Penjualan Digital</span>
                    <span className="text-xs font-black text-blue-600 dark:text-blue-400">+{formatRupiah(penjualanDigital)}</span>
                  </div>
                )}
                {props.totalAksesoris !== 0 && (
                  <div className="flex justify-between items-center p-3 rounded-2xl bg-fuchsia-50/50 dark:bg-fuchsia-950/20 border border-fuchsia-100 dark:border-fuchsia-900/30">
                    <span className="text-xs font-bold text-fuchsia-700 dark:text-fuchsia-400 flex items-center gap-2"><i className="fa-solid fa-headphones text-[11px]"></i> Aksesoris</span>
                    <span className="text-xs font-black text-fuchsia-600 dark:text-fuchsia-400">+{formatRupiah(props.totalAksesoris)}</span>
                  </div>
                )}
                {ownerTotalAdmin !== 0 && (
                  <div className="flex justify-between items-center p-3 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30">
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-2"><i className="fa-solid fa-piggy-bank text-[11px]"></i> Admin Fee Terkumpul</span>
                    <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">+{formatRupiah(ownerTotalAdmin)}</span>
                  </div>
                )}
                {(props.penjualanVoucherTunai || 0) !== 0 && (
                  <div className="flex justify-between items-center p-3 rounded-2xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-100 dark:border-teal-900/30">
                    <span className="text-xs font-bold text-teal-700 dark:text-teal-400 flex items-center gap-2"><i className="fa-solid fa-box-open text-[11px]"></i> Penjualan Paket Data</span>
                    <span className="text-xs font-black text-teal-600 dark:text-teal-400">+{formatRupiah(props.penjualanVoucherTunai || 0)}</span>
                  </div>
                )}
                {(props.penjualanPosTunai || 0) !== 0 && (
                  <div className="flex justify-between items-center p-3 rounded-2xl bg-sky-50/50 dark:bg-sky-950/20 border border-sky-100 dark:border-sky-900/30">
                    <span className="text-xs font-bold text-sky-700 dark:text-sky-400 flex items-center gap-2"><i className="fa-solid fa-store text-[11px]"></i> Penjualan POS Kasir</span>
                    <span className="text-xs font-black text-sky-600 dark:text-sky-400">+{formatRupiah(props.penjualanPosTunai || 0)}</span>
                  </div>
                )}
                {props.totalTarik !== 0 && (
                  <div className="flex justify-between items-center p-3 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30">
                    <span className="text-xs font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2"><i className="fa-solid fa-money-bill-transfer text-[11px]"></i> Tarik Tunai Pembeli</span>
                    <span className="text-xs font-black text-rose-600 dark:text-rose-400">-{formatRupiah(props.totalTarik)}</span>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700 flex justify-between items-center">
                <span className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider">Total Kas Laci Fisik:</span>
                <span className="text-base font-black text-emerald-600 dark:text-emerald-400">{formatRupiah(ownerTotalLaci)}</span>
              </div>
            </div>

            {/* Akses Cepat Fitur Tambahan */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 shadow-sm border border-slate-100 dark:border-slate-700/50">
              <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest mb-4 flex items-center gap-2">
                <i className="fa-solid fa-bolt text-purple-600"></i> Akses Cepat Fitur
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { id: 'view-kasbon', label: 'Kasbon', icon: 'fa-file-invoice', color: 'bg-blue-600 hover:bg-blue-700' },
                  { id: 'view-kontak', label: 'Kontak', icon: 'fa-address-book', color: 'bg-emerald-600 hover:bg-emerald-700' },
                  { id: 'view-paket-data', label: 'Paket Data', icon: 'fa-box-open', color: 'bg-orange-500 hover:bg-orange-600' },
                  { id: 'view-kalender', label: 'Kalender', icon: 'fa-calendar-days', color: 'bg-rose-600 hover:bg-rose-700' },
                  { id: 'view-nota', label: 'Cetak Nota', icon: 'fa-receipt', color: 'bg-purple-600 hover:bg-purple-700' },
                  { id: 'view-otomatis', label: 'Preset Teks', icon: 'fa-wand-magic-sparkles', color: 'bg-indigo-600 hover:bg-indigo-700' },
                ].map(item => (
                  <button
                    key={item.id}
                    onClick={() => props.setActiveView(item.id)}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 flex flex-col items-center justify-center gap-2 transition-all active:scale-95 group"
                  >
                    <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-md transition-transform group-hover:scale-105", item.color)}>
                      <i className={cn("fa-solid text-sm", item.icon)}></i>
                    </div>
                    <span className="text-[10px] font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 3: TABEL TRANSAKSI TERAKHIR HARI INI (LIVE FEED KASIR) */}
        <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 shadow-sm border border-slate-100 dark:border-slate-700/50">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest flex items-center gap-2">
                <i className="fa-solid fa-clock-rotate-left text-blue-600"></i> Transaksi Terkini Hari Ini
              </h4>
              <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">Pantauan transaksi yang baru saja diinput kasir</p>
            </div>
            <button
              onClick={() => props.setActiveView('view-transaksi')}
              className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all active:scale-95"
            >
              <span>Lihat Seluruh Riwayat</span>
              <i className="fa-solid fa-chevron-right text-[9px]"></i>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-900/30">
                  <th className="py-3 px-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">Waktu</th>
                  <th className="py-3 px-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">Kasir</th>
                  <th className="py-3 px-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">Kategori</th>
                  <th className="py-3 px-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">Keterangan</th>
                  <th className="py-3 px-4 text-[9px] font-black text-slate-400 uppercase tracking-widest text-right">Nominal</th>
                  <th className="py-3 px-4 text-[9px] font-black text-slate-400 uppercase tracking-widest text-right">Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/30">
                {ownerTodayTxs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 font-bold text-xs uppercase tracking-widest">
                      Belum ada transaksi hari ini
                    </td>
                  </tr>
                ) : (
                  ownerTodayTxs.slice(0, 8).map(tx => {
                    const timeStr = tx.timestamp ? tx.timestamp.split('T')[1]?.substring(0, 5) || tx.timestamp : '-';
                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-colors">
                        <td className="py-3 px-4 text-xs font-bold text-slate-500 tabular-nums">{timeStr}</td>
                        <td className="py-3 px-4 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">{tx.kasir_id || '-'}</td>
                        <td className="py-3 px-4">
                          <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/30">
                            {tx.kategori}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-slate-800 dark:text-slate-200 max-w-[300px] truncate">{tx.keterangan || '-'}</td>
                        <td className="py-3 px-4 text-xs font-black text-slate-800 dark:text-white text-right tabular-nums">{formatRupiah(tx.nominal)}</td>
                        <td className="py-3 px-4 text-xs font-black text-emerald-600 dark:text-emerald-400 text-right tabular-nums">+{formatRupiah(tx.adminFee)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* POPUP NOTIFIKASI KASIR PC (LONCENG) */}
        {props.kasirRole !== 'owner' && showKasirNotif && (
          <div className="fixed inset-0 z-[9999] flex justify-end items-start p-6 pointer-events-none">
            <div className="fixed inset-0 bg-black/25 backdrop-blur-[1px] pointer-events-auto animate-in fade-in duration-200" onClick={() => setShowKasirNotif(false)} />
            <div className="relative w-96 bg-white dark:bg-slate-800 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-700 overflow-hidden z-10 pointer-events-auto animate-in slide-in-from-top-3 fade-in duration-200">
              <div className="px-5 py-4 bg-gradient-to-r from-rose-50 to-red-50 dark:from-rose-950/30 dark:to-red-950/30 border-b border-rose-100 dark:border-rose-900/30 flex items-center justify-between">
                <h4 className="text-xs font-black text-rose-600 dark:text-rose-400 uppercase tracking-widest flex items-center gap-2">
                  <i className="fa-solid fa-bell text-xs"></i> PEMBERITAHUAN KASIR
                </h4>
                <div className="flex items-center gap-2">
                  {kasirLateHistory.length > 0 && (
                    <button onClick={handleClearLateNotifs} className="px-2.5 py-1 bg-white dark:bg-slate-800 text-rose-600 text-[9px] font-black rounded-lg border border-rose-200 dark:border-rose-800">HAPUS</button>
                  )}
                  <button onClick={() => setShowKasirNotif(false)} className="w-6 h-6 rounded-full bg-rose-100 dark:bg-rose-900/40 text-rose-600 flex items-center justify-center text-xs font-bold">✕</button>
                </div>
              </div>
              <div className="max-h-80 overflow-y-auto p-4 space-y-3 bg-slate-50/50 dark:bg-slate-900/50">
                {activePesanMendadak && (
                  <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-rose-200 shadow-sm">
                    <p className="text-[9px] font-black text-rose-600 uppercase tracking-widest mb-1">Pesan Owner:</p>
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200">{activePesanMendadak}</p>
                  </div>
                )}
                {kasirLateHistory.length === 0 && !activePesanMendadak ? (
                  <div className="py-8 text-center text-slate-400 font-bold text-xs uppercase">Belum ada notifikasi</div>
                ) : (
                  kasirLateHistory.map((late, i) => (
                    <div key={i} className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-rose-100 shadow-sm flex flex-col gap-1">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-black text-slate-800 dark:text-white">{late.tanggal} • {late.jam}</span>
                        <span className="text-[9px] font-black text-rose-600 bg-rose-50 px-2 py-0.5 rounded">Telat {late.lateMins}m</span>
                      </div>
                      {late.alasan_telat && <p className="text-[10px] text-slate-500 mt-1">Alasan: {late.alasan_telat}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* MODAL NOTIFIKASI OWNER PC (LONCENG) */}
        {showNotifModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-700 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold text-sm shadow-md">
                    <i className="fa-solid fa-bell"></i>
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-tight">Notifikasi Owner</h3>
                    <p className="text-[10px] font-bold text-slate-400">Peringatan dan info penting toko</p>
                  </div>
                </div>
                <button onClick={() => setShowNotifModal(false)} className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs flex items-center justify-center">✕</button>
              </div>
              <div className="space-y-3 max-h-[400px] overflow-y-auto">
                {bonusKasirList.length > 0 && bonusKasirList.map((kasirName, idx) => (
                  <div key={idx} className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-black text-emerald-800 dark:text-emerald-300">🎉 Bonus 6 Bulan: <span className="text-emerald-700">{kasirName}</span></p>
                      <p className="text-[9px] text-emerald-600 dark:text-emerald-400 mt-0.5">Kasir telah mencapai kelipatan 6 bulan. Berikan bonus apresiasi.</p>
                    </div>
                    <button
                      onClick={() => markNotifAsRead(`bonus_${kasirName}_6m_${currentTodayStr.substring(0, 7)}`)}
                      className="shrink-0 flex items-center gap-1 text-[9px] font-black bg-emerald-600 text-white px-2.5 py-1.5 rounded-lg active:scale-95 cursor-pointer whitespace-nowrap"
                    >
                      <i className="fa-solid fa-check text-[9px]"></i> Telah Dibayar
                    </button>
                  </div>
                ))}
                {ownerLateKasirs.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800">
                    <p className="text-xs font-black text-rose-800 dark:text-rose-300">⏰ Kasir Terlambat Masuk Shift</p>
                    {ownerLateKasirs.map((late, i) => (
                      <p key={i} className="text-[10px] text-rose-600 dark:text-rose-400 mt-1">{late.name} (Shift {late.shift}) - Telat {late.lateMins} menit ({late.time})</p>
                    ))}
                  </div>
                )}
                {bonusKasirList.length === 0 && ownerLateKasirs.length === 0 && (
                  <div className="py-12 text-center text-slate-400 font-bold text-xs uppercase">Tidak ada notifikasi baru</div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={cn("page-view hide-scrollbar", props.active && "active")}>

      {/* ── POS KASIR OVERLAY ── */}
      {props.activeView === 'view-pos-kasir' && (
        <div className="absolute inset-0 z-[100] overflow-y-auto overflow-x-hidden w-full max-w-full bg-[#F7F7F7] pb-24 flex flex-col animate-in slide-in-from-right duration-300">
          <PosKasirView
            kasirName={props.kasirName}
            kasirRole={props.kasirRole}
            storeName={props.storeName}
            storeSubtext={props.storeSubtext}
            storePhoto={props.storePhoto}
            dayName={dayName}
            storeId={props.activeStoreId && props.activeStoreId !== 'all' ? props.activeStoreId : 'default'}
            clockStr={clockStr}
            fullDate={fullDate}
            onBack={() => props.setActiveView('view-beranda')}
          />
        </div>
      )}


      {!(props.isPc && isOwnerSubView) && (
        <>
          <GlobalHeader 
          storePhoto={props.storePhoto}
          storeName={props.storeName}
          storeSubtext={props.storeSubtext}
          kasirName={props.kasirName}
          kasirRole={props.kasirRole}
          dayName={dayName}
          fullDate={fullDate}
          clockStr={clockStr}
          onMenuClick={() => props.setIsSidePanelOpen(true)}
          onShowBannerClick={
            props.kasirRole === 'owner' && isBonusDismissed
              ? () => {
                  setIsBonusDismissed(false);
                  localStorage.removeItem('alphaPro_owner_bonus_dismissed');
                }
              : undefined
          }
          showNotifBadge={
            props.kasirRole === 'owner' 
              ? totalUnreadCount > 0 
              : (kasirLateHistory.length > 0 || Boolean(activePesanMendadak))
          }
          notifBadgeCount={
            props.kasirRole === 'owner' 
              ? totalUnreadCount 
              : (kasirLateHistory.length + (activePesanMendadak ? 1 : 0))
          }
          onNotifClick={() => {
            if (props.kasirRole === 'owner') {
              setShowNotifModal(true);
            } else {
              setShowKasirNotif(!showKasirNotif);
            }
          }}
          notifPopupContent={undefined}
        />

        {/* POPUP NOTIFIKASI KASIR (LONCENG) - DI ATAS KOLOM KASIR/TANGGAL & SALDO */}
        {props.kasirRole !== 'owner' && showKasirNotif && (
          <div className="fixed inset-0 z-[9999] flex justify-end items-start p-3 pt-14 pointer-events-none">
            {/* Backdrop transparan untuk klik luar menutup popup */}
            <div 
              className="fixed inset-0 bg-black/25 backdrop-blur-[1px] pointer-events-auto animate-in fade-in duration-200"
              onClick={() => setShowKasirNotif(false)}
            />
            
            {/* Floating popup content */}
            <div className="relative w-80 max-w-[calc(100vw-1.5rem)] bg-white rounded-3xl shadow-[0_20px_50px_-10px_rgba(0,0,0,0.35)] border border-slate-100 overflow-hidden z-10 pointer-events-auto animate-in slide-in-from-top-3 fade-in duration-200">
              <div className="px-4 py-3 bg-gradient-to-r from-rose-50 to-red-50 border-b border-rose-100 flex items-center justify-between">
                <h4 className="text-[11px] font-black text-rose-600 uppercase tracking-widest flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-rose-200/50 flex items-center justify-center shrink-0">
                    <i className="fa-solid fa-bell text-[10px]"></i>
                  </div>
                  PEMBERITAHUAN
                </h4>
                <div className="flex items-center gap-1.5">
                  {kasirLateHistory.length > 0 && (
                    <button 
                      onClick={handleClearLateNotifs}
                      className="px-2.5 py-1 bg-white hover:bg-rose-100 text-rose-600 text-[9px] font-black rounded-full shadow-xs border border-rose-200 transition-all cursor-pointer active:scale-95"
                    >
                      HAPUS
                    </button>
                  )}
                  <button 
                    onClick={() => setShowKasirNotif(false)}
                    className="w-6 h-6 rounded-full bg-rose-100/70 hover:bg-rose-200 text-rose-600 flex items-center justify-center transition-colors cursor-pointer text-[10px] font-black active:scale-90"
                    title="Tutup"
                  >
                    ✕
                  </button>
                </div>
              </div>
              <div className="max-h-72 overflow-y-auto p-3 space-y-3 bg-slate-50/50 hide-scrollbar">
                
                {/* Show Pesan Mendadak if exists */}
                {activePesanMendadak && (
                  <div className="bg-white p-3.5 rounded-2xl border border-rose-200 shadow-sm flex items-start gap-3 relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-1 h-full bg-rose-500"></div>
                    <div className="w-7 h-7 rounded-full bg-rose-100 flex items-center justify-center text-rose-600 shrink-0 mt-0.5">
                      <i className="fa-solid fa-bullhorn text-[11px]"></i>
                    </div>
                    <div className="flex-1">
                      <p className="text-[9px] font-black text-rose-600 uppercase tracking-widest mb-1">Pesan Owner</p>
                      <p className="text-[11px] font-bold text-slate-700 whitespace-pre-wrap leading-relaxed">{activePesanMendadak}</p>
                    </div>
                  </div>
                )}

                {kasirLateHistory.length === 0 && !activePesanMendadak ? (
                  <div className="py-8 flex flex-col items-center justify-center opacity-50">
                    <i className="fa-regular fa-bell-slash text-2xl text-slate-300 mb-2"></i>
                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Belum ada notifikasi</p>
                  </div>
                ) : (
                  kasirLateHistory.map((late, i) => (
                    <div key={i} className="bg-white p-3.5 rounded-2xl border border-rose-100 shadow-sm flex flex-col gap-2.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">{late.tanggal}</p>
                          <span className="text-sm font-black text-slate-800">{late.jam}</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[9px] font-black text-rose-600 bg-rose-50 px-2 py-1 rounded-lg border border-rose-100">Telat {late.lateMins}m</span>
                          <p className="text-[8px] font-bold text-slate-400 mt-1.5 uppercase">{late.shiftName}</p>
                        </div>
                      </div>
                      {late.alasan_telat && (
                        <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100 mt-1">
                          <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">ALASAN:</p>
                          <p className="text-[10px] font-bold text-slate-700 leading-relaxed">{late.alasan_telat}</p>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

      {renderWalletBreakdownModal()}
      <div className="mx-1.5 mb-3 mt-[-1.25rem] relative z-[40]">
        <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-500 rounded-t-[1.5rem] rounded-b-[2rem] shadow-lg border-[2px] border-white overflow-hidden relative">
          
          <div className="absolute top-3 w-full flex justify-center gap-1.5 z-20">
            <div onClick={() => document.getElementById('blue-carousel')?.scrollTo({left:0, behavior:'smooth'})} className={cn("h-1 rounded-full cursor-pointer transition-all", blueCardIndex === 0 ? "w-3.5 bg-white" : "w-1.5 bg-white/40")}></div>
            <div onClick={() => document.getElementById('blue-carousel')?.scrollTo({left: 9999, behavior:'smooth'})} className={cn("h-1 rounded-full cursor-pointer transition-all", blueCardIndex === 1 ? "w-3.5 bg-white" : "w-1.5 bg-white/40")}></div>
          </div>

          <div id="blue-carousel" onScroll={(e) => { const el = e.currentTarget; if (el.clientWidth > 0) setBlueCardIndex(Math.round(el.scrollLeft / el.clientWidth)); }} className="flex overflow-x-auto snap-x snap-mandatory hide-scrollbar w-full" style={{ scrollBehavior: 'smooth' }}>
            {/* Slide 1: Aset Bank & Laci Kasir */}
            <div className="snap-start shrink-0 w-full box-border px-3.5 pt-5 pb-3.5 flex justify-between items-stretch gap-2.5 overflow-hidden">
              {/* Kolom 1: Aset Bank */}
              <div
                onClick={() => berandaWalletMode && setShowWalletBreakdownModal(true)}
                className={cn("flex-1 min-w-0 flex flex-col justify-between gap-1.5", berandaWalletMode && "cursor-pointer active:opacity-90")}
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-6 h-6 rounded-full border border-white/40 bg-white/10 flex items-center justify-center shrink-0">
                      <i className="fa-solid fa-building-columns text-[10px] text-white"></i>
                    </div>
                    <p className="text-[11px] font-bold text-white leading-tight whitespace-nowrap">Aset Bank</p>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <p className="text-[14px] min-[375px]:text-[15px] sm:text-lg font-black text-white leading-tight tabular-nums whitespace-nowrap">
                      {formatRupiah(props.saldoBank)}
                    </p>
                    {berandaWalletMode && (
                      <i className="fa-solid fa-chevron-down text-[12px] text-white/90 shrink-0"></i>
                    )}
                  </div>
                </div>
                <p className="text-[10px] font-medium text-blue-100/90 leading-snug">
                  Sisa saldo di aplikasi &amp; rekening
                </p>
              </div>

              <div className="w-[1px] bg-white/20 shrink-0 rounded-full my-1"></div>

              {/* Kolom 2: Laci Kasir */}
              <div
                onClick={() => setShowRincian(true)}
                title="Klik untuk lihat rincian uang laci kasir"
                className="flex-1 min-w-0 flex flex-col justify-between gap-1.5 cursor-pointer active:opacity-90"
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-6 h-6 rounded-full border border-white/40 bg-white/10 flex items-center justify-center shrink-0">
                      <i className="fa-solid fa-cash-register text-[10px] text-white"></i>
                    </div>
                    <p className="text-[11px] font-bold text-white leading-tight whitespace-nowrap">Laci Kasir</p>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <p className="text-[14px] min-[375px]:text-[15px] sm:text-lg font-black text-white leading-tight tabular-nums whitespace-nowrap">
                      {formatRupiah(ownerTotalLaci)}
                    </p>
                    <i className="fa-solid fa-chevron-down text-[12px] text-white/90 shrink-0"></i>
                  </div>
                </div>
                <p className="text-[10px] font-medium text-blue-100/90 leading-snug">
                  Uang tunai fisik di laci kasir
                </p>
              </div>
            </div>

            {/* Slide 2: Total Aset Likuid & Total Modal Disetor */}
            <div className="snap-start shrink-0 w-full box-border px-3.5 pt-5 pb-3.5 flex justify-between items-stretch gap-2.5 overflow-hidden">
              <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                <div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-6 h-6 rounded-full border border-white/40 bg-white/10 flex items-center justify-center shrink-0">
                      <i className="fa-solid fa-vault text-[10px] text-white"></i>
                    </div>
                    <p className="text-[11px] font-bold text-white leading-tight">Total Aset Likuid</p>
                  </div>
                  <p className="text-[14px] min-[375px]:text-[15px] sm:text-lg font-black text-white leading-tight tabular-nums whitespace-nowrap mt-1.5">
                    {formatRupiah(ownerTotalAsetLikuid)}
                  </p>
                </div>
                <p className="text-[10px] font-medium text-blue-100/90 leading-snug">
                  {berandaWalletMode ? 'Bank + laci + dompet owner' : 'Gabungan saldo bank + laci'}
                </p>
              </div>

              <div className="w-[1px] bg-white/20 shrink-0 rounded-full my-1"></div>

              <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                <div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-6 h-6 rounded-full border border-white/40 bg-white/10 flex items-center justify-center shrink-0">
                      <i className="fa-solid fa-hand-holding-dollar text-[10px] text-white"></i>
                    </div>
                    <p className="text-[11px] font-bold text-white leading-tight">Total Modal Disetor</p>
                  </div>
                  <p className="text-[14px] min-[375px]:text-[15px] sm:text-lg font-black text-white leading-tight tabular-nums whitespace-nowrap mt-1.5">
                    {formatRupiah(ownerTotalModalDisetor)}
                  </p>
                </div>
                <p className="text-[10px] font-medium text-blue-100/90 leading-snug">
                  Modal awal + tambah saldo
                </p>
              </div>
            </div>
          </div>
          
          <div className="mx-4 mb-4 h-[1px] bg-white/10 rounded-full"></div>
          
          {/* TRANSAKSI 5 KATEGORI SEJEJER (FREE HORIZONTAL SCROLL) */}
          <div className="px-3 mb-2.5 relative z-20">
            <div className="bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 py-2.5 px-1 shadow-inner">
              <div 
                className="flex items-center overflow-x-auto hide-scrollbar w-full touch-pan-x select-none cursor-grab active:cursor-grabbing"
                style={{ scrollBehavior: 'smooth', WebkitOverflowScrolling: 'touch' }}
                onMouseDown={(e) => {
                  const el = e.currentTarget;
                  const startX = e.pageX - el.offsetLeft;
                  const scrollLeft = el.scrollLeft;
                  const onMouseMove = (ev: MouseEvent) => {
                    const x = ev.pageX - el.offsetLeft;
                    el.scrollLeft = scrollLeft - (x - startX);
                  };
                  const onMouseUp = () => {
                    window.removeEventListener('mousemove', onMouseMove);
                    window.removeEventListener('mouseup', onMouseUp);
                  };
                  window.addEventListener('mousemove', onMouseMove);
                  window.addEventListener('mouseup', onMouseUp);
                }}
              >
                {/* 1. TRX HARI INI */}
                <div className="min-w-[95px] flex-1 px-2.5 flex flex-col items-center justify-center text-center shrink-0">
                  <p className="text-[9px] font-black text-sky-200 uppercase tracking-wider mb-0.5 whitespace-nowrap">TRX HARI INI</p>
                  <p className="text-xs font-black text-white tabular-nums leading-tight mb-0.5 whitespace-nowrap">{ownerTotalTrx}</p>
                  <p className="text-[9px] font-medium text-blue-100/75 leading-none whitespace-nowrap">Jml Trx</p>
                </div>

                <div className="w-[1px] h-7 bg-white/20 shrink-0 rounded-full"></div>

                {/* 2. ADMIN / LABA */}
                <div 
                  onClick={() => setShowAdminDetail(true)}
                  title="Klik untuk lihat rincian Tunai & Non Tunai"
                  className="min-w-[105px] flex-1 px-2.5 flex flex-col items-center justify-center text-center shrink-0 cursor-pointer select-none active:scale-95 transition-all"
                >
                  <div className="flex items-center gap-1 mb-0.5">
                    <p className="text-[9px] font-black text-emerald-300 uppercase tracking-wider whitespace-nowrap">ADMIN / LABA</p>
                    <i className="fa-solid fa-circle-info text-[8px] text-emerald-300/80"></i>
                  </div>
                  <p className="text-xs font-black text-emerald-200 tabular-nums leading-tight mb-0.5 whitespace-nowrap">{formatRupiah(ownerTotalAdmin)}</p>
                  <p className="text-[9px] font-medium text-blue-100/75 leading-none whitespace-nowrap">Tunai & Non Tunai</p>
                </div>

                <div className="w-[1px] h-7 bg-white/20 shrink-0 rounded-full"></div>

                {/* 3. UANG MASUK */}
                <div className="min-w-[105px] flex-1 px-2.5 flex flex-col items-center justify-center text-center shrink-0">
                  <p className="text-[9px] font-black text-indigo-200 uppercase tracking-wider mb-0.5 whitespace-nowrap">UANG MASUK</p>
                  <p className="text-xs font-black text-white tabular-nums leading-tight mb-0.5 whitespace-nowrap">{formatRupiah(ownerTotalUangMasuk)}</p>
                  <p className="text-[9px] font-medium text-blue-100/75 leading-none whitespace-nowrap">Penjualan</p>
                </div>

                <div className="w-[1px] h-7 bg-white/20 shrink-0 rounded-full"></div>

                {/* 4. TARIK TUNAI */}
                <div className="min-w-[105px] flex-1 px-2.5 flex flex-col items-center justify-center text-center shrink-0">
                  <p className="text-[9px] font-black text-rose-300 uppercase tracking-wider mb-0.5 whitespace-nowrap">TARIK TUNAI</p>
                  <p className="text-xs font-black text-rose-200 tabular-nums leading-tight mb-0.5 whitespace-nowrap">{formatRupiah(ownerTotalTarik)}</p>
                  <p className="text-[9px] font-medium text-blue-100/75 leading-none whitespace-nowrap">Laci Keluar</p>
                </div>

                <div className="w-[1px] h-7 bg-white/20 shrink-0 rounded-full"></div>

                {/* 5. DEPOSIT SALDO */}
                <div className="min-w-[105px] flex-1 px-2.5 flex flex-col items-center justify-center text-center shrink-0">
                  <p className="text-[9px] font-black text-amber-300 uppercase tracking-wider mb-0.5 whitespace-nowrap">DEPOSIT SALDO</p>
                  <p className="text-xs font-black text-amber-200 tabular-nums leading-tight mb-0.5 whitespace-nowrap">{formatRupiah(ownerIsiBank)}</p>
                  <p className="text-[9px] font-medium text-blue-100/75 leading-none whitespace-nowrap">Isi Bank</p>
                </div>

              </div>
            </div>
          </div>
          
          {props.kasirRole === 'owner' && (
            <div className="px-3 pb-2.5 relative z-10">
              <div className="bg-white/95 rounded-xl p-1.5 shadow-sm border border-white/80">
                <div className="flex items-center justify-between px-1 mb-1">
                  <div className="flex items-center gap-1">
                    <i className="fa-solid fa-repeat text-blue-600 text-[9px]"></i>
                    <span className="text-[9px] font-black text-slate-800 tracking-tight leading-none">Pengaturan Switch</span>
                  </div>
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[7.5px] font-black leading-none">
                    <i className="fa-solid fa-circle-check text-[7.5px]"></i> Aktif
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  {/* Pill Kiri: Nama Toko */}
                  <div className="flex-1 min-w-0 bg-blue-50/90 hover:bg-blue-100/70 border border-blue-200/70 rounded-lg px-2 py-1 flex items-center gap-1.5 relative transition-colors">
                    <i className="fa-solid fa-store text-blue-600 text-xs shrink-0"></i>
                    <select
                      value={props.pantauStoreId || 'all'}
                      onChange={(e) => props.setPantauStoreId && props.setPantauStoreId(e.target.value)}
                      className="flex-1 min-w-0 bg-transparent text-slate-900 text-xs font-black outline-none border-none cursor-pointer appearance-none pr-4 truncate leading-tight font-sans py-0.5"
                    >
                      <option value="all" className="text-slate-900 text-sm font-bold">Semua Toko</option>
                      {(props.stores || []).map((store) => (
                        <option key={store.id} value={store.id} className="text-slate-900 text-sm font-bold">{store.name}</option>
                      ))}
                    </select>
                    <i className="fa-solid fa-chevron-down absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-blue-600 pointer-events-none"></i>
                  </div>

                  {/* Pill Kanan: Nama Kasir */}
                  {showBerandaKasirFilter && (
                    <>
                      <div className="w-[1px] h-5 bg-slate-200 shrink-0"></div>
                      <div className="flex-1 min-w-0 bg-purple-50/90 hover:bg-purple-100/70 border border-purple-200/70 rounded-lg px-2 py-1 flex items-center gap-1.5 relative transition-colors">
                        <i className="fa-solid fa-user-tie text-purple-600 text-xs shrink-0"></i>
                        <select
                          value={props.filterKasir || 'Semua'}
                          onChange={(e) => props.setFilterKasir && props.setFilterKasir(e.target.value)}
                          disabled={props.pantauStoreId === 'all'}
                          className={cn(
                            "flex-1 min-w-0 bg-transparent text-xs font-black outline-none border-none appearance-none pr-4 truncate leading-tight font-sans py-0.5",
                            props.pantauStoreId === 'all' ? "text-slate-400 cursor-not-allowed" : "text-slate-900 cursor-pointer"
                          )}
                        >
                          <option value="Semua" className="text-slate-900 text-sm font-bold">Semua Kasir</option>
                          {props.kasirList && Object.entries(props.kasirList).filter(([id, acc]) => id.toLowerCase() !== 'owner' && (acc.role || '').toLowerCase() !== 'owner').map(([id, acc]) => (
                            <option key={id} value={id} className="text-slate-900 text-sm font-bold">{acc.name}</option>
                          ))}
                        </select>
                        <i className={cn("fa-solid fa-chevron-down absolute right-2 top-1/2 -translate-y-1/2 text-[9px] pointer-events-none", props.pantauStoreId === 'all' ? "text-purple-300" : "text-purple-600")}></i>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
        
        {/* WHITE CAROUSEL HAS BEEN MOVED INTO BLUE CARD */}
      </div>

      {/* POPUP RINGKAS RINCIAN FEE (ADMIN / LABA) */}
      {showAdminDetail && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-200">
          <div 
            className="fixed inset-0" 
            onClick={() => setShowAdminDetail(false)}
          />
          <div className="relative w-full max-w-[290px] bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden z-10 animate-in zoom-in-95 duration-200">
            {/* Header Popup Ringkas */}
            <div className="px-3.5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <i className="fa-solid fa-coins text-xs"></i>
                <span className="text-[11px] font-black tracking-wide uppercase">Rincian Admin Fee</span>
              </div>
              <button 
                onClick={() => setShowAdminDetail(false)}
                className="w-5 h-5 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition active:scale-90"
              >
                <i className="fa-solid fa-xmark text-[11px]"></i>
              </button>
            </div>

            {/* Isi Ringkas & Padat */}
            <div className="p-3 space-y-2">
              {/* Baris Tunai */}
              <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-emerald-50 border border-emerald-100">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  <span className="text-[11px] font-bold text-emerald-950">Tunai (Laci)</span>
                </div>
                <span className="text-[12px] font-black text-emerald-700 tabular-nums">
                  {formatRupiah(ownerTotalAdminTunai).replace(',00', '')}
                </span>
              </div>

              {/* Baris Non Tunai */}
              <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-purple-50 border border-purple-100">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                  <span className="text-[11px] font-bold text-purple-950">Non Tunai</span>
                </div>
                <span className="text-[12px] font-black text-purple-700 tabular-nums">
                  {formatRupiah(ownerTotalAdminNonTunai).replace(',00', '')}
                </span>
              </div>

              {/* Garis Total */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between px-1">
                <span className="text-[11px] font-black text-slate-600 uppercase">Total Fee</span>
                <span className="text-[13px] font-black text-slate-900 tabular-nums">
                  {formatRupiah(ownerTotalAdmin).replace(',00', '')}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mx-1.5 mb-0.5 relative z-50 space-y-2">
        
        {/* Pesan Mendadak Popup (Di Atas Kolom Kasir/Tanggal & Saldo) */}
        {props.kasirRole !== 'owner' && activePesanMendadak && !dismissedPesanPopup && (
          <div className="fixed inset-0 z-[9999] flex items-start justify-center p-4 pt-16 pointer-events-none animate-in fade-in duration-300">
            <div 
              className="fixed inset-0 bg-black/40 backdrop-blur-[1px] pointer-events-auto"
              onClick={() => {
                setDismissedPesanPopup(true)
                sessionStorage.setItem('alphaPro_pesan_dismissed', 'true')
              }}
            />
            <div className="relative w-80 max-w-[92vw] bg-white rounded-3xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.4)] border border-gray-100 overflow-hidden z-10 pointer-events-auto animate-in slide-in-from-top-4 duration-300">
              <div className="p-3.5 bg-red-50/80 border-b border-red-100/50 flex items-center justify-between">
                <h4 className="text-[10px] font-black text-red-600 uppercase tracking-widest flex items-center gap-1.5">
                  <i className="fa-solid fa-bell"></i> Riwayat Pemberitahuan
                </h4>
                <button onClick={() => {
                  setDismissedPesanPopup(true)
                  sessionStorage.setItem('alphaPro_pesan_dismissed', 'true')
                }} className="w-6 h-6 rounded-full bg-red-100/80 hover:bg-red-200 text-red-500 flex items-center justify-center transition-colors shadow-sm cursor-pointer">
                  <i className="fa-solid fa-xmark text-[10px]"></i>
                </button>
              </div>
              <div className="p-2.5 bg-gray-50/50">
                <div className="bg-white p-3.5 rounded-2xl border border-rose-100 shadow-sm flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-rose-50 flex items-center justify-center text-rose-500 shrink-0 mt-0.5">
                    <i className="fa-solid fa-bullhorn text-[11px]"></i>
                  </div>
                  <div className="flex-1">
                    <p className="text-[9px] font-black text-rose-600 uppercase tracking-widest mb-1.5">Pesan Owner</p>
                    <p className="text-[12px] font-bold text-gray-900 whitespace-pre-wrap leading-relaxed">{activePesanMendadak}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Lateness Popup */}
        {props.kasirRole !== 'owner' && todayLateness && !dismissedLatePopup && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4 shadow-xl animate-in fade-in">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center text-red-600 shrink-0 shadow-inner">
                  <i className="fa-solid fa-triangle-exclamation text-lg"></i>
                </div>
                <div>
                  <h4 className="text-[11px] font-black text-red-700 uppercase tracking-widest">Peringatan Terlambat!</h4>
                  <p className="text-[9px] text-red-600 font-bold mt-0.5 leading-snug">Absen Anda tercatat jam {todayLateness.jam} (Telat {todayLateness.lateMins} menit) pada sesi {todayLateness.shiftName}.</p>
                </div>
              </div>
              <button onClick={() => setDismissedLatePopup(true)} className="w-6 h-6 rounded-full bg-red-100/50 hover:bg-red-200 text-red-500 flex items-center justify-center transition-colors shrink-0">
                <i className="fa-solid fa-xmark text-[10px]"></i>
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="mx-1.5 mb-0.5 relative z-[60] space-y-2">
        {props.kasirRole === 'owner' && (
          <div className="mb-3 space-y-2">
            {/* Unified Minimalist Control Bar: [1 Kolom 2 Isi Pilihan (Pantau Toko & Mode Kasir)] + [1 Icon Lonceng Button] */}
            {/* Dropdowns moved to Blue Card */}

            {/* Notification Banners (Minimal & Sleek) */}
            {!isNotificationsHidden && (
              <div className="space-y-2 animate-in fade-in duration-300">
                {/* 1. Bonus Notification Banner */}
                {bonusKasirList.length > 0 && !isBonusDismissed && (
                  <div 
                    onClick={() => bonusKasirList.forEach(name => markNotifAsRead(`bonus_${name}_6m_${currentTodayStr.substring(0, 7)}`))}
                    className="p-2.5 bg-gradient-to-r from-emerald-500 to-green-600 rounded-xl shadow-xs text-white flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 shrink-0 bg-white/20 rounded-lg flex items-center justify-center backdrop-blur-xs border border-white/30">
                        <i className="fa-solid fa-gift text-xs"></i>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[9px] font-black text-green-100 uppercase tracking-widest leading-none mb-0.5">🎉 Bonus 6 Bulan</p>
                        {!isBonusMinimized ? (
                          <p className="text-[10px] font-bold leading-tight text-white opacity-95">
                            Kasir <span className="font-black text-yellow-200">{bonusKasirList.join(', ')}</span> mencapai kelipatan 6 bulan kerja! Berikan bonus apresiasi.
                          </p>
                        ) : (
                          <p className="text-[9px] font-bold text-yellow-200 opacity-90 truncate">
                            Kasir: {bonusKasirList.join(', ')} (Diminimize)
                          </p>
                        )}
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-1 shrink-0 ml-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          const next = !isBonusMinimized
                          setIsBonusMinimized(next)
                          localStorage.setItem('alphaPro_owner_bonus_minimized', String(next))
                        }}
                        title={isBonusMinimized ? "Perbesar" : "Minimize"}
                        className="w-5 h-5 rounded-md bg-black/20 hover:bg-black/40 text-white font-black text-[10px] flex items-center justify-center active:scale-90 transition-all cursor-pointer"
                      >
                        {isBonusMinimized ? '➕' : '➖'}
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          bonusKasirList.forEach(name => markNotifAsRead(`bonus_${name}_6m_${currentTodayStr.substring(0, 7)}`))
                          setIsBonusDismissed(true)
                          localStorage.setItem('alphaPro_owner_bonus_dismissed', 'true')
                        }}
                        title="Tutup Notifikasi"
                        className="w-5 h-5 rounded-md bg-black/20 hover:bg-rose-600 text-white font-black text-[10px] flex items-center justify-center active:scale-90 transition-all cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                )}



                {/* 3. Rent Warning Banner */}
                {rentReminder && !isRentDismissed && (
                  <div 
                    onClick={() => markNotifAsRead(`rent_${rentReminder.dueDateStr}`)}
                    className="p-2.5 bg-gradient-to-r from-red-500 to-rose-600 rounded-xl shadow-xs text-white flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 shrink-0 bg-white/20 rounded-lg flex items-center justify-center backdrop-blur-xs border border-white/30">
                        <i className="fa-solid fa-file-invoice-dollar text-xs"></i>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[9px] font-black text-rose-100 uppercase tracking-widest leading-none mb-0.5">⚠️ Jatuh Tempo Sewa</p>
                        {!isRentMinimized ? (
                          <p className="text-[10px] font-bold leading-tight text-white opacity-95">
                            Sewa Toko senilai <span className="font-black text-yellow-200">Rp {rentReminder.amount.toLocaleString('id-ID')}</span> jatuh tempo {rentReminder.diffDays === 0 ? 'HARI INI' : `dalam ${rentReminder.diffDays} hari`} ({rentReminder.dueDateStr}).
                          </p>
                        ) : (
                          <p className="text-[9px] font-bold text-yellow-200 opacity-90 truncate">
                            Jatuh tempo: {rentReminder.diffDays === 0 ? 'Hari Ini' : `H-${rentReminder.diffDays}`} (Diminimize)
                          </p>
                        )}
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-1 shrink-0 ml-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          const next = !isRentMinimized
                          setIsRentMinimized(next)
                          localStorage.setItem('alphaPro_owner_rent_minimized', String(next))
                        }}
                        title={isRentMinimized ? "Perbesar" : "Minimize"}
                        className="w-5 h-5 rounded-md bg-black/20 hover:bg-black/40 text-white font-black text-[10px] flex items-center justify-center active:scale-90 transition-all cursor-pointer"
                      >
                        {isRentMinimized ? '➕' : '➖'}
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          markNotifAsRead(`rent_${rentReminder.dueDateStr}`)
                          setIsRentDismissed(true)
                          localStorage.setItem('alphaPro_owner_rent_dismissed', 'true')
                        }}
                        title="Tutup Notifikasi"
                        className="w-5 h-5 rounded-md bg-black/20 hover:bg-rose-900 text-white font-black text-[10px] flex items-center justify-center active:scale-90 transition-all cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}


          </div>
        )}

        {/* QUICK NOTIFICATION MODAL (LONCENG POPUP) */}
        {showNotifModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold text-sm shadow-md">
                    <i className="fa-solid fa-bell"></i>
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight">Notifikasi Terbaru Owner</h3>
                    <p className="text-[10px] font-bold text-slate-400">Peringatan & informasi penting toko Anda</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {totalUnreadCount > 0 && (
                    <button
                      onClick={markAllNotifsAsRead}
                      className="text-[9px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 px-2 py-1 rounded-lg border border-amber-200 cursor-pointer active:scale-95 transition-all"
                    >
                      <i className="fa-solid fa-check-double mr-1 text-[8px]"></i> Tandai Dibaca
                    </button>
                  )}
                  <button
                    onClick={() => setShowNotifModal(false)}
                    className="w-7 h-7 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs flex items-center justify-center active:scale-90 transition-all cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Quick Notification List */}
              <div className="space-y-2.5 max-h-[350px] overflow-y-auto pr-1">
                {bonusKasirList.length > 0 && bonusKasirList.map((kasirName, idx) => {
                  const bonusId = `bonus_${kasirName}_6m_${currentTodayStr.substring(0, 7)}`;
                  const isUnread = unreadBonusKasirList.includes(kasirName);
                  return (
                    <div
                      key={idx}
                      className={cn(
                        "p-3 rounded-2xl flex items-center gap-3 transition-all border",
                        isUnread ? "bg-emerald-50 border-emerald-300 shadow-xs" : "bg-slate-50 border-slate-200 opacity-75"
                      )}
                    >
                      <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <i className="fa-solid fa-gift text-xs"></i>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1 mb-0.5">
                          <p className="text-[11px] font-black text-emerald-900">🎉 Bonus 6 Bulan</p>
                          {isUnread ? (
                            <span className="bg-rose-500 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full shadow-2xs">BARU</span>
                          ) : (
                            <span className="text-emerald-600 text-[8px] font-black flex items-center gap-0.5"><i className="fa-solid fa-check-double text-[8px]"></i> LUNAS</span>
                          )}
                        </div>
                        <p className="text-[10px] font-semibold text-emerald-700 truncate">
                          Kasir <span className="font-black">{kasirName}</span> mencapai kelipatan 6 bulan!
                        </p>
                      </div>
                      {isUnread && (
                        <button
                          onClick={() => markNotifAsRead(bonusId)}
                          className="shrink-0 flex items-center gap-1 text-[8px] font-black bg-emerald-600 text-white px-2 py-1.5 rounded-lg active:scale-95 cursor-pointer"
                          title="Tandai telah dibayar"
                        >
                          <i className="fa-solid fa-check text-[9px]"></i>
                        </button>
                      )}
                    </div>
                  );
                })}


              </div>

              {/* Toggle Text Banners Option */}
              <div className="p-2.5 bg-slate-50 rounded-2xl flex items-center justify-between border border-slate-100">
                <span className="text-[10px] font-bold text-slate-600">Text Banner Beranda</span>
                <button
                  onClick={() => {
                    const next = !isNotificationsHidden
                    setIsNotificationsHidden(next)
                    localStorage.setItem('alphaPro_owner_notifications_hidden', String(next))
                  }}
                  className="text-[9px] font-black text-indigo-600 hover:text-indigo-800 bg-white px-2.5 py-1 rounded-xl border border-slate-200 shadow-2xs transition-all flex items-center gap-1 cursor-pointer"
                >
                  <i className={cn("fa-solid text-[9px]", isNotificationsHidden ? "fa-eye" : "fa-eye-slash")}></i>
                  {isNotificationsHidden ? "Tampilkan Text" : "Sembunyikan Text"}
                </button>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  onClick={() => {
                    setShowNotifModal(false)
                    props.setActiveView('view-owner-profit')
                  }}
                  className="w-full bg-slate-900 hover:bg-black text-white font-black text-xs py-2.5 rounded-2xl shadow-md flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                >
                  <i className="fa-solid fa-clock-rotate-left text-xs"></i>
                  <span>Lihat Riwayat Lengkap</span>
                </button>
              </div>
            </div>
          </div>
        )}


      </div>

      {/* Banner Carousel Column */}
      {(props.mainAnnouncement || (props.runningTexts && props.runningTexts.some(t => t.trim() !== ''))) && (
        (() => {
          const activeTexts = [
            props.mainAnnouncement ? { text: props.mainAnnouncement, isMain: true } : null,
            ...(props.runningTexts || [])
              .filter(t => t.trim() !== '')
              .map(t => ({ text: t, isMain: false }))
          ].filter(Boolean) as { text: string, isMain: boolean }[];
          
          return <BannerCarousel texts={activeTexts} />;
        })()
      )}
      
      {showRincian && (
        <div
          className="fixed inset-0 z-[240] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setShowRincian(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-slate-800 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden max-h-[88vh] flex flex-col"
          >
            {/* Header Popup Disamakan Dengan Rincian Aset Bank */}
            <div className="bg-gradient-to-r from-blue-700 to-indigo-800 px-5 py-4 flex items-center justify-between text-white shrink-0">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider">ARUS KAS MASUK &amp; KAS KELUAR</h3>
                <p className="text-[10px] font-bold text-blue-100 mt-0.5">Rincian kas masuk tunai, non tunai &amp; kas keluar hari ini</p>
              </div>
              <button
                type="button"
                onClick={() => setShowRincian(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <i className="fa-solid fa-xmark text-sm"></i>
              </button>
            </div>

            {/* Body Popup */}
            <div className="p-3.5 space-y-3 overflow-y-auto bg-gray-50/70 dark:bg-slate-900/50">
              <KasSummary 
                kasModal={kasModal}
                penjualanDigital={penjualanDigital}
                penjualanAksesoris={props.totalAksesoris}
                totalAdminFee={props.totalAdmin}
                penjualanVoucherTunai={props.penjualanVoucherTunai}
                penjualanPaketDataQris={props.penjualanPaketDataQris}
                penjualanPosTunai={props.penjualanPosTunai}
                penjualanPosQris={props.penjualanPosQris}
                tarikTunaiNasabah={props.totalTarik}
                setorKeAplikasi={kasirLaciBreakdown.setorKeAplikasi + kasirLaciBreakdown.biayaAdminSetor}
                ambilTunaiOwner={kasirLaciBreakdown.ambilTunaiOwner}
                adminDalamNonTunai={kasirAdminDalam}
                transaksiKhusus={props.totalKhusus || 0}
                transaksiNonTunai={props.totalNonTunai || 0}
              />
              {/* ACTION BUTTON */}
              <button 
                onClick={() => {
                  setShowRincian(false);
                  props.setActiveView('view-laporan');
                }}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-black py-3 rounded-xl shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 uppercase tracking-widest text-[10px] cursor-pointer"
              >
                <i className="fa-solid fa-chart-simple text-xs"></i>
                Laporan Lengkap
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MENU KATEGORI LAYANAN */}
      <div className="mx-1.5 mb-6 rounded-[24px] overflow-hidden shadow-sm border border-gray-100 bg-white">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0047A5] to-[#00A1FF] px-3.5 py-2 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center shrink-0 shadow-inner">
              <i className="fa-solid fa-wand-magic-sparkles text-white text-[11px]"></i>
            </div>
            <div className="flex flex-col">
              <p className="text-white/90 text-[7.5px] font-bold tracking-widest uppercase leading-none mb-0.5">Kategori Layanan</p>
              <h3 className="text-white font-black text-[10px] leading-none relative pb-1">
                Mudah, Cepat & Ringkas
                <div className="absolute bottom-0 left-0 w-6 h-[1.5px] bg-green-400 rounded-full"></div>
              </h3>
            </div>
          </div>
        </div>
        
        {/* Grid Menu */}
        <div className="p-5 grid grid-cols-4 gap-y-6 gap-x-2 text-center bg-[#F9FBFF]">
          {[
            { id: 'view-isi-saldo', label: 'Aset Bank', icon: 'fa-wallet', color: 'bg-[#007AFF]', shadow: 'shadow-blue-500/40' },
            { id: 'view-jurnal', label: 'CLOSING', icon: 'fa-scale-balanced', color: 'bg-[#A03EFA]', shadow: 'shadow-purple-500/40', isJurnal: true },
            { id: 'view-nota', label: 'Print', icon: 'fa-print', color: 'bg-[#00C875]', shadow: 'shadow-green-500/40' },
            { id: 'view-kalender', label: 'Kalender', icon: 'fa-calendar-days', color: 'bg-[#6F42C1]', shadow: 'shadow-purple-700/40' },
            { id: 'view-kontak', label: 'Kontak', icon: 'fa-user', color: 'bg-[#00B4D8]', shadow: 'shadow-cyan-500/40' },
            { id: 'view-kasbon', label: 'Kasbon', icon: 'fa-wallet', color: 'bg-[#FD7E14]', shadow: 'shadow-orange-500/40' },
            { id: 'view-paket-data', label: 'Paket Data', icon: 'fa-box-open', color: 'bg-[#F50057]', shadow: 'shadow-pink-500/40' },
            { id: 'view-pos-kasir', label: 'Pos Kasir', icon: 'fa-store', color: 'bg-[#0056B3]', shadow: 'shadow-blue-800/40' },
          ].map((item) => (
            <div 
              key={item.id} 
              onClick={() => {
                if ((item as any).isJurnal && props.onJurnalClick) {
                  props.setActiveView('view-laporan')
                  props.onJurnalClick()
                } else {
                  props.setActiveView(item.id)
                }
              }}
              className="cursor-pointer group flex flex-col items-center"
            >
              <div className={cn("w-[50px] h-[50px] rounded-[18px] flex items-center justify-center text-white shadow-lg active:scale-90 transition-transform mb-2", item.color, item.shadow)}>
                <i className={cn("fa-solid text-xl", item.icon)}></i>
              </div>
              <p className="text-[10px] font-bold text-gray-800 tracking-tight">{item.label}</p>
            </div>
          ))}
        </div>
      </div>

      {props.kasirRole === 'owner' && (
        <div className="px-1.5 mb-4">
          {/* NOTIFIKASI SELISIH AUDIT (HARI INI) */}
          {(() => {
            const todayStr = getLocalDateString();
            const badAudits = auditHistory.filter(h => h.tanggalAsli === todayStr && Math.abs(h.selisih) > 100000);
            if (badAudits.length === 0) return null;
            
            return (
              <div className="bg-red-50 border-l-4 border-red-500 rounded-r-2xl p-3.5 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-red-100 rounded-full flex items-center justify-center text-red-500 shrink-0">
                    <i className="fa-solid fa-triangle-exclamation"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <h4 className="text-[11px] font-black text-red-800 uppercase tracking-widest">Peringatan Audit Saldo Bank</h4>
                      <button
                        onClick={() => props.setActiveView('view-owner-profit')}
                        className="text-[8px] font-black uppercase text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 rounded-lg transition-all cursor-pointer border border-indigo-200 shrink-0"
                      >
                        Buka Log Notifikasi &rarr;
                      </button>
                    </div>
                    <p className="text-[9px] text-red-600 font-bold mt-0.5">
                      Hari ini terdapat selisih saldo digital &gt; Rp100.000:
                    </p>
                    <div className="mt-1.5 space-y-1">
                      {badAudits.map((a, i) => (
                        <div 
                          key={i} 
                          onClick={() => handleViewAuditDetail(a.tanggalAsli, a.kasirId)}
                          className="flex justify-between items-center text-[10px] font-black cursor-pointer hover:bg-red-100/60 p-1 rounded-lg transition-colors"
                          title="Klik untuk lihat laporan shift kasir ini"
                        >
                          <span className="text-red-700 underline decoration-dotted">- {a.kasirName}</span>
                          <span className={a.selisih < 0 ? "text-red-600" : "text-green-600"}>
                            {a.selisih < 0 ? "KURANG" : "LEBIH"} {formatRupiah(Math.abs(a.selisih))} <i className="fa-solid fa-chevron-right text-[8px] ml-1 opacity-70"></i>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )
          })()}
        </div>
      )}

      {props.kasirRole === 'owner' && !props.isPc && (() => {
        // Menu Section 1: Pengaturan Owner (HR - berlaku untuk semua toko, dengan filter toko di atas)
        const OWNER_HR_IDS = ['view-owner-absen', 'view-owner-gaji', 'view-owner-izin', 'view-owner-catatan', 'view-stok-voucher'];
        const OWNER_HR_MENU = [
          { id: 'view-owner-absen',   title: 'Absen',   desc: 'Kehadiran kasir',   icon: 'fa-fingerprint',    color: 'bg-teal-500' },
          { id: 'view-owner-gaji',    title: 'Gajih',   desc: 'Data gaji kasir',   icon: 'fa-dollar-sign',    color: 'bg-green-600' },
          { id: 'view-owner-izin',    title: 'Izin',    desc: 'Kelola izin',       icon: 'fa-calendar-day',   color: 'bg-orange-500' },
          { id: 'view-owner-catatan', title: 'Catatan', desc: 'Catatan & belanja', icon: 'fa-clipboard-list', color: 'bg-amber-500' },
          { id: 'view-stok-voucher',  title: 'Voucher', desc: 'Arsip voucher',     icon: 'fa-ticket',         color: 'bg-indigo-600' },
        ];
        // Menu Section 2: Pengaturan Toko (semua menu selain HR di atas)
        const TOKO_MENU_IDS = menuOrder.filter(id => !OWNER_HR_IDS.includes(id));

        return (
          <div className="px-1.5 mb-8 space-y-4">

            {/* ── SECTION 1: PENGATURAN OWNER ── */}
            <div>
              {/* Header Section 1 */}
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 bg-teal-500 rounded-xl flex items-center justify-center">
                    <i className="fa-solid fa-users text-white text-xs"></i>
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-800 uppercase tracking-widest leading-none">Pengaturan Owner</p>
                    <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">SDM & Karyawan</p>
                  </div>
                </div>
                {/* Filter Toko untuk section Owner */}
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                  <i className="fa-solid fa-store text-teal-500 text-[9px] shrink-0"></i>
                  <div className="relative">
                    <select
                      value={props.pantauStoreId || 'all'}
                      onChange={(e) => props.setPantauStoreId && props.setPantauStoreId(e.target.value)}
                      className="bg-transparent text-slate-700 text-[9px] font-black outline-none border-none cursor-pointer appearance-none pr-3 font-sans max-w-[90px]"
                    >
                      <option value="all">Semua Toko</option>
                      {(props.stores || []).map((store) => (
                        <option key={store.id} value={store.id}>{store.name}</option>
                      ))}
                    </select>
                    <i className="fa-solid fa-chevron-down absolute right-0 top-1/2 -translate-y-1/2 text-[7px] text-slate-400 pointer-events-none"></i>
                  </div>
                </div>
              </div>

              {/* Grid Menu Pengaturan Owner (5 Kolom Khusus Owner) */}
              <div className="grid grid-cols-5 gap-y-4 gap-x-1.5 text-center py-2">
                {OWNER_HR_MENU.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => props.setActiveView(item.id)}
                    className="cursor-pointer group flex flex-col items-center min-w-0"
                  >
                    <div className={cn("w-[44px] h-[44px] sm:w-[50px] sm:h-[50px] rounded-[16px] sm:rounded-[18px] flex items-center justify-center text-white shadow-lg active:scale-90 transition-transform mb-1.5", item.color)}>
                      <i className={`fa-solid ${item.icon} text-lg sm:text-xl`}></i>
                    </div>
                    <p className="text-[9.5px] sm:text-[10px] font-bold text-gray-800 tracking-tight leading-tight text-center">{item.title}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* ── DIVIDER ── */}
            <div className="flex items-center gap-2">
              <div className="flex-1 h-px bg-slate-100"></div>
              <span className="text-[8px] font-black text-slate-300 uppercase tracking-widest">Panel Toko</span>
              <div className="flex-1 h-px bg-slate-100"></div>
            </div>

            {/* ── SECTION 2: PENGATURAN TOKO ── */}
            <div>
              {/* Header Section 2 */}
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 bg-amber-500 rounded-xl flex items-center justify-center">
                    <i className="fa-solid fa-shield-halved text-white text-xs"></i>
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-800 uppercase tracking-widest leading-none">Pengaturan Toko</p>
                    <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">Operasional & Data</p>
                  </div>
                </div>
                {/* Tombol Edit Susunan */}
                <button
                  onClick={() => {
                    setIsEditMenuMode(!isEditMenuMode)
                    setSelectedForSwap(null)
                  }}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[9px] font-black transition-all",
                    isEditMenuMode
                      ? "bg-amber-500 border-amber-400 text-white"
                      : "bg-slate-50 border-slate-200 text-slate-600 active:scale-95"
                  )}
                >
                  <i className={cn("fa-solid text-[9px]", isEditMenuMode ? "fa-check" : "fa-pen")}></i>
                  {isEditMenuMode ? "Selesai" : "Susun"}
                </button>
              </div>

              {isEditMenuMode && (
                <div className="mb-3 bg-amber-50 border border-amber-200 p-2.5 rounded-xl text-center animate-in fade-in slide-in-from-top-2">
                  <p className="text-[9px] font-black text-amber-800 uppercase">Mode Edit Aktif — Ketuk 2 menu untuk tukar posisi</p>
                </div>
              )}

              {/* Grid Menu Pengaturan Toko */}
              <div className="grid grid-cols-4 gap-y-6 gap-x-2 text-center py-2">
                {TOKO_MENU_IDS.map((id) => {
                  const item = DEFAULT_OWNER_MENU.find(m => m.id === id)
                  if (!item) return null
                  const isSelected = selectedForSwap === item.id
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleMenuClick(item.id)}
                      className={cn(
                        "cursor-pointer group flex flex-col items-center relative",
                        isEditMenuMode ? "animate-pulse-slow" : "",
                        isSelected ? "scale-105" : ""
                      )}
                    >
                      {isEditMenuMode && (
                        <div className={cn(
                          "absolute top-0 right-1 rounded-full w-4 h-4 flex items-center justify-center transition-colors z-10",
                          isSelected ? "bg-amber-500" : "bg-black/10"
                        )}>
                          <i className={cn("fa-solid fa-up-down-left-right text-[7px]", isSelected ? "text-white" : "text-gray-400")}></i>
                        </div>
                      )}
                      <div className={cn(
                        "w-[50px] h-[50px] rounded-[18px] flex items-center justify-center text-white shadow-lg transition-transform mb-2",
                        item.color,
                        isSelected ? "ring-2 ring-amber-500 ring-offset-2" : "",
                        isEditMenuMode && !isSelected ? "opacity-80 scale-90" : "active:scale-90 scale-100"
                      )}>
                        <i className={`fa-solid ${item.icon} text-xl`}></i>
                      </div>
                      <p className="text-[10px] font-bold text-gray-800 tracking-tight truncate">{item.title}</p>
                    </div>
                  )
                })}
              </div>
            </div>

          </div>
        )
      })()}
        </>
      )}

      {isOwnerSubView && (() => {
        const getSubViewDetails = () => {
          switch(activeOwnerSubView) {
            case 'monitor': return { title: 'KELOLA KASIR', color: 'from-blue-600 to-blue-800', icon: 'fa-users', desc: 'Pantau aktivitas dan kelola akun kasir Anda.' }
            case 'laporan': return { title: 'PROFIT & LABA ADMIN', color: 'from-emerald-700 to-teal-900', icon: 'fa-hand-holding-dollar', desc: 'Laba admin fee riwayat transaksi harian & tahunan.' }
            case 'grafik': return { title: 'GRAFIK TRANSAKSI', color: 'from-emerald-500 to-emerald-700', icon: 'fa-chart-simple', desc: 'Visualisasi data transaksi harian dan bulanan.' }
            case 'performa': return { title: 'PERFORMA KASIR', color: 'from-purple-600 to-purple-800', icon: 'fa-chart-line', desc: 'Analisis kecepatan dan volume transaksi per kasir.' }
            case 'absen': return { title: 'ABSENSI KASIR', color: 'from-teal-500 to-teal-700', icon: 'fa-fingerprint', desc: 'Rekapitulasi kehadiran dan jam kerja kasir.' }
            case 'izin': return { title: 'IZIN KARYAWAN', color: 'from-orange-500 to-orange-700', icon: 'fa-calendar-day', desc: 'Kelola permohonan izin dan cuti karyawan.' }
            case 'gaji': return { title: 'DATA GAJI KASIR', color: 'from-green-600 to-green-800', icon: 'fa-dollar-sign', desc: 'Perhitungan dan riwayat penggajian kasir.' }
            case 'saldo': return { title: 'PENGATURAN SALDO', color: 'from-emerald-600 to-emerald-800', icon: 'fa-wallet', desc: 'Alokasi dan penambahan modal harian kasir.' }
            case 'audit': return { title: 'AUDIT KASIR', color: 'from-purple-600 to-purple-800', icon: 'fa-file-signature', desc: 'Pemeriksaan kesesuaian fisik uang di laci.' }
            case 'catatan': return { title: 'CATATAN OWNER', color: 'from-amber-500 to-orange-600', icon: 'fa-clipboard-list', desc: 'Catat pengingat penting dan daftar belanja.' }
            case 'profit': return { title: 'RIWAYAT NOTIFIKASI TOKO', color: 'from-indigo-600 to-blue-800', icon: 'fa-bell', desc: 'Riwayat lengkap notifikasi sistem, bonus kasir, dan audit toko.' }
            default: return { title: 'PENGATURAN', color: 'from-slate-600 to-slate-800', icon: 'fa-gear', desc: 'Pengaturan toko, transfer, dan backup data.' }
          }
        };
        const { title, color, icon, desc } = getSubViewDetails();
        // Nama toko aktif untuk ditampilkan di header
        const activePantauStore = (props.stores || []).find(s => s.id === props.pantauStoreId)
        const storeLabel = activePantauStore?.name || (props.pantauStoreId && props.pantauStoreId !== 'all' ? props.pantauStoreId : null)

        return (
          <div className={cn(
            "bg-white flex flex-col animate-in fade-in duration-300",
            props.isPc ? "h-full rounded-[2rem] overflow-hidden" : "absolute inset-0 z-[100] slide-in-from-right"
          )}>
            {/* Header */}
            <div className={cn(
              "text-white flex justify-between items-center relative overflow-hidden",
              props.isPc ? "p-8 shadow-md" : "p-4 shadow-lg",
              `bg-gradient-to-r ${color}`
            )}>
               <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3 pointer-events-none"></div>
               
               {props.isPc ? (
                 <div className="flex items-center gap-5 relative z-10">
                   <div className="w-14 h-14 rounded-[1.25rem] bg-white/20 flex items-center justify-center backdrop-blur-md border border-white/30 shadow-inner">
                     <i className={`fa-solid ${icon} text-2xl drop-shadow-md`}></i>
                   </div>
                   <div>
                       <h3 className="font-black text-2xl tracking-tight uppercase leading-none drop-shadow-md">{title}</h3>
                       <div className="mt-1.5 inline-flex items-center gap-1.5 bg-white/20 hover:bg-white/30 backdrop-blur-sm px-3 py-1 rounded-full relative transition-colors cursor-pointer">
                         <i className="fa-solid fa-store text-[9px] text-white/80"></i>
                         <select
                           value={props.pantauStoreId || 'all'}
                           onChange={(e) => props.setPantauStoreId && props.setPantauStoreId(e.target.value)}
                           className="bg-transparent text-white/95 text-[10px] font-black outline-none border-none cursor-pointer appearance-none pr-4 uppercase tracking-widest font-sans text-center"
                         >
                           <option value="all" className="text-black">SEMUA TOKO</option>
                           {(props.stores || []).map((store) => (
                             <option key={store.id} value={store.id} className="text-black">{store.name}</option>
                           ))}
                         </select>
                         <i className="fa-solid fa-chevron-down absolute right-3 top-1/2 -translate-y-1/2 text-[8px] text-white/70 pointer-events-none"></i>
                       </div>
                    </div>
                  </div>
               ) : (
                 <>
                   <button onClick={() => props.setActiveView('view-beranda')} className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center hover:bg-white/30 transition-all border border-white/20 active:scale-90 relative z-10">
                     <i className="fa-solid fa-arrow-left"></i>
                   </button>
                   <div className="text-center relative z-10">
                      <h3 className="font-black text-sm tracking-widest uppercase leading-none">{title}</h3>
                      <div className="mt-1 inline-flex items-center gap-1 bg-white/20 hover:bg-white/30 backdrop-blur-sm px-2.5 py-0.5 rounded-full relative transition-colors cursor-pointer">
                        <i className="fa-solid fa-store text-[7px] text-white/80"></i>
                        <select
                          value={props.pantauStoreId || 'all'}
                          onChange={(e) => props.setPantauStoreId && props.setPantauStoreId(e.target.value)}
                          className="bg-transparent text-white/90 text-[8px] font-black outline-none border-none cursor-pointer appearance-none pr-3 uppercase tracking-widest font-sans text-center"
                        >
                          <option value="all" className="text-black">SEMUA TOKO</option>
                          {(props.stores || []).map((store) => (
                            <option key={store.id} value={store.id} className="text-black">{store.name}</option>
                          ))}
                        </select>
                        <i className="fa-solid fa-chevron-down absolute right-2 top-1/2 -translate-y-1/2 text-[6px] text-white/70 pointer-events-none"></i>
                      </div>
                    </div>
                 </>
               )}
               
               <button onClick={() => props.setActiveView('view-beranda')} className={cn(
                 "rounded-2xl bg-white/20 flex items-center justify-center hover:bg-white/30 transition-all border border-white/20 active:scale-90 relative z-10",
                 props.isPc ? "w-12 h-12" : "w-10 h-10"
               )}>
                 <i className="fa-solid fa-xmark text-lg"></i>
               </button>
            </div>

            {/* Sub-View Content */}
            {(() => {
              const isWideEdgeView =
                activeOwnerSubView === 'absen' ||
                activeOwnerSubView === 'gaji' ||
                activeOwnerSubView === 'izin' ||
                activeOwnerSubView === 'catatan';
              return (
                <div
                  className={cn(
                    "flex-1 overflow-y-auto custom-scrollbar bg-slate-50",
                    isWideEdgeView
                      ? props.isPc
                        ? "p-3 lg:p-4"
                        : "px-3 pt-3 pb-24"
                      : props.isPc
                        ? "p-8 flex flex-col items-center"
                        : "p-5 pb-24"
                  )}
                >
                  <div className={cn("w-full", props.isPc && !isWideEdgeView && "max-w-4xl")}>
            {activeOwnerSubView === 'monitor' && (
              <div className="space-y-4">
                {(!props.pantauStoreId || props.pantauStoreId === 'all') ? (
                  <div className="p-6 text-center bg-amber-50 border border-amber-100 rounded-2xl">
                    <i className="fa-solid fa-store-slash text-amber-500 text-3xl mb-3"></i>
                    <p className="text-xs font-black text-amber-800 uppercase tracking-widest">PILIH TOKO TERLEBIH DAHULU</p>
                    <p className="text-[10px] text-amber-600/80 font-bold uppercase mt-1">Silakan pilih salah satu toko dari dropdown di Beranda Utama untuk mengelola kasir.</p>
                  </div>
                ) : (
                  <>
                    {/* Shortcut to HR & Payroll */}
                    <button 
                      onClick={() => props.setActiveView('view-akun-karyawan')}
                      className="w-full bg-indigo-600 hover:bg-indigo-700 text-white p-4 rounded-2xl flex items-center justify-between shadow-sm active:scale-95 transition-all mb-6"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                          <i className="fa-solid fa-users-gear text-sm"></i>
                        </div>
                        <div className="text-left">
                          <p className="text-xs font-black uppercase tracking-widest">Manajemen SDM & Gaji Lengkap</p>
                          <p className="text-[9px] font-bold text-indigo-200 mt-1">Bonus, Riwayat Pembayaran & Foto Profil</p>
                        </div>
                      </div>
                      <i className="fa-solid fa-chevron-right text-xs"></i>
                    </button>

                    {/* Add Kasir Form */}
                    <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100">
                      <h4 className="text-[10px] font-black text-blue-800 uppercase tracking-widest mb-3">Tambah / Edit Kasir</h4>
                      <div className="space-y-2">
                        <input type="text" placeholder="ID Kasir (contoh: kasir3)" value={kasirFormId} onChange={e => setKasirFormId(e.target.value)} disabled={!!editKasirId} className="w-full text-xs p-2 rounded-lg border outline-none font-bold disabled:bg-gray-100 disabled:text-gray-500" />
                        <input type="text" placeholder="Nama Kasir" value={kasirFormName} onChange={e => setKasirFormName(e.target.value)} className="w-full text-xs p-2 rounded-lg border outline-none font-bold" />
                        <input type="text" placeholder="Password Kasir (min. 4 karakter)" value={kasirFormPin} onChange={e => setKasirFormPin(e.target.value)} className="w-full text-xs p-2 rounded-lg border outline-none font-bold" />
                        <input type="number" placeholder="Target TRX Harian (Opsional)" value={kasirFormTargetTrx} onChange={e => setKasirFormTargetTrx(e.target.value)} className="w-full text-xs p-2 rounded-lg border outline-none font-bold" />
                        
                        {editKasirId && (
                          <button onClick={() => { setKasirFormId(''); setKasirFormName(''); setKasirFormPin(''); setKasirFormTargetTrx(''); setEditKasirId(null); }} className="text-[10px] text-rose-500 font-bold underline mb-1">Batal Edit</button>
                        )}

                        <button onClick={() => {
                          if(!kasirFormId.trim() || !kasirFormName.trim() || !kasirFormPin) return props.showToast('Lengkapi data kasir');
                          // Validasi: ID kasir tidak boleh sama dengan yang sudah ada, KECUALI jika sedang diedit
                          const existingIds = Object.keys(props.kasirList || {})
                          if (!editKasirId && existingIds.includes(kasirFormId.trim())) {
                            return props.showToast(`ID "${kasirFormId}" sudah digunakan kasir lain!`);
                          }
                          if (kasirFormPin.length < 4) return props.showToast('Password minimal 4 karakter!');
                          const newKasirList = { ...props.kasirList, [kasirFormId.trim()]: { pin: kasirFormPin, role: 'kasir' as any, name: kasirFormName.trim(), targetTrx: parseInt(kasirFormTargetTrx) || 0 } };
                          const targetStoreId = props.pantauStoreId;
                          if (targetStoreId && targetStoreId !== 'all') {
                            localStorage.setItem(`alphaPro_${targetStoreId}_kasir_list`, JSON.stringify(newKasirList));
                            supabase.from('store_settings').upsert({
                              store_id: targetStoreId,
                              cashiers: newKasirList,
                              updated_at: new Date().toISOString()
                            }).then(({ error }) => {
                              if (error) console.error("Gagal update cashiers ke DB:", error.message);
                            });
                          } else {
                            saveKasirAccounts(newKasirList);
                          }
                          props.refreshKasirList(newKasirList);
                          setKasirFormId(''); setKasirFormName(''); setKasirFormPin(''); setKasirFormTargetTrx(''); setEditKasirId(null);
                          props.showToast("Data Kasir Disimpan!");
                        }} className="w-full bg-blue-600 text-white text-[10px] font-black py-2 rounded-lg uppercase">{editKasirId ? 'Update Kasir' : 'Simpan Kasir'}</button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {Object.entries(props.kasirList || {}).filter(([id]) => id !== 'owner').map(([id, account]) => {
                        return (
                          <div key={id} className="p-3 border border-gray-100 rounded-2xl flex justify-between items-center bg-gray-50/50">
                            <div>
                              <p className="text-xs font-black text-gray-800">{account.name}</p>
                              <p className="text-[9px] text-gray-400 font-bold uppercase">ID: {id} | PASSWORD: {account.pin} {account.targetTrx ? `| TARGET: ${account.targetTrx} TRX` : ''}</p>
                            </div>
                            <div className="flex gap-2">
                              <button onClick={() => { setKasirFormId(id); setKasirFormName(account.name); setKasirFormPin(account.pin); setKasirFormTargetTrx(account.targetTrx ? account.targetTrx.toString() : ''); setEditKasirId(id); }} className="w-7 h-7 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center">
                                <i className="fa-solid fa-pen text-[10px]"></i>
                              </button>
                              <button onClick={() => {
                                props.onConfirm('HAPUS KASIR', `Hapus ${account.name}?`, () => {
                                  const n = {...props.kasirList}; delete n[id];
                                  const targetStoreId = props.pantauStoreId;
                                  if (targetStoreId && targetStoreId !== 'all') {
                                    localStorage.setItem(`alphaPro_${targetStoreId}_kasir_list`, JSON.stringify(n));
                                    supabase.from('store_settings').upsert({
                                      store_id: targetStoreId,
                                      cashiers: n,
                                      updated_at: new Date().toISOString()
                                    }).then(({ error }) => {
                                      if (error) console.error("Gagal update cashiers ke DB:", error.message);
                                    });
                                  } else {
                                    saveKasirAccounts(n);
                                  }
                                  props.refreshKasirList(n);
                                  props.showToast("Berhasil Dihapus");
                                })
                              }} className="w-7 h-7 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
                                <i className="fa-solid fa-trash text-[10px]"></i>
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </>
                )}
              </div>
            )}

            {activeOwnerSubView === 'laporan' && (
              <ProfitOwnerView
                transactions={props.transactions}
                allTransactions={props.allTransactions}
                kasirList={props.kasirList}
                filterKasir={props.filterKasir}
                setFilterKasir={props.setFilterKasir}
                activeStoreId={props.activeStoreId}
                pantauStoreId={props.pantauStoreId}
                userId={props.userId}
                showToast={props.showToast}
                isPc={props.isPc}
              />
            )}
               {activeOwnerSubView === 'audit' && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center bg-indigo-50 p-3 rounded-2xl border border-indigo-100">
                    <div>
                      <p className="text-[10px] font-black text-indigo-800 uppercase tracking-widest">Riwayat Audit (Otomatis)</p>
                      <p className="text-[8px] text-indigo-400 font-bold uppercase">Hasil rekap laporan kasir</p>
                    </div>
                    <div className="relative">
                      <select
                        value={props.filterKasir || 'Semua'}
                        onChange={(e) => props.setFilterKasir && props.setFilterKasir(e.target.value)}
                        className="bg-white border border-indigo-200 text-indigo-800 text-[10px] font-black py-2 pl-3 pr-8 rounded-xl outline-none cursor-pointer appearance-none shadow-sm"
                      >
                        <option value="Semua">Semua Kasir</option>
                        {Object.entries(props.kasirList).filter(([id]) => id !== 'owner').map(([id, acc]) => (
                          <option key={id} value={id}>{acc.name}</option>
                        ))}
                      </select>
                      <i className="fa-solid fa-chevron-down absolute right-3 top-1/2 -translate-y-1/2 text-[9px] text-indigo-400 pointer-events-none"></i>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {/* Ringkasan Performa Seluruh Kasir */}
                    {(() => {
                      const perf: Record<string, { name: string, minus: number, plus: number }> = {};
                      
                      // Inisialisasi semua kasir
                      Object.entries(props.kasirList)
                        .filter(([id]) => id !== 'owner')
                        .forEach(([id, acc]) => {
                          perf[id] = { name: acc.name, minus: 0, plus: 0 };
                        });

                      auditHistory.forEach(h => {
                        if (!perf[h.kasirId]) perf[h.kasirId] = { name: h.kasirName, minus: 0, plus: 0 };
                        if (h.selisih < 0) perf[h.kasirId].minus += Math.abs(h.selisih);
                        else if (h.selisih > 0) perf[h.kasirId].plus += h.selisih;
                      });
                      
                      let perfList = Object.entries(perf).map(([id, p]) => ({ id, ...p }));
                      if (props.filterKasir !== 'Semua') {
                        perfList = perfList.filter(p => p.id === props.filterKasir);
                      }
                      
                      if (perfList.length === 0) return null; // Jika belum ada kasir sama sekali

                      return (
                        <div className="mb-4">
                          <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1 mb-2">Akumulasi Bulan Ini</h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {perfList.map((p, idx) => {
                              const total = p.plus - p.minus;
                              const isMinus = total < 0;
                              return (
                                <div key={idx} className="bg-white border border-gray-100 p-3 rounded-2xl shadow-sm">
                                  <div className="flex justify-between items-center border-b border-gray-50 pb-2 mb-2">
                                    <p className="text-[11px] font-black text-indigo-900 uppercase tracking-widest">{p.name}</p>
                                    <span className={cn("text-[9px] font-black px-2 py-0.5 rounded uppercase tracking-widest", isMinus ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600")}>
                                      {isMinus ? "Minus" : "Plus"}
                                    </span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <div className="flex-1 bg-red-50/50 rounded-xl p-2">
                                      <p className="text-[8px] font-black text-red-400 uppercase tracking-widest mb-0.5">Total Kurang</p>
                                      <p className="text-[10px] font-black text-red-600">{formatRupiah(p.minus)}</p>
                                    </div>
                                    <div className="flex-1 bg-emerald-50/50 rounded-xl p-2">
                                      <p className="text-[8px] font-black text-emerald-400 uppercase tracking-widest mb-0.5">Total Lebih</p>
                                      <p className="text-[10px] font-black text-emerald-600">{formatRupiah(p.plus)}</p>
                                    </div>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })()}

                    <div className="flex justify-between items-center px-1">
                        <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest hidden sm:block">Detail Per Hari</h4>
                        <div className="w-8 h-px bg-gray-100 flex-grow mx-3 hidden sm:block"></div>
                        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                          <button 
                            onClick={() => {
                              if (props.handleSyncPast30Days) {
                                props.handleSyncPast30Days();
                                props.showToast("Menyinkronkan riwayat 30 hari terakhir...");
                              }
                            }}
                            className="bg-indigo-50 hover:bg-indigo-100 text-indigo-600 active:scale-95 text-[9px] font-black uppercase tracking-widest px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <i className="fa-solid fa-cloud-arrow-down text-[10px]"></i>
                            Sinkron Data
                          </button>
                          <input 
                            type="date" 
                            value={auditFilterDate} 
                            onChange={(e) => setAuditFilterDate(e.target.value)} 
                            className="text-[9px] font-black uppercase text-gray-500 bg-gray-50 border border-gray-200 rounded-lg px-2 py-1 outline-none focus:border-indigo-300"
                          />
                        </div>
                      </div>
                    
                    {(() => {
                      let filteredHistory = props.filterKasir === 'Semua' 
                        ? auditHistory 
                        : auditHistory.filter(h => h.kasirId === props.filterKasir)

                      if (auditFilterDate) {
                        filteredHistory = filteredHistory.filter(h => h.tanggalAsli === auditFilterDate)
                      }

                      const totalSelisih = filteredHistory.reduce((acc, curr) => acc + curr.selisih, 0);

                      if (filteredHistory.length === 0) {
                        return (
                          <div className="text-center py-12 bg-gray-50 rounded-[2rem] border border-dashed border-gray-200">
                            <i className="fa-solid fa-clipboard-check text-2xl text-gray-200 mb-2"></i>
                            <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">
                              Belum ada riwayat audit/closing
                            </p>
                          </div>
                        )
                      }

                      // Grouping for UI rendering
                      const groupedByDate: Record<string, typeof auditHistory> = {};
                      filteredHistory.forEach(item => {
                        if (!groupedByDate[item.tanggal]) groupedByDate[item.tanggal] = [];
                        groupedByDate[item.tanggal].push(item);
                      });

                      return (
                        <div className="space-y-4">
                          {/* Akumulasi Selisih */}
                          <div className={cn(
                            "p-3 rounded-2xl flex justify-between items-center border shadow-sm",
                            totalSelisih < -50000 ? "bg-red-50 border-red-100" : (totalSelisih > -5000 && totalSelisih < 5000 ? "bg-green-50 border-green-100" : "bg-amber-50 border-amber-100")
                          )}>
                            <div className="flex items-center gap-2">
                              <i className="fa-solid fa-calculator text-gray-400"></i>
                              <div>
                                <p className="text-[8px] font-black text-gray-500 uppercase tracking-widest">Total Akumulasi</p>
                                <p className="text-[10px] font-bold text-gray-400">Untuk data yang ditampilkan</p>
                              </div>
                            </div>
                            <span className={cn(
                              "text-sm font-black",
                              totalSelisih < 0 ? "text-red-600" : "text-green-600"
                            )}>
                              {totalSelisih < 0 ? "KURANG " : "LEBIH "} {formatRupiah(Math.abs(totalSelisih))}
                            </span>
                          </div>

                          <div className="space-y-4">
                            {Object.entries(groupedByDate).map(([tanggal, items]) => (
                              <div key={tanggal} className="space-y-2">
                                <div className="flex items-center gap-2 px-1">
                                  <span className="text-[9px] font-black text-slate-700 uppercase tracking-widest">{items[0].dayContext}</span>
                                  <span className="text-[9px] font-bold text-slate-400">{tanggal}</span>
                                </div>
                                <div className="space-y-2">
                                  {items.map((item, index) => {
                                    const absSelisih = Math.abs(item.selisih);
                                    let colorBox = "bg-green-50 text-green-600 border border-green-100";
                                    let colorText = "text-green-600";
                                    let icon = "fa-check";
                                    let statusLabel = "WAJAR";

                                    if (absSelisih > 50000) {
                                      colorBox = "bg-red-50 text-red-600 border border-red-100";
                                      colorText = "text-red-600";
                                      icon = "fa-triangle-exclamation";
                                      statusLabel = "FATAL";
                                    } else if (absSelisih > 5000) {
                                      colorBox = "bg-amber-50 text-amber-600 border border-amber-100";
                                      colorText = "text-amber-600";
                                      icon = "fa-exclamation";
                                      statusLabel = "CEK";
                                    }

                                    return (
                                      <div 
                                        key={index} 
                                        onClick={() => {
                                          if (props.setFilterTanggal) props.setFilterTanggal(item.tanggalAsli);
                                          if (props.setFilterKasir) props.setFilterKasir(item.kasirId);
                                          // Navigate to LaporanView
                                          props.setActiveView(props.isPc ? 'view-owner-laporan' : 'view-laporan');
                                        }}
                                        className="bg-white p-3 rounded-2xl border border-gray-100 shadow-sm flex justify-between items-center group cursor-pointer hover:border-indigo-300 hover:shadow-md transition-all relative overflow-hidden"
                                        title="Lihat rincian laporan shift ini"
                                      >
                                        <div className="absolute right-0 top-0 bottom-0 w-8 bg-indigo-50/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                          <i className="fa-solid fa-chevron-right text-indigo-400 text-[10px]"></i>
                                        </div>
                                        <div className="flex items-center gap-3">
                                          <div className={cn("w-10 h-10 rounded-xl flex flex-col items-center justify-center shrink-0", colorBox)}>
                                            <span className="text-[8px] font-black leading-none">{statusLabel}</span>
                                            <i className={cn("fa-solid text-[10px] mt-0.5", icon)}></i>
                                          </div>
                                          <div>
                                            <div className="flex items-center gap-1.5 mb-1">
                                              <p className="text-[11px] font-black text-gray-800 uppercase leading-none group-hover:text-indigo-600 transition-colors">
                                                {item.kasirName}
                                              </p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                              <span className={cn("text-[9px] font-black uppercase", colorText)}>
                                                {item.selisih === 0 ? 'Klop' : item.selisih < 0 ? 'Kurang' : 'Lebih'}
                                              </span>
                                            </div>
                                          </div>
                                        </div>
                                        <div className="pr-4 sm:pr-6">
                                          <span className={cn("text-xs font-black", colorText)}>
                                            {formatRupiah(Math.abs(item.selisih))}
                                          </span>
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )
                    })()}
                  </div>
                </div>
              )}

              {activeOwnerSubView === 'absen' && (
                <div className="relative">
                  {/* FILTER BULAN DAN TABS - STICKY RESPONSIVE & SWIPEABLE JEMPOL */}
                  <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md px-2.5 pt-2 pb-2.5 rounded-2xl border border-gray-100 shadow-xs mb-3 space-y-2">
                    {/* Baris 1: Periode Kehadiran & Tombol Akses Cepat Album Selfie */}
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center text-xs shrink-0">
                          <i className="fa-solid fa-calendar-days"></i>
                        </div>
                        <div className="min-w-0">
                          <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest block leading-none">
                            Periode Kehadiran
                          </label>
                          <input 
                            type="month"
                            value={absenFilterMonth}
                            onChange={(e) => setAbsenFilterMonth(e.target.value)}
                            className="text-[11px] font-black py-0.5 px-2 rounded-lg border border-gray-200 outline-none bg-gray-50 focus:border-teal-400 focus:bg-white transition-all shadow-inner mt-0.5"
                          />
                        </div>
                      </div>

                      {/* Tombol Album Selfie - Rapi tidak terlalu ke pinggir */}
                      <button 
                        type="button"
                        onClick={() => setIsSelfieGalleryOpen(true)}
                        className="px-3 py-1.5 text-[9.5px] font-black uppercase tracking-wider rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 text-white flex items-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer shrink-0"
                        title="Buka Galeri Album Foto Selfie Absensi Kasir"
                      >
                        <i className="fa-solid fa-camera-retro text-xs"></i>
                        <span>Album Selfie</span>
                      </button>
                    </div>

                    {/* Baris 2: Navigasi Tab Swipeable / Geser Jempol */}
                    <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar touch-pan-x py-0.5 px-0.5">
                      <button 
                        onClick={() => setAbsenTab('summary')} 
                        className={cn(
                          "px-3.5 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-xl transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5",
                          absenTab === 'summary' 
                            ? "bg-teal-600 text-white shadow-sm" 
                            : "bg-gray-100 text-gray-600 hover:text-gray-900 hover:bg-gray-200/80"
                        )}
                      >
                        <i className="fa-solid fa-chart-pie text-[10px]"></i>
                        <span>Ringkasan</span>
                      </button>

                      <button 
                        onClick={() => setAbsenTab('full')} 
                        className={cn(
                          "px-3.5 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-xl transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5",
                          absenTab === 'full' 
                            ? "bg-teal-600 text-white shadow-sm" 
                            : "bg-gray-100 text-gray-600 hover:text-gray-900 hover:bg-gray-200/80"
                        )}
                      >
                        <i className="fa-solid fa-clock-rotate-left text-[10px]"></i>
                        <span>Riwayat Detail</span>
                      </button>

                      <button 
                        type="button"
                        onClick={() => setIsSelfieGalleryOpen(true)}
                        className="px-3.5 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-xl bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200/60 transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 active:scale-95 cursor-pointer"
                      >
                        <i className="fa-solid fa-images text-[10px] text-teal-600"></i>
                        <span>Galeri Foto Kasir</span>
                      </button>
                    </div>
                  </div>

                  {absenTab === 'summary' ? (() => {
                    const cashiers = Object.entries(props.kasirList).filter(([id]) => id !== 'owner')
                    const today = new Date()
                    
                    // Filter untuk bulan yang dipilih
                    const [yyyy, mm] = absenFilterMonth.split('-').map(Number);
                    const selectedMonthDate = new Date(yyyy, mm - 1);
                    const isCurrentMonth = today.getFullYear() === yyyy && (today.getMonth() + 1) === mm;
                    
                    let daysPassed = 0;
                    if (isCurrentMonth) {
                      daysPassed = today.getDate();
                    } else if (selectedMonthDate < today) {
                      daysPassed = new Date(yyyy, mm, 0).getDate(); // Total hari dalam bulan tersebut
                    }
                    
                    return (
                      <div className="space-y-4">
                        {/* REKAPITULASI BULAN INI */}
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between px-0.5">
                            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">
                              Rekap {selectedMonthDate.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
                            </p>
                            <span className="text-[8px] font-bold text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
                              {isCurrentMonth ? `s/d Tgl ${today.getDate()}` : 'Sebulan Penuh'}
                            </span>
                          </div>
                          
                          <div className="flex flex-col gap-2.5">
                            {cashiers.map(([id, acc]) => {
                              // Data absensi bulan ini untuk kasir ini (pencocokan kebal case-sensitivity & nama_kasir/nama)
                              const sIdLower = (id || '').toLowerCase().trim()
                              const sNameLower = (acc.name || '').toLowerCase().trim()
                              const monthData = effectiveAbsensiList.filter(a => {
                                if (!a.tanggal || !a.tanggal.startsWith(absenFilterMonth)) return false
                                const aUsername = (a.username || '').toLowerCase().trim()
                                const aNama = (a.nama || a.nama_kasir || '').toLowerCase().trim()
                                return (
                                  (sIdLower && aUsername === sIdLower) ||
                                  (sNameLower && aNama === sNameLower) ||
                                  (sNameLower && aUsername === sNameLower) ||
                                  (sIdLower && aNama === sIdLower)
                                )
                              })
                              
                              // Hadir berdasarkan tanggal unik (hanya yang statusnya Hadir atau Lembur / bukan Libur dan bukan Izin)
                              const attendedEntries = monthData.filter(a => a.status !== 'Libur' && a.status !== 'Izin')
                              const uniqueAttendedDates = new Set(attendedEntries.map(a => a.tanggal))
                              const totalHadir = uniqueAttendedDates.size

                              // Evaluasi hari berlalu efektif (jika hari ini belum absen, hari ini tidak dihitung sebagai libur)
                              const todayStr = getLocalDateString()
                              const hasAttendedToday = uniqueAttendedDates.has(todayStr)
                              let effectiveDaysPassed = daysPassed
                              if (isCurrentMonth && !hasAttendedToday) {
                                effectiveDaysPassed = Math.max(0, today.getDate() - 1)
                              }
                              
                              const totalLibur = Math.max(0, effectiveDaysPassed - totalHadir)
                              
                              let pagi = 0
                              let siang = 0
                              let malam = 0
                              type LateEntry = { entryId?: any; entry?: any; tanggal: string; jamMasuk: string; jam: string; shift: 'Pagi' | 'Siang' | 'Malam'; lateMins: number; alasan_telat?: string }
                              const lateDates: LateEntry[] = []

                              const formatLateBadge = (mins: number) => {
                                const safe = Math.max(0, Math.round(mins || 0))
                                if (safe >= 60) {
                                  const h = Math.floor(safe / 60)
                                  const m = safe % 60
                                  return m === 0 ? `(${h}jam)` : `(${h}jam ${m}mnt)`
                                }
                                return `(-${safe}m)`
                              }

                              // Hitung shift pagi/siang/malam & telat per shift HANYA dari kehadiran yang sah (entri pertama tiap hari)
                              const dailyFirstEntries = new Map<string, any>()
                              attendedEntries.forEach(entry => {
                                if (!dailyFirstEntries.has(entry.tanggal)) {
                                  dailyFirstEntries.set(entry.tanggal, entry)
                                }
                              })

                              dailyFirstEntries.forEach(entry => {
                                const info = getShiftInfo(entry.jam_masuk, financialSettings, entry.shift, entry);
                                const shiftType: 'Pagi' | 'Siang' | 'Malam' = info.isPagi
                                  ? 'Pagi'
                                  : info.isMalam
                                    ? 'Malam'
                                    : 'Siang';

                                if (info.isPagi) {
                                  pagi++
                                } else if (info.isMalam) {
                                  malam++
                                } else if (info.isSiang || (entry.jam_masuk && entry.jam_masuk !== '-')) {
                                  siang++
                                }

                                if (info.isLate && (info.isPagi || info.isSiang || info.isMalam)) {
                                  lateDates.push({
                                    entryId: entry.id,
                                    entry,
                                    tanggal: entry.tanggal,
                                    jamMasuk: entry.jam_masuk,
                                    jam: `${entry.jam_masuk} ${formatLateBadge(info.lateMins)}`,
                                    shift: shiftType,
                                    lateMins: info.lateMins,
                                    alasan_telat: getCleanAlasanTelat(entry.alasan_telat)
                                  })
                                }
                              })

                              // Urutkan riwayat telat dari yang terbaru
                              lateDates.sort((a, b) => b.tanggal.localeCompare(a.tanggal))
                              const latePagiDates = lateDates.filter(l => l.shift === 'Pagi')
                              const lateSiangDates = lateDates.filter(l => l.shift === 'Siang')
                              const lateMalamDates = lateDates.filter(l => l.shift === 'Malam')

                              const totalLatePagiMins = latePagiDates.reduce((sum, l) => sum + (l.lateMins || 0), 0)
                              const totalLateSiangMins = lateSiangDates.reduce((sum, l) => sum + (l.lateMins || 0), 0)
                              const totalLateMalamMins = lateMalamDates.reduce((sum, l) => sum + (l.lateMins || 0), 0)
                              const totalLateAllMins = totalLatePagiMins + totalLateSiangMins + totalLateMalamMins

                              const formatLateDuration = (mins: number) => {
                                const safe = Math.max(0, Math.round(mins || 0))
                                const h = Math.floor(safe / 60)
                                const m = safe % 60
                                if (safe === 0) return '0 mnt'
                                if (h === 0) return `${m} mnt`
                                if (m === 0) return `${h} jam`
                                return `${h} jam ${m} mnt`
                              }

                              const formatLateCompact = (mins: number) => {
                                const safe = Math.max(0, Math.round(mins || 0))
                                const h = Math.floor(safe / 60)
                                const m = safe % 60
                                if (safe === 0) return '0m'
                                if (h === 0) return `${m}m`
                                if (m === 0) return `${h}j`
                                return `${h}j ${m}m`
                              }
                              
                              const liburDates: string[] = []
                              for (let i = 1; i <= effectiveDaysPassed; i++) {
                                const dStr = `${absenFilterMonth}-${String(i).padStart(2, '0')}`
                                if (!uniqueAttendedDates.has(dStr)) {
                                  liburDates.push(dStr)
                                }
                              }
                              liburDates.sort((a,b) => b.localeCompare(a))
                              const totalLembur = monthData.filter(e => e.status === 'Lembur').length
                              
                              return (
                                <div key={`rekap-${id}`} className="bg-white rounded-2xl p-2.5 shadow-sm border border-gray-100 relative overflow-hidden group">
                                  <div className="absolute top-0 left-0 w-1 h-full bg-teal-500"></div>
                                  <div className="flex items-center justify-between mb-2.5 pl-1.5 gap-1.5 flex-wrap sm:flex-nowrap">
                                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                      <h4 className="text-[11px] sm:text-[12px] font-black text-gray-800 uppercase tracking-widest truncate" title={acc.name}>
                                        {acc.name}
                                      </h4>
                                      {lateDates.length > 0 ? (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setDetailedSummaryKasirId(id);
                                            setDetailedSummaryFilter('telat');
                                            setLateShiftFilter('all');
                                          }}
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 hover:bg-rose-200 text-rose-700 border border-rose-200 text-[9px] font-black tracking-wide transition-all active:scale-95 cursor-pointer whitespace-nowrap"
                                          title="Ketuk untuk melihat rincian keterlambatan"
                                        >
                                          <i className="fa-solid fa-clock text-[8px]"></i>
                                          <span>{lateDates.length}x Terlambat • {formatLateCompact(totalLateAllMins)}</span>
                                        </button>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[9px] font-black tracking-wide whitespace-nowrap">
                                          <i className="fa-solid fa-check text-[8px]"></i>
                                          <span>0x Terlambat</span>
                                        </span>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDetailedSummaryKasirId(id);
                                        setDetailedSummaryFilter('ringkasan');
                                        setLateShiftFilter('all');
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[9px] font-black uppercase tracking-wider transition-all shadow-xs active:scale-95 shrink-0 cursor-pointer whitespace-nowrap"
                                      title="Buka rincian lengkap"
                                    >
                                      <span>Klik Rincian</span>
                                      <i className="fa-solid fa-chevron-right text-[7.5px]"></i>
                                    </button>
                                  </div>

                                  <div className="grid grid-cols-4 gap-1.5 sm:gap-2 text-center">
                                    <div className="bg-teal-50/50 rounded-xl p-1.5 sm:p-2 border border-teal-50">
                                      <p className="text-[8px] font-bold text-teal-600 uppercase mb-1">Hadir</p>
                                      <p className="text-[12px] font-black text-teal-700">{totalHadir}</p>
                                    </div>
                                    <div
                                      className={cn("bg-orange-50/50 rounded-xl p-1.5 sm:p-2 border transition-all", latePagiDates.length > 0 ? "border-orange-300 cursor-pointer active:scale-95 shadow-sm" : "border-orange-50")}
                                      onClick={() => {
                                        if (latePagiDates.length > 0) {
                                          setDetailedSummaryKasirId(id);
                                          setDetailedSummaryFilter('telat');
                                          setLateShiftFilter('Pagi');
                                        }
                                      }}
                                    >
                                      <div className="flex items-center justify-center gap-1 mb-1">
                                        <p className="text-[8px] font-bold text-orange-600 uppercase">Pagi</p>
                                        {latePagiDates.length > 0 && <i className="fa-solid fa-circle-exclamation text-[8px] text-red-500 animate-pulse" title="Ada riwayat telat shift pagi"></i>}
                                      </div>
                                      <p className="text-[12px] font-black text-orange-700">{pagi}</p>
                                    </div>
                                    <div
                                      className={cn("bg-indigo-50/50 rounded-xl p-1.5 sm:p-2 border transition-all", lateSiangDates.length > 0 ? "border-indigo-300 cursor-pointer active:scale-95 shadow-sm" : "border-indigo-50")}
                                      onClick={() => {
                                        if (lateSiangDates.length > 0) {
                                          setDetailedSummaryKasirId(id);
                                          setDetailedSummaryFilter('telat');
                                          setLateShiftFilter('Siang');
                                        }
                                      }}
                                    >
                                      <div className="flex items-center justify-center gap-1 mb-1">
                                        <p className="text-[8px] font-bold text-indigo-600 uppercase">Siang</p>
                                        {lateSiangDates.length > 0 && <i className="fa-solid fa-circle-exclamation text-[8px] text-red-500 animate-pulse" title="Ada riwayat telat shift siang"></i>}
                                      </div>
                                      <p className="text-[12px] font-black text-indigo-700">{siang}</p>
                                    </div>
                                    <div 
                                      className={cn("bg-rose-50/50 rounded-xl p-1.5 sm:p-2 border transition-all", liburDates.length > 0 ? "border-rose-300 cursor-pointer active:scale-95 shadow-sm" : "border-rose-50")}
                                      onClick={() => liburDates.length > 0 ? setAbsenLiburHistoryId(absenLiburHistoryId === id ? null : id) : undefined}
                                    >
                                      <div className="flex items-center justify-center gap-1 mb-1">
                                        <p className="text-[8px] font-bold text-rose-600 uppercase">Libur</p>
                                        {liburDates.length > 0 && <i className="fa-solid fa-calendar-xmark text-[8px] text-rose-500"></i>}
                                      </div>
                                      <p className="text-[12px] font-black text-rose-700">{totalLibur}</p>
                                    </div>
                                  </div>
                                  
                                  {malam > 0 && (
                                    <div
                                      onClick={() => {
                                        if (lateMalamDates.length > 0) {
                                          setDetailedSummaryKasirId(id);
                                          setDetailedSummaryFilter('telat');
                                          setLateShiftFilter('Malam');
                                        }
                                      }}
                                      className={cn(
                                        "mt-2 text-center bg-purple-50/70 border rounded-lg p-1.5 flex items-center justify-center gap-2",
                                        lateMalamDates.length > 0 ? "border-purple-200 cursor-pointer active:scale-95" : "border-purple-100"
                                      )}
                                    >
                                      <p className="text-[10px] font-black text-purple-700 tracking-wide uppercase">
                                        <i className="fa-solid fa-moon text-purple-500 mr-1"></i> Shift Malam: {malam} Hari
                                      </p>
                                      {lateMalamDates.length > 0 && (
                                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                                          {lateMalamDates.length}x Telat
                                        </span>
                                      )}
                                    </div>
                                  )}

                                  {(() => {
                                    const totalLembur = monthData.filter(e => e.status === 'Lembur').length;
                                    if (totalLembur > 0) {
                                      return (
                                        <div className="mt-2 text-center bg-emerald-50/70 border border-emerald-100 rounded-lg p-1.5">
                                          <p className="text-[10px] font-black text-emerald-600 tracking-wide uppercase">
                                            <i className="fa-solid fa-medal text-emerald-500 mr-1"></i> {totalLembur} Hari Lembur Sah
                                          </p>
                                        </div>
                                      );
                                    }
                                    return null;
                                  })()}
                                  
                                  {absenLiburHistoryId === id && liburDates.length > 0 && (
                                    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-24 bg-black/40 backdrop-blur-sm p-4 animate-in fade-in">
                                      <div className="bg-white w-full max-w-sm rounded-3xl p-5 shadow-2xl relative animate-in slide-in-from-top-4">
                                        <button onClick={() => setAbsenLiburHistoryId(null)} className="absolute top-4 right-4 w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-gray-500 hover:bg-rose-100 hover:text-rose-500 transition-colors">
                                          <i className="fa-solid fa-xmark"></i>
                                        </button>
                                        <h3 className="text-[14px] font-black text-gray-800 uppercase tracking-widest mb-1 flex items-center gap-2">
                                          <i className="fa-solid fa-calendar-xmark text-rose-500"></i> Riwayat Libur
                                        </h3>
                                        <p className="text-[10px] text-gray-500 font-bold mb-4">Kasir: <span className="text-gray-800">{acc.name}</span></p>
                                        <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1 custom-scrollbar">
                                          {liburDates.map((ldate, idx) => {
                                            const [y, m, d] = ldate.split('-');
                                            const dateObj = new Date(Number(y), Number(m)-1, Number(d));
                                            const dateStr = dateObj.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
                                            return (
                                              <div key={idx} className="flex justify-between items-center text-[11px] bg-rose-50/50 px-3 py-2.5 rounded-xl border border-rose-100 shadow-sm">
                                                <span className="font-bold text-gray-700">{dateStr}</span>
                                                <span className="font-black text-rose-600 bg-white px-2 py-1 rounded shadow-sm border border-rose-100">LIBUR</span>
                                              </div>
                                            )
                                          })}
                                        </div>
                                      </div>
                                    </div>
                                  )}

                                  {/* MODAL RINCIAN RINGKASAN VERSI LENGKAP PER KASIR */}
                                    {detailedSummaryKasirId === id && createPortal(
                                      <div
                                        className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-sm animate-in fade-in"
                                        onClick={() => setDetailedSummaryKasirId(null)}
                                      >
                                        <div
                                          className="bg-white w-full max-w-md sm:max-w-lg rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] border border-slate-100 animate-in zoom-in-95 text-left"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          {/* Header Modal */}
                                          <div className="bg-gradient-to-r from-teal-600 via-teal-700 to-emerald-600 px-4 sm:px-5 py-3.5 sm:py-4 text-white flex items-center justify-between shrink-0">
                                            <div className="min-w-0">
                                              <div className="flex items-center gap-2">
                                                <span className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center text-white text-xs shrink-0">
                                                  <i className="fa-solid fa-file-lines"></i>
                                                </span>
                                                <h3 className="text-xs sm:text-base font-black tracking-tight uppercase truncate">Rincian Absensi Kasir</h3>
                                              </div>
                                              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                                                <span className="text-[10px] sm:text-[10.5px] text-teal-100 font-bold shrink-0">Kasir:</span>
                                                <div className="relative inline-flex items-center max-w-[175px] sm:max-w-[230px]">
                                                  <select
                                                    value={id}
                                                    onChange={(e) => {
                                                      setDetailedSummaryKasirId(e.target.value);
                                                    }}
                                                    className="appearance-none bg-white/20 hover:bg-white/30 text-white text-[10.5px] sm:text-[11px] font-black pl-2.5 pr-6 py-0.5 rounded-lg border border-white/35 outline-none cursor-pointer truncate transition-colors"
                                                    title="Ganti kasir di toko ini"
                                                  >
                                                    {cashiers.map(([cid, cacc]) => (
                                                      <option key={cid} value={cid} className="text-slate-800 bg-white font-bold">
                                                        {cacc.name}
                                                      </option>
                                                    ))}
                                                  </select>
                                                  <i className="fa-solid fa-chevron-down text-[8px] text-teal-100 pointer-events-none absolute right-2"></i>
                                                </div>
                                                <span className="text-[10px] sm:text-[11px] text-teal-100 font-bold">•</span>
                                                <span className="text-[10px] sm:text-[11px] text-white font-black whitespace-nowrap">
                                                  {selectedMonthDate.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
                                                </span>
                                              </div>
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() => setDetailedSummaryKasirId(null)}
                                              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 ml-2"
                                              title="Tutup"
                                            >
                                              <i className="fa-solid fa-xmark text-sm"></i>
                                            </button>
                                          </div>

                                          {/* Sub-tab Navigation */}
                                          <div className="flex border-b border-slate-100 bg-slate-50/80 px-3 sm:px-4 pt-2 gap-1 overflow-x-auto shrink-0 custom-scrollbar">
                                            {[
                                              { id: 'ringkasan', label: 'Ringkasan', icon: 'fa-chart-pie' },
                                              { id: 'telat', label: `Telat (${lateDates.length})`, icon: 'fa-clock-rotate-left', badgeColor: lateDates.length > 0 ? 'text-red-600' : 'text-slate-500' },
                                              { id: 'lembur', label: `Lembur (${totalLembur})`, icon: 'fa-bolt', badgeColor: totalLembur > 0 ? 'text-emerald-600' : 'text-slate-500' },
                                              { id: 'libur', label: `Libur (${totalLibur})`, icon: 'fa-mug-hot', badgeColor: 'text-amber-600' },
                                              { id: 'log', label: `Log (${monthData.length})`, icon: 'fa-calendar-days' },
                                            ].map(tab => (
                                              <button
                                                key={tab.id}
                                                type="button"
                                                onClick={() => setDetailedSummaryFilter(tab.id as any)}
                                                className={cn(
                                                  "px-2.5 sm:px-3 py-2 text-[10px] sm:text-[11px] font-black uppercase tracking-wider rounded-t-xl transition-all flex items-center gap-1 whitespace-nowrap cursor-pointer",
                                                  detailedSummaryFilter === tab.id
                                                    ? "bg-white text-teal-700 border-t-2 border-teal-600 shadow-xs"
                                                    : "text-slate-500 hover:text-slate-800 hover:bg-white/50"
                                                )}
                                              >
                                                <i className={cn("fa-solid text-[10px]", tab.icon, tab.badgeColor)}></i>
                                                <span>{tab.label}</span>
                                              </button>
                                            ))}
                                          </div>

                                          {/* Body Modal */}
                                          <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5 custom-scrollbar">
                                            {detailedSummaryFilter === 'ringkasan' && (
                                              <div className="space-y-3.5">
                                                {/* 6 Grid Metrik Utama */}
                                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                                  {/* 1. Hadir */}
                                                  <div className="bg-teal-50/70 border border-teal-200/80 rounded-2xl p-3 flex flex-col justify-between shadow-2xs">
                                                    <div className="flex items-center justify-between">
                                                      <span className="text-[9px] font-black uppercase tracking-wider text-teal-600">Total Hadir</span>
                                                      <div className="w-6 h-6 rounded-lg bg-teal-500 text-white flex items-center justify-center text-[10px]">
                                                        <i className="fa-solid fa-check"></i>
                                                      </div>
                                                    </div>
                                                    <div className="mt-2">
                                                      <span className="text-xl font-black text-teal-800">{totalHadir}</span>
                                                      <span className="text-[10px] font-bold text-teal-600 ml-1">Hari</span>
                                                    </div>
                                                  </div>

                                                  {/* 2. Telat */}
                                                  <div
                                                    onClick={() => {
                                                      setDetailedSummaryFilter('telat');
                                                      setLateShiftFilter('all');
                                                    }}
                                                    className={cn(
                                                      "rounded-2xl p-3 flex flex-col justify-between shadow-2xs border transition-colors cursor-pointer active:scale-95",
                                                      lateDates.length > 0 ? "bg-red-50/80 border-red-200/80" : "bg-slate-50 border-slate-200"
                                                    )}
                                                  >
                                                    <div className="flex items-center justify-between">
                                                      <span className={cn("text-[9px] font-black uppercase tracking-wider", lateDates.length > 0 ? "text-red-600" : "text-slate-500")}>
                                                        Total Telat
                                                      </span>
                                                      <div className={cn("w-6 h-6 rounded-lg flex items-center justify-center text-[10px]", lateDates.length > 0 ? "bg-red-500 text-white" : "bg-slate-300 text-slate-600")}>
                                                        <i className="fa-solid fa-clock-rotate-left"></i>
                                                      </div>
                                                    </div>
                                                    <div className="mt-2">
                                                      <span className={cn("text-xl font-black", lateDates.length > 0 ? "text-red-700" : "text-slate-600")}>{lateDates.length}</span>
                                                      <span className={cn("text-[10px] font-bold ml-1", lateDates.length > 0 ? "text-red-600" : "text-slate-500")}>Kali</span>
                                                      {totalLateAllMins > 0 && (
                                                        <p className="text-[9.5px] font-black text-red-600/90 mt-0.5 leading-tight">
                                                          {formatLateDuration(totalLateAllMins)} ({totalLateAllMins} mnt)
                                                        </p>
                                                      )}
                                                    </div>
                                                  </div>

                                                  {/* 3. Shift Pagi */}
                                                  <div className="bg-orange-50/70 border border-orange-200/80 rounded-2xl p-3 flex flex-col justify-between shadow-2xs">
                                                    <div className="flex items-center justify-between">
                                                      <span className="text-[9px] font-black uppercase tracking-wider text-orange-600">Shift Pagi</span>
                                                      <div className="w-6 h-6 rounded-lg bg-orange-500 text-white flex items-center justify-center text-[10px]">
                                                        <i className="fa-solid fa-sun"></i>
                                                      </div>
                                                    </div>
                                                    <div className="mt-2">
                                                      <span className="text-xl font-black text-orange-800">{pagi}</span>
                                                      <span className="text-[10px] font-bold text-orange-600 ml-1">Hari</span>
                                                    </div>
                                                  </div>

                                                  {/* 4. Shift Siang & Malam */}
                                                  <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-2xl p-3 flex flex-col justify-between shadow-2xs">
                                                    <div className="flex items-center justify-between">
                                                      <span className="text-[9px] font-black uppercase tracking-wider text-indigo-600">
                                                        {malam > 0 ? 'Siang / Malam' : 'Shift Siang'}
                                                      </span>
                                                      <div className="w-6 h-6 rounded-lg bg-indigo-500 text-white flex items-center justify-center text-[10px]">
                                                        <i className="fa-solid fa-cloud-sun"></i>
                                                      </div>
                                                    </div>
                                                    <div className="mt-2 flex items-baseline gap-1.5 flex-wrap">
                                                      <span className="text-xl font-black text-indigo-800">{siang}</span>
                                                      <span className="text-[10px] font-bold text-indigo-600">Siang</span>
                                                      {malam > 0 && (
                                                        <span className="text-[10px] font-black text-purple-700 bg-purple-100 px-1.5 py-0.5 rounded-md">
                                                          +{malam} Mlm
                                                        </span>
                                                      )}
                                                    </div>
                                                  </div>

                                                  {/* 5. Lembur */}
                                                  <div className={cn(
                                                    "rounded-2xl p-3 flex flex-col justify-between shadow-2xs border transition-colors",
                                                    totalLembur > 0 ? "bg-emerald-50/80 border-emerald-200/80" : "bg-slate-50 border-slate-200"
                                                  )}>
                                                    <div className="flex items-center justify-between">
                                                      <span className={cn("text-[9px] font-black uppercase tracking-wider", totalLembur > 0 ? "text-emerald-600" : "text-slate-500")}>
                                                        Total Lembur
                                                      </span>
                                                      <div className={cn("w-6 h-6 rounded-lg flex items-center justify-center text-[10px]", totalLembur > 0 ? "bg-emerald-500 text-white" : "bg-slate-300 text-slate-600")}>
                                                        <i className="fa-solid fa-bolt"></i>
                                                      </div>
                                                    </div>
                                                    <div className="mt-2">
                                                      <span className={cn("text-xl font-black", totalLembur > 0 ? "text-emerald-700" : "text-slate-600")}>{totalLembur}</span>
                                                      <span className={cn("text-[10px] font-bold ml-1", totalLembur > 0 ? "text-emerald-600" : "text-slate-500")}>Hari</span>
                                                    </div>
                                                  </div>

                                                  {/* 6. Libur */}
                                                  <div className="bg-rose-50/70 border border-rose-200/80 rounded-2xl p-3 flex flex-col justify-between shadow-2xs">
                                                    <div className="flex items-center justify-between">
                                                      <span className="text-[9px] font-black uppercase tracking-wider text-rose-600">Total Libur</span>
                                                      <div className="w-6 h-6 rounded-lg bg-rose-500 text-white flex items-center justify-center text-[10px]">
                                                        <i className="fa-solid fa-mug-hot"></i>
                                                      </div>
                                                    </div>
                                                    <div className="mt-2">
                                                      <span className="text-xl font-black text-rose-800">{totalLibur}</span>
                                                      <span className="text-[10px] font-bold text-rose-600 ml-1">Hari</span>
                                                    </div>
                                                  </div>
                                                </div>

                                                {/* Rincian Telat per Shift: Pagi, Siang, Malam */}
                                                <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-3 space-y-2">
                                                  <div className="flex items-center justify-between">
                                                    <span className="text-[10px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                                                      <i className="fa-solid fa-clock text-rose-500"></i> Rincian Telat per Shift
                                                    </span>
                                                    <span className="text-[9.5px] font-bold text-slate-400">Ketuk untuk filter</span>
                                                  </div>
                                                  <div className="grid grid-cols-3 gap-2 text-center">
                                                    <button
                                                      type="button"
                                                      onClick={() => {
                                                        setDetailedSummaryFilter('telat');
                                                        setLateShiftFilter('Pagi');
                                                      }}
                                                      className="bg-orange-50 hover:bg-orange-100 border border-orange-200/90 rounded-xl p-2 transition-all active:scale-95 cursor-pointer"
                                                    >
                                                      <p className="text-[9px] font-black text-orange-600 uppercase">Telat Pagi</p>
                                                      <p className="text-sm font-black text-orange-800 mt-0.5">{latePagiDates.length}x</p>
                                                      <p className="text-[8.5px] font-bold text-orange-700/80 mt-0.5 leading-tight">
                                                        {totalLatePagiMins > 0 ? `${formatLateCompact(totalLatePagiMins)} (${totalLatePagiMins}m)` : '0 mnt'}
                                                      </p>
                                                    </button>
                                                    <button
                                                      type="button"
                                                      onClick={() => {
                                                        setDetailedSummaryFilter('telat');
                                                        setLateShiftFilter('Siang');
                                                      }}
                                                      className="bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/90 rounded-xl p-2 transition-all active:scale-95 cursor-pointer"
                                                    >
                                                      <p className="text-[9px] font-black text-indigo-600 uppercase">Telat Siang</p>
                                                      <p className="text-sm font-black text-indigo-800 mt-0.5">{lateSiangDates.length}x</p>
                                                      <p className="text-[8.5px] font-bold text-indigo-700/80 mt-0.5 leading-tight">
                                                        {totalLateSiangMins > 0 ? `${formatLateCompact(totalLateSiangMins)} (${totalLateSiangMins}m)` : '0 mnt'}
                                                      </p>
                                                    </button>
                                                    <button
                                                      type="button"
                                                      onClick={() => {
                                                        setDetailedSummaryFilter('telat');
                                                        setLateShiftFilter('Malam');
                                                      }}
                                                      className="bg-purple-50 hover:bg-purple-100 border border-purple-200/90 rounded-xl p-2 transition-all active:scale-95 cursor-pointer"
                                                    >
                                                      <p className="text-[9px] font-black text-purple-600 uppercase">Telat Malam</p>
                                                      <p className="text-sm font-black text-purple-800 mt-0.5">{lateMalamDates.length}x</p>
                                                      <p className="text-[8.5px] font-bold text-purple-700/80 mt-0.5 leading-tight">
                                                        {totalLateMalamMins > 0 ? `${formatLateCompact(totalLateMalamMins)} (${totalLateMalamMins}m)` : '0 mnt'}
                                                      </p>
                                                    </button>
                                                  </div>
                                                </div>

                                                {/* Persentase Kehadiran */}
                                                <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100 flex flex-col gap-2">
                                                  <div className="flex justify-between items-center text-[11px] sm:text-xs gap-2">
                                                    <span className="font-bold text-slate-600">Tingkat Kehadiran:</span>
                                                    <span className="font-black text-teal-700 text-right">
                                                      {effectiveDaysPassed > 0 ? Math.round((totalHadir / effectiveDaysPassed) * 100) : 0}% ({totalHadir}/{effectiveDaysPassed} hr)
                                                    </span>
                                                  </div>
                                                  <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                                                    <div
                                                      className="bg-teal-500 h-full rounded-full transition-all duration-500"
                                                      style={{ width: `${effectiveDaysPassed > 0 ? Math.min(100, Math.round((totalHadir / effectiveDaysPassed) * 100)) : 0}%` }}
                                                    ></div>
                                                  </div>
                                                </div>

                                                {/* Highlight Telat / Disiplin */}
                                                {lateDates.length > 0 ? (
                                                  <div className="bg-red-50/80 border border-red-200 rounded-2xl p-3.5">
                                                    <div className="flex items-center justify-between gap-2 mb-2">
                                                      <span className="text-[10.5px] sm:text-[11px] font-black text-red-700 uppercase tracking-wide flex items-center gap-1.5">
                                                        <i className="fa-solid fa-triangle-exclamation text-red-500"></i> {lateDates.length} Kali Terlambat
                                                      </span>
                                                      <button
                                                        type="button"
                                                        onClick={() => {
                                                          setDetailedSummaryFilter('telat');
                                                          setLateShiftFilter('all');
                                                        }}
                                                        className="text-[9.5px] font-black text-red-600 hover:underline uppercase cursor-pointer shrink-0"
                                                      >
                                                        Lihat Semua &rarr;
                                                      </button>
                                                    </div>
                                                    <div className="space-y-1.5">
                                                      {lateDates.slice(0, 2).map((late, lidx) => (
                                                        <div key={lidx} className="flex items-center justify-between gap-2 text-[10px] bg-white/85 px-2.5 py-1.5 rounded-lg border border-red-100">
                                                          <div className="flex items-center gap-1.5 min-w-0">
                                                            <span className={cn(
                                                              "px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase shrink-0",
                                                              late.shift === 'Pagi'
                                                                ? "bg-orange-100 text-orange-700"
                                                                : late.shift === 'Malam'
                                                                  ? "bg-purple-100 text-purple-700"
                                                                  : "bg-indigo-100 text-indigo-700"
                                                            )}>
                                                              {late.shift}
                                                            </span>
                                                            <span className="font-bold text-slate-700 truncate">{late.tanggal}</span>
                                                          </div>
                                                          <div className="flex flex-col items-end leading-tight shrink-0">
                                                            <span className="font-black text-red-600">{late.jamMasuk}</span>
                                                            <span className="text-[8px] font-bold text-red-500">{formatLateBadge(late.lateMins)}</span>
                                                          </div>
                                                        </div>
                                                      ))}
                                                      {lateDates.length > 2 && (
                                                        <p className="text-[9px] text-center text-red-500 font-bold pt-0.5">
                                                          +{lateDates.length - 2} catatan telat lainnya di tab Telat
                                                        </p>
                                                      )}
                                                    </div>
                                                  </div>
                                                ) : (
                                                  <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3.5 flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center text-sm shrink-0">
                                                      <i className="fa-solid fa-shield-halved"></i>
                                                    </div>
                                                    <div>
                                                      <p className="text-xs font-black text-emerald-800 uppercase tracking-wide">Sangat Disiplin</p>
                                                      <p className="text-[10px] text-emerald-600 font-medium">Tidak ada catatan terlambat di shift pagi, siang, maupun malam bulan ini.</p>
                                                    </div>
                                                  </div>
                                                )}
                                              </div>
                                            )}

                                            {detailedSummaryFilter === 'telat' && (
                                              <div className="space-y-2.5">
                                                <div className="flex items-center justify-between gap-2">
                                                  <h4 className="text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                                                    <i className="fa-solid fa-clock-rotate-left text-red-500"></i> Rincian Keterlambatan ({lateDates.length})
                                                  </h4>
                                                </div>

                                                {/* Ringkasan Akumulasi Total Menit & Jam Telat */}
                                                <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-2.5 sm:p-3 space-y-2">
                                                  <button
                                                    type="button"
                                                    onClick={() => setLateShiftFilter('all')}
                                                    className={cn(
                                                      "w-full rounded-xl p-2.5 border text-left flex items-center justify-between gap-2 transition-all cursor-pointer",
                                                      totalLateAllMins > 0
                                                        ? "bg-red-50/90 border-red-200 hover:bg-red-100/70"
                                                        : "bg-emerald-50/70 border-emerald-200/80"
                                                    )}
                                                  >
                                                    <div>
                                                      <p className={cn("text-[9px] font-black uppercase tracking-wider", totalLateAllMins > 0 ? "text-red-600" : "text-emerald-600")}>
                                                        Total Telat Keseluruhan
                                                      </p>
                                                      <p className={cn("text-sm sm:text-base font-black leading-tight mt-0.5", totalLateAllMins > 0 ? "text-red-700" : "text-emerald-700")}>
                                                        {formatLateDuration(totalLateAllMins)}
                                                      </p>
                                                    </div>
                                                    <div className="text-right shrink-0">
                                                      <span className={cn("inline-block text-[10px] font-black px-2 py-0.5 rounded-lg border", totalLateAllMins > 0 ? "bg-white text-red-600 border-red-200" : "bg-white text-emerald-600 border-emerald-200")}>
                                                        {totalLateAllMins} menit
                                                      </span>
                                                      <p className={cn("text-[9px] font-bold mt-0.5", totalLateAllMins > 0 ? "text-red-500" : "text-emerald-600")}>
                                                        {lateDates.length}x terlambat
                                                      </p>
                                                    </div>
                                                  </button>

                                                  <div className={cn("grid gap-1.5 text-center", (malam > 0 || lateMalamDates.length > 0) ? "grid-cols-3" : "grid-cols-2")}>
                                                    <button
                                                      type="button"
                                                      onClick={() => setLateShiftFilter('Pagi')}
                                                      className="bg-orange-50 hover:bg-orange-100 border border-orange-200/90 rounded-xl p-2 transition-all active:scale-95 cursor-pointer"
                                                    >
                                                      <p className="text-[8.5px] font-black text-orange-600 uppercase">Telat Pagi</p>
                                                      <p className="text-[11px] sm:text-xs font-black text-orange-800 mt-0.5 leading-tight">
                                                        {formatLateDuration(totalLatePagiMins)}
                                                      </p>
                                                      <p className="text-[8.5px] font-bold text-orange-700/80 mt-0.5">
                                                        {totalLatePagiMins} mnt • {latePagiDates.length}x
                                                      </p>
                                                    </button>
                                                    <button
                                                      type="button"
                                                      onClick={() => setLateShiftFilter('Siang')}
                                                      className="bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/90 rounded-xl p-2 transition-all active:scale-95 cursor-pointer"
                                                    >
                                                      <p className="text-[8.5px] font-black text-indigo-600 uppercase">Telat Siang</p>
                                                      <p className="text-[11px] sm:text-xs font-black text-indigo-800 mt-0.5 leading-tight">
                                                        {formatLateDuration(totalLateSiangMins)}
                                                      </p>
                                                      <p className="text-[8.5px] font-bold text-indigo-700/80 mt-0.5">
                                                        {totalLateSiangMins} mnt • {lateSiangDates.length}x
                                                      </p>
                                                    </button>
                                                    {(malam > 0 || lateMalamDates.length > 0) && (
                                                      <button
                                                        type="button"
                                                        onClick={() => setLateShiftFilter('Malam')}
                                                        className="bg-purple-50 hover:bg-purple-100 border border-purple-200/90 rounded-xl p-2 transition-all active:scale-95 cursor-pointer"
                                                      >
                                                        <p className="text-[8.5px] font-black text-purple-600 uppercase">Telat Malam</p>
                                                        <p className="text-[11px] sm:text-xs font-black text-purple-800 mt-0.5 leading-tight">
                                                          {formatLateDuration(totalLateMalamMins)}
                                                        </p>
                                                        <p className="text-[8.5px] font-bold text-purple-700/80 mt-0.5">
                                                          {totalLateMalamMins} mnt • {lateMalamDates.length}x
                                                        </p>
                                                      </button>
                                                    )}
                                                  </div>
                                                </div>

                                                {/* Filter Shift Pills (Pagi / Siang / Malam) */}
                                                <div className="grid grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200/70">
                                                  {[
                                                    { id: 'all', label: `Semua (${lateDates.length})`, activeCls: 'bg-slate-800 text-white shadow-xs' },
                                                    { id: 'Pagi', label: `Pagi (${latePagiDates.length})`, activeCls: 'bg-orange-500 text-white shadow-xs' },
                                                    { id: 'Siang', label: `Siang (${lateSiangDates.length})`, activeCls: 'bg-indigo-600 text-white shadow-xs' },
                                                    { id: 'Malam', label: `Mlm (${lateMalamDates.length})`, activeCls: 'bg-purple-600 text-white shadow-xs' },
                                                  ].map(pill => (
                                                    <button
                                                      key={pill.id}
                                                      type="button"
                                                      onClick={() => setLateShiftFilter(pill.id as any)}
                                                      className={cn(
                                                        "py-1.5 px-1 rounded-xl text-[9.5px] font-black uppercase tracking-tight transition-all cursor-pointer truncate",
                                                        lateShiftFilter === pill.id
                                                          ? pill.activeCls
                                                          : "text-slate-600 hover:bg-white/70"
                                                      )}
                                                    >
                                                      {pill.label}
                                                    </button>
                                                  ))}
                                                </div>

                                                {(() => {
                                                  const filteredLateDates = lateShiftFilter === 'all'
                                                    ? lateDates
                                                    : lateDates.filter(l => l.shift === lateShiftFilter);

                                                  if (filteredLateDates.length === 0) {
                                                    return (
                                                      <div className="text-center py-8 bg-slate-50 rounded-2xl border border-slate-100 px-4">
                                                        <i className="fa-solid fa-circle-check text-emerald-500 text-3xl mb-2"></i>
                                                        <p className="text-xs font-black text-slate-700">
                                                          {lateShiftFilter === 'all'
                                                            ? 'Tidak Ada Keterlambatan'
                                                            : `Tidak Ada Telat Shift ${lateShiftFilter}`}
                                                        </p>
                                                        <p className="text-[10px] text-slate-400 mt-0.5">
                                                          {lateShiftFilter === 'all'
                                                            ? 'Kasir selalu tepat waktu di shift pagi, siang, dan malam.'
                                                            : `Kasir tepat waktu pada seluruh jadwal shift ${lateShiftFilter.toLowerCase()}.`}
                                                        </p>
                                                      </div>
                                                    );
                                                  }

                                                  return filteredLateDates.map((late, lidx) => {
                                                    const [y, m, d] = late.tanggal.split('-');
                                                    const dObj = new Date(Number(y), Number(m)-1, Number(d));
                                                    const dStr = dObj.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
                                                    return (
                                                      <div key={lidx} className="bg-red-50/50 rounded-2xl p-3 border border-red-100 flex flex-col gap-1.5 shadow-2xs">
                                                        <div className="flex justify-between items-start gap-2">
                                                          <div className="min-w-0 flex flex-col gap-1">
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                              <span className={cn(
                                                                "px-2 py-0.5 rounded-md text-[8.5px] font-black uppercase tracking-wider border",
                                                                late.shift === 'Pagi'
                                                                  ? "bg-orange-100 text-orange-700 border-orange-200"
                                                                  : late.shift === 'Malam'
                                                                    ? "bg-purple-100 text-purple-700 border-purple-200"
                                                                    : "bg-indigo-100 text-indigo-700 border-indigo-200"
                                                              )}>
                                                                Shift {late.shift}
                                                              </span>
                                                              <span className="text-[11px] sm:text-xs font-bold text-slate-800">{dStr}</span>
                                                            </div>
                                                          </div>
                                                          <div className="flex items-center gap-1.5 shrink-0">
                                                            <div className="bg-white px-2 py-1 rounded-lg border border-red-200 shadow-2xs flex flex-col items-end leading-tight">
                                                              <span className="text-[10.5px] font-black text-red-600">{late.jamMasuk}</span>
                                                              <span className="text-[8.5px] font-bold text-red-500 mt-0.5">{formatLateBadge(late.lateMins)}</span>
                                                            </div>
                                                            {props.kasirRole === 'owner' && (
                                                              <button
                                                                type="button"
                                                                disabled={forgivingAbsenId === late.entryId}
                                                                onClick={() => handleForgiveLate(late.entryId, late.entry)}
                                                                className="px-2.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[9.5px] font-black uppercase tracking-wider shadow-xs active:scale-95 transition-all cursor-pointer flex items-center gap-1 disabled:opacity-50"
                                                                title="Maafkan keterlambatan (jadikan tepat waktu & hapus alasan telat)"
                                                              >
                                                                {forgivingAbsenId === late.entryId ? (
                                                                  <i className="fa-solid fa-circle-notch fa-spin text-[9px]"></i>
                                                                ) : (
                                                                  <i className="fa-solid fa-check text-[9px]"></i>
                                                                )}
                                                                <span>Maafkan</span>
                                                              </button>
                                                            )}
                                                          </div>
                                                        </div>
                                                        {late.alasan_telat ? (
                                                          <p className="text-[10px] text-slate-600 bg-white/80 px-2.5 py-1.5 rounded-xl border border-red-100/70">
                                                            <span className="font-bold text-slate-800">Alasan:</span> "{late.alasan_telat}"
                                                          </p>
                                                        ) : (
                                                          <p className="text-[9.5px] text-slate-400 italic">Tidak ada alasan telat tercatat</p>
                                                        )}
                                                      </div>
                                                    );
                                                  });
                                                })()}
                                              </div>
                                            )}

                                            {detailedSummaryFilter === 'lembur' && (
                                              <div className="space-y-2">
                                                <h4 className="text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-2 mb-2">
                                                  <i className="fa-solid fa-bolt text-emerald-500"></i> Daftar Hari Lembur Sah ({totalLembur})
                                                </h4>
                                                {(() => {
                                                  const lemburs = monthData.filter(e => e.status === 'Lembur').sort((a,b) => b.tanggal.localeCompare(a.tanggal));
                                                  if (lemburs.length === 0) {
                                                    return (
                                                      <div className="text-center py-8 bg-slate-50 rounded-2xl border border-slate-100">
                                                        <i className="fa-solid fa-mug-saucer text-slate-300 text-3xl mb-2"></i>
                                                        <p className="text-xs font-black text-slate-700">Belum Ada Lembur</p>
                                                        <p className="text-[10px] text-slate-400 mt-0.5">Tidak ada status lembur tercatat bulan ini.</p>
                                                      </div>
                                                    );
                                                  }
                                                  return lemburs.map((lemb, lidx) => {
                                                    const [y, m, d] = lemb.tanggal.split('-');
                                                    const dObj = new Date(Number(y), Number(m)-1, Number(d));
                                                    const dStr = dObj.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
                                                    return (
                                                      <div key={lidx} className="bg-emerald-50/50 rounded-xl p-3 border border-emerald-100 flex items-center justify-between shadow-2xs">
                                                        <div>
                                                          <p className="text-xs font-bold text-slate-800">{dStr}</p>
                                                          <p className="text-[10px] text-slate-500 font-medium">Jam Masuk: <span className="font-bold text-slate-700">{lemb.jam_masuk || '-'}</span></p>
                                                        </div>
                                                        <span className="text-[9px] font-black text-white bg-emerald-500 px-2.5 py-1 rounded-md shadow-xs uppercase tracking-wide flex items-center gap-1">
                                                          <i className="fa-solid fa-bolt text-yellow-300 text-[8px]"></i> Lembur Sah
                                                        </span>
                                                      </div>
                                                    );
                                                  });
                                                })()}
                                              </div>
                                            )}

                                            {detailedSummaryFilter === 'libur' && (
                                              <div className="space-y-2">
                                                <h4 className="text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-2 mb-2">
                                                  <i className="fa-solid fa-mug-hot text-amber-500"></i> Daftar Tanggal Libur ({totalLibur})
                                                </h4>
                                                {liburDates.length === 0 ? (
                                                  <div className="text-center py-8 bg-slate-50 rounded-2xl border border-slate-100">
                                                    <i className="fa-solid fa-calendar-check text-teal-500 text-3xl mb-2"></i>
                                                    <p className="text-xs font-black text-slate-700">Masuk Setiap Hari</p>
                                                    <p className="text-[10px] text-slate-400 mt-0.5">Kasir hadir di setiap hari yang telah berjalan.</p>
                                                  </div>
                                                ) : (
                                                  liburDates.map((ldate, lidx) => {
                                                    const [y, m, d] = ldate.split('-');
                                                    const dObj = new Date(Number(y), Number(m)-1, Number(d));
                                                    const dStr = dObj.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
                                                    return (
                                                      <div key={lidx} className="bg-rose-50/50 rounded-xl p-3 border border-rose-100 flex items-center justify-between shadow-2xs">
                                                        <span className="text-xs font-bold text-slate-800">{dStr}</span>
                                                        <span className="text-[9px] font-black text-white bg-amber-500 px-2.5 py-1 rounded-md shadow-xs uppercase tracking-wide flex items-center gap-1">
                                                          <i className="fa-solid fa-mug-hot text-white text-[8px]"></i> Libur / Off
                                                        </span>
                                                      </div>
                                                    );
                                                  })
                                                )}
                                              </div>
                                            )}

                                            {detailedSummaryFilter === 'log' && (
                                              <div className="space-y-2">
                                                <h4 className="text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-2 mb-2">
                                                  <i className="fa-solid fa-calendar-days text-teal-600"></i> Semua Catatan Log Absensi ({monthData.length})
                                                </h4>
                                                {monthData.length === 0 ? (
                                                  <div className="text-center py-8 bg-slate-50 rounded-2xl border border-slate-100">
                                                    <p className="text-xs font-black text-slate-500">Belum ada riwayat absensi bulan ini</p>
                                                  </div>
                                                ) : (
                                                  [...monthData]
                                                    .sort((a,b) => (b.tanggal + (b.jam_masuk || '')).localeCompare(a.tanggal + (a.jam_masuk || '')))
                                                    .map((entry, eidx) => {
                                                      const [y, m, d] = (entry.tanggal || '').split('-');
                                                      const dObj = y && m && d ? new Date(Number(y), Number(m)-1, Number(d)) : null;
                                                      const dStr = dObj ? dObj.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }) : entry.tanggal;
                                                      const shiftInf = getShiftInfo(entry.jam_masuk, financialSettings, entry.shift, entry);
                                                      const cleanAlasanLog = getCleanAlasanTelat(entry.alasan_telat);
                                                      return (
                                                        <div key={eidx} className="bg-white rounded-xl p-3 border border-slate-100 flex items-center justify-between shadow-2xs hover:bg-slate-50/80 transition-colors">
                                                          <div className="flex flex-col">
                                                            <span className="text-xs font-black text-slate-800">{dStr}</span>
                                                            <div className="flex items-center gap-2 mt-0.5">
                                                              <span className="text-[10px] text-slate-500 font-bold">Masuk: {entry.jam_masuk || '-'}</span>
                                                              {cleanAlasanLog && (
                                                                <span className="text-[9px] text-red-500 font-bold truncate max-w-[150px]">("{cleanAlasanLog}")</span>
                                                              )}
                                                            </div>
                                                          </div>
                                                          <div className="flex items-center gap-1.5">
                                                            {entry.status !== 'Libur' && entry.status !== 'Izin' && (
                                                              <span className={cn(
                                                                "text-[8.5px] font-black uppercase px-2 py-0.5 rounded shadow-2xs",
                                                                shiftInf.isPagi ? "bg-orange-100 text-orange-700" : "bg-indigo-100 text-indigo-700"
                                                              )}>
                                                                {shiftInf.isPagi ? 'Pagi' : 'Siang'}
                                                              </span>
                                                            )}
                                                            {entry.status === 'Lembur' && (
                                                              <span className="text-[8.5px] font-black text-white bg-emerald-500 px-2 py-0.5 rounded shadow-2xs uppercase">
                                                                Lembur
                                                              </span>
                                                            )}
                                                            {entry.status === 'Libur' && (
                                                              <span className="text-[8.5px] font-black text-white bg-amber-500 px-2 py-0.5 rounded shadow-2xs uppercase">
                                                                Libur
                                                              </span>
                                                            )}
                                                            {entry.status === 'Izin' && (
                                                              <span className="text-[8.5px] font-black text-white bg-blue-500 px-2 py-0.5 rounded shadow-2xs uppercase">
                                                                Izin
                                                              </span>
                                                            )}
                                                          </div>
                                                        </div>
                                                      );
                                                    })
                                                )}
                                              </div>
                                            )}
                                          </div>

                                          {/* Footer Modal */}
                                          <div className="bg-slate-50 px-4 sm:px-5 py-3 border-t border-slate-100 flex items-center justify-between shrink-0 shadow-[0_-4px_12px_rgba(0,0,0,0.03)]">
                                            <span className="text-[10px] text-slate-500 font-bold truncate mr-2">
                                              {acc.name} • {selectedMonthDate.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() => setDetailedSummaryKasirId(null)}
                                              className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black uppercase tracking-wider transition-all shadow-sm active:scale-95 cursor-pointer shrink-0"
                                            >
                                              Tutup
                                            </button>
                                          </div>
                                        </div>
                                      </div>,
                                      document.body
                                    )}
                                </div>
                              )
                            })}
                          </div>
                        </div>

                        {/* KEHADIRAN HARI INI */}
                        {isCurrentMonth && (
                        <div className="space-y-2.5">
                          <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-0.5">
                            Kehadiran Hari Ini ({today.toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })})
                          </p>
                          
                          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                            {/* Header Summary */}
                            <div className="bg-teal-50/70 px-3 py-2 border-b border-slate-200 flex justify-between items-center">
                              <h4 className="text-[11px] font-black text-teal-900 uppercase tracking-widest">
                                Status Shift
                              </h4>
                              <span className="flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse"></span>
                                <span className="text-[8px] font-black text-teal-600 uppercase tracking-tighter">Live Monitor</span>
                              </span>
                            </div>
                            
                            {/* Sub-Header Kolom Buku Tulis (Garis Horizontal Bersih) */}
                            <div className="flex items-center justify-between bg-slate-50 border-b border-slate-200/80 text-[8px] font-black text-slate-400 uppercase tracking-wider select-none px-2.5 py-1.5">
                              <div className="flex-1 pr-2 flex items-center">
                                <span className="w-[46%] sm:w-[48%] text-left">Kasir</span>
                                <span className="flex-1 text-center">Shift & Status</span>
                              </div>
                              <div className="shrink-0 text-right min-w-[60px] sm:min-w-[68px]">Jam Masuk</div>
                            </div>

                            <div>
                              {cashiers.map(([id, acc]) => {
                                const todayStr = today.toLocaleDateString('en-CA')
                                const entry = effectiveAbsensiList.find(a => a.username === id && a.tanggal === todayStr)
                                
                                let shiftLabel = 'BELUM ABSEN'
                                let shiftColor = 'text-slate-400 bg-slate-50 border border-slate-200'
                                
                                if (entry) {
                                  const info = getShiftInfo(entry.jam_masuk, financialSettings, entry.shift, entry);
                                  shiftLabel = info.shiftName;
                                  if (info.shiftName === 'PAGI') shiftColor = 'text-amber-700 bg-amber-50 border border-amber-200';
                                  else if (info.shiftName === 'MALAM') shiftColor = 'text-indigo-700 bg-indigo-50 border border-indigo-200';
                                  else shiftColor = 'text-purple-700 bg-purple-50 border border-purple-200';
                                  
                                  if (info.isLate) {
                                     shiftLabel += ` (TELAT ${info.lateMins}M)`;
                                     shiftColor = 'text-rose-700 bg-rose-50 border border-rose-200';
                                  }
                                }

                                return (
                                  <div 
                                    key={`today-${id}`} 
                                    className="flex items-center justify-between py-2.5 px-2.5 border-b border-slate-100 last:border-b-0 bg-white hover:bg-slate-50/70 transition-colors"
                                  >
                                    {/* Area Kiri & Tengah: Kasir, Shift, dan Keterangan Telat (Lebar Penuh Tanpa Garis Berdiri) */}
                                    <div className="flex-1 min-w-0 pr-2 flex flex-col justify-center">
                                      {/* Baris 1: Nama Kasir (Kiri) & Shift / Status (Tengah) */}
                                      <div className="flex items-center">
                                        <div className="w-[46%] sm:w-[48%] min-w-0 pr-1.5 flex items-center gap-1.5 flex-wrap">
                                          <p className="text-[10px] sm:text-[11px] font-black text-slate-900 uppercase tracking-tight truncate leading-tight" title={acc.name}>
                                            {acc.name}
                                          </p>
                                          {entry?.status === 'Lembur' && (
                                            <span className="inline-flex items-center gap-1 text-[7.5px] font-black text-white bg-emerald-500 px-1.5 py-0.2 rounded shadow-xs uppercase tracking-wide shrink-0">
                                              <i className="fa-solid fa-bolt text-[7px] text-yellow-300"></i> Lembur
                                            </span>
                                          )}
                                          {entry?.status === 'Libur' && (
                                            <span className="inline-flex items-center gap-1 text-[7.5px] font-black text-white bg-amber-500 px-1.5 py-0.2 rounded shadow-xs uppercase tracking-wide shrink-0">
                                              <i className="fa-solid fa-mug-hot text-[7px] text-white"></i> Libur
                                            </span>
                                          )}
                                          {entry?.status === 'Izin' && (
                                            <span className="inline-flex items-center gap-1 text-[7.5px] font-black text-white bg-blue-500 px-1.5 py-0.2 rounded shadow-xs uppercase tracking-wide shrink-0">
                                              <i className="fa-solid fa-envelope-open-text text-[7px] text-white"></i> Izin
                                            </span>
                                          )}
                                        </div>

                                        <div className="flex-1 text-center shrink-0">
                                          {entry?.status === 'Libur' ? (
                                            <span className="inline-block px-2 py-0.5 rounded text-[8px] sm:text-[8.5px] font-black uppercase tracking-wider bg-amber-500 text-white shadow-xs">
                                              LIBUR / OFF
                                            </span>
                                          ) : entry?.status === 'Izin' ? (
                                            <span className="inline-block px-2 py-0.5 rounded text-[8px] sm:text-[8.5px] font-black uppercase tracking-wider bg-blue-600 text-white shadow-xs">
                                              IZIN / SAKIT
                                            </span>
                                          ) : (
                                            <span className={cn("px-2 py-0.5 rounded text-[8.5px] sm:text-[9px] font-black uppercase tracking-wider inline-block", shiftColor)}>
                                              {shiftLabel}
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      {/* Baris 2: Keterangan Telat (1 Baris Saja, Melebar dari Bawah Kasir sampai Bawah Shift) */}
                                      {getCleanAlasanTelat(entry?.alasan_telat) && (
                                        <div className="mt-1 flex items-center gap-1.5 min-w-0">
                                          <i className="fa-regular fa-comment-dots text-[8px] text-red-500 shrink-0"></i>
                                          <p 
                                            className="text-[8px] sm:text-[8.5px] text-red-600 font-bold truncate whitespace-nowrap leading-tight bg-red-50/90 px-2 py-0.5 rounded border border-red-200/70 flex-1 min-w-0" 
                                            title={getCleanAlasanTelat(entry?.alasan_telat)}
                                          >
                                            "{getCleanAlasanTelat(entry?.alasan_telat)}"
                                          </p>
                                        </div>
                                      )}
                                    </div>

                                    {/* Area Kanan: Jam Masuk & Tombol Edit */}
                                    <div className="shrink-0 text-right pl-1.5 flex flex-col items-end justify-center relative min-w-[60px] sm:min-w-[68px]">
                                      {props.kasirRole === 'owner' && (
                                        <button 
                                          type="button"
                                          onClick={(e) => { 
                                            e.stopPropagation(); 
                                            handleOpenEditAbsen(id, acc, todayStr, entry);
                                          }}
                                          className="w-6 h-6 -mr-1 -mt-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 flex items-center justify-center transition-all cursor-pointer"
                                          title="Edit Absensi Kasir"
                                        >
                                          <i className="fa-solid fa-pen-to-square text-[10px]"></i>
                                        </button>
                                      )}
                                      <p className="text-[7px] font-black text-slate-400 uppercase leading-none mb-0.5">MASUK</p>
                                      <p className={cn(
                                        "text-[10px] sm:text-[11px] font-black tabular-nums leading-none tracking-tight",
                                        entry && entry.jam_masuk && entry.jam_masuk !== '-' ? "text-teal-600" : "text-slate-300"
                                      )}>
                                        {entry && entry.jam_masuk ? entry.jam_masuk : '--:--'}
                                      </p>
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        </div>
                        )}
                      </div>
                    )
                  })() : (() => {
                    const cashiers = Object.entries(props.kasirList).filter(([id]) => id !== 'owner')
                    
                    const [yyyy, mm] = absenFilterMonth.split('-').map(Number);
                    const totalDaysInMonth = new Date(yyyy, mm, 0).getDate();
                    const now = new Date();
                    const isCurrentMonth = now.getFullYear() === yyyy && (now.getMonth() + 1) === mm;
                    const isFutureMonth = (yyyy > now.getFullYear()) || (yyyy === now.getFullYear() && mm > (now.getMonth() + 1));
                    
                    // Sembunyikan tanggal yang belum sampai harinya.
                    // - Jika bulan sekarang: batas maksimal hari adalah hari ini (now.getDate()).
                    // - Jika bulan masa lalu: batas maksimal adalah seluruh hari dalam bulan tersebut.
                    // - Jika bulan masa depan: 0 hari (kosongkan/sembunyikan).
                    let maxDay = totalDaysInMonth;
                    if (isCurrentMonth) {
                      maxDay = now.getDate();
                    } else if (isFutureMonth) {
                      maxDay = 0;
                    }

                    // Hanya munculkan tanggal kolom hari ini dan hari-hari sebelumnya dari tanggal 1
                    const daysInSelectedMonth = maxDay > 0
                      ? Array.from({ length: maxDay }, (_, i) => new Date(yyyy, mm - 1, maxDay - i)) // descending order: dari hari ini mundur ke tgl 1
                      : [];

                    return (
                      <div className="space-y-3">
                        <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-0.5">
                          Riwayat Bulan {new Date(yyyy, mm - 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
                        </p>
                        
                        {daysInSelectedMonth.length === 0 ? (
                          <div className="bg-white rounded-2xl p-8 text-center border border-gray-100 shadow-sm">
                            <div className="w-12 h-12 rounded-full bg-gray-50 flex items-center justify-center mx-auto mb-3 text-gray-300">
                              <i className="fa-regular fa-calendar-xmark text-xl"></i>
                            </div>
                            <p className="text-[11px] font-black text-gray-600">Belum Ada Riwayat</p>
                            <p className="text-[9px] font-bold text-gray-400 mt-0.5">Periode bulan yang dipilih belum berjalan.</p>
                          </div>
                        ) : (
                          daysInSelectedMonth.map(date => {
                            const dateStr = date.toLocaleDateString('en-CA')
                            const dayAttendance = effectiveAbsensiList.filter(a => a.tanggal === dateStr)

                            return (
                              <div key={dateStr} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                                {/* Date Header */}
                                <div className="bg-blue-50/70 px-3 py-2 border-b border-slate-200 flex items-center justify-between">
                                  <h4 className="text-[11px] font-black text-blue-900">
                                    {date.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}
                                  </h4>
                                  {dateStr === now.toLocaleDateString('en-CA') && (
                                    <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[8px] font-black uppercase tracking-wider">
                                      Hari Ini
                                    </span>
                                  )}
                                </div>
                                
                                {/* Sub-Header Kolom Buku Tulis (Garis Horizontal Bersih) */}
                                <div className="flex items-center justify-between bg-slate-50 border-b border-slate-200/80 text-[8px] font-black text-slate-400 uppercase tracking-wider select-none px-2.5 py-1.5">
                                  <div className="flex-1 pr-2 flex items-center">
                                    <span className="w-[46%] sm:w-[48%] text-left">Kasir</span>
                                    <span className="flex-1 text-center">Shift & Status</span>
                                  </div>
                                  <div className="shrink-0 text-right min-w-[60px] sm:min-w-[68px]">Jam Masuk</div>
                                </div>

                                <div>
                                  {cashiers.map(([id, acc]) => {
                                    const entry = dayAttendance.find(a => a.username === id)
                                    
                                    let shiftLabel = 'BELUM ABSEN'
                                    let shiftColor = 'text-slate-400'
                                    
                                    if (entry) {
                                      const info = getShiftInfo(entry.jam_masuk, financialSettings, entry.shift, entry);
                                      shiftLabel = info.shiftName;
                                      if (info.isPagi) shiftColor = 'text-orange-600 font-black';
                                      else shiftColor = 'text-purple-600 font-black';
                                      
                                      if (info.isLate) {
                                         shiftLabel += ` (TELAT ${info.lateMins}M)`;
                                         shiftColor = 'text-red-600 font-black';
                                      }
                                    }

                                    return (
                                      <div 
                                        key={id} 
                                        className="flex items-center justify-between py-2.5 px-2.5 border-b border-slate-100 last:border-b-0 bg-white hover:bg-slate-50/70 transition-colors"
                                      >
                                        {/* Area Kiri & Tengah: Kasir, Shift, dan Keterangan Telat (Lebar Penuh Tanpa Garis Berdiri) */}
                                        <div className="flex-1 min-w-0 pr-2 flex flex-col justify-center">
                                          {/* Baris 1: Nama Kasir (Kiri) & Shift / Status (Tengah) */}
                                          <div className="flex items-center">
                                            <div className="w-[46%] sm:w-[48%] min-w-0 pr-1.5 flex items-center gap-1.5 flex-wrap">
                                              <p className="text-[10px] sm:text-[11px] font-black text-slate-900 uppercase tracking-tight truncate leading-tight" title={acc.name}>
                                                {acc.name}
                                              </p>
                                              {entry?.status === 'Lembur' && (
                                                <span className="inline-flex items-center gap-1 text-[7.5px] font-black text-white bg-emerald-500 px-1.5 py-0.2 rounded shadow-xs uppercase tracking-wide shrink-0">
                                                  <i className="fa-solid fa-bolt text-[7px] text-yellow-300"></i> Lembur
                                                </span>
                                              )}
                                              {entry?.status === 'Libur' && (
                                                <span className="inline-flex items-center gap-1 text-[7.5px] font-black text-white bg-amber-500 px-1.5 py-0.2 rounded shadow-xs uppercase tracking-wide shrink-0">
                                                  <i className="fa-solid fa-mug-hot text-[7px] text-white"></i> Libur
                                                </span>
                                              )}
                                              {entry?.status === 'Izin' && (
                                                <span className="inline-flex items-center gap-1 text-[7.5px] font-black text-white bg-blue-500 px-1.5 py-0.2 rounded shadow-xs uppercase tracking-wide shrink-0">
                                                  <i className="fa-solid fa-envelope-open-text text-[7px] text-white"></i> Izin
                                                </span>
                                              )}
                                            </div>

                                            <div className="flex-1 text-center shrink-0">
                                              {entry?.status === 'Libur' ? (
                                                <span className="inline-block px-2 py-0.5 rounded text-[8px] sm:text-[8.5px] font-black uppercase tracking-wider bg-amber-500 text-white shadow-xs">
                                                  LIBUR / OFF
                                                </span>
                                              ) : entry?.status === 'Izin' ? (
                                                <span className="inline-block px-2 py-0.5 rounded text-[8px] sm:text-[8.5px] font-black uppercase tracking-wider bg-blue-600 text-white shadow-xs">
                                                  IZIN / SAKIT
                                                </span>
                                              ) : (
                                                <p className={cn("text-[8.5px] sm:text-[9px] font-black uppercase tracking-wider", shiftColor)}>
                                                  {shiftLabel}
                                                </p>
                                              )}
                                            </div>
                                          </div>

                                          {/* Baris 2: Keterangan Telat (1 Baris Saja, Melebar dari Bawah Kasir sampai Bawah Shift) */}
                                          {getCleanAlasanTelat(entry?.alasan_telat) && (
                                            <div className="mt-1 flex items-center gap-1.5 min-w-0">
                                              <i className="fa-regular fa-comment-dots text-[8px] text-red-500 shrink-0"></i>
                                              <p 
                                                className="text-[8px] sm:text-[8.5px] text-red-600 font-bold truncate whitespace-nowrap leading-tight bg-red-50 px-1.5 py-0.5 rounded border border-red-200/70 flex-1 min-w-0" 
                                                title={getCleanAlasanTelat(entry?.alasan_telat)}
                                              >
                                                "{getCleanAlasanTelat(entry?.alasan_telat)}"
                                              </p>
                                            </div>
                                          )}
                                        </div>

                                        {/* Area Kanan: Jam Masuk & Tombol Edit */}
                                        <div className="shrink-0 text-right pl-1.5 flex flex-col items-end justify-center relative min-w-[60px] sm:min-w-[68px]">
                                          {props.kasirRole === 'owner' && (
                                            <button 
                                              type="button"
                                              onClick={(e) => { 
                                                e.stopPropagation(); 
                                                handleOpenEditAbsen(id, acc, dateStr, entry);
                                              }}
                                              className="w-6 h-6 -mr-1 -mt-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 flex items-center justify-center transition-all cursor-pointer"
                                              title="Edit Absensi Kasir"
                                            >
                                              <i className="fa-solid fa-pen-to-square text-[10px]"></i>
                                            </button>
                                          )}
                                          <p className="text-[7px] font-black text-slate-400 uppercase leading-none mb-0.5">MASUK</p>
                                          <p className={cn(
                                            "text-[10px] sm:text-[11px] font-black tabular-nums leading-none tracking-tight",
                                            entry && entry.jam_masuk && entry.jam_masuk !== '-' ? "text-blue-600" : "text-slate-300"
                                          )}>
                                            {entry && entry.jam_masuk ? entry.jam_masuk : '--:--'}
                                          </p>
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              </div>
                            )
                          })
                        )}
                      </div>
                    )
                  })()}
                  {/* MODAL POPUP EDIT ABSENSI KASIR (UNTUK OWNER) */}
                  {editingAbsen && (
                    <div 
                      className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-sm animate-in fade-in duration-200"
                      onClick={() => setEditingAbsen(null)}
                    >
                      <div 
                        className="bg-white rounded-3xl shadow-2xl w-full max-w-sm sm:max-w-md overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* Modal Header */}
                        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50/50 to-white shrink-0">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center text-sm shadow-xs">
                              <i className="fa-solid fa-pen-to-square"></i>
                            </div>
                            <div>
                              <h3 className="font-black text-slate-900 text-sm sm:text-base leading-tight">Edit Absensi Kasir</h3>
                              <p className="text-[11px] text-slate-500 font-bold mt-0.5">
                                {new Date(editingAbsen.dateStr + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditingAbsen(null)}
                            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <i className="fa-solid fa-xmark text-sm"></i>
                          </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-4 overflow-y-auto space-y-3.5 flex-1 custom-scrollbar text-left">
                          {/* 1. Koreksi Akun Kasir (Jika Salah Masuk Akun) */}
                          <div>
                            <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider block mb-1">
                              Akun Kasir <span className="text-slate-400 font-medium lowercase">(ganti jika kasir salah login)</span>
                            </label>
                            <select
                              value={editingAbsen.selectedCashierId}
                              onChange={(e) => setEditingAbsen(prev => prev ? { ...prev, selectedCashierId: e.target.value } : null)}
                              className="w-full text-xs font-black p-2.5 rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all cursor-pointer"
                            >
                              {Object.entries(props.kasirList).filter(([kId]) => kId !== 'owner').map(([kId, kAcc]) => (
                                <option key={kId} value={kId}>
                                  {kAcc.name} ({kId})
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* 2. Status Kehadiran (Hadir / Lembur / Libur / Izin) */}
                          <div>
                            <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider block mb-1">
                              Status Kehadiran
                            </label>
                            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                              {[
                                { id: 'Hadir', label: 'Hadir', icon: 'fa-user-check' },
                                { id: 'Lembur', label: 'Lembur', icon: 'fa-bolt' },
                                { id: 'Libur', label: 'Libur/Off', icon: 'fa-mug-hot' },
                                { id: 'Izin', label: 'Izin/Sakit', icon: 'fa-envelope-open-text' },
                              ].map((st) => {
                                const isSelected = editingAbsen.status === st.id;
                                return (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => setEditingAbsen(prev => prev ? { ...prev, status: st.id as any } : null)}
                                    className={cn(
                                      "py-2 px-1.5 rounded-xl text-center border font-black text-[10px] flex flex-col items-center justify-center gap-1 transition-all cursor-pointer",
                                      isSelected
                                        ? st.id === 'Lembur'
                                          ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                                          : st.id === 'Libur'
                                          ? "bg-amber-600 text-white border-amber-600 shadow-sm"
                                          : st.id === 'Izin'
                                          ? "bg-purple-600 text-white border-purple-600 shadow-sm"
                                          : "bg-blue-600 text-white border-blue-600 shadow-sm"
                                        : "bg-slate-50/80 hover:bg-slate-100 text-slate-600 border-slate-200"
                                    )}
                                  >
                                    <i className={`fa-solid ${st.icon} text-xs`}></i>
                                    <span>{st.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* 3. Shift & Jam Masuk (Hanya relevan jika status bukan Libur) */}
                          {editingAbsen.status !== 'Libur' && (
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider block mb-1">
                                  Shift
                                </label>
                                <select
                                  value={editingAbsen.shift}
                                  onChange={(e) => {
                                    const s = e.target.value as 'PAGI' | 'SIANG' | 'MALAM';
                                    let jam = editingAbsen.jamMasuk;
                                    if (s === 'PAGI' && (!jam || jam >= '13:00')) jam = '07:30:00';
                                    if (s === 'SIANG' && (!jam || jam < '13:00' || jam >= '18:00')) jam = '14:00:00';
                                    if (s === 'MALAM' && (!jam || jam < '18:00')) jam = '19:00:00';
                                    setEditingAbsen(prev => prev ? { ...prev, shift: s, jamMasuk: jam } : null);
                                  }}
                                  className="w-full text-xs font-black p-2 rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500 cursor-pointer"
                                >
                                  <option value="PAGI">Shift Pagi</option>
                                  <option value="SIANG">Shift Siang</option>
                                  <option value="MALAM">Shift Malam</option>
                                </select>
                              </div>
                              <div>
                                <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider block mb-1">
                                  Jam Masuk
                                </label>
                                <input
                                  type="text"
                                  value={editingAbsen.jamMasuk}
                                  onChange={(e) => setEditingAbsen(prev => prev ? { ...prev, jamMasuk: e.target.value } : null)}
                                  placeholder="07:00:00"
                                  className="w-full text-xs font-black p-2 rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500 font-mono"
                                />
                              </div>
                            </div>
                          )}

                          {/* 4. Maafkan Keterlambatan & Edit Keterangan Terlambat */}
                          {editingAbsen.status !== 'Libur' && editingAbsen.status !== 'Izin' && (
                            <div className={cn(
                              "p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all",
                              editingAbsen.forgiveLate
                                ? "bg-emerald-50 border-emerald-300"
                                : "bg-slate-50 border-slate-200"
                            )}>
                              <div className="min-w-0">
                                <p className="text-[10px] font-black text-slate-800 uppercase tracking-wide">
                                  Maafkan Keterlambatan
                                </p>
                                <p className="text-[8.5px] font-bold text-slate-500 leading-snug mt-0.5">
                                  {editingAbsen.forgiveLate
                                    ? 'Aktif: Dianggap tepat waktu & alasan telat dihapus bersih.'
                                    : 'Aktifkan bila ada alasan kuat agar tidak diberi keterangan telat.'}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setEditingAbsen(prev => prev ? {
                                  ...prev,
                                  forgiveLate: !prev.forgiveLate,
                                  alasanTelat: !prev.forgiveLate ? '' : prev.alasanTelat
                                } : null)}
                                className={cn(
                                  "px-3 py-1.5 rounded-lg text-[9.5px] font-black uppercase tracking-wider shrink-0 transition-all cursor-pointer",
                                  editingAbsen.forgiveLate
                                    ? "bg-emerald-600 text-white shadow-xs"
                                    : "bg-white text-slate-700 border border-slate-300 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300"
                                )}
                              >
                                {editingAbsen.forgiveLate ? '✓ Dimaafkan' : 'Maafkan'}
                              </button>
                            </div>
                          )}

                          <div>
                            <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider block mb-1">
                              Keterangan Terlambat Absen <span className="text-slate-400 font-medium lowercase">(opsional)</span>
                            </label>
                            <textarea
                              value={editingAbsen.alasanTelat}
                              disabled={editingAbsen.forgiveLate}
                              onChange={(e) => setEditingAbsen(prev => prev ? { ...prev, alasanTelat: e.target.value } : null)}
                              placeholder={editingAbsen.forgiveLate ? "Dimaafkan — alasan telat dikosongkan." : "Tulis atau edit keterangan keterlambatan..."}
                              rows={2}
                              className="w-full text-xs p-2 rounded-xl border border-slate-200 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 bg-white disabled:bg-slate-100 disabled:text-slate-400 resize-none font-medium text-slate-800"
                            />
                          </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between shrink-0">
                          <div>
                            {editingAbsen.entry?.id && (
                              <button
                                type="button"
                                disabled={isSavingAbsen}
                                onClick={handleDeleteAbsen}
                                className="text-[11px] font-black text-rose-600 hover:text-rose-700 hover:underline p-1 cursor-pointer flex items-center gap-1"
                              >
                                <i className="fa-solid fa-trash-can text-[10px]"></i> Hapus Absen
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isSavingAbsen}
                              onClick={() => setEditingAbsen(null)}
                              className="px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={isSavingAbsen}
                              onClick={handleSaveEditAbsen}
                              className="px-4 py-1.5 text-xs font-black text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-sm active:scale-95 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              {isSavingAbsen ? (
                                <i className="fa-solid fa-circle-notch fa-spin text-xs"></i>
                              ) : (
                                <i className="fa-solid fa-check text-xs"></i>
                              )}
                              <span>Simpan</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* MODAL POPUP ALBUM SELFIE ABSENSI (GALLERY FOLDER PER-KASIR) */}
                  <AbsenSelfieGalleryModal
                    isOpen={isSelfieGalleryOpen}
                    onClose={() => setIsSelfieGalleryOpen(false)}
                    storeId={props.activeStoreId && props.activeStoreId !== 'all' ? props.activeStoreId : 'default'}
                    storeName={props.storeName || 'ALFAZA CELL'}
                    kasirList={props.kasirList || {}}
                    showToast={props.showToast}
                  />
                </div>
              )}

              {activeOwnerSubView === 'gaji' && (
                <GajiPanel 
                  kasirList={props.kasirList} 
                  absensiList={effectiveAbsensiList || props.absensiList} 
                  storeName={props.storeName} 
                  showToast={props.showToast}
                  activeStoreId={props.activeStoreId === 'all' ? (props.pantauStoreId || 'all') : (props.activeStoreId || 'all')}
                  transactions={props.transactions}
                  gajiBonusList={props.gajiBonusList}
                  fetchGajiBonus={props.fetchGajiBonus}
                  onConfirm={props.onConfirm}
                  onOpenSettingGajiKasir={(kasirId) => {
                    if (kasirId) {
                      localStorage.setItem('open_akun_karyawan_id', kasirId);
                      localStorage.setItem('scroll_to_gaji_setting', '1');
                    }
                    localStorage.setItem('open_akun_category', 'karyawan');
                    localStorage.setItem('open_akun_tab', 'karyawan');
                    props.setActiveView('view-akun-karyawan');
                  }}
                />
              )}

              {activeOwnerSubView === 'backup' && (
                <div className="animate-in fade-in zoom-in-95 duration-300">
                  <PengaturanPanel 
                    transactions={props.transactions} 
                    absensiList={props.absensiList} 
                    storeName={props.storeName} 
                    showToast={props.showToast}
                    onConfirm={props.onConfirm}
                    activeStoreId={props.activeStoreId === 'all' ? (props.pantauStoreId || 'all') : (props.activeStoreId || 'all')}
                    onSaveCashierSelf={props.onSaveCashierSelf}
                    kasirList={props.kasirList}
                    userId={props.userId}
                    googleEmail={props.googleEmail}
                    stores={props.stores}
                    onUploadToCloud={props.onUploadToCloud}
                    onDownloadFromCloud={props.onDownloadFromCloud}
                    onOpenCustomAplikasi={() => {
                      sessionStorage.setItem('alphaPro_otomatis_tab', 'tombol')
                      props.setActiveView('view-otomatis')
                    }}
                  />
                </div>
              )}

              {activeOwnerSubView === 'izin' && (
                <div className="space-y-3">
                  {/* Form Input Izin */}
                  <div className="p-0">
                    <h4 className="text-[10px] font-black text-orange-800 uppercase tracking-widest mb-3 flex items-center gap-2">
                      <i className="fa-solid fa-pen-to-square"></i> Catat Izin Baru
                    </h4>
                    <div className="space-y-2.5">
                      <div>
                        <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1">NAMA KASIR</label>
                        <div className="relative">
                          <input 
                            list="kasir-list-izin"
                            value={izinNamaKasir} 
                            onChange={e => setIzinNamaKasir(e.target.value)}
                            placeholder="Pilih atau ketik nama kasir"
                            className="w-full text-xs p-2.5 pr-8 rounded-lg border border-gray-200 outline-none font-bold bg-white focus:border-orange-400"
                          />
                          <datalist id="kasir-list-izin">
                            {Object.entries(props.kasirList).filter(([id]) => id !== 'owner').map(([id, acc]) => (
                              <option key={id} value={acc.name} />
                            ))}
                          </datalist>
                          <i className="fa-solid fa-chevron-down absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-orange-400 pointer-events-none"></i>
                        </div>
                      </div>
                      <div>
                        <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1">TANGGAL IZIN</label>
                        <input 
                          type="date" 
                          value={izinTanggal} 
                          onChange={e => setIzinTanggal(e.target.value)}
                          className="w-full text-xs p-2.5 rounded-lg border border-gray-200 outline-none font-bold bg-white focus:border-orange-400" 
                        />
                      </div>
                      <div>
                        <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest block mb-1">ALASAN</label>
                        <textarea 
                          value={izinAlasan} 
                          onChange={e => setIzinAlasan(e.target.value)}
                          placeholder="Tulis alasan izin..." 
                          rows={2}
                          className="w-full text-xs p-2.5 rounded-lg border border-gray-200 outline-none font-bold bg-white resize-none focus:border-orange-400"
                        ></textarea>
                      </div>
                      <button 
                        onClick={simpanIzin}
                        className="w-full bg-orange-600 text-white text-[10px] font-black py-2.5 rounded-lg uppercase tracking-widest active:scale-95 transition-all flex items-center justify-center gap-2"
                      >
                        <i className="fa-solid fa-save"></i> Simpan Catatan
                      </button>
                    </div>
                  </div>

                  {/* Daftar Catatan Izin */}
                  {catatanIzin.length === 0 ? (
                    <div className="text-center py-8 space-y-2">
                      <i className="fa-solid fa-clipboard-list text-2xl text-gray-300"></i>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Belum ada catatan izin</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Riwayat Izin ({catatanIzin.length})</p>
                      {(() => {
                        const izinWithIndex = catatanIzin.map((item, originalIndex) => ({ ...item, originalIndex }));
                        const groupedIzin: Record<string, typeof izinWithIndex> = {};
                        izinWithIndex.forEach(item => {
                          const dateObj = parseLocalISO(item.tanggal);
                          const monthKey = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}`;
                          if (!groupedIzin[monthKey]) groupedIzin[monthKey] = [];
                          groupedIzin[monthKey].push(item);
                        });
                        
                        const sortedMonths = Object.keys(groupedIzin).sort((a,b) => b.localeCompare(a));
                        
                        return sortedMonths.map(monthKey => {
                          const [y, m] = monthKey.split('-');
                          const date = new Date(parseInt(y), parseInt(m) - 1, 1);
                          const monthName = date.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
                          const isExpanded = expandedMonthIzin === monthKey;
                          const items = groupedIzin[monthKey];
                          
                          return (
                            <div key={monthKey} className="border border-gray-100 rounded-2xl bg-white overflow-hidden shadow-sm">
                              <div 
                                onClick={() => setExpandedMonthIzin(isExpanded ? null : monthKey)}
                                className="p-2.5 sm:p-3 bg-gray-50 flex items-center justify-between cursor-pointer hover:bg-gray-100 transition-colors"
                              >
                                <div className="flex items-center gap-2">
                                  <i className={`fa-solid ${isExpanded ? 'fa-folder-open text-orange-500' : 'fa-folder text-orange-400'} text-lg`}></i>
                                  <div>
                                    <p className="text-xs font-black text-gray-800">{monthName}</p>
                                    <p className="text-[9px] text-gray-500 font-bold">{items.length} catatan</p>
                                  </div>
                                </div>
                                <i className={`fa-solid fa-chevron-${isExpanded ? 'up' : 'down'} text-gray-400 text-[10px]`}></i>
                              </div>
                              
                              {isExpanded && (
                                <div className="p-1.5 sm:p-2 space-y-2 bg-white/50 border-t border-gray-100">
                                  {items.map((item: any) => (
                                    <div key={item.originalIndex} className="p-2.5 sm:p-3 border border-gray-100 rounded-xl bg-white flex justify-between items-start gap-2 shadow-sm">
                                      <div className="flex-1 min-w-0">
                                        <p className="text-xs font-black text-gray-800">{item.nama}</p>
                                        <p className="text-[9px] text-orange-600 font-bold mt-0.5">
                                          <i className="fa-regular fa-calendar-alt mr-1"></i>
                                          {parseLocalISO(item.tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                                        </p>
                                        <p className="text-[10px] text-gray-600 mt-1 leading-snug">{item.alasan}</p>
                                      </div>
                                      <button 
                                        onClick={() => hapusIzin(item.originalIndex)} 
                                        className="w-7 h-7 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0 hover:bg-red-200 transition-all"
                                      >
                                        <i className="fa-solid fa-trash text-[10px]"></i>
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>
              )}

              {activeOwnerSubView === 'grafik' && (() => {
                const now = new Date();
                now.setHours(0, 0, 0, 0);

                // Helper to format Date string to 'YYYY-MM-DD' safely
                const formatLocalISO = (d: Date | string) => {
                  if (!d) return '';
                  if (typeof d === 'string' && d.match(/^\d{4}-\d{2}-\d{2}/)) {
                    return d.substring(0, 10);
                  }
                  try {
                    const dateObj = typeof d === 'string' ? new Date(d) : d;
                    if (isNaN(dateObj.getTime())) return '';
                    const year = dateObj.getFullYear();
                    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
                    const day = String(dateObj.getDate()).padStart(2, '0');
                    return `${year}-${month}-${day}`;
                  } catch (e) {
                    return '';
                  }
                };

                // Daftar Kasir yang tersedia untuk filter (dari props.kasirList + transaksi riil)
                const kasirFilterOptions = (() => {
                  const options = [{ id: 'Semua', name: 'Semua Kasir' }];
                  const seen = new Set<string>(['semua', 'owner']);
                  
                  // Kasir dari master list
                  Object.entries(props.kasirList || {}).forEach(([id, acc]) => {
                    const cleanId = id.trim().toLowerCase();
                    if (!seen.has(cleanId)) {
                      seen.add(cleanId);
                      options.push({ id, name: acc.name || id });
                    }
                  });

                  // Kasir yang ada di raw data transaksi
                  analyticsRawData.forEach(r => {
                    const kId = (r.kasir_id || '').trim();
                    if (kId && !seen.has(kId.toLowerCase())) {
                      seen.add(kId.toLowerCase());
                      const matchedName = props.kasirList?.[kId]?.name || kId;
                      options.push({ id: kId, name: matchedName });
                    }
                  });

                  return options;
                })();

                // Filter analytics by selected Kasir
                let filteredAnalytics = analyticsData;
                let filteredRawTxs = analyticsRawData;

                if (grafikFilterKasir !== 'Semua') {
                  const targetKasir = grafikFilterKasir.trim().toLowerCase();
                  filteredAnalytics = filteredAnalytics.filter(r => 
                    (r.kasir_id || '').trim().toLowerCase() === targetKasir
                  );
                  filteredRawTxs = filteredRawTxs.filter(r => 
                    (r.kasir_id || '').trim().toLowerCase() === targetKasir
                  );
                }

                // Helper aggregation functions by date string prefix (mendukung data agregat database & fallback transaksi mentah seperti Halaman Profit)
                const countByPrefix = (prefix: string) => {
                  const fromGrouped = filteredAnalytics.filter(r => r.tanggal && r.tanggal.startsWith(prefix))
                                                       .reduce((s, r) => s + Number(r.total_transaksi || 0), 0);
                  if (fromGrouped > 0) return fromGrouped;
                  return filteredRawTxs.filter(t => isPureSalesTx(t) && t.timestamp && t.timestamp.startsWith(prefix)).length;
                };

                const sumByPrefix = (prefix: string) => {
                  const fromGrouped = filteredAnalytics.filter(r => r.tanggal && r.tanggal.startsWith(prefix))
                                                       .reduce((s, r) => s + Number(r.total_omzet || 0), 0);
                  if (fromGrouped > 0) return fromGrouped;
                  return filteredRawTxs.filter(t => isPureSalesTx(t) && (t.kategori || '').toLowerCase() !== 'tarik tunai' && t.timestamp && t.timestamp.startsWith(prefix))
                                       .reduce((s, t) => {
                                         const txStoreId = t.store_id || (ownerEffectiveStoreId !== 'all' ? ownerEffectiveStoreId : undefined);
                                         const txLabels = txStoreId ? getStoredCustomLabels(txStoreId) : ownerCustomLabels;
                                         return s + getTransactionFinancials(t, txLabels).modalRiil;
                                       }, 0);
                };

                const adminByPrefix = (prefix: string) => {
                  const fromGrouped = filteredAnalytics.filter(r => r.tanggal && r.tanggal.startsWith(prefix))
                                                       .reduce((s, r) => s + Number(r.total_admin || 0), 0);
                  if (fromGrouped > 0) return fromGrouped;
                  return filteredRawTxs.filter(t => isPureSalesTx(t) && t.timestamp && t.timestamp.startsWith(prefix))
                                       .reduce((s, t) => {
                                         const txStoreId = t.store_id || (ownerEffectiveStoreId !== 'all' ? ownerEffectiveStoreId : undefined);
                                         const txLabels = txStoreId ? getStoredCustomLabels(txStoreId) : ownerCustomLabels;
                                         return s + getTransactionFinancials(t, txLabels).adminBersih;
                                       }, 0);
                };

                const adminPindahByPrefix = (prefix: string) => {
                  return analyticsAdminPindahTxs
                    .filter(t => {
                      if (!t.timestamp || !t.timestamp.startsWith(prefix)) return false;
                      if (grafikFilterKasir !== 'Semua') {
                        return (t.kasir_id || '').trim().toLowerCase() === grafikFilterKasir.trim().toLowerCase();
                      }
                      return true;
                    })
                    .reduce((s, t) => s + extractAdminPindahFee(t), 0);
                };

                // Trend Data generation based on range
                let trendData: {
                  label: string;
                  shortLabel: string;
                  subLabel: string;
                  dateKey: string;
                  value: number;
                  count: number;
                  admin: number;
                }[] = [];

                if (grafikRange === 'harian') {
                  // 7 Hari Terakhir: Rincian 7 Baris Hari
                  trendData = Array.from({ length: 7 }, (_, i) => {
                    const d = new Date(now);
                    d.setDate(d.getDate() - (6 - i));
                    const prefix = formatLocalISO(d);
                    const dayName = d.toLocaleDateString('id-ID', { weekday: 'short' });
                    const dateNum = d.getDate();
                    const monthName = d.toLocaleDateString('id-ID', { month: 'short' });
                    return {
                      label: `${dayName}, ${dateNum} ${monthName}`,
                      shortLabel: `${dayName} ${dateNum}`,
                      subLabel: `${dateNum}/${d.getMonth() + 1}`,
                      dateKey: prefix,
                      value: sumByPrefix(prefix),
                      count: countByPrefix(prefix),
                      admin: adminByPrefix(prefix)
                    };
                  });
                } else if (grafikRange === 'mingguan') {
                  // 30 Hari Terakhir: Rincian 30 Baris Hari
                  trendData = Array.from({ length: 30 }, (_, i) => {
                    const d = new Date(now);
                    d.setDate(d.getDate() - (29 - i));
                    const prefix = formatLocalISO(d);
                    const dayName = d.toLocaleDateString('id-ID', { weekday: 'short' });
                    const dateNum = d.getDate();
                    const monthName = d.toLocaleDateString('id-ID', { month: 'short' });
                    return {
                      label: `${dayName}, ${dateNum} ${monthName}`,
                      shortLabel: `${dateNum}`,
                      subLabel: monthName,
                      dateKey: prefix,
                      value: sumByPrefix(prefix),
                      count: countByPrefix(prefix),
                      admin: adminByPrefix(prefix)
                    };
                  });
                } else {
                  // 1 Tahun: Rincian 12 Baris Bulan
                  trendData = Array.from({ length: 12 }, (_, i) => {
                    const d = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1);
                    const yearMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                    const monthShort = d.toLocaleDateString('id-ID', { month: 'short' });
                    const monthLong = d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
                    return {
                      label: monthLong,
                      shortLabel: monthShort,
                      subLabel: String(d.getFullYear()),
                      dateKey: yearMonth,
                      value: sumByPrefix(yearMonth),
                      count: countByPrefix(yearMonth),
                      admin: adminByPrefix(yearMonth)
                    };
                  });
                }

                // Global KPI totals - Dihitung murni dari data periode terpilih (100% klop dengan grafik & tabel)
                const totalVolume = trendData.reduce((sum, d) => sum + d.value, 0);
                const totalItems = trendData.reduce((sum, d) => sum + d.count, 0);
                const avgTransaction = totalItems > 0 ? Math.round(totalVolume / totalItems) : 0;
                const totalAdminKotor = trendData.reduce((sum, d) => sum + d.admin, 0);
                const totalBiayaAdminPindahGrafik = trendData.reduce((sum, d) => sum + adminPindahByPrefix(d.dateKey), 0);
                const totalAdminLaba = totalAdminKotor - totalBiayaAdminPindahGrafik;
                const maxTrendVal = Math.max(...trendData.map(d => d.value), 1);
                const peakTrendItem = trendData.reduce((prev, curr) => (curr.value > prev.value ? curr : prev), trendData[0] || { value: 0, label: '-' });

                // Set tanggal aktif untuk membatasi kategori, jam sibuk, dan leaderboard sesuai filter periode
                const activeDateKeys = new Set(trendData.map(d => d.dateKey));
                const isDateInActiveRange = (dateStr: string) => {
                  if (!dateStr) return false;
                  if (grafikRange === 'bulanan') {
                    const monthKey = dateStr.substring(0, 7);
                    return activeDateKeys.has(monthKey);
                  }
                  const dayKey = dateStr.substring(0, 10);
                  return activeDateKeys.has(dayKey);
                };

                // Breakdown Kategori Penjualan (Mendukung seluruh 10 dompet + label custom per toko)
                const kategoriMap = new Map<string, { nominal: number; count: number }>();
                if (filteredRawTxs && filteredRawTxs.length > 0) {
                  filteredRawTxs.forEach(t => {
                    if (!isPureSalesTx(t)) return;
                    if (!isDateInActiveRange(t.timestamp)) return;
                    const txStoreId = t.store_id || (ownerEffectiveStoreId !== 'all' ? ownerEffectiveStoreId : undefined);
                    const txLabels = txStoreId ? getStoredCustomLabels(txStoreId) : ownerCustomLabels;
                    const cat = getTransactionDisplayTitle(t, txLabels);
                    const fin = getTransactionFinancials(t, txLabels);
                    const prev = kategoriMap.get(cat) || { nominal: 0, count: 0 };
                    kategoriMap.set(cat, {
                      nominal: prev.nominal + fin.modalRiil,
                      count: prev.count + 1
                    });
                  });
                } else {
                  filteredAnalytics.forEach(r => {
                    if (!isDateInActiveRange(r.tanggal)) return;
                    if (r.kategori_breakdown && typeof r.kategori_breakdown === 'object') {
                      Object.entries(r.kategori_breakdown).forEach(([rawCat, val]) => {
                        const txStoreId = (r as any).store_id || (ownerEffectiveStoreId !== 'all' ? ownerEffectiveStoreId : undefined);
                        const txLabels = txStoreId ? getStoredCustomLabels(txStoreId) : ownerCustomLabels;
                        const cat = getTransactionDisplayTitle({ kategori: rawCat }, txLabels);
                        const prev = kategoriMap.get(cat) || { nominal: 0, count: 0 };
                        kategoriMap.set(cat, {
                          nominal: prev.nominal + Number(val || 0),
                          count: prev.count + 1
                        });
                      });
                    }
                  });
                }
                const categoryData = Array.from(kategoriMap.entries())
                  .map(([k, v]) => ({ label: k, value: v.nominal, count: v.count }))
                  .sort((a, b) => b.value - a.value);
                const totalCatNominal = categoryData.reduce((s, d) => s + d.value, 0) || 1;

                // Distribusi Waktu (Jam Sibuk - Hanya transaksi riil pada rentang terpilih)
                const hourMap = new Array(24).fill(0);
                filteredRawTxs.forEach(t => {
                  if (!isPureSalesTx(t)) return;
                  if (!isDateInActiveRange(t.timestamp)) return;
                  try {
                    let h = 0;
                    if (typeof t.timestamp === 'string' && t.timestamp.includes('T')) {
                      h = parseInt(t.timestamp.split('T')[1].substring(0, 2), 10);
                    } else {
                      const d = new Date(t.timestamp);
                      if (!isNaN(d.getTime())) h = d.getHours();
                    }
                    if (!isNaN(h) && h >= 0 && h < 24) hourMap[h]++;
                  } catch (e) {}
                });

                const timeBlocks = [
                  { label: 'Pagi', hours: '06:00 - 12:00', icon: 'fa-sun', color: 'from-amber-400 to-amber-500', barColor: 'bg-amber-400', value: hourMap.slice(6, 12).reduce((a, b) => a + b, 0) },
                  { label: 'Siang', hours: '12:00 - 15:00', icon: 'fa-cloud-sun', color: 'from-orange-500 to-amber-600', barColor: 'bg-orange-500', value: hourMap.slice(12, 15).reduce((a, b) => a + b, 0) },
                  { label: 'Sore', hours: '15:00 - 18:00', icon: 'fa-cloud-sun-rain', color: 'from-blue-500 to-indigo-600', barColor: 'bg-blue-500', value: hourMap.slice(15, 18).reduce((a, b) => a + b, 0) },
                  { label: 'Malam', hours: '18:00 - 24:00', icon: 'fa-moon', color: 'from-indigo-600 to-purple-800', barColor: 'bg-indigo-600', value: hourMap.slice(18, 24).reduce((a, b) => a + b, 0) + hourMap.slice(0, 6).reduce((a, b) => a + b, 0) }
                ];
                const maxTimeVal = Math.max(...timeBlocks.map(d => d.value), 1);
                const busiestBlock = timeBlocks.reduce((prev, curr) => (curr.value > prev.value ? curr : prev), timeBlocks[0]);

                // Leaderboard Kasir (Hanya transaksi riil pada rentang terpilih)
                const kasirLeaderboard = (() => {
                  if (grafikFilterKasir !== 'Semua') return [];
                  const map = new Map<string, { omzet: number; count: number }>();
                  if (filteredRawTxs && filteredRawTxs.length > 0) {
                    filteredRawTxs.forEach(t => {
                      if (!isPureSalesTx(t)) return;
                      if (!isDateInActiveRange(t.timestamp)) return;
                      const kId = (t.kasir_id || 'Unknown').trim();
                      const prev = map.get(kId) || { omzet: 0, count: 0 };
                      map.set(kId, {
                        omzet: prev.omzet + (Number(t.nominal) || 0),
                        count: prev.count + 1
                      });
                    });
                  } else {
                    filteredAnalytics.forEach(r => {
                      if (!isDateInActiveRange(r.tanggal)) return;
                      const kId = (r.kasir_id || 'Unknown').trim();
                      const prev = map.get(kId) || { omzet: 0, count: 0 };
                      map.set(kId, {
                        omzet: prev.omzet + (Number(r.total_omzet) || 0),
                        count: prev.count + (Number(r.total_transaksi) || 0)
                      });
                    });
                  }
                  return Array.from(map.entries())
                    .map(([id, stats]) => {
                      const name = props.kasirList?.[id]?.name || id;
                      const pct = totalVolume > 0 ? (stats.omzet / totalVolume) * 100 : 0;
                      return { id, name, omzet: stats.omzet, count: stats.count, pct };
                    })
                    .sort((a, b) => b.omzet - a.omzet);
                })();

                const categoryColors = [
                  '#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#64748b'
                ];

                return (
                  <div className="space-y-6 pb-8 animate-in fade-in duration-300">
                    {/* Header Controls */}
                    <div className="bg-white p-3 rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        {/* Kasir Selector */}
                        <div className="relative flex-1 max-w-xs">
                          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none">
                            <i className="fa-solid fa-user-tag"></i>
                          </div>
                          <select
                            value={grafikFilterKasir}
                            onChange={(e) => setGrafikFilterKasir(e.target.value)}
                            className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-800 text-[11px] font-black py-2.5 pl-8 pr-8 rounded-xl outline-none cursor-pointer appearance-none transition-all"
                          >
                            {kasirFilterOptions.map(opt => (
                              <option key={opt.id} value={opt.id}>{opt.name}</option>
                            ))}
                          </select>
                          <i className="fa-solid fa-chevron-down absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 pointer-events-none"></i>
                        </div>

                        {/* Quick Refresh Button */}
                        <button
                          onClick={() => setGrafikRefreshKey(k => k + 1)}
                          title="Segarkan Data Grafik"
                          className={cn(
                            "w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-all active:scale-95 shrink-0",
                            isAnalyticsLoading && "animate-spin text-emerald-600"
                          )}
                        >
                          <i className="fa-solid fa-arrows-rotate text-xs"></i>
                        </button>
                      </div>

                      {/* Time Range Filter & Type Switcher */}
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Range Toggle */}
                        <div className="flex bg-slate-100 p-1 rounded-xl">
                          {(['harian', 'mingguan', 'bulanan'] as const).map(range => (
                            <button
                              key={range}
                              onClick={() => setGrafikRange(range)}
                              className={cn(
                                "text-[10px] font-black uppercase px-3 py-1.5 rounded-lg transition-all",
                                grafikRange === range ? "bg-white text-emerald-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                              )}
                            >
                              {range === 'harian' ? '7 Hari' : range === 'mingguan' ? '30 Hari' : '1 Tahun'}
                            </button>
                          ))}
                        </div>

                        {/* Chart Type Toggle */}
                        <div className="flex bg-slate-100 p-1 rounded-xl">
                          <button
                            onClick={() => setGrafikType('bar')}
                            title="Tampilan Diagram Batang"
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-1.5",
                              grafikType === 'bar' ? "bg-white text-emerald-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                            )}
                          >
                            <i className="fa-solid fa-chart-column"></i>
                            <span className="hidden sm:inline">Batang</span>
                          </button>
                          <button
                            onClick={() => setGrafikType('line')}
                            title="Tampilan Grafik Garis Halus"
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-1.5",
                              grafikType === 'line' ? "bg-white text-amber-500 shadow-sm" : "text-slate-500 hover:text-slate-700"
                            )}
                          >
                            <i className="fa-solid fa-wave-square"></i>
                            <span className="hidden sm:inline">Kurva</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* KPI Ringkasan Cards (4 Grid) */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      {/* Total Omzet */}
                      <div className="bg-gradient-to-br from-emerald-500 to-teal-700 p-4 rounded-2xl text-white shadow-md shadow-emerald-500/10 relative overflow-hidden group">
                        <div className="absolute -right-3 -top-3 w-16 h-16 bg-white/10 rounded-full blur-xl group-hover:scale-150 transition-transform duration-700"></div>
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-[9px] font-black text-emerald-100 uppercase tracking-widest">Total Omzet</p>
                          <span className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center text-[10px]">
                            <i className="fa-solid fa-money-bill-trend-up"></i>
                          </span>
                        </div>
                        <h3 className="text-base sm:text-lg font-black text-white truncate tabular-nums">
                          Rp {totalVolume.toLocaleString('id-ID')}
                        </h3>
                        <p className="text-[9px] text-emerald-100 mt-1 font-bold">
                          {trendData.length > 0 ? `Rata-rata Rp ${Math.round(totalVolume / trendData.length).toLocaleString('id-ID')} / ${grafikRange === 'bulanan' ? 'bln' : 'hari'}` : '-'}
                        </p>
                      </div>

                      {/* Total Laba / Admin Fee */}
                      <div className="bg-gradient-to-br from-amber-500 via-orange-500 to-rose-600 p-4 rounded-2xl text-white shadow-md shadow-orange-500/10 relative overflow-hidden group">
                        <div className="absolute -right-3 -top-3 w-16 h-16 bg-white/10 rounded-full blur-xl group-hover:scale-150 transition-transform duration-700"></div>
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-[9px] font-black text-amber-100 uppercase tracking-widest">
                            {totalBiayaAdminPindahGrafik > 0 ? 'Laba Bersih Owner' : 'Laba / Admin Fee'}
                          </p>
                          <span className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center text-[10px]">
                            <i className="fa-solid fa-coins"></i>
                          </span>
                        </div>
                        <h3 className="text-base sm:text-lg font-black text-white truncate tabular-nums">
                          Rp {totalAdminLaba.toLocaleString('id-ID')}
                        </h3>
                        <p className="text-[9px] text-amber-100 mt-1 font-bold truncate">
                          {totalBiayaAdminPindahGrafik > 0
                            ? `Kotor Rp ${totalAdminKotor.toLocaleString('id-ID')} • Adm Pindah -Rp ${totalBiayaAdminPindahGrafik.toLocaleString('id-ID')}`
                            : (totalItems > 0 ? `Rata-rata Rp ${Math.round(totalAdminLaba / totalItems).toLocaleString('id-ID')} / trx` : '-')}
                        </p>
                      </div>

                      {/* Total Transaksi */}
                      <div className="bg-gradient-to-br from-blue-500 to-indigo-700 p-4 rounded-2xl text-white shadow-md shadow-blue-500/10 relative overflow-hidden group">
                        <div className="absolute -right-3 -top-3 w-16 h-16 bg-white/10 rounded-full blur-xl group-hover:scale-150 transition-transform duration-700"></div>
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-[9px] font-black text-blue-100 uppercase tracking-widest">Volume Transaksi</p>
                          <span className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center text-[10px]">
                            <i className="fa-solid fa-receipt"></i>
                          </span>
                        </div>
                        <h3 className="text-base sm:text-lg font-black text-white truncate tabular-nums">
                          {totalItems.toLocaleString('id-ID')} <span className="text-xs font-normal">Trx</span>
                        </h3>
                        <p className="text-[9px] text-blue-100 mt-1 font-bold">
                          {trendData.length > 0 ? `${(totalItems / trendData.length).toFixed(1)} trx / ${grafikRange === 'bulanan' ? 'bln' : 'hari'}` : '-'}
                        </p>
                      </div>

                      {/* Rata-rata Nilai Trx (Basket Size) */}
                      <div className="bg-gradient-to-br from-purple-500 to-fuchsia-700 p-4 rounded-2xl text-white shadow-md shadow-purple-500/10 relative overflow-hidden group">
                        <div className="absolute -right-3 -top-3 w-16 h-16 bg-white/10 rounded-full blur-xl group-hover:scale-150 transition-transform duration-700"></div>
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-[9px] font-black text-purple-100 uppercase tracking-widest">Rata-rata Nilai Trx</p>
                          <span className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center text-[10px]">
                            <i className="fa-solid fa-calculator"></i>
                          </span>
                        </div>
                        <h3 className="text-base sm:text-lg font-black text-white truncate tabular-nums">
                          Rp {avgTransaction.toLocaleString('id-ID')}
                        </h3>
                        <p className="text-[9px] text-purple-100 mt-1 font-bold">
                          {peakTrendItem && peakTrendItem.value > 0 ? `Puncak: ${peakTrendItem.shortLabel}` : 'Stabil'}
                        </p>
                      </div>
                    </div>

                    {/* Chart Card Utama */}
                    <div className="bg-white rounded-3xl p-5 md:p-6 shadow-sm border border-slate-100">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                            <h4 className="text-sm font-black text-slate-800 uppercase tracking-tight">
                              Grafik Tren Pendapatan Penjualan
                            </h4>
                          </div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                            Periode: {grafikRange === 'harian' ? '7 Hari Terakhir' : grafikRange === 'mingguan' ? '30 Hari Terakhir' : '1 Tahun Terakhir (12 Bulan)'} • Filter: {grafikFilterKasir === 'Semua' ? 'Semua Kasir' : (props.kasirList?.[grafikFilterKasir]?.name || grafikFilterKasir)}
                          </p>
                        </div>

                        {peakTrendItem && peakTrendItem.value > 0 && (
                          <div className="inline-flex items-center gap-2 bg-amber-50 text-amber-800 px-3 py-1 rounded-xl border border-amber-200/70 text-[10px] font-black">
                            <i className="fa-solid fa-trophy text-amber-500"></i>
                            <span>Tertinggi: {peakTrendItem.shortLabel} (Rp {peakTrendItem.value.toLocaleString('id-ID')})</span>
                          </div>
                        )}
                      </div>

                      {/* Canvas Chart Area */}
                      {totalVolume === 0 && !isAnalyticsLoading ? (
                        <div className="py-16 text-center flex flex-col items-center justify-center">
                          <div className="w-16 h-16 rounded-2xl bg-slate-50 text-slate-300 flex items-center justify-center text-3xl mb-3">
                            <i className="fa-solid fa-chart-line"></i>
                          </div>
                          <p className="text-xs font-black text-slate-600 uppercase tracking-wider">Belum Ada Transaksi Pada Periode Ini</p>
                          <p className="text-[10px] text-slate-400 mt-1 max-w-xs">
                            Tidak ditemukan data transaksi untuk {grafikFilterKasir !== 'Semua' ? `kasir "${grafikFilterKasir}"` : 'toko ini'} dalam rentang {grafikRange === 'harian' ? '7 Hari' : grafikRange === 'mingguan' ? '30 Hari' : '1 Tahun'}.
                          </p>
                          <div className="flex gap-2 mt-4">
                            <button
                              onClick={() => setGrafikRange('bulanan')}
                              className="px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-xl text-[10px] font-black uppercase transition-all"
                            >
                              Lihat 1 Tahun
                            </button>
                            {grafikFilterKasir !== 'Semua' && (
                              <button
                                onClick={() => setGrafikFilterKasir('Semua')}
                                className="px-3 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-[10px] font-black uppercase transition-all"
                              >
                                Pilih Semua Kasir
                              </button>
                            )}
                          </div>
                        </div>
                      ) : grafikType === 'bar' ? (
                        /* Modern Bar Chart */
                        <div className="pt-6 overflow-x-auto scrollbar-thin">
                          <div className={cn(
                            "h-56 flex items-end justify-between relative pb-8",
                            trendData.length > 20 ? "min-w-[620px] sm:min-w-full gap-1" :
                            trendData.length > 10 ? "min-w-[480px] sm:min-w-full gap-1.5 sm:gap-2.5" :
                            "gap-2 sm:gap-4"
                          )}>
                            {/* Horizontal guide lines */}
                            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-8">
                              {[1, 0.75, 0.5, 0.25, 0].map((ratio, idx) => (
                                <div key={idx} className="w-full border-t border-dashed border-slate-100 flex items-center justify-end">
                                  <span className="text-[8px] font-bold text-slate-300 -mt-3.5 bg-white px-1">
                                    Rp {Math.round(maxTrendVal * ratio).toLocaleString('id-ID')}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {/* Bar Columns */}
                            {trendData.map((d, i) => {
                              const heightPct = Math.max((d.value / maxTrendVal) * 100, d.value > 0 ? 6 : 2);
                              const isPeak = d.value === maxTrendVal && d.value > 0;
                              return (
                                <div key={i} className="relative flex flex-col items-center flex-1 h-full justify-end z-10 group/col">
                                  {/* Floating Tooltip */}
                                  <div className="absolute -top-12 opacity-0 group-hover/col:opacity-100 group-active/col:opacity-100 transition-all duration-200 pointer-events-none z-30 transform -translate-y-2 group-hover/col:-translate-y-3">
                                    <div className="bg-slate-900 text-white p-2 rounded-xl shadow-xl whitespace-nowrap text-center">
                                      <p className="text-[8px] font-bold text-slate-400">{d.label}</p>
                                      <p className="text-[11px] font-black text-emerald-400 tabular-nums">Rp {d.value.toLocaleString('id-ID')}</p>
                                      <div className="flex items-center justify-center gap-2 text-[8px] text-slate-300 mt-0.5">
                                        <span>{d.count} trx</span>
                                        <span>•</span>
                                        <span className="text-amber-300">Laba Rp {d.admin.toLocaleString('id-ID')}</span>
                                      </div>
                                      <div className="w-2 h-2 bg-slate-900 rotate-45 mx-auto -mb-1"></div>
                                    </div>
                                  </div>

                                  {/* Bar Body */}
                                  <div className="w-full flex justify-center items-end h-full">
                                    <div
                                      style={{ height: `${heightPct}%` }}
                                      className={cn(
                                        "w-full max-w-[36px] rounded-t-xl transition-all duration-500 cursor-pointer relative group-hover/col:scale-105",
                                        isPeak 
                                          ? "bg-gradient-to-t from-emerald-600 via-teal-500 to-cyan-400 shadow-md shadow-emerald-500/30" 
                                          : d.value > 0 
                                            ? "bg-gradient-to-t from-slate-400 via-blue-500 to-cyan-400 group-hover/col:from-blue-600 group-hover/col:to-cyan-300 shadow-sm" 
                                            : "bg-slate-100"
                                      )}
                                    >
                                      {isPeak && (
                                        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 text-amber-500 text-[10px]">
                                          <i className="fa-solid fa-crown"></i>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Bottom Label */}
                                  <div className="absolute -bottom-1 left-0 right-0 text-center">
                                    <p className={cn("text-[9px] font-black uppercase truncate", isPeak ? "text-emerald-600 font-extrabold" : "text-slate-600")}>
                                      {d.shortLabel}
                                    </p>
                                    <p className="text-[7px] text-slate-400 font-bold -mt-0.5">{d.subLabel}</p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        /* Smooth Spline Curve Chart (Petir) */
                        <div className="pt-6 overflow-x-auto scrollbar-thin">
                          <div className={cn(
                            "h-56 relative pb-8",
                            trendData.length > 20 ? "min-w-[620px] sm:min-w-full" : "w-full"
                          )}>
                            {/* Horizontal guide lines */}
                            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-8">
                              {[1, 0.75, 0.5, 0.25, 0].map((ratio, idx) => (
                                <div key={idx} className="w-full border-t border-dashed border-slate-100 flex items-center justify-end">
                                  <span className="text-[8px] font-bold text-slate-300 -mt-3.5 bg-white px-1">
                                    Rp {Math.round(maxTrendVal * ratio).toLocaleString('id-ID')}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {/* Responsive SVG Area & Line */}
                            <div className="absolute inset-0 pb-8 w-full h-full">
                              <svg viewBox="0 0 1000 240" preserveAspectRatio="none" className="w-full h-full overflow-visible">
                                <defs>
                                  <linearGradient id="chartSplineGrad" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
                                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                                  </linearGradient>
                                  <linearGradient id="chartStrokeGrad" x1="0" y1="0" x2="1" y2="0">
                                    <stop offset="0%" stopColor="#06b6d4" />
                                    <stop offset="50%" stopColor="#10b981" />
                                    <stop offset="100%" stopColor="#f59e0b" />
                                  </linearGradient>
                                </defs>

                                {(() => {
                                  const n = trendData.length;
                                  if (n < 2) return null;
                                  const pts = trendData.map((d, i) => {
                                    const x = 30 + (i / (n - 1)) * 940;
                                    const y = 20 + (1 - (d.value / maxTrendVal)) * 190;
                                    return { x, y, data: d };
                                  });

                                  // Simple smooth path generation
                                  let pathD = `M ${pts[0].x} ${pts[0].y}`;
                                  for (let i = 0; i < pts.length - 1; i++) {
                                    const p0 = pts[i];
                                    const p1 = pts[i + 1];
                                    const cpX = (p0.x + p1.x) / 2;
                                    pathD += ` C ${cpX} ${p0.y}, ${cpX} ${p1.y}, ${p1.x} ${p1.y}`;
                                  }

                                  const areaD = `${pathD} L ${pts[pts.length - 1].x} 230 L ${pts[0].x} 230 Z`;

                                  return (
                                    <>
                                      <path d={areaD} fill="url(#chartSplineGrad)" />
                                      <path
                                        d={pathD}
                                        fill="none"
                                        stroke="url(#chartStrokeGrad)"
                                        strokeWidth="3.5"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                      />
                                    </>
                                  );
                                })()}
                              </svg>
                            </div>

                            {/* Node Markers & Tooltips */}
                            <div className="absolute inset-0 pb-8 w-full h-full pointer-events-none">
                              {trendData.map((d, i) => {
                                const leftPct = (i / Math.max(trendData.length - 1, 1)) * 100;
                                const bottomPct = Math.min(Math.max((d.value / maxTrendVal) * 100, 4), 96);
                                const isPeak = d.value === maxTrendVal && d.value > 0;
                                return (
                                  <div
                                    key={i}
                                    className="absolute group/node pointer-events-auto"
                                    style={{ left: `${leftPct}%`, bottom: `${bottomPct}%`, transform: 'translate(-50%, 50%)' }}
                                  >
                                    {/* Tooltip */}
                                    <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 opacity-0 group-hover/node:opacity-100 transition-opacity z-30 pointer-events-none">
                                      <div className="bg-slate-900 text-white p-2 rounded-xl shadow-xl whitespace-nowrap text-center">
                                        <p className="text-[8px] font-bold text-slate-400">{d.label}</p>
                                        <p className="text-[11px] font-black text-amber-400 tabular-nums">Rp {d.value.toLocaleString('id-ID')}</p>
                                        <p className="text-[8px] text-slate-300">{d.count} transaksi • Laba Rp {d.admin.toLocaleString('id-ID')}</p>
                                        <div className="w-2 h-2 bg-slate-900 rotate-45 mx-auto -mb-1"></div>
                                      </div>
                                    </div>

                                    {/* Circle Marker */}
                                    <div className={cn(
                                      "w-3.5 h-3.5 rounded-full border-2 border-white shadow-md cursor-pointer transition-transform group-hover/node:scale-150",
                                      isPeak ? "bg-amber-500 ring-2 ring-amber-300" : "bg-emerald-500"
                                    )}></div>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Bottom Labels */}
                            <div className="absolute -bottom-1 left-0 right-0 flex justify-between px-1">
                              {trendData.map((d, i) => (
                                <div key={i} className="flex-1 text-center">
                                  <p className="text-[9px] font-black text-slate-600 uppercase truncate">{d.shortLabel}</p>
                                  <p className="text-[7px] text-slate-400 font-bold -mt-0.5">{d.subLabel}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Breakdown 2 Kolom: Kategori Terlaris & Jam Sibuk */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Kartu 1: Kategori Terlaris */}
                      <div className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100 flex flex-col">
                        <div className="flex items-center justify-between mb-4">
                          <div>
                            <h4 className="text-xs font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
                              <i className="fa-solid fa-chart-pie text-emerald-500"></i> Kategori Terlaris
                            </h4>
                            <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Kontribusi omzet per kategori</p>
                          </div>
                          <span className="text-[10px] font-black text-slate-500 bg-slate-100 px-2.5 py-1 rounded-xl">
                            {categoryData.length} Jenis
                          </span>
                        </div>

                        {categoryData.length === 0 ? (
                          <div className="flex-1 flex flex-col items-center justify-center py-8 text-slate-400">
                            <i className="fa-solid fa-tags text-2xl mb-2 text-slate-300"></i>
                            <p className="text-[10px] font-bold">Belum ada kategori penjualan</p>
                          </div>
                        ) : (
                          <div className="space-y-3 flex-1 flex flex-col justify-center">
                            {(showAllGrafikCategories ? categoryData : categoryData.slice(0, 5)).map((cat, idx) => {
                              const pct = ((cat.value / totalCatNominal) * 100);
                              const color = getCategoryColor(cat.label, ownerCustomLabels) || categoryColors[idx % categoryColors.length];
                              return (
                                <div key={cat.label} className="space-y-1">
                                  <div className="flex items-center justify-between text-[11px]">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }}></span>
                                      <span className="font-black text-slate-700 truncate">{cat.label}</span>
                                      <span className="text-[9px] font-bold text-slate-400">({cat.count} trx)</span>
                                    </div>
                                    <div className="text-right shrink-0">
                                      <span className="font-black text-slate-900 tabular-nums">Rp {cat.value.toLocaleString('id-ID')}</span>
                                      <span className="text-[9px] font-black text-emerald-600 ml-1.5">({pct.toFixed(1)}%)</span>
                                    </div>
                                  </div>
                                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className="h-full rounded-full transition-all duration-700"
                                      style={{ width: `${Math.max(pct, 2)}%`, backgroundColor: color }}
                                    ></div>
                                  </div>
                                </div>
                              );
                            })}
                            {categoryData.length > 5 && (
                              <button
                                type="button"
                                onClick={() => setShowAllGrafikCategories(prev => !prev)}
                                className="mt-1 w-full py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-[9.5px] font-black uppercase text-slate-600 transition-all cursor-pointer"
                              >
                                {showAllGrafikCategories
                                  ? 'Sembunyikan Sebagian'
                                  : `Lihat Semua (${categoryData.length} Dompet / Kategori)`}
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Kartu 2: Jam Sibuk Operasional */}
                      <div className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100 flex flex-col">
                        <div className="flex items-center justify-between mb-4">
                          <div>
                            <h4 className="text-xs font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
                              <i className="fa-solid fa-clock text-blue-500"></i> Jam Sibuk Pelanggan
                            </h4>
                            <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Distribusi waktu transaksi harian</p>
                          </div>
                          {busiestBlock && busiestBlock.value > 0 && (
                            <span className="text-[9px] font-black text-blue-700 bg-blue-50 border border-blue-200/60 px-2.5 py-1 rounded-xl">
                              Puncak: {busiestBlock.label}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 flex-1 items-center">
                          {timeBlocks.map((blk, idx) => {
                            const isBusiest = blk.value === maxTimeVal && blk.value > 0;
                            const pct = totalItems > 0 ? ((blk.value / totalItems) * 100) : 0;
                            return (
                              <div
                                key={idx}
                                className={cn(
                                  "p-3 rounded-2xl border transition-all",
                                  isBusiest 
                                    ? "bg-gradient-to-br from-blue-50 to-indigo-50/50 border-blue-200 shadow-sm" 
                                    : "bg-slate-50/70 border-slate-100"
                                )}
                              >
                                <div className="flex items-center justify-between mb-1.5">
                                  <div className="flex items-center gap-1.5">
                                    <span className={cn(
                                      "w-6 h-6 rounded-lg flex items-center justify-center text-[10px] text-white bg-gradient-to-br",
                                      blk.color
                                    )}>
                                      <i className={`fa-solid ${blk.icon}`}></i>
                                    </span>
                                    <div>
                                      <p className="text-[10px] font-black text-slate-800 uppercase leading-none">{blk.label}</p>
                                      <p className="text-[7px] font-bold text-slate-400 mt-0.5">{blk.hours}</p>
                                    </div>
                                  </div>
                                  <span className="text-[10px] font-black text-slate-900 tabular-nums">{blk.value} <span className="text-[8px] font-normal text-slate-400">trx</span></span>
                                </div>
                                <div className="w-full h-1.5 bg-slate-200/60 rounded-full overflow-hidden mt-2">
                                  <div
                                    className={cn("h-full rounded-full transition-all duration-700", blk.barColor)}
                                    style={{ width: `${Math.max(pct, blk.value > 0 ? 5 : 0)}%` }}
                                  ></div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Leaderboard Kasir (Hanya tampil jika filter 'Semua Kasir' & ada lebih dari 1 kasir) */}
                    {kasirLeaderboard.length > 0 && (
                      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-100">
                        <div className="flex items-center justify-between mb-3.5">
                          <h4 className="text-xs font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
                            <i className="fa-solid fa-ranking-star text-amber-500"></i> Peringkat Penjualan Kasir
                          </h4>
                          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest bg-slate-100 px-2.5 py-0.5 rounded-full">
                            Periode {grafikRange === 'harian' ? '7 Hari' : grafikRange === 'mingguan' ? '30 Hari' : '1 Tahun'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {kasirLeaderboard.map((k, idx) => {
                            const medalBadges = [
                              'bg-gradient-to-r from-amber-400 to-yellow-500 text-white shadow-amber-200/50',
                              'bg-gradient-to-r from-slate-300 to-slate-400 text-white shadow-slate-200/50',
                              'bg-gradient-to-r from-amber-600 to-orange-700 text-white shadow-orange-200/50'
                            ];
                            return (
                              <div
                                key={k.id}
                                onClick={() => setGrafikFilterKasir(k.id)}
                                className="p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 bg-white hover:border-emerald-300 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group active:scale-[0.98] shadow-xs"
                              >
                                {/* 1. ATAS: Peringkat (#1) & Nama Kasir */}
                                <div className="flex items-center justify-between gap-2 mb-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className={cn(
                                      "w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center font-black text-xs shrink-0 shadow-xs",
                                      idx < 3 ? medalBadges[idx] : "bg-slate-100 text-slate-600 border border-slate-200"
                                    )}>
                                      #{idx + 1}
                                    </span>
                                    <div className="min-w-0">
                                      <h5 className="text-xs sm:text-[13px] font-black text-slate-900 uppercase tracking-tight truncate group-hover:text-emerald-700 transition-colors">
                                        {k.name}
                                      </h5>
                                      {k.id !== k.name && (
                                        <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider block -mt-0.5 truncate">
                                          ID: {k.id}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <span className={cn(
                                    "text-[10px] font-black px-2 py-0.5 rounded-full shrink-0 tabular-nums",
                                    idx === 0 ? "bg-amber-100 text-amber-800" :
                                    idx === 1 ? "bg-slate-100 text-slate-700" :
                                    idx === 2 ? "bg-orange-100 text-orange-800" :
                                    "bg-emerald-50 text-emerald-700"
                                  )}>
                                    {k.pct.toFixed(1)}%
                                  </span>
                                </div>

                                {/* 2. TENGAH: Jumlah Uang (Omzet) */}
                                <div className="my-1 py-2 px-3 bg-slate-50/90 rounded-xl border border-slate-100 flex items-center justify-between">
                                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">
                                    Omzet
                                  </span>
                                  <span className="text-sm sm:text-base font-black text-slate-900 tracking-tight tabular-nums">
                                    Rp {k.omzet.toLocaleString('id-ID')}
                                  </span>
                                </div>

                                {/* 3. BAWAH: Total Transaksi & Bar % */}
                                <div className="mt-2 space-y-1.5">
                                  <div className="flex items-center justify-between text-[10px]">
                                    <span className="font-bold text-slate-500 flex items-center gap-1.5">
                                      <i className="fa-solid fa-receipt text-[9px] text-blue-500"></i>
                                      <strong className="text-slate-800 font-black">{k.count}</strong> Transaksi
                                    </span>
                                    <span className="text-slate-400 font-bold text-[9.5px]">
                                      Porsi: <strong className="text-emerald-700 font-black">{k.pct.toFixed(1)}%</strong>
                                    </span>
                                  </div>

                                  {/* Bar % Visual */}
                                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden shadow-2xs">
                                    <div 
                                      className={cn(
                                        "h-full rounded-full transition-all duration-500",
                                        idx === 0 ? "bg-gradient-to-r from-amber-400 to-yellow-500" :
                                        idx === 1 ? "bg-gradient-to-r from-slate-400 to-slate-500" :
                                        idx === 2 ? "bg-gradient-to-r from-amber-600 to-orange-600" :
                                        "bg-gradient-to-r from-emerald-500 to-teal-500"
                                      )}
                                      style={{ width: `${Math.min(Math.max(k.pct, 2), 100)}%` }}
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Tabel Rangkuman Data Terperinci */}
                    <div className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100 overflow-hidden">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-xs font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
                          <i className="fa-solid fa-table-list text-slate-500"></i> Rangkuman Data Periode
                        </h4>
                        <span className="text-[9px] font-bold text-slate-400 uppercase">
                          {trendData.length} Baris Data
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[11px]">
                          <thead>
                            <tr className="border-b border-slate-100 text-slate-400 font-black text-[9px] uppercase tracking-wider">
                              <th className="py-2.5 px-3">Periode</th>
                              <th className="py-2.5 px-3 text-center">Transaksi</th>
                              <th className="py-2.5 px-3 text-right">Omzet</th>
                              <th className="py-2.5 px-3 text-right">Laba Admin</th>
                              <th className="py-2.5 px-3 text-right">Rata-rata</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-50">
                            {trendData.slice().reverse().map((row, i) => {
                              const isHighest = row.value === maxTrendVal && row.value > 0;
                              const rowAvg = row.count > 0 ? Math.round(row.value / row.count) : 0;
                              return (
                                <tr key={i} className={cn("hover:bg-slate-50/80 transition-colors", isHighest && "bg-emerald-50/40")}>
                                  <td className="py-2.5 px-3 font-bold text-slate-800 flex items-center gap-2">
                                    {isHighest && <i className="fa-solid fa-star text-amber-500 text-[9px]" title="Nilai Tertinggi"></i>}
                                    <span>{row.label}</span>
                                  </td>
                                  <td className="py-2.5 px-3 text-center font-bold text-slate-600 tabular-nums">
                                    {row.count} trx
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-black text-slate-900 tabular-nums">
                                    Rp {row.value.toLocaleString('id-ID')}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-bold text-amber-600 tabular-nums">
                                    Rp {row.admin.toLocaleString('id-ID')}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-bold text-slate-500 tabular-nums">
                                    Rp {rowAvg.toLocaleString('id-ID')}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr className="border-t-2 border-slate-100 bg-slate-50/60 font-black text-[11px] text-slate-900">
                              <td className="py-3 px-3 uppercase text-[10px] tracking-wider text-slate-600">Total Keseluruhan</td>
                              <td className="py-3 px-3 text-center text-blue-600 tabular-nums">{totalItems} trx</td>
                              <td className="py-3 px-3 text-right text-emerald-700 tabular-nums">Rp {totalVolume.toLocaleString('id-ID')}</td>
                              <td className="py-3 px-3 text-right text-amber-600 tabular-nums">Rp {totalAdminLaba.toLocaleString('id-ID')}</td>
                              <td className="py-3 px-3 text-right text-purple-700 tabular-nums">Rp {avgTransaction.toLocaleString('id-ID')}</td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {activeOwnerSubView === 'performa' && (
                <div className="p-6 bg-gradient-to-br from-purple-50 to-indigo-50 rounded-[2.5rem] border border-purple-100 animate-in fade-in zoom-in duration-500 shadow-xl shadow-purple-500/5">
                  
                  {/* Segmented Control Filter */}
                  <div className="bg-white/60 p-1.5 rounded-2xl mb-6 flex backdrop-blur-md border border-white">
                    {['harian', 'mingguan', 'bulanan'].map(r => (
                      <button
                        key={r}
                        onClick={() => setPerformaRange(r as any)}
                        className={cn(
                          "flex-1 text-[10px] font-black uppercase tracking-widest py-2.5 rounded-xl transition-all duration-300",
                          performaRange === r 
                            ? "bg-purple-600 text-white shadow-md shadow-purple-200" 
                            : "text-purple-400 hover:text-purple-600 hover:bg-white/50"
                        )}
                      >
                        {r === 'harian' ? 'HARI INI' : r === 'mingguan' ? 'MINGGU INI' : 'BULAN INI'}
                      </button>
                    ))}
                  </div>

                  {(() => {
                    if (isAnalyticsLoading) {
                      return (
                        <div className="flex flex-col items-center justify-center py-10 bg-white/50 rounded-3xl border border-white border-dashed">
                           <i className="fa-solid fa-spinner fa-spin text-4xl text-purple-200 mb-3"></i>
                           <p className="text-center text-[11px] font-bold text-purple-400 uppercase tracking-widest">Menghitung Data...</p>
                        </div>
                      )
                    }

                    // Calculate totals from RPC data
                    const totalGlobalOmzet = analyticsData.reduce((s, row) => s + Number(row.total_omzet), 0)
                    const totalGlobalTxs = analyticsData.reduce((s, row) => s + Number(row.total_transaksi), 0)

                    const performaData = Object.keys(props.kasirList || {})
                      .filter(id => id !== 'owner')
                      .map(kId => {
                        const kasirName = props.kasirList?.[kId]?.name || kId;
                        // DB stores kasir_id as the login username (kId), NOT the display name
                        const rows = analyticsData.filter(r => 
                          (r.kasir_id || '').trim().toLowerCase() === kId.trim().toLowerCase()
                        )
                        const vol = rows.reduce((s, r) => s + Number(r.total_omzet), 0)
                        const count = rows.reduce((s, r) => s + Number(r.total_transaksi), 0)
                        const avg = count > 0 ? Math.round(vol / count) : 0
                        const contribution = totalGlobalOmzet > 0 ? ((vol / totalGlobalOmzet) * 100) : 0

                        return {
                          id: kId,
                          name: kasirName,
                          vol,
                          count,
                          avg,
                          contribution
                        }
                      }).sort((a, b) => b.vol - a.vol)

                    if (performaData.length === 0) {
                      return (
                        <div className="flex flex-col items-center justify-center py-10 bg-white/50 rounded-3xl border border-white border-dashed">
                           <i className="fa-solid fa-ghost text-4xl text-purple-200 mb-3"></i>
                           <p className="text-center text-[11px] font-bold text-purple-400 uppercase tracking-widest">Data kasir tidak ditemukan</p>
                        </div>
                      )
                    }

                    return (
                      <div className="space-y-4 animate-in fade-in zoom-in duration-500">
                        {/* Summary KPI Global */}
                        <div className="grid grid-cols-2 gap-3 mb-2">
                          <div className="bg-white/60 backdrop-blur rounded-2xl p-3 border border-white">
                            <p className="text-[8px] font-black text-purple-400 uppercase tracking-widest mb-0.5">Total Transaksi</p>
                            <p className="text-sm font-black text-purple-900">{totalGlobalTxs} <span className="text-[9px] text-purple-500 font-bold">Item</span></p>
                          </div>
                          <div className="bg-white/60 backdrop-blur rounded-2xl p-3 border border-white">
                            <p className="text-[8px] font-black text-purple-400 uppercase tracking-widest mb-0.5">Total Omzet</p>
                            <p className="text-sm font-black text-purple-900 truncate">Rp {totalGlobalOmzet.toLocaleString('id-ID')}</p>
                          </div>
                        </div>

                        {/* Top 1 Highlight */}
                        {performaData.length > 0 && performaData[0].vol > 0 && (
                          <div className="bg-gradient-to-br from-amber-400 to-orange-500 rounded-[2rem] p-5 text-white shadow-xl shadow-orange-500/20 relative overflow-hidden group mb-4">
                            <div className="absolute -right-4 -top-4 w-20 h-20 bg-white/20 rounded-full blur-2xl group-hover:scale-150 transition-transform duration-700"></div>
                            <div className="flex items-center justify-between mb-4">
                              <div className="flex items-center gap-3 relative z-10">
                                <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-orange-500 shadow-inner text-xl">
                                  <i className="fa-solid fa-crown"></i>
                                </div>
                                <div>
                                  <p className="text-[9px] font-black text-orange-100 uppercase tracking-widest leading-none mb-1">KASIR TERBAIK</p>
                                  <h3 className="text-lg font-black text-white leading-none">{performaData[0].name}</h3>
                                </div>
                              </div>
                              <div className="text-right relative z-10">
                                <p className="text-[2rem] font-black text-white leading-none drop-shadow-md">#1</p>
                              </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-3 relative z-10">
                              <div className="bg-black/10 rounded-xl p-3 backdrop-blur-sm border border-white/10">
                                <p className="text-[8px] font-black text-orange-100 uppercase tracking-widest opacity-80 mb-0.5">Omzet Terkumpul</p>
                                <p className="text-sm font-black text-white">Rp {performaData[0].vol.toLocaleString('id-ID')}</p>
                              </div>
                              <div className="bg-black/10 rounded-xl p-3 backdrop-blur-sm border border-white/10">
                                <p className="text-[8px] font-black text-orange-100 uppercase tracking-widest opacity-80 mb-0.5">Jumlah Layan</p>
                                <p className="text-sm font-black text-white">{performaData[0].count} <span className="text-[9px]">Item</span></p>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Other Ranks List */}
                        <div className="space-y-3">
                          <p className="text-[10px] font-black text-purple-900 uppercase tracking-widest pl-1 mb-1">Rincian Performa Individu</p>
                          {performaData.map((p, idx) => {
                            if (idx === 0 && p.vol > 0) return null; // Skip top 1 if already highlighted
                            
                            const isZero = p.vol === 0;
                            return (
                              <div key={p.id} className={cn(
                                "p-4 bg-white rounded-2xl border shadow-sm transition-all group",
                                isZero ? "border-gray-100 opacity-60 grayscale" : "border-purple-100 hover:border-purple-300"
                              )}>
                                <div className="flex justify-between items-center mb-3">
                                  <div className="flex items-center gap-3">
                                    <div className={cn(
                                      "w-8 h-8 rounded-full flex items-center justify-center text-xs font-black shadow-inner",
                                      isZero ? "bg-gray-100 text-gray-400" :
                                      idx === 0 ? "bg-gradient-to-br from-amber-400 to-orange-500 text-white" :
                                      idx === 1 ? "bg-gradient-to-br from-gray-300 to-slate-400 text-white" :
                                      idx === 2 ? "bg-gradient-to-br from-amber-700 to-yellow-800 text-white" :
                                      "bg-purple-100 text-purple-700"
                                    )}>
                                      {idx + 1}
                                    </div>
                                    <div>
                                      <p className="text-sm font-black text-gray-800 leading-none mb-1">{p.name}</p>
                                      <div className="flex items-center gap-2">
                                        <span className="text-[9px] font-bold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">{p.count} Trx</span>
                                        {!isZero && <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">Avg: Rp {(p.avg/1000).toFixed(0)}K</span>}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <p className={cn("text-sm font-black", isZero ? "text-gray-400" : "text-purple-700")}>
                                      Rp {p.vol.toLocaleString('id-ID')}
                                    </p>
                                  </div>
                                </div>
                                
                                {/* Progress Bar Contribution */}
                                {!isZero && (
                                  <div className="relative pt-1">
                                    <div className="flex mb-1 items-center justify-between">
                                      <span className="text-[8px] font-bold text-purple-400 uppercase tracking-widest">Kontribusi Omzet Toko</span>
                                      <span className="text-[9px] font-black text-purple-600">{p.contribution.toFixed(1)}%</span>
                                    </div>
                                    <div className="overflow-hidden h-1.5 flex rounded-full bg-purple-50">
                                      <div 
                                        style={{ width: `${p.contribution}%` }} 
                                        className="shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center bg-purple-500 rounded-full"
                                      ></div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })()}
                </div>
              )}

              {activeOwnerSubView === 'saldo' && (
                <div className="space-y-6">
                  {/* Form Tambah Modal */}
                  <div className="bg-emerald-50 p-5 rounded-[2rem] border border-emerald-100 shadow-sm">
                    <h4 className="text-[10px] font-black text-emerald-800 uppercase tracking-widest mb-4 flex items-center gap-2">
                      <i className="fa-solid fa-plus-circle"></i> Tambah Saldo Kasir
                    </h4>
                    <div className="space-y-4">
                      <div>
                        <label className="text-[9px] font-black text-emerald-600 uppercase mb-1 ml-1 block">Kategori Saldo</label>
                        <div className="relative">
                          <select 
                            value={ownerSaldoKategori}
                            onChange={e => setOwnerSaldoKategori(e.target.value)}
                            className="w-full bg-white border border-emerald-100 rounded-xl px-4 py-3 pr-10 text-xs font-black text-gray-900 outline-none appearance-none cursor-pointer"
                          >
                            <option value="Isi Saldo Bank">Saldo Bank (Plafon)</option>
                            <option value="Isi Modal Tunai Kasir">Modal Tunai Kasir</option>
                          </select>
                          <i className="fa-solid fa-chevron-down absolute right-4 top-1/2 -translate-y-1/2 text-[10px] text-emerald-400 pointer-events-none"></i>
                        </div>
                      </div>

                      <div>
                        <label className="text-[9px] font-black text-emerald-600 uppercase mb-1 ml-1 block">Pilih Kasir</label>
                        <div className="relative">
                          <select 
                            value={ownerSaldoKasirId}
                            onChange={e => setOwnerSaldoKasirId(e.target.value)}
                            className="w-full bg-white border border-emerald-100 rounded-xl px-4 py-3 pr-10 text-xs font-black text-gray-900 outline-none appearance-none cursor-pointer"
                          >
                            <option value="">-- Pilih Kasir --</option>
                            {Object.entries(props.kasirList).filter(([id]) => id !== 'owner').map(([id, acc]) => (
                              <option key={id} value={id}>{acc.name} ({id})</option>
                            ))}
                          </select>
                          <i className="fa-solid fa-chevron-down absolute right-4 top-1/2 -translate-y-1/2 text-[10px] text-emerald-400 pointer-events-none"></i>
                        </div>
                      </div>

                      <div>
                        <label className="text-[9px] font-black text-emerald-600 uppercase mb-1 ml-1 block">Nominal Saldo</label>
                        <input 
                          type="text"
                          inputMode="numeric"
                          placeholder="Contoh: 500.000"
                          value={ownerSaldoNominal}
                          onChange={e => setOwnerSaldoNominal(formatInputRupiah(e.target.value))}
                          className="w-full bg-white border border-emerald-100 rounded-xl px-4 py-3 text-xs font-black text-gray-900 outline-none"
                        />
                      </div>

                      <button 
                        onClick={() => {
                          const nominal = (ownerSaldoNominal.replace(/\./g, ''));
                          if (!ownerSaldoKasirId || !nominal || parseInt(nominal) <= 0) return props.showToast('Pilih kasir dan masukkan nominal yang valid');
                          props.onConfirm("TAMBAH SALDO", `Tambah ${ownerSaldoKategori} ${formatRupiah(parseInt(nominal))} ke kasir ${ownerSaldoKasirId}?`, () => {
                            props.handleOwnerTambahModal?.(ownerSaldoKasirId, parseInt(nominal), ownerSaldoKategori);
                            setOwnerSaldoNominal('');
                            setOwnerSaldoKasirId('');
                            props.showToast("Saldo berhasil ditambahkan");
                          });
                        }}
                        className="w-full bg-emerald-600 text-white font-black py-4 rounded-xl text-[10px] uppercase tracking-widest shadow-lg shadow-emerald-200 active:scale-95 transition-all"
                      >
                        Tambah Saldo Sekarang
                      </button>
                    </div>
                  </div>

                  {/* Ringkasan Modal Hari Ini */}
                  <div className="space-y-3 mt-8">
                    <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Riwayat Penambahan Saldo Hari Ini</h4>
                    {Object.entries(props.kasirList).filter(([id]) => id !== 'owner').map(([id, acc]) => {
                      const today = getLocalDateString();
                      const modalHariIni = props.transactions
                        .filter(t => t.kasir_id === id && t.kategori.startsWith('Isi ') && t.timestamp.startsWith(today))
                        .reduce((sum, t) => sum + t.nominal, 0);

                      return (
                        <div key={id} className="bg-white border border-gray-100 p-4 rounded-2xl flex justify-between items-center shadow-sm">
                          <div>
                            <p className="text-xs font-black text-gray-800">{acc.name}</p>
                            <p className="text-[9px] text-gray-400 font-bold uppercase tracking-tighter">ID: {id}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-[13px] font-black text-emerald-600">{formatRupiah(modalHariIni)}</p>
                            <p className="text-[8px] text-gray-400 font-bold uppercase tracking-tighter">Total Saldo Ditambahkan</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {activeOwnerSubView === 'catatan' && (
                <CatatanPanel
                  showToast={props.showToast}
                  onConfirm={props.onConfirm}
                  activeStoreId={currentTargetStoreId}
                  isPc={props.isPc}
                  storeLabel={storeLabel || props.storeName}
                />
              )}
              {activeOwnerSubView === 'profit' && (
                <NotificationLogPanel
                  activeStoreId={currentTargetStoreId}
                  showToast={props.showToast}
                  onConfirm={props.onConfirm}
                  bonusKasirList={bonusKasirList}
                  ownerLateKasirs={ownerLateKasirs}
                  auditHistory={auditHistory}
                  onViewAuditDetail={handleViewAuditDetail}
                />
              )}
                  </div>
                </div>
              );
            })()}
          </div>
        );
      })()}

      {props.kasirRole !== 'owner' && (
        <div className="px-0 mb-4">
          <TransactionForm 
            onSave={props.handleSimpanTransaksi}
            isSaving={props.isSaving}
            presets={props.presets}
            onOpenVoucherJualCepat={() => {
              props.setActiveView('view-paket-data-quick-sale');
            }}
            onOpenRiwayatDetail={(tx) => {
              props.setActiveView('view-transaksi');
              setTimeout(() => {
                window.dispatchEvent(new CustomEvent('openRiwayatDetail', { detail: tx.id }));
              }, 300);
            }}
            activeStoreId={props.activeStoreId === 'all' ? (props.pantauStoreId !== 'all' ? props.pantauStoreId : undefined) : props.activeStoreId}
            adminRules={props.adminRules}
            walletMode={berandaWalletMode}
            onOpenWalletModal={() => {
              if (berandaWalletMode) {
                setShowWalletBreakdownModal(true)
              } else {
                props.setActiveView('view-isi-saldo')
              }
            }}
            onOpenClosingModal={() => {
              if (props.onJurnalClick) {
                props.setActiveView('view-laporan')
                props.onJurnalClick()
              } else {
                props.setActiveView('view-laporan')
              }
            }}
          />
          {props.kasirRole === 'owner' && (
            <PengaturanPanel 
              transactions={props.transactions} 
              absensiList={props.absensiList} 
              storeName={props.storeName} 
              showToast={props.showToast}
              onConfirm={props.onConfirm}
              activeStoreId={props.activeStoreId === 'all' ? (props.pantauStoreId || 'all') : (props.activeStoreId || 'all')}
              onSaveCashierSelf={props.onSaveCashierSelf}
              kasirList={props.kasirList}
              userId={props.userId}
              googleEmail={props.googleEmail}
              stores={props.stores}
              onUploadToCloud={props.onUploadToCloud}
              onDownloadFromCloud={props.onDownloadFromCloud}
              onOpenCustomAplikasi={() => {
                sessionStorage.setItem('alphaPro_otomatis_tab', 'tombol')
                props.setActiveView('view-otomatis')
              }}
            />
          )}
        </div>
      )}
      {props.kasirRole === 'owner' && !isOwnerSubView && (
        <div className="px-1.5 mb-6">
          <div className="relative overflow-hidden bg-gradient-to-br from-blue-600 via-indigo-700 to-blue-900 rounded-3xl p-4 shadow-lg shadow-blue-900/20 group">
            {/* Background Ornaments */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16 blur-2xl"></div>
            
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white/10 backdrop-blur-md rounded-xl flex items-center justify-center text-white border border-white/20 shadow-inner group-hover:scale-105 transition-transform duration-500">
                    <i className="fa-solid fa-crown text-lg text-amber-400 drop-shadow-md"></i>
                  </div>
                  <div>
                    <h3 className="text-base font-black text-white tracking-tight leading-none">Owner Control</h3>
                    <p className="text-[8px] text-blue-100/70 font-black uppercase tracking-widest mt-1">{props.storeName}</p>
                  </div>
                </div>

                {/* Filter Kasir Selector - Conditional */}
                {showBerandaKasirFilter && (
                  <div className="relative z-50">
                    <select 
                      value={props.filterKasir || 'Semua'}
                      onChange={(e) => props.setFilterKasir && props.setFilterKasir(e.target.value)}
                      className="appearance-none bg-white/10 backdrop-blur-md border border-white/20 text-white text-[8px] font-black py-1.5 pl-2.5 pr-6 rounded-lg outline-none cursor-pointer hover:bg-white/20 transition-all uppercase tracking-widest relative z-50 max-w-[80px]"
                    >
                      <option value="Semua" className="text-gray-900">Semua</option>
                      {Object.entries(props.kasirList).filter(([id]) => id !== 'owner').map(([id, acc]) => (
                        <option key={id} value={id} className="text-gray-900">{acc.name}</option>
                      ))}
                    </select>
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-white/50 text-[7px] z-10">
                      <i className="fa-solid fa-chevron-down"></i>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="bg-white/10 backdrop-blur-md border border-white/10 p-2.5 rounded-xl hover:bg-white/15 transition-all cursor-default">
                  <p className="text-[7px] font-black text-blue-200/80 uppercase tracking-widest mb-0.5">Volume</p>
                  <p className="text-[11px] font-black text-white tabular-nums leading-tight">{formatRupiah(ownerTotalVolume)}</p>
                </div>
                <div className="bg-white/10 backdrop-blur-md border border-white/10 p-2.5 rounded-xl hover:bg-white/15 transition-all cursor-default">
                  <p className="text-[7px] font-black text-emerald-300 uppercase tracking-widest mb-0.5">Profit</p>
                  <p className="text-[11px] font-black text-emerald-400 tabular-nums leading-tight">{formatRupiah(ownerTotalAdmin)}</p>
                </div>
                <div className="bg-white/10 backdrop-blur-md border border-white/10 p-2.5 rounded-xl hover:bg-white/15 transition-all cursor-default">
                  <p className="text-[7px] font-black text-amber-300 uppercase tracking-widest mb-0.5">Items</p>
                  <p className="text-[11px] font-black text-amber-400 tabular-nums leading-tight">{ownerTotalTrx}</p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span className="text-[8px] font-black text-blue-100/60 uppercase tracking-widest">Sistem Online</span>
                </div>
                <span className="text-[7px] font-black text-white/40 uppercase tracking-widest">v{APP_VERSION} Premium</span>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="px-1.5 mb-3">
        <div className="bg-white border border-gray-300 rounded-xl p-2 shadow-sm mb-2">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-white">
              <i className="fa-solid fa-bolt text-[10px]"></i>
            </div>
            <div>
              <p className="text-[10px] text-black font-black uppercase tracking-tighter">TERAKHIR</p>
              <p className="text-[12px] font-black text-black leading-none mt-0.5">
                {props.lastTx ? (() => {
                  const p = parseTransactionDetails(props.lastTx, ownerCustomLabels);
                  return `${p.baris1Judul} (${p.baris2Sub}) • ${formatRupiah(props.lastTx.nominal)}`;
                })() : 'Belum ada'}
              </p>
            </div>
          </div>
        </div>
        
        <div className="flex justify-between items-center mb-1.5 px-0.5">
          <h3 className="font-black text-black text-[12px] uppercase tracking-tighter">RINGKASAN HARI INI</h3>
          <button onClick={() => props.setActiveView('view-transaksi')} className="text-[11px] text-blue-700 font-black uppercase tracking-tighter border-b border-blue-700 leading-none">LIHAT SEMUA</button>
        </div>

        {/* PROGRESS BAR TARGET TRX UNTUK KASIR */}
        {props.kasirRole !== 'owner' && (() => {
          const target = Number(props.kasirList[props.username]?.targetTrx || financialSettings?.defaultTargetTrx || 0);
          if (target > 0) {
            const pct = Math.min(Math.round((ownerTotalTrx / target) * 100), 100);
            const isCompleted = pct >= 100;
            return (
              <div className="bg-white border border-gray-200 rounded-xl p-3 shadow-sm mb-3">
                <div className="flex justify-between items-center mb-1.5">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                    <i className="fa-solid fa-bullseye text-blue-500"></i> Target Hari Ini
                  </p>
                  {isCompleted ? (
                    <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md flex items-center gap-1">
                      <i className="fa-solid fa-check-circle"></i> Tercapai!
                    </span>
                  ) : (
                    <p className="text-[10px] font-black text-slate-800 tabular-nums">{ownerTotalTrx} / {target} TRX</p>
                  )}
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div 
                    className={cn(
                      "h-full rounded-full transition-all duration-1000",
                      isCompleted ? "bg-emerald-500" : pct >= 70 ? "bg-amber-400" : "bg-blue-500"
                    )}
                    style={{ width: `${pct}%` }}
                  ></div>
                </div>
              </div>
            );
          }
          return null;
        })()}
        
        <SummaryCards 
          totalTransactions={ownerTotalTrx}
          totalVolume={ownerTotalVolume}
          totalAdmin={ownerTotalAdmin}
        />
      </div>
    </div>
  )
}

export default BerandaView
