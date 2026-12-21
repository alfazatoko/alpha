import React, { useState, useEffect } from 'react'
import { GlobalHeader } from '../components/GlobalHeader';
import { cn, compressImage, getShiftInfo, getActiveShifts, APP_VERSION } from '../lib/utils'
import { supabase } from '../lib/supabase'
import { AUDIO_PRESETS, playPresetSound, preloadTransactionSound } from '../lib/audioManager'
import { 
  printThermalReceipt, 
  formatReceiptCenter, 
  formatReceiptDivider, 
  formatReceiptRow,
  connectBluetoothPrinter, 
  writeBluetoothData, 
  disconnectBluetooth, 
  getStoredPrinterMac, 
  setStoredPrinterMac, 
  getStoredPrinterName, 
  setStoredPrinterName, 
  clearStoredPrinter, 
  isAndroidBridgeAvailable 
} from '../lib/printerService'

interface AkunViewProps {
  active: boolean
  isPc?: boolean
  kasirName?: string
  kasirRole?: string
  onLogout?: () => void
  onRequestLogout?: () => void
  runningTexts?: string[]
  mainAnnouncement?: string
  onSaveRunningTexts?: (texts: string[]) => void
  onSaveMainAnnouncement?: (text: string) => void
  promoBanners?: string[]
  onSavePromoBanners?: (banners: string[]) => void
  storeName?: string
  storeSubtext?: string
  storePhoto?: string
  onSaveStoreName?: (v: string) => void
  onSaveStoreSubtext?: (v: string) => void
  onSaveStorePhoto?: (v: string) => void
  setActiveView?: (v: string) => void
  setIsSidePanelOpen?: (v: boolean) => void
  googleEmail?: string
  googleUid?: string
  onUploadToCloud?: () => Promise<void>
  onDownloadFromCloud?: (silent?: boolean) => Promise<void>
  onConfirm?: (title: string, message: string, onConfirm: () => void) => void
  currentUsername?: string
  kasirList?: Record<string, any>
  onSaveCashierSelf?: (username: string, updatedAccount: { name: string, pin: string, alamat?: string, tempatLahir?: string, tanggalLahir?: string, avatar?: string, [key: string]: any }) => Promise<void>
  activeStoreId?: string | 'all'
  stores?: { id: string; name: string; subtext?: string }[]
  transactions?: any[]
  forceTab?: string
  absensiList?: any[]
  financialSettings?: Record<string, string>
  onSaveFinancial?: (settings: Record<string, string>) => void
}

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


function calculateAttendanceStats(username: string, cashierName: string, joinDateStr: string, absensiList: any[], activeStoreId: string) {
  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth(); // 0-indexed
  const todayDate = today.getDate();
  const todayDateStr = today.toLocaleDateString('en-CA');

  // Read izin list from localStorage
  let izinList: any[] = [];
  try {
    const saved = localStorage.getItem(`alphaPro_${activeStoreId}_catatanIzin`);
    if (saved) {
      izinList = JSON.parse(saved);
    }
  } catch (e) {
    console.error('Failed to parse izin', e);
  }

  // Helper pencocokan kasir tahan case-sensitivity dan nama kolom database
  const uLower = (username || '').toLowerCase().trim();
  const nLower = (cashierName || '').toLowerCase().trim();
  const matchCashier = (a: any) => {
    const aUser = (a.username || '').toLowerCase().trim();
    const aNama = (a.nama || a.nama_kasir || '').toLowerCase().trim();
    return (
      (uLower && aUser === uLower) ||
      (nLower && aNama === nLower) ||
      (nLower && aUser === nLower) ||
      (uLower && aNama === uLower)
    );
  };

  // Cek apakah kasir sudah ada data absen hari ini
  const hasAbsenToday = (absensiList || []).some(
    a => matchCashier(a) && a.tanggal === todayDateStr
  );

  // Jika hari ini belum absen, batas hari yang sudah selesai diringkas sampai kemarin (todayDate - 1)
  const limitDay = hasAbsenToday ? todayDate : Math.max(0, todayDate - 1);

  let hadir = 0;
  let izin = 0;
  let tidakAbsen = 0;

  // Loop from day 1 to limitDay of the current month
  for (let day = 1; day <= limitDay; day++) {
    const date = new Date(currentYear, currentMonth, day);
    const dateStr = date.toLocaleDateString('en-CA'); // YYYY-MM-DD

    // If they joined after this date, skip
    if (joinDateStr) {
      const joinDate = new Date(joinDateStr);
      joinDate.setHours(0,0,0,0);
      const testDate = new Date(date);
      testDate.setHours(0,0,0,0);
      if (testDate < joinDate) {
        continue;
      }
    }

    // Check check-in
    const hasAbsen = (absensiList || []).some(
      a => matchCashier(a) && a.tanggal === dateStr
    );

    if (hasAbsen) {
      hadir++;
    } else {
      // Check if they had izin
      const hasIzin = izinList.some(
        iz => (iz.nama === username || iz.nama === cashierName) && iz.tanggal === dateStr
      );

      if (hasIzin) {
        izin++;
      } else {
        tidakAbsen++;
      }
    }
  }

  return { hadir, izin, tidakAbsen };
}

const AkunView: React.FC<AkunViewProps> = (props) => {
  const [currentTime, setCurrentTime] = useState(new Date())

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const dayName = currentTime.toLocaleDateString('id-ID', { weekday: 'long' })
  const fullDate = currentTime.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
  const clockStr = currentTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

  const [activeTab, setActiveTab] = useState(props.kasirRole === 'owner' ? 'profil' : 'kasirSelf')
  const [openCategory, setOpenCategory] = useState<string | null>(null)

  useEffect(() => {
    const targetCat = localStorage.getItem('open_akun_category');
    const targetTab = localStorage.getItem('open_akun_tab');
    if (targetCat || targetTab) {
      if (targetTab) setActiveTab(targetTab);
      if (targetCat) setOpenCategory(targetCat);
      localStorage.removeItem('open_akun_category');
      localStorage.removeItem('open_akun_tab');
      return;
    }

    if (props.forceTab) {
      setActiveTab(props.forceTab)
      setOpenCategory(props.forceTab)
    } else {
      setActiveTab(props.kasirRole === 'owner' ? 'profil' : 'kasirSelf')
    }
  }, [props.kasirRole, props.forceTab, props.active])

  const getTabColorClasses = (color: string, isActive: boolean) => {
    if (isActive) return "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-md"
    switch (color) {
      case 'emerald': return 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400'
      case 'amber': return 'bg-amber-50 text-amber-600 dark:bg-amber-950/20 dark:text-amber-400'
      case 'blue': return 'bg-blue-50 text-blue-600 dark:bg-blue-950/20 dark:text-blue-400'
      case 'orange': return 'bg-orange-50 text-orange-600 dark:bg-orange-950/20 dark:text-orange-400'
      case 'indigo': return 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/20 dark:text-indigo-400'
      case 'red': return 'bg-red-50 text-red-600 dark:bg-red-950/20 dark:text-red-400'
      case 'purple': return 'bg-purple-50 text-purple-600 dark:bg-purple-950/20 dark:text-purple-400'
      default: return 'bg-slate-50 text-slate-600 dark:bg-slate-900/20 dark:text-slate-400'
    }
  }

  const storageKeyPin = props.activeStoreId && props.activeStoreId !== 'all' ? `alphaPro_${props.activeStoreId}_isPinEnabled` : 'alphaPro_isPinEnabled'
  const storageKeyFilter = props.activeStoreId && props.activeStoreId !== 'all' ? `alphaPro_${props.activeStoreId}_showKasirFilter` : 'alphaPro_showKasirFilter'

  const [isPinEnabled, setIsPinEnabled] = useState(localStorage.getItem(storageKeyPin) !== 'false')

  useEffect(() => {
    setIsPinEnabled(localStorage.getItem(storageKeyPin) !== 'false')
  }, [storageKeyPin])

  // removed duplicated openCategory
  const [savedStatus, setSavedStatus] = useState(false)
  const [settingToastMsg, setSettingToastMsg] = useState<string | null>(null)
  const settingToastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  const notifySettingSaved = (msg: string) => {
    setSettingToastMsg(msg)
    setSavedStatus(true)
    if (settingToastTimerRef.current) clearTimeout(settingToastTimerRef.current)
    settingToastTimerRef.current = setTimeout(() => {
      setSettingToastMsg(null)
      setSavedStatus(false)
    }, 3200)
  }

  useEffect(() => {
    return () => {
      if (settingToastTimerRef.current) clearTimeout(settingToastTimerRef.current)
    }
  }, [])

  const openOtomatisTab = (tab: 'teks' | 'admin' | 'fee' | 'tombol') => {
    sessionStorage.setItem('alphaPro_otomatis_return_view', 'view-akun');
    sessionStorage.setItem('alphaPro_otomatis_tab', tab);
    window.dispatchEvent(new CustomEvent('open-otomatis-tab', { detail: tab }));
    props.setActiveView?.('view-otomatis');
  }

  const renderSettingSavedToast = () => {
    if (!settingToastMsg) return null
    return (
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] w-[92%] max-w-sm pointer-events-none animate-in fade-in slide-in-from-top-3 duration-200">
        <div className="bg-emerald-600 text-white px-4 py-3 rounded-2xl shadow-xl shadow-emerald-600/30 border border-emerald-400/50 flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center shrink-0">
            <i className="fa-solid fa-check text-xs"></i>
          </div>
          <div className="min-w-0">
            <p className="text-[9px] font-black uppercase tracking-widest text-emerald-100 leading-none">
              Perubahan Tersimpan
            </p>
            <p className="text-xs font-black text-white leading-snug mt-0.5 truncate">
              {settingToastMsg}
            </p>
          </div>
        </div>
      </div>
    )
  }
  const [isCloudLoading, setIsCloudLoading] = useState(false)
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(() => {
    try { return localStorage.getItem('alpha_last_sync_time'); } catch { return null; }
  });
  const [dbStatus, setDbStatus] = useState<'checking' | 'connected' | 'disconnected'>('checking');
  const [dbPingTime, setDbPingTime] = useState<number | null>(null);

  const checkDatabaseConnection = async (showNotification = false) => {
    try {
      setDbStatus('checking');
      const start = performance.now();
      const { error } = await supabase.from('transactions').select('id', { count: 'exact', head: true }).limit(1);
      const ping = Math.round(performance.now() - start);
      if (error) throw error;
      setDbStatus('connected');
      setDbPingTime(ping);
      if (showNotification) alert(`Koneksi Database Normal!\nStatus: Online & Terhubung\nPing: ${ping}ms`);
    } catch (err: any) {
      console.warn("Database connection check:", err);
      setDbStatus('disconnected');
      setDbPingTime(null);
      if (showNotification) alert(`Koneksi Database Terputus / Offline:\n${err.message || 'Tidak dapat menghubungi server Supabase.'}`);
    }
  };

  useEffect(() => {
    checkDatabaseConnection();
  }, []);

  const handleTestPrint = async () => {
    const text = formatReceiptCenter('TES CETAK THERMAL BERHASIL') + '\n'
      + formatReceiptCenter(props.storeName || 'TOKO SAYA') + '\n'
      + formatReceiptDivider() + '\n'
      + 'Waktu : ' + new Date().toLocaleDateString('id-ID') + ' ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + '\n'
      + 'Driver: ESC/POS Thermal 32 Kolom\n'
      + 'Status: Koneksi Normal & Siap Pakai\n'
      + formatReceiptDivider() + '\n'
      + formatReceiptCenter('ALFAZA POS SYSTEM') + '\n\n\n';
    
    await printThermalReceipt(text);
  };

  // State for cashier self-edit
  const [editKasirName, setEditKasirName] = useState('')
  const [editKasirPin, setEditKasirPin] = useState('')
  const [editKasirAlamat, setEditKasirAlamat] = useState('')
  const [editKasirTempatLahir, setEditKasirTempatLahir] = useState('')
  const [editKasirTanggalLahir, setEditKasirTanggalLahir] = useState('')
  const [editKasirAvatar, setEditKasirAvatar] = useState('')
  const [showKasirPin, setShowKasirPin] = useState(true)

  // State untuk Zoom, Drag & Crop Avatar
  const [showAvatarEditor, setShowAvatarEditor] = useState(false)
  const [avatarEditorSrc, setAvatarEditorSrc] = useState('')
  const [editorZoom, setEditorZoom] = useState(1)
  const [editorOffset, setEditorOffset] = useState({ x: 0, y: 0 })
  const [isDraggingEditor, setIsDraggingEditor] = useState(false)
  const [dragStartEditor, setDragStartEditor] = useState({ x: 0, y: 0 })

  // State untuk perbesar avatar karyawan di sisi Owner
  const [showKaryawanAvatarZoom, setShowKaryawanAvatarZoom] = useState(false)
  const [karyawanAvatarZoomSrc, setKaryawanAvatarZoomSrc] = useState('')

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDraggingEditor(true)
    setDragStartEditor({ x: e.clientX - editorOffset.x, y: e.clientY - editorOffset.y })
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDraggingEditor) return
    const newX = e.clientX - dragStartEditor.x
    const newY = e.clientY - dragStartEditor.y
    setEditorOffset({ x: newX, y: newY })
  }

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDraggingEditor(false)
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch (err) {}
  }

  const handleSaveCroppedImage = () => {
    if (!avatarEditorSrc) return
    const img = new Image()
    img.src = avatarEditorSrc
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 400
      canvas.height = 400
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.clearRect(0, 0, 400, 400)
        ctx.beginPath()
        ctx.arc(200, 200, 200, 0, Math.PI * 2)
        ctx.clip()

        // Wadah preview adalah 256x256. Kita konversi ke canvas 400x400
        const scaleFactor = 400 / 256
        // Tarik gambar dengan transform zoom & offset
        // Center dari canvas adalah 200, 200. Center dari preview adalah 128, 128
        const cx = 200 + (editorOffset.x * scaleFactor)
        const cy = 200 + (editorOffset.y * scaleFactor)
        const size = 400 * editorZoom
        
        ctx.drawImage(img, cx - size/2, cy - size/2, size, size)
        
        const base64 = canvas.toDataURL('image/jpeg', 0.85)
        setEditKasirAvatar(base64)
        setShowAvatarEditor(false)
      }
    }
  }

  // State for owner managing karyawans
  const [showProfilPanel, setShowProfilPanel] = useState(false)
  const [showSelfLateHistory, setShowSelfLateHistory] = useState(false)
  const [showEditProfilPanel, setShowEditProfilPanel] = useState(false)
  const [selectedKaryawan, setSelectedKaryawan] = useState<string | null>(null)
  const [editKaryawanGaji, setEditKaryawanGaji] = useState('')
  const [editKaryawanJoin, setEditKaryawanJoin] = useState('')
  const [editKaryawanOff, setEditKaryawanOff] = useState('')
  const [editKaryawanCatatan, setEditKaryawanCatatan] = useState('')
  const [showPaymentForm, setShowPaymentForm] = useState(false)
  const [isEditingJoinDate, setIsEditingJoinDate] = useState(false)
  const [paymentType, setPaymentType] = useState<'gaji' | 'bonus'>('gaji')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentNote, setPaymentNote] = useState('')
  const [isEditingFinancialStart, setIsEditingFinancialStart] = useState(false)


  // State untuk edit PIN Owner
  const [ownerPinOld, setOwnerPinOld] = useState('')
  const [ownerPinNew, setOwnerPinNew] = useState('')
  const [ownerPinConfirm, setOwnerPinConfirm] = useState('')
  const [showOwnerPin, setShowOwnerPin] = useState(true)

  // State untuk Kredensial Cloud (Password Owner)
  const [cloudPasswordInput, setCloudPasswordInput] = useState('')
  const [cloudPasswordConfirm, setCloudPasswordConfirm] = useState('')
  const [showCloudPass, setShowCloudPass] = useState(false)
  const [isSavingCloudAuth, setIsSavingCloudAuth] = useState(false)
  const [openSecuritySub, setOpenSecuritySub] = useState<string | null>(null)

  const handleSaveCloudAuth = async () => {
    if (!cloudPasswordInput) {
      alert('Silakan masukkan password baru yang ingin diatur.');
      return;
    }

    if (cloudPasswordInput.length < 6) {
      alert('Password minimal harus 6 karakter!');
      return;
    }
    if (cloudPasswordInput !== cloudPasswordConfirm) {
      alert('Konfirmasi password tidak cocok!');
      return;
    }

    try {
      setIsSavingCloudAuth(true);
      const { error } = await supabase.auth.updateUser({
        password: cloudPasswordInput
      });
      if (error) throw error;

      alert('Password login Cloud berhasil dibuat/diperbarui! Anda sekarang dapat masuk menggunakan email Google Anda dan password ini di halaman depan aplikasi.');
      
      setCloudPasswordInput('');
      setCloudPasswordConfirm('');
      notifySettingSaved('Password login Cloud berhasil diperbarui!');
    } catch (err: any) {
      alert('Gagal memperbarui password: ' + (err.message || 'Terjadi kesalahan'));
    } finally {
      setIsSavingCloudAuth(false);
    }
  };

  // State untuk PIN Darurat (Ambil Alih Stok)
  const takeoverPinKey = props.activeStoreId && props.activeStoreId !== 'all'
    ? `alphaPro_${props.activeStoreId}_takeoverPin`
    : 'alphaPro_takeoverPin'
  const [takeoverPinValue, setTakeoverPinValue] = useState(() => {
    try { return localStorage.getItem(takeoverPinKey) || '1234'; } catch { return '1234'; }
  })
  const [takeoverPinInput, setTakeoverPinInput] = useState('')
  const [takeoverPinConfirmInput, setTakeoverPinConfirmInput] = useState('')
  const [showTakeoverPinField, setShowTakeoverPinField] = useState(false)
  const [takeoverPinSaved, setTakeoverPinSaved] = useState(false)

  useEffect(() => {
    try {
      setTakeoverPinValue(localStorage.getItem(takeoverPinKey) || '1234');
    } catch {
      setTakeoverPinValue('1234');
    }
  }, [takeoverPinKey]);

  // States for Native Bluetooth via Capacitor / WebAppPrinter
  const [btMacAddress, setBtMacAddress] = useState<string | null>(getStoredPrinterMac);
  const [btPrinterName, setBtPrinterName] = useState<string | null>(getStoredPrinterName);
  const [btConnecting, setBtConnecting] = useState(false);
  const [pairedDevices, setPairedDevices] = useState<any[]>([]);
  const [isScanningBt, setIsScanningBt] = useState(false);
  const [autoPrintGaji, setAutoPrintGaji] = useState(() => localStorage.getItem('auto_print_gaji') === 'true');

  // Sinkronisasi info printer saat komponen aktif
  useEffect(() => {
    const mac = getStoredPrinterMac();
    const name = getStoredPrinterName();
    if (mac !== btMacAddress) setBtMacAddress(mac);
    if (name !== btPrinterName) setBtPrinterName(name);
  }, []);

  const requestBluetoothPermissions = (callback: () => void, errorCallback: (err: string) => void) => {
    const permissions = (window as any).cordova?.plugins?.permissions;
    if (!permissions) {
      callback();
      return;
    }
    const permsToRequest = [
      permissions.BLUETOOTH_CONNECT || "android.permission.BLUETOOTH_CONNECT",
      permissions.BLUETOOTH_SCAN || "android.permission.BLUETOOTH_SCAN",
      permissions.ACCESS_FINE_LOCATION || "android.permission.ACCESS_FINE_LOCATION",
      permissions.ACCESS_COARSE_LOCATION || "android.permission.ACCESS_COARSE_LOCATION"
    ];

    permissions.requestPermissions(permsToRequest, (status: any) => {
      callback();
    }, () => callback());
  };

  const scanBluetoothDevices = async () => {
    if ((window as any).bluetoothSerial) {
      setIsScanningBt(true);
      requestBluetoothPermissions(() => {
        (window as any).bluetoothSerial.list(
          (devices: any[]) => {
            setPairedDevices(devices);
            setIsScanningBt(false);
          },
          (error: any) => {
            alert('Gagal mengambil daftar Bluetooth: ' + error);
            setIsScanningBt(false);
          }
        );
      }, (err) => {
        alert(err);
        setIsScanningBt(false);
      });
    } else if ((navigator as any).bluetooth) {
      try {
        setIsScanningBt(true);
        const device = await (navigator as any).bluetooth.requestDevice({
          acceptAllDevices: true,
          optionalServices: [
            '000018f0-0000-1000-8000-00805f9b34fb',
            'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
            '49535343-fe7d-4ae5-8fa9-9fafd205e455'
          ]
        });
        
        const printerName = device.name || 'Web Bluetooth Printer';
        const printerMac = device.name || device.id || 'web_bt_printer';
        setBtMacAddress(printerMac);
        setBtPrinterName(printerName);
        setStoredPrinterMac(printerMac);
        setStoredPrinterName(printerName);
        localStorage.setItem('use_web_bluetooth', 'true');
        notifySettingSaved(`Printer "${printerName}" berhasil disimpan!`);
      } catch (error: any) {
        alert('Gagal memilih printer: ' + error.message);
      } finally {
        setIsScanningBt(false);
      }
    } else {
      alert('Bluetooth tidak didukung di perangkat atau browser ini.');
    }
  };

  const pairAndSavePrinter = async (device: any) => {
    const mac = typeof device === 'string' ? device : device.address;
    const name = typeof device === 'string' ? 'Printer Thermal' : (device.name || 'Printer Thermal');
    setBtConnecting(true);

    try {
      const ok = await connectBluetoothPrinter(mac, 5000);
      if (ok) {
        let testReceipt = '';
        testReceipt += formatReceiptCenter(props.storeName || 'ALFAZA CELL') + '\n';
        testReceipt += formatReceiptCenter('KONEKSI PRINTER BERHASIL') + '\n';
        testReceipt += formatReceiptDivider('=') + '\n';
        testReceipt += formatReceiptRow('Status', 'SIAP PAKAI') + '\n';
        testReceipt += formatReceiptRow('Device', name.substring(0, 16)) + '\n';
        testReceipt += formatReceiptRow('MAC', mac) + '\n';
        testReceipt += formatReceiptDivider('-') + '\n';
        testReceipt += formatReceiptCenter('Mode Pintar On-Demand:') + '\n';
        testReceipt += formatReceiptCenter('Otomatis Konek Saat Cetak') + '\n\n\n';

        await writeBluetoothData(testReceipt);
        await new Promise((r) => setTimeout(r, 700));
        await disconnectBluetooth();

        setStoredPrinterMac(mac);
        setStoredPrinterName(name);
        setBtMacAddress(mac);
        setBtPrinterName(name);
        setPairedDevices([]);
        notifySettingSaved(`Printer "${name}" berhasil disambungkan & disimpan!`);
        alert(`Printer "${name}" berhasil disandingkan!\n\nStruk tes telah dicetak. Printer kini otomatis aktif saat tombol cetak ditekan di kasir.`);
      } else {
        const confirmSave = confirm(`Printer tidak merespons dalam 5 detik.\nPastikan printer menyala.\n\nApakah tetap ingin menyimpan printer ini (${name})?`);
        if (confirmSave) {
          setStoredPrinterMac(mac);
          setStoredPrinterName(name);
          setBtMacAddress(mac);
          setBtPrinterName(name);
          setPairedDevices([]);
          notifySettingSaved(`Printer "${name}" berhasil disimpan!`);
        }
      }
    } catch (e: any) {
      alert('Error koneksi printer: ' + (e?.message || e));
    } finally {
      setBtConnecting(false);
    }
  };

  const handleForgetPrinter = () => {
    if (confirm('Lupakan printer ini dari aplikasi? Anda dapat menyandingkan printer lain setelah ini.')) {
      clearStoredPrinter();
      setBtMacAddress(null);
      setBtPrinterName(null);
      notifySettingSaved('Data printer Bluetooth berhasil dihapus!');
    }
  };


  useEffect(() => {
    if (props.currentUsername && props.kasirList && props.kasirList[props.currentUsername]) {
      const data = props.kasirList[props.currentUsername];
      setEditKasirName(data.name || '')
      setEditKasirPin(data.pin || '')
      setEditKasirAlamat(data.alamat || '')
      setEditKasirTempatLahir(data.tempatLahir || '')
      setEditKasirTanggalLahir(data.tanggalLahir || '')
      setEditKasirAvatar(data.avatar || '')
    }
  }, [props.currentUsername, props.kasirList])

  // State for Financial Settings
  const defaultFinancial: Record<string, string> = { startDate: '', rentPeriod: 'bulanan', rentAmount: '', rentDueDate: '', electricityBill: '', wifiBill: '' }
  const [financialSettings, setFinancialSettings] = useState<Record<string, string>>(defaultFinancial)
  const [isEditingShift, setIsEditingShift] = useState(false)
  const [isEditingPesan, setIsEditingPesan] = useState(false)

  useEffect(() => {
    try {
      const key = props.activeStoreId && props.activeStoreId !== 'all' ? `alphaPro_${props.activeStoreId}_financial` : 'alphaPro_financial'
      const saved = localStorage.getItem(key)
      let parsed = {}
      if (saved) parsed = JSON.parse(saved)
      setFinancialSettings({ ...defaultFinancial, ...(props.financialSettings || {}), ...parsed })
    } catch (e) { console.error('Failed to load financial settings', e) }
  }, [props.activeStoreId, props.financialSettings])

  const handleSaveFinancial = (key: string, value: string) => {
    // Keamanan: Hanya Owner yang berhak menyimpan perubahan pengaturan shift & operasional
    if (props.kasirRole !== 'owner') return;

    const newSettings = { ...financialSettings, [key]: value, app_version: APP_VERSION, min_app_version: '1.3.2' }
    setFinancialSettings(newSettings)
    const storeKey = props.activeStoreId && props.activeStoreId !== 'all' ? `alphaPro_${props.activeStoreId}_financial` : 'alphaPro_financial'
    localStorage.setItem(storeKey, JSON.stringify(newSettings))
    // Sync online
    if (props.onSaveFinancial) {
      props.onSaveFinancial(newSettings)
    }
  }

  const handleSaveMultipleFinancial = (updates: Record<string, string>) => {
    // Keamanan: Hanya Owner yang berhak menyimpan perubahan pengaturan shift & operasional
    if (props.kasirRole !== 'owner') return;

    const newSettings = { ...financialSettings, ...updates, app_version: APP_VERSION, min_app_version: '1.3.2' }
    setFinancialSettings(newSettings)
    const storeKey = props.activeStoreId && props.activeStoreId !== 'all' ? `alphaPro_${props.activeStoreId}_financial` : 'alphaPro_financial'
    localStorage.setItem(storeKey, JSON.stringify(newSettings))
    if (props.onSaveFinancial) {
      props.onSaveFinancial(newSettings)
    }
  }

  // State for local smooth typing in Store Profile
  const [localStoreName, setLocalStoreName] = useState(props.storeName || '')
  const [localStoreSubtext, setLocalStoreSubtext] = useState(props.storeSubtext || '')

  useEffect(() => {
    setLocalStoreName(props.storeName || '')
  }, [props.storeName])

  useEffect(() => {
    setLocalStoreSubtext(props.storeSubtext || '')
  }, [props.storeSubtext])

  // State for local smooth typing in Promo Settings
  const [localMainAnnouncement, setLocalMainAnnouncement] = useState(props.mainAnnouncement || '')
  const [localRunningTextsText, setLocalRunningTextsText] = useState(() => {
    const texts = Array.isArray(props.runningTexts) ? props.runningTexts : Array(15).fill('')
    return texts.filter(t => t.trim() !== '').join('\n')
  })

  useEffect(() => {
    setLocalMainAnnouncement(props.mainAnnouncement || '')
  }, [props.mainAnnouncement])

  useEffect(() => {
    const texts = Array.isArray(props.runningTexts) ? props.runningTexts : Array(15).fill('')
    setLocalRunningTextsText(texts.filter(t => t.trim() !== '').join('\n'))
  }, [props.runningTexts])

  // State Promo Banners (1 - 5 foto promosi)
  const [localPromoBanners, setLocalPromoBanners] = useState<string[]>(props.promoBanners || [])
  const [isUploadingBanner, setIsUploadingBanner] = useState(false)

  useEffect(() => {
    if (props.promoBanners) {
      setLocalPromoBanners(props.promoBanners)
    }
  }, [props.promoBanners])

  // ── State untuk Banner Editor (Geser, Zoom & Crop Foto Banner) ──
  const [showBannerEditor, setShowBannerEditor] = useState(false)
  const [bannerEditorSrc, setBannerEditorSrc] = useState('')
  const [bannerEditorIndex, setBannerEditorIndex] = useState<number | null>(null)
  const [bannerEditorZoom, setBannerEditorZoom] = useState(1)
  const [bannerEditorOffset, setBannerEditorOffset] = useState({ x: 0, y: 0 })
  const [bannerInitialSize, setBannerInitialSize] = useState({ w: 336, h: 140 })
  const [isDraggingBannerEditor, setIsDraggingBannerEditor] = useState(false)
  const [dragStartBannerEditor, setDragStartBannerEditor] = useState({ x: 0, y: 0 })

  // ── Audio Settings State Per-Toko ──
  const [audioStoresList, setAudioStoresList] = useState<{ id: string; name: string; subtext?: string }[]>(() => {
    if (props.stores && props.stores.length > 0) return props.stores;
    try {
      const saved = localStorage.getItem('alphaPro_stores');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [selectedAudioStoreId, setSelectedAudioStoreId] = useState<string>(() => {
    if (props.activeStoreId && props.activeStoreId !== 'all') return props.activeStoreId;
    const pantau = localStorage.getItem('alphaPro_pantau_store_id');
    if (pantau && pantau !== 'all') return pantau;
    const act = localStorage.getItem('alphaPro_active_store_id');
    if (act && act !== 'all') return act;
    return '';
  });

  const [activeSoundPreset, setActiveSoundPreset] = useState<string>('ting');
  const [activeCustomAudioUrl, setActiveCustomAudioUrl] = useState<string | null>(null);
  const [audioSaveToast, setAudioSaveToast] = useState<string | null>(null);
  const [isPlayingSoundId, setIsPlayingSoundId] = useState<string | null>(null);

  useEffect(() => {
    if (props.stores && props.stores.length > 0) {
      setAudioStoresList(props.stores);
    } else if (props.googleUid) {
      supabase.from('stores').select('id, name, subtext').eq('user_id', props.googleUid).order('created_at', { ascending: true }).then(({ data }) => {
        if (data && data.length > 0) setAudioStoresList(data);
      });
    }
  }, [props.stores, props.googleUid]);

  useEffect(() => {
    if ((!selectedAudioStoreId || selectedAudioStoreId === 'all') && audioStoresList.length > 0) {
      setSelectedAudioStoreId(audioStoresList[0].id);
    }
  }, [audioStoresList, selectedAudioStoreId]);

  useEffect(() => {
    if (!selectedAudioStoreId || selectedAudioStoreId === 'all') return;

    let localPreset = 'ting';
    let localCustom: string | null = null;
    const saved = localStorage.getItem(`alphaPro_${selectedAudioStoreId}_audio_settings`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.transaction_sound_type) localPreset = parsed.transaction_sound_type;
        if (parsed.transaction_sound_url) localCustom = parsed.transaction_sound_url;
      } catch (e) {}
    }
    setActiveSoundPreset(localPreset);
    setActiveCustomAudioUrl(localCustom);

    supabase.from('store_settings').select('audio_settings').eq('store_id', selectedAudioStoreId).maybeSingle().then(({ data }) => {
      if (data?.audio_settings) {
        const s = data.audio_settings;
        const sPreset = s.transaction_sound_type || 'ting';
        const sCustom = s.transaction_sound_url || null;
        setActiveSoundPreset(sPreset);
        setActiveCustomAudioUrl(sCustom);
        localStorage.setItem(`alphaPro_${selectedAudioStoreId}_audio_settings`, JSON.stringify(s));
      }
    });
  }, [selectedAudioStoreId]);

  const handleSelectSoundPreset = async (presetId: string) => {
    if (!selectedAudioStoreId || selectedAudioStoreId === 'all') {
      alert('Pilih toko terlebih dahulu!');
      return;
    }

    setIsPlayingSoundId(presetId);
    playPresetSound(presetId);
    setTimeout(() => setIsPlayingSoundId(null), 1000);

    setActiveSoundPreset(presetId);

    try {
      const { data } = await supabase.from('store_settings').select('audio_settings').eq('store_id', selectedAudioStoreId).maybeSingle();
      const existing = data?.audio_settings || {};
      const updated = {
        ...existing,
        transaction_sound_type: presetId
      };

      await supabase.from('store_settings').upsert({
        store_id: selectedAudioStoreId,
        audio_settings: updated
      });

      localStorage.setItem(`alphaPro_${selectedAudioStoreId}_audio_settings`, JSON.stringify(updated));
      preloadTransactionSound(selectedAudioStoreId);

      const storeName = audioStoresList.find(s => s.id === selectedAudioStoreId)?.name || 'Toko';
      const presetObj = AUDIO_PRESETS.find(p => p.id === presetId);
      setAudioSaveToast(`Suara "${presetObj?.name || presetId}" aktif untuk ${storeName}!`);
      notifySettingSaved(`Suara "${presetObj?.name || presetId}" aktif untuk ${storeName}!`);
      setTimeout(() => setAudioSaveToast(null), 3000);
    } catch (err: any) {
      console.error('Failed to save audio setting:', err);
    }
  };

  const handleUploadCustomSound = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 250 * 1024) {
      alert('Ukuran file maksimal 250KB!');
      return;
    }
    if (!selectedAudioStoreId || selectedAudioStoreId === 'all') {
      alert('Pilih toko terlebih dahulu!');
      return;
    }

    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const base64Audio = ev.target?.result as string;
        setActiveCustomAudioUrl(base64Audio);
        setActiveSoundPreset('custom');

        playPresetSound('custom', base64Audio);

        const { data } = await supabase.from('store_settings').select('audio_settings').eq('store_id', selectedAudioStoreId).maybeSingle();
        const existing = data?.audio_settings || {};
        const updated = {
          ...existing,
          transaction_sound_type: 'custom',
          transaction_sound_url: base64Audio
        };

        await supabase.from('store_settings').upsert({
          store_id: selectedAudioStoreId,
          audio_settings: updated
        });

        localStorage.setItem(`alphaPro_${selectedAudioStoreId}_audio_settings`, JSON.stringify(updated));
        preloadTransactionSound(selectedAudioStoreId);

        const storeName = audioStoresList.find(s => s.id === selectedAudioStoreId)?.name || 'Toko';
        setAudioSaveToast(`Suara custom tersimpan untuk ${storeName}!`);
        notifySettingSaved(`Suara notifikasi custom tersimpan untuk ${storeName}!`);
        setTimeout(() => setAudioSaveToast(null), 3000);
      } catch (err: any) {
        console.error('Error saving custom audio:', err);
        alert('Gagal simpan audio: ' + err.message);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteCustomSound = async () => {
    if (!selectedAudioStoreId || selectedAudioStoreId === 'all') return;
    if (!confirm('Hapus suara custom dan gunakan suara bawaan (Ting Klasik)?')) return;

    try {
      setActiveCustomAudioUrl(null);
      setActiveSoundPreset('ting');
      playPresetSound('ting');

      const { data } = await supabase.from('store_settings').select('audio_settings').eq('store_id', selectedAudioStoreId).maybeSingle();
      const existing = { ...(data?.audio_settings || {}) };
      delete existing.transaction_sound_url;
      existing.transaction_sound_type = 'ting';

      await supabase.from('store_settings').upsert({
        store_id: selectedAudioStoreId,
        audio_settings: existing
      });

      localStorage.setItem(`alphaPro_${selectedAudioStoreId}_audio_settings`, JSON.stringify(existing));
      preloadTransactionSound(selectedAudioStoreId);

      setAudioSaveToast('Suara custom dihapus, kembali ke Ting Klasik.');
      setTimeout(() => setAudioSaveToast(null), 3000);
    } catch (err: any) {
      console.error('Error deleting custom audio:', err);
    }
  };

  const FRAME_W = 336
  const FRAME_H = 140

  const setupBannerEditorImage = (src: string, targetIndex: number | null) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.src = src
    img.onload = () => {
      const imgAspect = img.naturalWidth / img.naturalHeight
      const frameAspect = FRAME_W / FRAME_H
      let initW = FRAME_W
      let initH = FRAME_H
      if (imgAspect >= frameAspect) {
        initH = FRAME_H
        initW = FRAME_H * imgAspect
      } else {
        initW = FRAME_W
        initH = FRAME_W / imgAspect
      }
      setBannerInitialSize({ w: initW, h: initH })
      setBannerEditorSrc(src)
      setBannerEditorIndex(targetIndex)
      setBannerEditorZoom(1)
      setBannerEditorOffset({ x: 0, y: 0 })
      setShowBannerEditor(true)
    }
  }

  const startBannerUpload = (file: File, targetIndex: number | null) => {
    if (targetIndex === null && localPromoBanners.length >= 5) {
      alert('Maksimal 5 foto promosi.')
      return
    }
    const reader = new FileReader()
    reader.onload = (ev) => {
      const result = ev.target?.result as string
      if (result) {
        setupBannerEditorImage(result, targetIndex)
      }
    }
    reader.readAsDataURL(file)
  }

  const openBannerEditorForPosition = (index: number, imgUrl: string) => {
    setupBannerEditorImage(imgUrl, index)
  }

  const handleBannerPointerDown = (e: React.PointerEvent) => {
    setIsDraggingBannerEditor(true)
    setDragStartBannerEditor({ x: e.clientX - bannerEditorOffset.x, y: e.clientY - bannerEditorOffset.y })
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handleBannerPointerMove = (e: React.PointerEvent) => {
    if (!isDraggingBannerEditor) return
    const newX = e.clientX - dragStartBannerEditor.x
    const newY = e.clientY - dragStartBannerEditor.y
    setBannerEditorOffset({ x: newX, y: newY })
  }

  const handleBannerPointerUp = (e: React.PointerEvent) => {
    setIsDraggingBannerEditor(false)
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch (err) {}
  }

  const handleSaveBannerCropped = async () => {
    if (!bannerEditorSrc || isUploadingBanner) return
    setIsUploadingBanner(true)

    try {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.src = bannerEditorSrc

      await new Promise<void>((resolve, reject) => {
        if (img.complete && img.naturalWidth > 0) {
          resolve()
        } else {
          img.onload = () => resolve()
          img.onerror = () => reject(new Error('Gagal memuat gambar untuk di-crop'))
        }
      })

      // Canvas HD Banner: 1600 x 667 (Rasio 2.4 : 1, Tajam & Presisi di semua Layar HP & Tablet)
      const CANVAS_W = 1600
      const CANVAS_H = 667
      const canvas = document.createElement('canvas')
      canvas.width = CANVAS_W
      canvas.height = CANVAS_H
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas context 2D tidak tersedia')

      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'

      const ratio = CANVAS_W / FRAME_W
      const drawW = bannerInitialSize.w * bannerEditorZoom * ratio
      const drawH = bannerInitialSize.h * bannerEditorZoom * ratio
      const drawX = (CANVAS_W / 2) - (drawW / 2) + (bannerEditorOffset.x * ratio)
      const drawY = (CANVAS_H / 2) - (drawH / 2) + (bannerEditorOffset.y * ratio)

      ctx.fillStyle = '#020617'
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)
      ctx.drawImage(img, drawX, drawY, drawW, drawH)

      // Convert ke Blob WebP HD (Quality 0.88 - Resolusi sangat tajam, ukuran file ringan ~180KB)
      const blob: Blob = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => {
          if (b) resolve(b)
          else {
            canvas.toBlob((jpegBlob) => {
              if (jpegBlob) resolve(jpegBlob)
              else reject(new Error('Gagal memproses blob gambar HD'))
            }, 'image/jpeg', 0.88)
          }
        }, 'image/webp', 0.88)
      })

      const isWebp = blob.type === 'image/webp'
      const ext = isWebp ? 'webp' : 'jpg'
      const storeId = props.activeStoreId && props.activeStoreId !== 'all' ? props.activeStoreId : 'main'
      const fileName = `banners/banner_${storeId}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${ext}`

      // Upload file HD ke Supabase Storage (bucket pos-products yang sudah online dan aktif)
      const { error: uploadErr } = await supabase.storage
        .from('pos-products')
        .upload(fileName, blob, {
          upsert: true,
          contentType: blob.type || 'image/webp',
          cacheControl: '31536000'
        })

      if (uploadErr) throw uploadErr

      // Dapatkan Public CDN URL
      const { data: { publicUrl } } = supabase.storage
        .from('pos-products')
        .getPublicUrl(fileName)

      if (!publicUrl) throw new Error('Gagal mendapatkan URL publik banner dari Supabase')

      // Housekeeping: Jika menggantikan banner lama di pos-products/banners, bersihkan file lama
      if (bannerEditorIndex !== null && localPromoBanners[bannerEditorIndex]) {
        const oldUrl = localPromoBanners[bannerEditorIndex]
        if (oldUrl.includes('pos-products') && oldUrl.includes('banners/')) {
          const oldPath = oldUrl.split('/pos-products/')[1]
          if (oldPath) {
            supabase.storage.from('pos-products').remove([decodeURIComponent(oldPath)]).catch(() => {})
          }
        }
      }

      let updated: string[] = []
      if (bannerEditorIndex !== null) {
        updated = [...localPromoBanners]
        updated[bannerEditorIndex] = publicUrl
      } else {
        updated = [...localPromoBanners, publicUrl]
      }

      setLocalPromoBanners(updated)
      props.onSavePromoBanners?.(updated)
      setShowBannerEditor(false)
      notifySettingSaved('Banner promosi berhasil disimpan!')
    } catch (err: any) {
      console.error('Gagal simpan & upload banner HD:', err)
      alert('Gagal mengunggah foto banner HD ke Supabase: ' + (err.message || 'Error tidak diketahui'))
    } finally {
      setIsUploadingBanner(false)
    }
  }

  const handleDeletePromoBanner = (index: number) => {
    const doDelete = async () => {
      const targetUrl = localPromoBanners[index]
      if (targetUrl && targetUrl.includes('pos-products') && targetUrl.includes('banners/')) {
        const oldPath = targetUrl.split('/pos-products/')[1]
        if (oldPath) {
          supabase.storage.from('pos-products').remove([decodeURIComponent(oldPath)]).catch(() => {})
        }
      }
      const updated = localPromoBanners.filter((_, i) => i !== index)
      setLocalPromoBanners(updated)
      props.onSavePromoBanners?.(updated)
      notifySettingSaved('Foto banner promosi berhasil dihapus!')
    }
    if (props.onConfirm) {
      props.onConfirm(
        'HAPUS FOTO BANNER',
        `Apakah Anda yakin ingin menghapus foto promosi ke-${index + 1}?`,
        doDelete
      )
    } else {
      if (confirm(`Hapus foto promosi ke-${index + 1}?`)) {
        doDelete()
      }
    }
  }

  const renderPromoBannerManager = (isMobile: boolean) => (
    <div className={cn(
      "bg-white dark:bg-slate-800 rounded-3xl border shadow-sm transition-all",
      isMobile ? "p-4 border-orange-100 dark:border-slate-700 mb-2" : "p-8 border-slate-100 dark:border-slate-700 mb-6"
    )}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <i className="fa-solid fa-images text-sm"></i>
          </div>
          <div>
            <h4 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider">
              Foto Banner Promosi
            </h4>
            <p className="text-[9px] text-slate-400 font-bold uppercase">
              Khusus Halaman + Transaksi (1 s/d 5 Foto)
            </p>
          </div>
        </div>
        <span className="text-[9px] font-black px-2.5 py-1 rounded-full bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-300">
          {localPromoBanners.length} / 5 Foto · Cloud HD
        </span>
      </div>

      <p className="text-[10px] text-slate-500 dark:text-slate-400 mb-4 font-medium leading-relaxed">
        Foto promosi akan berganti otomatis secara halus di bagian atas halaman + Transaksi kasir (tanpa teks). Ukuran dan lekukan disamakan dengan kolom header Riwayat (<strong className="text-blue-600 dark:text-blue-400">Arus kas keluar masuk · Data Transaksi</strong>) agar pas, ramping, dan tidak terpotong baik di mode HP maupun Tablet.
      </p>

      {/* Info Panduan Ukuran Ideal Banner */}
      <div className="mb-3.5 p-2.5 rounded-xl bg-gradient-to-r from-blue-50/90 to-indigo-50/90 dark:from-blue-950/40 dark:to-indigo-950/40 border border-blue-200/70 dark:border-blue-800/60 flex items-center justify-between gap-2 text-[10px] shadow-2xs">
        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 font-medium">
          <i className="fa-solid fa-ruler-combined text-blue-600 dark:text-blue-400 text-xs shrink-0"></i>
          <span>Ukuran Ideal Banner: <strong className="text-blue-700 dark:text-blue-300 font-black">Lebar 1200 px × Tinggi 500 px</strong> (Rasio Landscape 2.4 : 1)</span>
        </div>
        <span className="px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-black text-[9px] shrink-0">
          Format Landscape
        </span>
      </div>

      {/* Grid Foto */}
      <div className={cn(
        "grid gap-3",
        isMobile ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
      )}>
        {localPromoBanners.map((imgUrl, idx) => (
          <div
            key={idx}
            onClick={() => openBannerEditorForPosition(idx, imgUrl)}
            className="group relative rounded-2xl border-2 border-slate-200 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-400 overflow-hidden bg-slate-900 aspect-[2.4/1] shadow-sm flex flex-col justify-center items-center cursor-pointer transition-all active:scale-[0.98]"
            style={{ aspectRatio: '2.4 / 1' }}
          >
            {/* Foto Banner: Full Edge-to-Edge Proporsional */}
            <img
              src={imgUrl}
              alt={`Banner ${idx + 1}`}
              className="w-full h-full object-cover select-none pointer-events-none"
            />

            {/* Icon Pensil di Bawah Sebelah Kanan (Tanpa teks, foto jelas terlihat utuh) */}
            <div className="absolute bottom-2 right-2 z-10 pointer-events-none">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/95 dark:bg-slate-800/95 text-blue-600 dark:text-blue-400 shadow-md flex items-center justify-center border border-white/60 dark:border-white/10 group-hover:scale-110 transition-transform">
                <i className="fa-solid fa-pen text-[9px] sm:text-[10px]"></i>
              </div>
            </div>
          </div>
        ))}

        {/* Slot Tambah Foto Baru (jika belum 5) */}
        {localPromoBanners.length < 5 && (
          <label
            className={cn(
              "rounded-2xl border-2 border-dashed border-blue-300 dark:border-blue-700 hover:border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 hover:bg-blue-50 dark:hover:bg-blue-900/30 flex flex-col items-center justify-center text-center p-3 cursor-pointer transition-all aspect-[2.4/1] group",
              isUploadingBanner && "opacity-50 pointer-events-none"
            )}
            style={{ aspectRatio: '2.4 / 1' }}
          >
            <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-md group-hover:scale-110 transition-transform mb-1.5">
              <i className="fa-solid fa-plus text-xs"></i>
            </div>
            <span className="text-[9px] font-black text-blue-700 dark:text-blue-300 uppercase tracking-tight">
              + Tambah Foto
            </span>
            <span className="text-[8px] text-blue-500 dark:text-blue-400 font-bold">
              Slot {localPromoBanners.length + 1} dari 5
            </span>
            <span className="text-[7.5px] text-slate-400 dark:text-slate-500 font-mono font-bold mt-0.5">
              1200 × 500 px
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={isUploadingBanner}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) startBannerUpload(file, null)
                e.target.value = ''
              }}
            />
          </label>
        )}
      </div>

      {/* Loading Spinner */}
      {isUploadingBanner && (
        <div className="mt-2.5 text-center text-[9px] font-bold text-blue-600 animate-pulse flex items-center justify-center gap-1.5">
          <i className="fa-solid fa-circle-notch fa-spin"></i>
          <span>Sedang memproses & mengunggah foto banner HD ke Supabase Cloud...</span>
        </div>
      )}

      {localPromoBanners.length === 0 && (
        <div className="mt-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700/60 flex items-center gap-2">
          <i className="fa-solid fa-circle-info text-blue-500 text-xs shrink-0"></i>
          <p className="text-[9px] text-slate-500 dark:text-slate-400 font-medium">
            Belum ada foto banner yang diunggah. Halaman + Transaksi akan menampilkan kartu banner standar hingga Anda mengunggah minimal 1 foto promosi.
          </p>
        </div>
      )}
    </div>
  )

  const handleUploadToCloud = async () => {
    if (!props.onUploadToCloud) return
    setIsCloudLoading(true)
    try {
      await props.onUploadToCloud()
      const now = new Date().toISOString()
      localStorage.setItem('alpha_last_sync_time', now)
      setLastSyncTime(now)
      setDbStatus('connected')
      notifySettingSaved('Data lokal berhasil dikirim ke Cloud!')
    } catch (err: any) {
      console.error("Upload error:", err)
      setDbStatus('disconnected')
    } finally {
      setIsCloudLoading(false)
    }
  }

  const handleDownloadFromCloud = async () => {
    if (!props.onDownloadFromCloud) return

    const doDownload = async () => {
      setIsCloudLoading(true)
      try {
        await props.onDownloadFromCloud?.(false)
        const now = new Date().toISOString()
        localStorage.setItem('alpha_last_sync_time', now)
        setLastSyncTime(now)
        setDbStatus('connected')
        notifySettingSaved('Data terbaru berhasil diunduh dari Cloud!')
      } catch (err: any) {
        console.error("Download error:", err)
        setDbStatus('disconnected')
      } finally {
        setIsCloudLoading(false)
      }
    }

    if (props.onConfirm) {
      props.onConfirm(
        "DOWNLOAD DARI CLOUD",
        "Pengaturan lokal HP ini (Kasir, PIN, dll) akan DITIMPA oleh data dari Cloud. Lanjutkan?",
        doDownload
      )
    } else {
      if (!confirm('PERINGATAN!\nPengaturan lokal HP ini (Kasir, PIN, dll) akan DITIMPA oleh data dari Cloud. Lanjutkan?')) return
      await doDownload()
    }
  }

  const handleSyncAll = async () => {
    if (!props.onUploadToCloud || !props.onDownloadFromCloud) return
    setIsCloudLoading(true)
    try {
      await props.onUploadToCloud()
      await props.onDownloadFromCloud(true)
      const now = new Date().toISOString()
      localStorage.setItem('alpha_last_sync_time', now)
      setLastSyncTime(now)
      setDbStatus('connected')
      notifySettingSaved('Data lokal berhasil dikirim ke Cloud!')
    } catch (err: any) {
      console.error("Sync all error:", err)
      setDbStatus('disconnected')
    } finally {
      setIsCloudLoading(false)
    }
  }

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      try {
        const compressedBase64 = await compressImage(file)
        props.onSaveStorePhoto?.(compressedBase64)
        notifySettingSaved('Logo toko berhasil diperbarui & disimpan!')
      } catch (err) {
        console.error("Compression failed", err)
        // Fallback to original if compression fails (though unlikely)
        const reader = new FileReader()
        reader.onloadend = () => {
          props.onSaveStorePhoto?.(reader.result as string)
          notifySettingSaved('Logo toko berhasil diperbarui & disimpan!')
        }
        reader.readAsDataURL(file)
      }
    }
  }

  const togglePin = () => {
    const newValue = !isPinEnabled
    setIsPinEnabled(newValue)
    localStorage.setItem(storageKeyPin, newValue.toString())
    notifySettingSaved(newValue ? 'PIN masuk berhasil diaktifkan!' : 'PIN masuk berhasil dinonaktifkan!')
  }

  const handleSaveProfilTokoManual = () => {
    const doSave = () => {
      props.onSaveStoreName?.(localStoreName.trim() || props.storeName || '')
      props.onSaveStoreSubtext?.(localStoreSubtext)
      notifySettingSaved('Profil & Identitas Toko berhasil disimpan!')
    }
    if (props.onConfirm) {
      props.onConfirm(
        'SIMPAN PROFIL TOKO',
        'Simpan perubahan Nama Toko & Slogan Utama?',
        doSave
      )
    } else {
      doSave()
    }
  }

  const handleSavePromoManual = () => {
    const doSave = () => {
      props.onSaveMainAnnouncement?.(localMainAnnouncement)
      const lines = localRunningTextsText.split('\n')
      const newTexts = Array(15).fill('')
      lines.slice(0, 15).forEach((line, i) => {
        newTexts[i] = line
      })
      props.onSaveRunningTexts?.(newTexts)
      notifySettingSaved('Pengumuman & teks berjalan berhasil disimpan!')
    }
    if (props.onConfirm) {
      props.onConfirm(
        'SIMPAN PENGUMUMAN',
        'Simpan perubahan Teks Utama & Teks Berjalan?',
        doSave
      )
    } else {
      doSave()
    }
  }

  const handleExportData = () => {
    const data = {
      transactions: props.kasirRole === 'owner' ? props.transactions : 'access_denied',
      settings: {
        storeName: props.storeName,
        storeSubtext: props.storeSubtext,
        runningTexts: props.runningTexts,
        mainAnnouncement: props.mainAnnouncement,
        isPinEnabled
      },
      exportDate: new Date().toISOString()
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ALPHA_BACKUP_${new Date().getTime()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleExportCSV = () => {
    if (props.kasirRole !== 'owner') return alert("Akses ditolak");

    const txs = props.transactions || [];
    if (txs.length === 0) return alert("Belum ada data transaksi");

    // Create CSV header
    const headers = ["ID Transaksi", "Tanggal", "Waktu", "Kasir", "Kategori", "Keterangan", "Nominal (Rp)", "Admin/Fee (Rp)", "Tipe"];

    // Format rows
    const rows = txs.map((t: any) => {
      const date = new Date(t.timestamp);
      const tanggal = date.toLocaleDateString('id-ID');
      const waktu = date.toLocaleTimeString('id-ID');

      return [
        t.id,
        tanggal,
        waktu,
        t.kasirName || t.kasir_id || '-',
        t.kategori || '-',
        (t.keterangan || '-').replace(/,/g, ' '),
        t.nominal || 0,
        t.adminFee || 0,
        t.type || '-'
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ALFAZA_TRANSAKSI_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const handleResetSystem = () => {
    if (props.onConfirm) {
      props.onConfirm(
        "RESET SISTEM",
        "Semua data lokal (PIN, Nama Toko, Slogan) akan dikembalikan ke awal. Anda yakin ingin melanjutkan reset?",
        () => {
          localStorage.clear()
          window.location.reload()
        }
      )
    } else {
      if (confirm('PERINGATAN KRITIKAL!\n\nSemua data lokal (PIN, Nama Toko, Slogan) akan dikembalikan ke awal.\n\nLanjutkan reset?')) {
        localStorage.clear()
        window.location.reload()
      }
    }
  }

  if (props.isPc) {
    const tabs = props.kasirRole === 'owner' ? [
      { id: 'profil', label: 'Profil Toko', icon: 'fa-user-pen', color: 'emerald' },
      { id: 'shift', label: 'Shift & Absensi', icon: 'fa-clock', color: 'amber' },
      { id: 'karyawan', label: 'Manajemen Kasir & SDM', icon: 'fa-users-gear', color: 'indigo' },
      { id: 'keamanan', label: 'Keamanan & Akses', icon: 'fa-shield-halved', color: 'blue' },
      { id: 'promo', label: 'Tampilan & Promo', icon: 'fa-bullhorn', color: 'orange' },
      { id: 'printer', label: 'Printer & Hardware', icon: 'fa-print', color: 'slate' },
      { id: 'cloud', label: 'Sinkronisasi Cloud', icon: 'fa-cloud', color: 'purple' },
    ] : [
      { id: 'kasirSelf', label: 'PIN & Nama Kasir', icon: 'fa-user-lock', color: 'indigo' },
      { id: 'printer', label: 'Printer & Hardware', icon: 'fa-print', color: 'slate' },
      { id: 'cloud', label: 'Sinkronisasi Cloud', icon: 'fa-cloud', color: 'purple' },
    ]

    return (
      <div className={cn("flex-1 h-full flex flex-col bg-slate-50 dark:bg-slate-900 overflow-hidden", props.active ? "flex" : "hidden")}>
        {renderSettingSavedToast()}
        {/* Top Header/Breadcrumb */}
        <div className="flex items-center justify-between px-8 py-6 bg-white dark:bg-slate-800 border-b border-slate-100 dark:border-slate-700 shadow-sm flex-shrink-0">
          <div>
            <h1 className="text-base font-black text-slate-800 dark:text-slate-100 tracking-wide uppercase">Pengaturan Akun</h1>
            <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase mt-0.5">Kelola profil, keamanan, promosi, dan sinkronisasi data cloud</p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                if (localStoreName !== props.storeName) props.onSaveStoreName?.(localStoreName.trim() || props.storeName || '')
                if (localStoreSubtext !== props.storeSubtext) props.onSaveStoreSubtext?.(localStoreSubtext)
                if (localMainAnnouncement !== props.mainAnnouncement) props.onSaveMainAnnouncement?.(localMainAnnouncement)
                const lines = localRunningTextsText.split('\n')
                const newTexts = Array(15).fill('')
                lines.slice(0, 15).forEach((line, i) => { newTexts[i] = line })
                props.onSaveRunningTexts?.(newTexts)
                notifySettingSaved('Semua pengaturan toko berhasil disimpan!')
              }}
              className={cn(
                "px-5 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all flex items-center gap-2 shadow-md cursor-pointer",
                savedStatus
                  ? "bg-emerald-600 text-white scale-[0.98]"
                  : "bg-slate-950 dark:bg-slate-700 text-white hover:bg-slate-900 dark:hover:bg-slate-600 active:scale-95"
              )}
              style={{ color: '#ffffff' }}
            >
              {savedStatus ? (
                <>
                  <i className="fa-solid fa-circle-check animate-bounce"></i>
                  Berhasil Disimpan
                </>
              ) : (
                <>
                  <i className="fa-solid fa-floppy-disk text-slate-400"></i>
                  Simpan Perubahan
                </>
              )}
            </button>
          </div>
        </div>

        {/* Dual Pane Layout */}
        <div className="flex-1 flex overflow-hidden">
          {/* Tabs Sidebar */}
          <div className="w-80 bg-white dark:bg-slate-800 border-r border-slate-100 dark:border-slate-700 flex flex-col p-5 gap-2 overflow-y-auto shrink-0">
            <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest ml-2 mb-1">Kategori Pengaturan</p>
            {tabs.map(tab => {
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "w-full flex items-center justify-between px-4 py-3 rounded-2xl transition-all font-black text-xs uppercase tracking-wider text-left border",
                    isActive
                      ? "bg-slate-950 text-white dark:bg-slate-100 dark:text-slate-900 border-slate-950 dark:border-white shadow-lg"
                      : "bg-white text-slate-700 border-slate-100 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700/50 dark:hover:bg-slate-700/50"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "w-8 h-8 rounded-xl flex items-center justify-center transition-colors shrink-0",
                      getTabColorClasses(tab.color, isActive)
                    )}>
                      <i className={cn("fa-solid text-xs", tab.icon)}></i>
                    </div>
                    <span>{tab.label}</span>
                  </div>
                  <i className="fa-solid fa-chevron-right text-[10px] opacity-30"></i>
                </button>
              )
            })}

            <div className="h-px bg-slate-100 dark:bg-slate-700 my-4" />

            <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest ml-2 mb-1">Pengaturan Kasir &amp; Biaya Admin</p>

            {/* Harga Modal & Ket Otomatis */}
            <button
              onClick={() => openOtomatisTab('teks')}
              className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700/50 text-slate-700 dark:text-slate-300 border border-slate-100 dark:border-slate-700/50 transition-all font-black text-xs uppercase tracking-wider text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 shrink-0">
                  <i className="fa-solid fa-bolt text-xs"></i>
                </div>
                <span>Harga Modal &amp; Ket Otomatis</span>
              </div>
              <i className="fa-solid fa-chevron-right text-[10px] opacity-30"></i>
            </button>

            {/* Biaya Admin Otomatis */}
            <button
              onClick={() => openOtomatisTab('admin')}
              className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-white hover:bg-emerald-50/50 dark:bg-slate-800 dark:hover:bg-slate-700/50 text-slate-700 dark:text-slate-300 border border-slate-100 dark:border-slate-700/50 transition-all font-black text-xs uppercase tracking-wider text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 shrink-0">
                  <i className="fa-solid fa-percent text-xs"></i>
                </div>
                <span>Biaya Admin Otomatis</span>
              </div>
              <i className="fa-solid fa-chevron-right text-[10px] opacity-30"></i>
            </button>

            {/* Setting Fee Aplikasi */}
            <button
              onClick={() => openOtomatisTab('fee')}
              className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-white hover:bg-amber-50/50 dark:bg-slate-800 dark:hover:bg-slate-700/50 text-slate-700 dark:text-slate-300 border border-slate-100 dark:border-slate-700/50 transition-all font-black text-xs uppercase tracking-wider text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 shrink-0">
                  <i className="fa-solid fa-coins text-xs"></i>
                </div>
                <span>Setting Fee Aplikasi</span>
              </div>
              <i className="fa-solid fa-chevron-right text-[10px] opacity-30"></i>
            </button>

            {/* Custom Nama Aplikasi (Khusus Owner) */}
            {props.kasirRole === 'owner' && (
              <button
                onClick={() => openOtomatisTab('tombol')}
                className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-white hover:bg-purple-50/50 dark:bg-slate-800 dark:hover:bg-slate-700/50 text-slate-700 dark:text-slate-300 border border-slate-100 dark:border-slate-700/50 transition-all font-black text-xs uppercase tracking-wider text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-purple-50 dark:bg-purple-950/20 text-purple-600 dark:text-purple-400 shrink-0">
                    <i className="fa-solid fa-sliders text-xs"></i>
                  </div>
                  <span>Custom Nama Aplikasi</span>
                </div>
                <i className="fa-solid fa-chevron-right text-[10px] opacity-30"></i>
              </button>
            )}

            {/* Keluar Aplikasi */}
            <button
              onClick={() => props.onRequestLogout?.()}
              className="w-full mt-auto flex items-center gap-3 p-4 rounded-2xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/10 dark:hover:bg-rose-950/20 text-rose-600 dark:text-rose-400 transition-all font-black text-xs uppercase tracking-wider text-left"
            >
              <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 shrink-0">
                <i className="fa-solid fa-right-from-bracket"></i>
              </div>
              <span>Keluar Aplikasi</span>
            </button>
          </div>

          {/* Tab Content Panel */}
          <div className="flex-1 p-8 overflow-y-auto bg-slate-50 dark:bg-slate-900 scrollbar-thin flex flex-col items-center">
            <div className="w-full max-w-4xl flex flex-col gap-6">
              {activeTab === 'profil' && props.kasirRole === 'owner' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  {props.activeStoreId === 'all' && (
                    <div className="p-4 bg-amber-50 text-amber-800 rounded-2xl border border-amber-200 text-xs font-bold text-center uppercase tracking-widest">
                      <i className="fa-solid fa-circle-info mr-2"></i> Mode Pusat Monitoring. Pilih toko spesifik untuk mengedit profil toko.
                    </div>
                  )}
                  <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm">
                    <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-1">Identitas Konter / Agen</h3>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 mb-6 font-bold uppercase">Sesuaikan logo, nama toko, dan slogan utama yang tampil pada dashboard kasir dan nota cetak</p>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
                      {/* Logo Toko */}
                      <div className="flex flex-col items-center gap-4 p-6 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-700">
                        <div className="relative group cursor-pointer" onClick={() => document.getElementById('photoInputPC')?.click()}>
                          {props.storePhoto ? (
                            <img src={props.storePhoto} alt="Store" className="w-24 h-24 rounded-full object-cover border-4 border-white dark:border-slate-800 shadow-md transition-transform group-hover:scale-105" />
                          ) : (
                            <div className="w-24 h-24 bg-emerald-100 dark:bg-emerald-950/40 rounded-full flex items-center justify-center text-emerald-600 dark:text-emerald-400 border-4 border-white dark:border-slate-800 shadow-md">
                              <i className="fa-solid fa-camera text-3xl"></i>
                            </div>
                          )}
                          <div className="absolute bottom-0 right-0 w-8 h-8 bg-emerald-600 text-white rounded-full border-2 border-white dark:border-slate-800 flex items-center justify-center shadow-lg">
                            <i className="fa-solid fa-plus text-xs"></i>
                          </div>
                          <input id="photoInputPC" type="file" accept="image/*" className="hidden" onChange={handlePhotoChange} />
                        </div>
                        <div className="text-center">
                          <h4 className="text-[10px] font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest">Logo Toko</h4>
                          <p className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase mt-1">Format JPG/PNG, Max 2MB</p>
                        </div>
                      </div>

                      {/* Inputs */}
                      <div className="lg:col-span-2 space-y-4">
                        <div>
                          <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">Nama Toko / Bisnis</label>
                          <input
                            type="text"
                            value={localStoreName}
                            onChange={(e) => setLocalStoreName(e.target.value)}
                            onBlur={() => {
                              if (localStoreName !== props.storeName) {
                                props.onSaveStoreName?.(localStoreName)
                              }
                            }}
                            placeholder="Contoh: ALFAZA CELL"
                            disabled={props.activeStoreId === 'all'}
                            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800 outline-none transition-all"
                          />
                        </div>

                        <div>
                          <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">Sub-Teks / Slogan Pembukuan</label>
                          <input
                            type="text"
                            value={localStoreSubtext}
                            onChange={(e) => setLocalStoreSubtext(e.target.value)}
                            onBlur={() => {
                              if (localStoreSubtext !== props.storeSubtext) {
                                props.onSaveStoreSubtext?.(localStoreSubtext)
                              }
                            }}
                            placeholder="Contoh: Pembukuan Agen Brilink & Konter"
                            disabled={props.activeStoreId === 'all'}
                            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800 outline-none transition-all"
                          />
                        </div>

                        {props.activeStoreId !== 'all' && (
                          <div className="pt-1 flex items-center justify-between gap-3">
                            <span className="text-[10px] font-bold text-slate-400">
                              {(localStoreName !== (props.storeName || '') || localStoreSubtext !== (props.storeSubtext || ''))
                                ? '⚠️ Ada perubahan belum dikonfirmasi'
                                : 'Profil toko tersimpan'}
                            </span>
                            <button
                              type="button"
                              onClick={handleSaveProfilTokoManual}
                              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider shadow-sm active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                            >
                              <i className="fa-solid fa-floppy-disk"></i> Simpan Profil Toko
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Admin Account details info */}
                  <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <i className="fa-brands fa-google text-lg"></i>
                    </div>
                    <div>
                      <h4 className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Akun Cloud Terhubung</h4>
                      <p className="text-sm font-black text-slate-800 dark:text-slate-100 mt-0.5">{props.googleEmail || 'Tidak terhubung'}</p>
                    </div>
                  </div>

                  {/* Pengaturan Beban & Finansial Toko */}
                  <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-50 dark:bg-emerald-900/10 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none"></div>
                    <div className="relative">
                      <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-1 flex items-center gap-2">
                        <i className="fa-solid fa-wallet text-emerald-500"></i>
                        Pengaturan Finansial & Operasional
                      </h3>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 mb-6 font-bold uppercase">
                        Catat beban rutin seperti sewa, listrik & WiFi untuk auto-kalkulasi Laba Bersih
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Tanggal Mulai Buka Toko */}
                        <div className="space-y-2">
                          <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block ml-1 flex justify-between items-center">
                            Tanggal Mulai Sewa / Buka Toko
                            {financialSettings.startDate && !isEditingFinancialStart && (
                              <button onClick={() => setIsEditingFinancialStart(true)} className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-700">
                                <i className="fa-solid fa-pen-to-square"></i> Edit
                              </button>
                            )}
                          </label>
                          {financialSettings.startDate && !isEditingFinancialStart ? (
                            <div 
                              onClick={() => setIsEditingFinancialStart(true)}
                              className="w-full bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 rounded-xl px-4 py-3 text-xs font-black text-emerald-700 dark:text-emerald-400 flex items-center gap-3 cursor-pointer"
                            >
                              <i className="fa-solid fa-calendar-check text-emerald-500"></i>
                              {new Date(financialSettings.startDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                            </div>
                          ) : (
                            <input
                              type="date"
                              value={financialSettings.startDate}
                              onChange={(e) => {
                                handleSaveFinancial('startDate', e.target.value)
                                setIsEditingFinancialStart(false)
                              }}
                              disabled={props.activeStoreId === 'all'}
                              autoFocus
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                            />
                          )}
                        </div>

                        {/* Periode Sewa */}
                        <div className="space-y-2">
                          <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block ml-1">Periode Sewa Toko</label>
                          <select
                            value={financialSettings.rentPeriod}
                            onChange={(e) => handleSaveFinancial('rentPeriod', e.target.value)}
                            disabled={props.activeStoreId === 'all'}
                            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 transition-all cursor-pointer appearance-none"
                          >
                            <option value="bulanan">Bulanan (Per Bulan)</option>
                            <option value="per2bulan">Per 2 Bulan</option>
                            <option value="per3bulan">Per 3 Bulan</option>
                            <option value="per6bulan">Per 6 Bulan</option>
                            <option value="tahunan">Tahunan (Per Tahun)</option>
                          </select>
                        </div>

                        {/* Nominal Sewa */}
                        <div className="space-y-2">
                          <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block ml-1">
                            Biaya Sewa / {financialSettings.rentPeriod === 'tahunan' ? 'Tahun' : financialSettings.rentPeriod === 'per6bulan' ? '6 Bulan' : financialSettings.rentPeriod === 'per3bulan' ? '3 Bulan' : financialSettings.rentPeriod === 'per2bulan' ? '2 Bulan' : 'Bulan'}
                          </label>
                          <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">Rp</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              placeholder="0"
                              value={financialSettings.rentAmount ? Number(financialSettings.rentAmount).toLocaleString('id-ID') : ''}
                              onChange={(e) => handleSaveFinancial('rentAmount', e.target.value.replace(/\D/g, ''))}
                              disabled={props.activeStoreId === 'all'}
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                            />
                          </div>
                        </div>

                        {/* Tanggal Jatuh Tempo */}
                        <div className="space-y-2">
                          <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block ml-1">Tgl Jatuh Tempo (1-31)</label>
                          <input
                            type="number"
                            min="1" max="31"
                            placeholder="Contoh: 10"
                            value={financialSettings.rentDueDate}
                            onChange={(e) => {
                              let val = parseInt(e.target.value);
                              if (val > 31) val = 31;
                              if (val < 1) val = 1;
                              handleSaveFinancial('rentDueDate', isNaN(val) ? '' : val.toString());
                            }}
                            disabled={props.activeStoreId === 'all'}
                            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                          />
                        </div>

                        {/* Estimasi Listrik & Air */}
                        <div className="space-y-2">
                          <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block ml-1">Estimasi Listrik & Air / Bulan</label>
                          <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">Rp</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              placeholder="0"
                              value={financialSettings.electricityBill ? Number(financialSettings.electricityBill).toLocaleString('id-ID') : ''}
                              onChange={(e) => handleSaveFinancial('electricityBill', e.target.value.replace(/\D/g, ''))}
                              disabled={props.activeStoreId === 'all'}
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                            />
                          </div>
                        </div>

                        {/* Biaya WiFi */}
                        <div className="space-y-2">
                          <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block ml-1">Biaya WiFi / Internet / Bulan</label>
                          <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">Rp</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              placeholder="0"
                              value={financialSettings.wifiBill ? Number(financialSettings.wifiBill).toLocaleString('id-ID') : ''}
                              onChange={(e) => handleSaveFinancial('wifiBill', e.target.value.replace(/\D/g, ''))}
                              disabled={props.activeStoreId === 'all'}
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'shift' && props.kasirRole === 'owner' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  {props.activeStoreId === 'all' && (
                    <div className="p-4 bg-amber-50 text-amber-800 rounded-2xl border border-amber-200 text-xs font-bold text-center uppercase tracking-widest">
                      <i className="fa-solid fa-circle-info mr-2"></i> Pilih toko spesifik untuk mengedit shift dan absensi.
                    </div>
                  )}
                  <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-4">
                      <div>
                        <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-1 flex items-center gap-2">
                          <i className="fa-solid fa-clock text-amber-500"></i> Pengaturan Shift &amp; Absensi
                        </h3>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase">
                          Atur jam kerja shift, batas toleransi telat, dan aktifkan absensi kasir
                        </p>
                      </div>

                      <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
                        <span className="text-[9px] font-black text-gray-500 uppercase">Status Absensi:</span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextVal = financialSettings.absenEnabled === 'false' ? 'true' : 'false';
                            handleSaveFinancial('absenEnabled', nextVal);
                          }}
                          className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                            financialSettings.absenEnabled !== 'false'
                              ? 'bg-emerald-500 text-white shadow-sm'
                              : 'bg-gray-200 text-gray-600'
                          }`}
                        >
                          <i className={`fa-solid ${financialSettings.absenEnabled !== 'false' ? 'fa-check' : 'fa-xmark'}`}></i>
                          {financialSettings.absenEnabled !== 'false' ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </div>
                    </div>

                    {/* Real-time sync badge info */}
                    <div className="flex items-center justify-between bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 px-4 py-2 rounded-xl">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                        <span className="text-xs font-black text-emerald-800 dark:text-emerald-400 uppercase tracking-tight">
                          Sinkron Realtime Online (v{APP_VERSION}+)
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-white dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-emerald-100 dark:border-emerald-800/40">
                        Auto-sync HP Kasir
                      </span>
                    </div>

                    {/* Shift Controls */}
                    <div className="space-y-4">
                      {/* Pilihan Cepat Mode Shift */}
                      <div>
                        <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-tight mb-2 block">
                          Pilihan Paket Shift
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { id: '2-shift-siang-malam', label: '2 Shift (Siang & Malam)' },
                            { id: '1-shift-siang', label: '1 Shift (Siang Saja)' },
                            { id: '3-shift', label: '3 Shift (Pagi, Siang, Malam)' },
                            { id: '2-shift-pagi-siang', label: '2 Shift (Pagi & Siang)' },
                            { id: '1-shift-pagi', label: '1 Shift (Pagi Saja)' },
                            { id: 'custom', label: 'Kustom Mandiri' },
                          ].map((p) => {
                            const isCur = (financialSettings.shiftMode || '2-shift-siang-malam') === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  if (p.id === '2-shift-siang-malam') {
                                    handleSaveMultipleFinancial({
                                      shiftMode: '2-shift-siang-malam',
                                      shiftPagiEnabled: 'false',
                                      shiftSiangEnabled: 'true',
                                      shiftMalamEnabled: 'true',
                                    });
                                  } else if (p.id === '1-shift-siang') {
                                    handleSaveMultipleFinancial({
                                      shiftMode: '1-shift-siang',
                                      shiftPagiEnabled: 'false',
                                      shiftSiangEnabled: 'true',
                                      shiftMalamEnabled: 'false',
                                    });
                                  } else if (p.id === '3-shift') {
                                    handleSaveMultipleFinancial({
                                      shiftMode: '3-shift',
                                      shiftPagiEnabled: 'true',
                                      shiftSiangEnabled: 'true',
                                      shiftMalamEnabled: 'true',
                                    });
                                  } else if (p.id === '2-shift-pagi-siang') {
                                    handleSaveMultipleFinancial({
                                      shiftMode: '2-shift-pagi-siang',
                                      shiftPagiEnabled: 'true',
                                      shiftSiangEnabled: 'true',
                                      shiftMalamEnabled: 'false',
                                    });
                                  } else if (p.id === '1-shift-pagi') {
                                    handleSaveMultipleFinancial({
                                      shiftMode: '1-shift-pagi',
                                      shiftPagiEnabled: 'true',
                                      shiftSiangEnabled: 'false',
                                      shiftMalamEnabled: 'false',
                                    });
                                  } else {
                                    handleSaveFinancial('shiftMode', 'custom');
                                  }
                                }}
                                className={`px-3 py-2 rounded-xl text-xs font-black uppercase text-left transition-all border ${
                                  isCur
                                    ? 'bg-amber-600 text-white border-amber-600 shadow-md'
                                    : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                {p.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Cards for each shift */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {/* Card Shift Pagi */}
                        <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/30 dark:bg-amber-950/10 space-y-3">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={
                                financialSettings.shiftPagiEnabled === 'true' ||
                                (!financialSettings.shiftPagiEnabled && (financialSettings.shiftMode === '3-shift' || financialSettings.shiftMode === '2-shift-pagi-siang' || financialSettings.shiftMode === '1-shift-pagi'))
                              }
                              onChange={(e) => {
                                handleSaveMultipleFinancial({
                                  shiftPagiEnabled: e.target.checked ? 'true' : 'false',
                                  shiftMode: 'custom'
                                });
                              }}
                              className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                            />
                            <span className="text-xs font-black text-amber-900 dark:text-amber-300 uppercase flex items-center gap-1.5">
                              <i className="fa-solid fa-cloud-sun text-amber-500"></i> Shift Pagi
                            </span>
                          </label>

                          <div className="space-y-2">
                            <div>
                              <label className="text-[9px] font-black text-amber-900 dark:text-amber-400 uppercase block mb-1">Jam Absen</label>
                              <input
                                type="time"
                                value={financialSettings.shiftPagiStart || '06:00'}
                                onChange={(e) => handleSaveFinancial('shiftPagiStart', e.target.value)}
                                className="w-full bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/40 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-300"
                              />
                            </div>
                            <div>
                              <label className="text-[9px] font-black text-amber-900 dark:text-amber-400 uppercase block mb-1">Jam Closing</label>
                              <input
                                type="time"
                                value={financialSettings.shiftPagiEnd || '11:59'}
                                onChange={(e) => handleSaveFinancial('shiftPagiEnd', e.target.value)}
                                className="w-full bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/40 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-300"
                              />
                            </div>
                            <div>
                              <label className="text-[9px] font-black text-amber-900 dark:text-amber-400 uppercase block mb-1">Toleransi Telat (Menit)</label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={financialSettings.shiftPagiTolerance ?? '15'}
                                onChange={(e) => handleSaveFinancial('shiftPagiTolerance', e.target.value.replace(/\D/g, ''))}
                                className="w-full bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/40 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white text-center outline-none focus:ring-2 focus:ring-amber-300"
                                placeholder="15"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Card Shift Siang */}
                        <div className="p-4 rounded-2xl border border-blue-200 bg-blue-50/30 dark:bg-blue-950/10 space-y-3">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={
                                financialSettings.shiftSiangEnabled === 'true' ||
                                financialSettings.shiftSiangEnabled === undefined ||
                                (financialSettings.shiftSiangEnabled !== 'false' && financialSettings.shiftMode !== '1-shift-pagi')
                              }
                              onChange={(e) => {
                                handleSaveMultipleFinancial({
                                  shiftSiangEnabled: e.target.checked ? 'true' : 'false',
                                  shiftMode: 'custom'
                                });
                              }}
                              className="w-4 h-4 accent-blue-500 rounded cursor-pointer"
                            />
                            <span className="text-xs font-black text-blue-900 dark:text-blue-300 uppercase flex items-center gap-1.5">
                              <i className="fa-solid fa-sun text-yellow-500"></i> Shift Siang
                            </span>
                          </label>

                          <div className="space-y-2">
                            <div>
                              <label className="text-[9px] font-black text-blue-900 dark:text-blue-400 uppercase block mb-1">Jam Absen</label>
                              <input
                                type="time"
                                value={financialSettings.shiftSiangStart || '12:00'}
                                onChange={(e) => handleSaveFinancial('shiftSiangStart', e.target.value)}
                                className="w-full bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800/40 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-300"
                              />
                            </div>
                            <div>
                              <label className="text-[9px] font-black text-blue-900 dark:text-blue-400 uppercase block mb-1">Jam Closing</label>
                              <input
                                type="time"
                                value={financialSettings.shiftSiangEnd || '17:59'}
                                onChange={(e) => handleSaveFinancial('shiftSiangEnd', e.target.value)}
                                className="w-full bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800/40 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-300"
                              />
                            </div>
                            <div>
                              <label className="text-[9px] font-black text-blue-900 dark:text-blue-400 uppercase block mb-1">Toleransi Telat (Menit)</label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={financialSettings.shiftSiangTolerance ?? '15'}
                                onChange={(e) => handleSaveFinancial('shiftSiangTolerance', e.target.value.replace(/\D/g, ''))}
                                className="w-full bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800/40 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white text-center outline-none focus:ring-2 focus:ring-blue-300"
                                placeholder="15"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Card Shift Malam */}
                        <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/30 dark:bg-indigo-950/10 space-y-3">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={
                                financialSettings.shiftMalamEnabled === 'true' ||
                                (!financialSettings.shiftMalamEnabled && (!financialSettings.shiftMode || financialSettings.shiftMode === '2-shift-siang-malam' || financialSettings.shiftMode === '3-shift'))
                              }
                              onChange={(e) => {
                                handleSaveMultipleFinancial({
                                  shiftMalamEnabled: e.target.checked ? 'true' : 'false',
                                  shiftMode: 'custom'
                                });
                              }}
                              className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
                            />
                            <span className="text-xs font-black text-indigo-900 dark:text-indigo-300 uppercase flex items-center gap-1.5">
                              <i className="fa-solid fa-moon text-indigo-500"></i> Shift Malam
                            </span>
                          </label>

                          <div className="space-y-2">
                            <div>
                              <label className="text-[9px] font-black text-indigo-900 dark:text-indigo-400 uppercase block mb-1">Jam Absen</label>
                              <input
                                type="time"
                                value={financialSettings.shiftMalamStart || '18:00'}
                                onChange={(e) => handleSaveFinancial('shiftMalamStart', e.target.value)}
                                className="w-full bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800/40 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-300"
                              />
                            </div>
                            <div>
                              <label className="text-[9px] font-black text-indigo-900 dark:text-indigo-400 uppercase block mb-1">Jam Closing</label>
                              <input
                                type="time"
                                value={financialSettings.shiftMalamEnd || '23:59'}
                                onChange={(e) => handleSaveFinancial('shiftMalamEnd', e.target.value)}
                                className="w-full bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800/40 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-300"
                              />
                            </div>
                            <div>
                              <label className="text-[9px] font-black text-indigo-900 dark:text-indigo-400 uppercase block mb-1">Toleransi Telat (Menit)</label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={financialSettings.shiftMalamTolerance ?? '15'}
                                onChange={(e) => handleSaveFinancial('shiftMalamTolerance', e.target.value.replace(/\D/g, ''))}
                                className="w-full bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800/40 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white text-center outline-none focus:ring-2 focus:ring-indigo-300"
                                placeholder="15"
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* FITUR BARU: WAJIB FOTO SELFIE SAAT ABSEN (PC) */}
                      <div className="mt-4 p-4 rounded-2xl border border-teal-200 bg-teal-50/40 dark:bg-teal-950/20 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center text-sm shadow-xs shrink-0">
                            <i className="fa-solid fa-camera"></i>
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-wide">
                                Wajib Foto Selfie Saat Absen
                              </h4>
                              <span className={cn(
                                "text-[7.5px] font-black px-2 py-0.5 rounded-md uppercase",
                                financialSettings.absenSelfieEnabled === 'true' 
                                  ? "bg-emerald-100 text-emerald-700 border border-emerald-300" 
                                  : "bg-slate-200 text-slate-600"
                              )}>
                                {financialSettings.absenSelfieEnabled === 'true' ? 'AKTIF' : 'NONAKTIF (DEFAULT)'}
                              </span>
                            </div>
                            <p className="text-[9px] text-slate-500 font-bold mt-0.5">
                              Kasir wajib mengambil foto selfie di toko saat absen masuk. Foto tersimpan rapi per-album kasir & dapat dihapus.
                            </p>
                          </div>
                        </div>

                        <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-3">
                          <input
                            type="checkbox"
                            checked={financialSettings.absenSelfieEnabled === 'true'}
                            onChange={(e) => handleSaveFinancial('absenSelfieEnabled', e.target.checked ? 'true' : 'false')}
                            className="sr-only peer"
                          />
                          <div className="w-12 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-600"></div>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'keamanan' && props.kasirRole === 'owner' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  {props.activeStoreId === 'all' && (
                    <div className="p-4 bg-amber-50 text-amber-800 rounded-2xl border border-amber-200 text-xs font-bold text-center uppercase tracking-widest">
                      <i className="fa-solid fa-circle-info mr-2"></i> Pilih toko spesifik untuk mengedit keamanan toko.
                    </div>
                  )}
                  <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm">
                    <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-1">Keamanan Aplikasi</h3>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 mb-6 font-bold uppercase">Kelola tingkat keamanan akses masuk kasir & owner</p>

                    <div className="flex items-center justify-between p-6 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-700">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 flex items-center justify-center text-blue-600 dark:text-blue-400 shadow-sm border border-slate-100 dark:border-slate-700">
                          <i className="fa-solid fa-key text-sm"></i>
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-slate-800 dark:text-slate-200">Gunakan PIN Keamanan Masuk</h4>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase mt-0.5">Wajibkan Kasir & Owner memasukkan PIN saat membuka aplikasi</p>
                        </div>
                      </div>
                      <button
                        onClick={() => props.activeStoreId !== 'all' && togglePin()}
                        className={cn(
                          "w-14 h-8 rounded-full p-1 transition-all duration-300 relative",
                          isPinEnabled ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-700"
                        )}
                      >
                        <div className={cn(
                          "w-6 h-6 bg-white rounded-full shadow-md transition-all duration-300",
                          isPinEnabled ? "translate-x-6" : "translate-x-0"
                        )}></div>
                      </button>
                    </div>

                    <div className="mt-6 p-5 bg-blue-50/30 dark:bg-blue-950/10 border border-blue-100 dark:border-blue-950/30 rounded-2xl text-[11px] text-blue-700 dark:text-blue-400 leading-relaxed font-semibold">
                      <i className="fa-solid fa-circle-info mr-2"></i>
                      Apabila PIN diaktifkan, pastikan setiap akun kasir telah dikonfigurasi dengan PIN masing-masing di tab Kasir atau menu absensi. PIN bawaan default untuk kasir baru adalah <strong className="text-blue-900 dark:text-blue-200">1234</strong>.
                    </div>
                  </div>

                  {/* Card Edit PIN Owner */}
                  <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm">
                    <div className="flex items-center gap-3 mb-1">
                      <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
                        <i className="fa-solid fa-user-shield text-sm"></i>
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest">Ganti PIN Owner</h3>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase">Ubah PIN masuk khusus akun Owner</p>
                      </div>
                    </div>

                    <div className="space-y-4 mt-6">
                      <div>
                        <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">Password Lama</label>
                        <div className="relative">
                          <input
                            type={showOwnerPin ? 'text' : 'password'}
                            maxLength={30}
                            value={ownerPinOld}
                            onChange={e => setOwnerPinOld(e.target.value)}
                            placeholder="Masukkan Password lama"
                            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800 tracking-widest"
                          />
                          <button type="button" onClick={() => setShowOwnerPin(v => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors">
                            <i className={showOwnerPin ? 'fa-solid fa-eye text-sm' : 'fa-solid fa-eye-slash text-sm'}></i>
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">Password Baru (min. 4 karakter)</label>
                        <input
                          type={showOwnerPin ? 'text' : 'password'}
                          maxLength={30}
                          value={ownerPinNew}
                          onChange={e => setOwnerPinNew(e.target.value)}
                          placeholder="Masukkan Password baru"
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800 tracking-widest"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">Konfirmasi Password Baru</label>
                        <input
                          type={showOwnerPin ? 'text' : 'password'}
                          maxLength={30}
                          value={ownerPinConfirm}
                          onChange={e => setOwnerPinConfirm(e.target.value)}
                          placeholder="Ulangi Password baru"
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800 tracking-widest"
                        />
                      </div>
                      <button
                        onClick={() => {
                          if (!ownerPinNew || ownerPinNew.length < 4) return alert('Password baru minimal 4 karakter!');
                          if (ownerPinNew !== ownerPinConfirm) return alert('Konfirmasi Password tidak cocok!');
                          // Verifikasi Password lama: coba dari kasirList, fallback ke localStorage
                          const ownerAcc = props.kasirList?.['owner']
                          const googleUid = props.googleUid
                          const localPin = googleUid ? localStorage.getItem(`alphaPro_${googleUid}_ownerPin`) || '0000' : null
                          const correctOldPin = (ownerAcc?.pin) || localPin
                          if (correctOldPin && correctOldPin !== ownerPinOld) return alert('Password lama tidak sesuai!');
                          // Simpan Password baru
                          if (props.onSaveCashierSelf) {
                            props.onSaveCashierSelf('owner', { name: 'Owner', pin: ownerPinNew, role: 'owner' })
                              .then(() => {
                                setSavedStatus(true);
                                setTimeout(() => setSavedStatus(false), 2000);
                                setOwnerPinOld(''); setOwnerPinNew(''); setOwnerPinConfirm('');
                              })
                              .catch((err: any) => alert(err.message || 'Gagal menyimpan Password'));
                          }
                        }}
                        className="w-full bg-amber-600 hover:bg-amber-700 text-white font-black py-4 rounded-xl text-xs uppercase tracking-widest transition-all active:scale-95 shadow-md flex items-center justify-center gap-2 mt-2"
                        style={{ color: '#ffffff' }}
                      >
                        <i className="fa-solid fa-shield-halved"></i>
                        Simpan PIN Owner Baru
                      </button>
                    </div>
                  </div>

                  {/* Card PIN Darurat Ambil Alih Stok */}
                  <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/20 flex items-center justify-center text-rose-600 dark:text-rose-400">
                          <i className="fa-solid fa-shield-heart text-sm"></i>
                        </div>
                        <div>
                          <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest">PIN Darurat Ambil Alih Stok</h3>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase">Digunakan kasir saat "Ambil Alih Stok (Darurat)"</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400 border border-rose-200/50">
                        Otorisasi Kasir
                      </span>
                    </div>

                    <div className="mt-6 space-y-4">
                      {/* Current PIN Display */}
                      <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 flex items-center justify-between">
                        <div>
                          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">PIN Aktif Saat Ini</p>
                          <p className="text-sm font-black text-rose-600 dark:text-rose-400 tracking-[0.4em] mt-1 font-mono">
                            {showTakeoverPinField ? takeoverPinValue : '••••'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowTakeoverPinField(v => !v)}
                          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 p-2 transition-colors cursor-pointer"
                          title={showTakeoverPinField ? 'Sembunyikan' : 'Tampilkan'}
                        >
                          <i className={showTakeoverPinField ? 'fa-solid fa-eye-slash text-sm' : 'fa-solid fa-eye text-sm'}></i>
                        </button>
                      </div>

                      <div>
                        <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">
                          PIN Darurat Baru (min. 4 digit)
                        </label>
                        <input
                          type={showTakeoverPinField ? 'text' : 'password'}
                          inputMode="numeric"
                          maxLength={8}
                          value={takeoverPinInput}
                          onChange={e => setTakeoverPinInput(e.target.value.replace(/\D/g, ''))}
                          placeholder="Masukkan PIN darurat baru"
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-rose-100 dark:focus:ring-rose-950/30 tracking-widest"
                        />
                      </div>

                      <div>
                        <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">
                          Konfirmasi PIN Darurat
                        </label>
                        <input
                          type={showTakeoverPinField ? 'text' : 'password'}
                          inputMode="numeric"
                          maxLength={8}
                          value={takeoverPinConfirmInput}
                          onChange={e => setTakeoverPinConfirmInput(e.target.value.replace(/\D/g, ''))}
                          placeholder="Ulangi PIN darurat"
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-rose-100 dark:focus:ring-rose-950/30 tracking-widest"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (!takeoverPinInput || takeoverPinInput.length < 4) return alert('PIN Darurat minimal 4 digit!');
                          if (takeoverPinInput !== takeoverPinConfirmInput) return alert('Konfirmasi PIN tidak cocok!');
                          try {
                            localStorage.setItem(takeoverPinKey, takeoverPinInput);
                            setTakeoverPinValue(takeoverPinInput);
                            setTakeoverPinInput('');
                            setTakeoverPinConfirmInput('');
                            setTakeoverPinSaved(true);
                            setTimeout(() => setTakeoverPinSaved(false), 2000);
                          } catch { alert('Gagal menyimpan PIN Darurat!'); }
                        }}
                        className={cn(
                          "w-full font-black py-4 rounded-xl text-xs uppercase tracking-widest transition-all active:scale-95 shadow-md flex items-center justify-center gap-2 mt-2 cursor-pointer",
                          takeoverPinSaved
                            ? "bg-emerald-600 text-white"
                            : "bg-rose-600 hover:bg-rose-700 text-white"
                        )}
                        style={{ color: '#ffffff' }}
                      >
                        <i className={takeoverPinSaved ? 'fa-solid fa-circle-check' : 'fa-solid fa-lock-open'}></i>
                        {takeoverPinSaved ? 'PIN Darurat Tersimpan!' : 'Simpan PIN Darurat'}
                      </button>
                    </div>
                  </div>

                  {/* Card Kredensial Login Cloud (Email & Password Owner) */}
                  <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm">
                    <div className="flex items-center gap-3 mb-1">
                      <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                        <i className="fa-solid fa-cloud-lock text-sm"></i>
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest">Kredensial Login Cloud (Owner)</h3>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase">Atur Email &amp; Password untuk masuk di halaman awal</p>
                      </div>
                    </div>

                    <div className="mt-6 space-y-4">
                      <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 flex items-center justify-between">
                        <div>
                          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Email Terdaftar Saat Ini</p>
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-1 flex items-center gap-2">
                            <i className="fa-solid fa-envelope text-indigo-500"></i>
                            {props.googleEmail || 'Belum terdeteksi'}
                          </p>
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-400">
                          Terkunci
                        </span>
                      </div>

                      <div>
                        <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">
                          Password Baru (min. 6 karakter)
                        </label>
                        <div className="relative">
                          <input
                            type={showCloudPass ? 'text' : 'password'}
                            value={cloudPasswordInput}
                            onChange={e => setCloudPasswordInput(e.target.value)}
                            placeholder="Masukkan password baru"
                            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-indigo-100 dark:focus:ring-indigo-900"
                          />
                          <button type="button" onClick={() => setShowCloudPass(v => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors">
                            <i className={showCloudPass ? 'fa-solid fa-eye-slash text-sm' : 'fa-solid fa-eye text-sm'}></i>
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">
                          Konfirmasi Password Baru
                        </label>
                        <input
                          type={showCloudPass ? 'text' : 'password'}
                          value={cloudPasswordConfirm}
                          onChange={e => setCloudPasswordConfirm(e.target.value)}
                          placeholder="Ulangi password baru"
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-indigo-100 dark:focus:ring-indigo-900"
                        />
                      </div>

                      <button
                        onClick={handleSaveCloudAuth}
                        disabled={isSavingCloudAuth}
                        className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black py-4 rounded-xl text-xs uppercase tracking-widest transition-all active:scale-95 shadow-md flex items-center justify-center gap-2 mt-2 cursor-pointer"
                        style={{ color: '#ffffff' }}
                      >
                        {isSavingCloudAuth ? <i className="fa-solid fa-circle-notch fa-spin"></i> : <i className="fa-solid fa-floppy-disk"></i>}
                        Simpan Kredensial Cloud
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'karyawan' && props.kasirRole === 'owner' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  {props.activeStoreId === 'all' && (
                    <div className="p-4 bg-amber-50 text-amber-800 rounded-2xl border border-amber-200 text-xs font-bold text-center uppercase tracking-widest">
                      <i className="fa-solid fa-circle-info mr-2"></i> Pilih toko spesifik untuk mengelola karyawan.
                    </div>
                  )}
                  {props.activeStoreId !== 'all' && (
                    <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm min-h-[500px] flex gap-8">
                      {/* Left: Karyawan List */}
                      <div className="w-1/3 border-r border-slate-100 dark:border-slate-700 pr-6 overflow-y-auto">
                        <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-4">Daftar Karyawan</h3>
                        <div className="space-y-3">
                          {Object.entries(props.kasirList || {}).filter(([kId]) => kId !== 'owner').map(([kId, kData]) => (
                            <button
                              key={kId}
                              onClick={() => {
                                setSelectedKaryawan(kId);
                                setIsEditingJoinDate(false);
                                setEditKaryawanGaji(String(kData.gajiPokok || ''));
                                setEditKaryawanJoin(kData.tanggalJoin || '');
                                const stats = calculateAttendanceStats(kId, kData.name || '', kData.tanggalJoin, props.absensiList || [], props.activeStoreId || '');
                                setEditKaryawanOff(String(kData.totalOffBulanIni !== undefined && kData.totalOffBulanIni !== null ? kData.totalOffBulanIni : stats.tidakAbsen));
                                setEditKaryawanCatatan(kData.catatanAwalKerja || '');
                              }}
                              className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center gap-4 ${
                                selectedKaryawan === kId
                                  ? 'bg-indigo-50 border-indigo-200 dark:bg-indigo-900/30 dark:border-indigo-800'
                                  : 'bg-slate-50 border-slate-100 hover:bg-slate-100 dark:bg-slate-900 dark:border-slate-800 dark:hover:bg-slate-800/80'
                              }`}
                            >
                              <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-500 flex items-center justify-center shrink-0 overflow-hidden">
                                {kData.avatar ? (
                                  <img src={kData.avatar} alt="Avatar" className="w-full h-full object-cover" />
                                ) : (
                                  <i className="fa-solid fa-user"></i>
                                )}
                              </div>
                              <div>
                                <p className={`text-xs font-black ${selectedKaryawan === kId ? 'text-indigo-900 dark:text-indigo-100' : 'text-slate-800 dark:text-slate-200'}`}>
                                  {kData.name || kId}
                                </p>
                                <p className="text-[9px] font-bold text-slate-400 mt-0.5">
                                  {kData.role}
                                </p>
                              </div>
                            </button>
                          ))}
                          {Object.entries(props.kasirList || {}).filter(([kId]) => kId !== 'owner').length === 0 && (
                            <p className="text-[10px] text-slate-400 font-bold text-center mt-10">Belum ada karyawan.</p>
                          )}
                        </div>
                      </div>

                      {/* Right: Karyawan Detail & Edit */}
                      <div className="flex-1">
                        {selectedKaryawan && props.kasirList?.[selectedKaryawan] ? (
                          <div className="animate-in fade-in zoom-in-95 duration-200">
                            <div className="flex items-center gap-5 mb-8 pb-6 border-b border-slate-100 dark:border-slate-700">
                              <div 
                                onClick={() => {
                                  if (props.kasirList?.[selectedKaryawan]?.avatar) {
                                    setKaryawanAvatarZoomSrc(props.kasirList[selectedKaryawan].avatar);
                                    setShowKaryawanAvatarZoom(true);
                                  }
                                }}
                                className={cn(
                                  "w-20 h-20 rounded-full border-4 border-slate-100 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-800 flex items-center justify-center shadow-sm shrink-0",
                                  props.kasirList?.[selectedKaryawan]?.avatar && "cursor-pointer hover:opacity-90 active:scale-95 transition-all"
                                )}
                              >
                                {props.kasirList[selectedKaryawan].avatar ? (
                                  <img src={props.kasirList[selectedKaryawan].avatar} alt="Avatar" className="w-full h-full object-cover" />
                                ) : (
                                  <i className="fa-solid fa-user text-3xl text-slate-300 dark:text-slate-600"></i>
                                )}
                              </div>
                              <div>
                                <h2 className="text-xl font-black text-slate-800 dark:text-white uppercase tracking-wider">{props.kasirList[selectedKaryawan].name}</h2>
                                <p className="text-xs font-bold text-indigo-500 mt-1 uppercase tracking-widest">{props.kasirList[selectedKaryawan].role} • ID: {selectedKaryawan}</p>
                              </div>
                            </div>

                            {(() => {
                              const kData = props.kasirList[selectedKaryawan];
                              const tenure = kData ? calculateTenure(kData.tanggalJoin) : null;
                              const isBonus = tenure && tenure.totalMonths > 0 && tenure.totalMonths % 6 === 0;
                              const stats = calculateAttendanceStats(selectedKaryawan, kData?.name || '', kData?.tanggalJoin || '', props.absensiList || [], props.activeStoreId || '');
                              
                              return (
                                <div className="space-y-6">
                                  {tenure && (
                                    <div className={`p-5 rounded-2xl border ${isBonus ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-indigo-50 border-indigo-100 text-indigo-900'} flex items-center justify-between`}>
                                      <div>
                                        <p className="text-[10px] font-black uppercase tracking-widest opacity-70">Masa Kerja (Terhitung dr tgl join)</p>
                                        <p className="text-lg font-black">{tenure.months} Bulan {tenure.days} Hari</p>
                                        {isBonus && <p className="text-xs font-bold text-amber-600 mt-1"><i className="fa-solid fa-gift mr-1 animate-bounce"></i> Waktunya Bonus 6 Bulanan! (Cek Tab Bonus di Menu Gaji)</p>}
                                      </div>
                                    </div>
                                  )}

                                  {/* Data yang diisi oleh Kasir */}
                                  <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 space-y-4">
                                    <h4 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest border-b border-slate-200 dark:border-slate-700 pb-2 flex items-center gap-2">
                                      <i className="fa-solid fa-user-gear text-indigo-600 dark:text-indigo-400"></i>
                                      Profil Kasir (Diisi oleh Kasir)
                                    </h4>
                                    <div className="grid grid-cols-2 gap-4 text-xs">
                                      <div>
                                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Nama Lengkap</p>
                                        <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">{kData.name || '-'}</p>
                                      </div>
                                      <div>
                                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">PIN Aplikasi</p>
                                        <p className="font-mono font-bold text-slate-800 dark:text-slate-200 bg-slate-200/60 dark:bg-slate-800 px-2 py-0.5 rounded w-max mt-0.5">{kData.pin || '-'}</p>
                                      </div>
                                      <div>
                                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Alamat Domisili</p>
                                        <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">{kData.alamat || '-'}</p>
                                      </div>
                                      <div>
                                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Tempat, Tanggal Lahir</p>
                                        <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                                          {kData.tempatLahir || kData.tanggalLahir ? (
                                            `${kData.tempatLahir || '-'}${kData.tanggalLahir ? `, ${new Date(kData.tanggalLahir).toLocaleDateString('id-ID', {day: 'numeric', month: 'long', year: 'numeric'})}` : ''}`
                                          ) : '-'}
                                        </p>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Rekap Kehadiran Bulan Ini */}
                                  <div className="bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/50 rounded-2xl p-5 space-y-3">
                                    <div className="flex items-center justify-between text-indigo-900 dark:text-indigo-300 border-b border-indigo-100 dark:border-indigo-900/30 pb-2">
                                      <span className="text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
                                        <i className="fa-solid fa-fingerprint text-indigo-600 dark:text-indigo-400"></i>
                                        Kehadiran Bulan Ini (Absensi)
                                      </span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-4 text-center">
                                      <div className="bg-white dark:bg-slate-800 border border-indigo-50 dark:border-indigo-950/30 rounded-xl p-3">
                                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Hadir</p>
                                        <p className="text-sm font-black text-emerald-600 dark:text-emerald-400 mt-1">{stats.hadir} Hari</p>
                                      </div>
                                      <div className="bg-white dark:bg-slate-800 border border-indigo-50 dark:border-indigo-950/30 rounded-xl p-3">
                                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Izin / Cuti</p>
                                        <p className="text-sm font-black text-amber-600 dark:text-amber-400 mt-1">{stats.izin} Hari</p>
                                      </div>
                                      <div className="bg-white dark:bg-slate-800 border border-indigo-50 dark:border-indigo-950/30 rounded-xl p-3">
                                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Tidak Absen</p>
                                        <p className="text-sm font-black text-rose-600 dark:text-rose-400 mt-1">{stats.tidakAbsen} Hari</p>
                                      </div>
                                    </div>
                                    <p className="text-[9px] font-bold text-indigo-500/70 dark:text-indigo-400/70 text-center mt-1 uppercase tracking-widest">
                                      * Hari tidak absen dianggap sebagai Libur/Off Karyawan
                                    </p>
                                  </div>

                                  {/* Pengaturan Owner */}
                                  <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl p-5 space-y-5">
                                    <h4 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest border-b border-slate-100 dark:border-slate-700 pb-2 flex items-center gap-2">
                                      <i className="fa-solid fa-user-lock text-indigo-600 dark:text-indigo-400"></i>
                                      Kelola HR & Catatan Kerja (Diatur oleh Owner)
                                    </h4>
                                    
                                    <div className="space-y-4">
                                      <div>
                                        <div className="flex justify-between items-center mb-1">
                                          <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">Awal Join Kerja</label>
                                          {(!isEditingJoinDate && !!editKaryawanJoin) && (
                                            <button 
                                              type="button"
                                              onClick={() => setIsEditingJoinDate(true)}
                                              className="text-[8px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                                            >
                                              <i className="fa-solid fa-pen text-[7px]"></i> Edit Tanggal
                                            </button>
                                          )}
                                        </div>
                                        {(!isEditingJoinDate && !!editKaryawanJoin) ? (
                                          <div className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                                            {new Date(editKaryawanJoin).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                                          </div>
                                        ) : (
                                          <input
                                            type="date"
                                            value={editKaryawanJoin}
                                            onChange={e => setEditKaryawanJoin(e.target.value)}
                                            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-indigo-500"
                                            style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                                          />
                                        )}
                                      </div>

                                      <div>
                                        <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">Catatan Awal Kerja / Catatan Owner</label>
                                        <textarea
                                          value={editKaryawanCatatan}
                                          onChange={e => setEditKaryawanCatatan(e.target.value)}
                                          placeholder="Contoh: Mulai bekerja shift pagi, jaminan ijazah asli, performa awal baik, dll"
                                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-indigo-500 min-h-[80px] resize-y"
                                          style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                                        />
                                      </div>
                                    </div>
                                    
                                    <div className="flex gap-4">
                                      <button
                                        onClick={async () => {
                                          try {
                                            if (props.onSaveCashierSelf) {
                                              await props.onSaveCashierSelf(selectedKaryawan, {
                                                ...props.kasirList![selectedKaryawan],
                                                tanggalJoin: editKaryawanJoin,
                                                catatanAwalKerja: editKaryawanCatatan
                                              });
                                              setIsEditingJoinDate(false); // Kunci kembali setelah berhasil disimpan
                                              notifySettingSaved('Data karyawan berhasil disimpan!');
                                            }
                                          } catch (err: any) {
                                            alert(err.message || "Gagal menyimpan HR kasir");
                                          }
                                        }}
                                        className={cn(
                                          "flex-1 font-black py-4 rounded-xl text-xs uppercase tracking-widest transition-all active:scale-95 shadow-md flex items-center justify-center gap-2",
                                          savedStatus
                                            ? "bg-emerald-600 text-white scale-[0.98]"
                                            : "bg-indigo-600 hover:bg-indigo-700 text-white"
                                        )}
                                        style={{ color: '#ffffff' }}
                                      >
                                        {savedStatus ? (
                                          <>
                                            <i className="fa-solid fa-circle-check animate-bounce"></i>
                                            Berhasil Disimpan!
                                          </>
                                        ) : (
                                          <>
                                            <i className="fa-solid fa-floppy-disk"></i>
                                            Simpan Data Karyawan
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}



                          </div>
                        ) : (
                          <div className="h-full flex flex-col items-center justify-center text-slate-300 dark:text-slate-700">
                            <i className="fa-solid fa-id-card-clip text-6xl mb-4"></i>
                            <p className="text-xs font-bold uppercase tracking-widest">Pilih karyawan untuk melihat detail</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'promo' && props.kasirRole === 'owner' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  {props.activeStoreId === 'all' && (
                    <div className="p-4 bg-amber-50 text-amber-800 rounded-2xl border border-amber-200 text-xs font-bold text-center uppercase tracking-widest">
                      <i className="fa-solid fa-circle-info mr-2"></i> Pilih toko spesifik untuk mengedit teks berjalan.
                    </div>
                  )}
                  {/* Foto Banner Promosi Manager */}
                  {renderPromoBannerManager(false)}

                  <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm">
                    <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-1">Teks Berjalan & Pengumuman</h3>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 mb-6 font-bold uppercase">Atur pesan promosi atau instruksi kerja yang akan tampil di halaman utama</p>

                    <div className="space-y-6">
                      <div>
                        <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">Teks Pengumuman Utama (Highlight Card)</label>
                        <input
                          type="text"
                          value={localMainAnnouncement}
                          onChange={(e) => setLocalMainAnnouncement(e.target.value)}
                          onBlur={() => {
                            if (localMainAnnouncement !== props.mainAnnouncement) {
                              props.onSaveMainAnnouncement?.(localMainAnnouncement)
                            }
                          }}
                          placeholder="Contoh: INFO: Dapatkan cashback aksesoris s/d 20% hari ini!"
                          disabled={props.activeStoreId === 'all'}
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800 outline-none transition-all"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-2 px-1">
                          <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest">Teks Slide Berjalan (Maksimal 15 Baris)</label>
                          <span className="text-[8px] font-black text-orange-600 bg-orange-50 dark:bg-orange-950/30 dark:text-orange-400 px-2.5 py-1 rounded-full uppercase tracking-wider">Animasi Teks Berjalan</span>
                        </div>
                        <div className="relative">
                          <textarea
                            rows={8}
                            value={localRunningTextsText}
                            onChange={(e) => setLocalRunningTextsText(e.target.value)}
                            onBlur={() => {
                              const lines = localRunningTextsText.split('\n');
                              const newTexts = Array(15).fill('');
                              lines.slice(0, 15).forEach((line, i) => {
                                newTexts[i] = line;
                              });
                              props.onSaveRunningTexts?.(newTexts);
                            }}
                            placeholder="Tulis pesan promosi Anda di sini (satu baris = satu pesan)...&#10;Contoh:&#10;Promo Transfer Bank admin cuma 3rb!&#10;Sedia voucher kuota internet terlengkap!&#10;Bayar listrik & BPJS cepat tanpa antre."
                            disabled={props.activeStoreId === 'all'}
                            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3.5 text-xs font-bold text-slate-900 dark:text-white focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800 outline-none transition-all resize-none min-h-[180px]"
                          />
                          <div className="absolute bottom-3 right-4 text-[8px] font-black text-slate-400 dark:text-slate-500 pointer-events-none uppercase tracking-widest">
                            Tekan Enter untuk baris baru
                          </div>
                        </div>
                        <p className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase mt-2 ml-1 italic">* Teks akan berganti secara otomatis setiap beberapa detik pada dashboard mobile kasir.</p>
                      </div>

                      {props.activeStoreId !== 'all' && (
                        <div className="pt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={handleSavePromoManual}
                            className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-[10px] font-black uppercase tracking-wider shadow-sm active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                          >
                            <i className="fa-solid fa-floppy-disk"></i> Simpan Pengumuman &amp; Teks
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'pantau' && props.kasirRole === 'owner' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm">
                    <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-1">Opsi Pemantauan</h3>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 mb-6 font-bold uppercase">Sesuaikan visualisasi dan kontrol kasir di halaman utama</p>

                    <div className="flex items-center justify-between p-6 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-700">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shadow-sm border border-slate-100 dark:border-slate-700">
                          <i className="fa-solid fa-filter text-sm"></i>
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-slate-800 dark:text-slate-200">Filter Kasir di Beranda</h4>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase mt-0.5">Tampilkan opsi cek per kasir di Dashboard</p>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          const current = localStorage.getItem(storageKeyFilter) !== 'false';
                          localStorage.setItem(storageKeyFilter, (!current).toString());
                          window.dispatchEvent(new Event('storage'));
                          setSavedStatus(true);
                          setTimeout(() => setSavedStatus(false), 2000);
                        }}
                        className={cn(
                          "w-14 h-8 rounded-full p-1 transition-all duration-300 relative",
                          (localStorage.getItem(storageKeyFilter) !== 'false') ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-700"
                        )}
                      >
                        <div className={cn(
                          "w-6 h-6 bg-white rounded-full shadow-md transition-all duration-300",
                          (localStorage.getItem(storageKeyFilter) !== 'false') ? "translate-x-6" : "translate-x-0"
                        )}></div>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'printer' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm max-w-xl w-full mx-auto">
                    <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-1">Koneksi Printer Bluetooth POS</h3>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase mb-6">Konfigurasi hardware thermal via Layanan Print RawBT.</p>

                    <div className="space-y-4">
                      {/* Smart Bluetooth Printer Section (PC) */}
                      <div className="p-5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl">
                        {isAndroidBridgeAvailable() && (
                          <div className="mb-4 p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl flex items-center gap-2.5">
                            <i className="fa-solid fa-bolt text-emerald-600 dark:text-emerald-400 text-sm"></i>
                            <div className="text-[10px] text-emerald-800 dark:text-emerald-300 font-bold">
                              Driver Kiosk WebAppPrinter Aktif — Printer dikelola langsung secara native oleh Android.
                            </div>
                          </div>
                        )}

                        <div className="flex justify-between items-center mb-3">
                          <div className="flex items-center gap-3">
                            <div className={`w-3.5 h-3.5 rounded-full ${btMacAddress ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'}`}></div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100 uppercase">PRINTER BLUETOOTH THERMAL</h4>
                                <span className={`text-[8px] font-black px-2 py-0.5 rounded-md uppercase ${
                                  btMacAddress ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400' : 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400'
                                }`}>
                                  {btMacAddress ? 'SIAP PAKAI (ON-DEMAND)' : 'BELUM DISANDINGKAN'}
                                </span>
                              </div>
                              <p className="text-[9px] text-slate-500 font-bold mt-1">
                                {btMacAddress 
                                  ? `Perangkat: ${btPrinterName || 'Printer'} • MAC: ${btMacAddress}` 
                                  : 'Belum ada printer yang tersimpan di aplikasi.'}
                              </p>
                              <p className="text-[8px] text-slate-400 font-medium mt-0.5">
                                Mode Pintar On-Demand: Printer otomatis tersambung saat klik tombol Cetak di kasir & bebas sleep tanpa putus.
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {btMacAddress ? (
                              <>
                                <button 
                                  type="button"
                                  onClick={handleTestPrint}
                                  className="text-[9px] font-black px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm active:scale-95 transition-all flex items-center gap-1.5"
                                  style={{ color: '#ffffff' }}
                                >
                                  <i className="fa-solid fa-print"></i> TES CETAK
                                </button>
                                <button 
                                  type="button"
                                  onClick={scanBluetoothDevices}
                                  disabled={btConnecting || isScanningBt}
                                  className="text-[9px] font-black px-3.5 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-700 dark:text-slate-200 rounded-xl active:scale-95 transition-all"
                                >
                                  {isScanningBt ? 'MEMINDAI...' : 'GANTI'}
                                </button>
                                <button 
                                  type="button"
                                  onClick={handleForgetPrinter}
                                  className="text-[9px] font-black px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl active:scale-95 transition-all"
                                  title="Lupakan Printer"
                                >
                                  <i className="fa-solid fa-trash-can"></i>
                                </button>
                              </>
                            ) : (
                              <button 
                                type="button"
                                onClick={scanBluetoothDevices}
                                disabled={btConnecting || isScanningBt}
                                className="text-[9px] font-black px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl active:scale-95 transition-all shadow-sm"
                                style={{ color: '#ffffff' }}
                              >
                                {isScanningBt ? 'MEMINDAI DAFTAR...' : 'CARI PRINTER'}
                              </button>
                            )}
                          </div>
                        </div>
                        
                        {pairedDevices.length > 0 && (
                          <div className="mt-4 border-t border-slate-200 dark:border-slate-700 pt-3">
                            <p className="text-[9px] font-bold text-slate-500 mb-2">PILIH PRINTER DARI PERANGKAT TERSANDING (PAIRED):</p>
                            <div className="space-y-2 max-h-[160px] overflow-y-auto">
                              {pairedDevices.map((device) => (
                                <button
                                  key={device.address}
                                  onClick={() => pairAndSavePrinter(device)}
                                  disabled={btConnecting}
                                  className="w-full flex items-center justify-between p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-blue-400 active:bg-blue-50 transition-colors text-left"
                                >
                                  <div>
                                    <p className="text-[10px] font-bold text-slate-800 dark:text-slate-200">{device.name || 'Printer Bluetooth'}</p>
                                    <p className="text-[8px] font-mono text-slate-400">{device.address}</p>
                                  </div>
                                  <span className="text-[9px] font-black text-blue-600 bg-blue-50 dark:bg-blue-900/30 px-3 py-1.5 rounded-lg">
                                    {btConnecting ? 'MENYAMBUNGKAN...' : 'PILIH & SIMPAN'}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="p-4 bg-blue-50/50 dark:bg-blue-950/10 border border-blue-100/50 dark:border-blue-900/30 rounded-2xl">
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                            <i className="fa-brands fa-bluetooth-b text-base"></i>
                          </div>
                          <div>
                            <h4 className="text-[11px] font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-0.5">Driver Printer RawBT</h4>
                            <p className="text-[9px] text-slate-600 dark:text-slate-400 font-bold leading-relaxed mb-3">
                              Aplikasi menggunakan intent. Pastikan aplikasi <strong className="text-blue-600 dark:text-blue-400">RawBT Print Service</strong> terinstal dari Play Store.
                            </p>
                            <div className="flex gap-2 flex-col">
                              <a 
                                href="https://play.google.com/store/apps/details?id=ru.a402d.rawbtprinter" 
                                target="_blank"
                                rel="noreferrer"
                                className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-[9px] font-black uppercase tracking-widest rounded-lg transition-all text-center"
                                style={{ color: '#ffffff' }}
                              >
                                <i className="fa-brands fa-google-play mr-1.5"></i> Download RawBT
                              </a>
                              <button 
                                onClick={handleTestPrint}
                                className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-600 text-[9px] font-black uppercase tracking-widest rounded-lg transition-all"
                              >
                                <i className="fa-solid fa-print mr-1.5"></i> Tes Print Thermal
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Opsi Auto-Print Slip Gaji & Struk */}
                      <div className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                            <i className="fa-solid fa-print text-sm"></i>
                          </div>
                          <div>
                            <h4 className="text-[11px] font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest">
                              Auto-Print Slip Gaji
                            </h4>
                            <p className="text-[9px] text-slate-500 dark:text-slate-400 font-bold leading-tight mt-0.5">
                              Cetak otomatis langsung saat printer Bluetooth terhubung (tanpa buka dialog preview).
                            </p>
                          </div>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-3">
                          <input 
                            type="checkbox" 
                            checked={autoPrintGaji} 
                            onChange={(e) => {
                              const val = e.target.checked;
                              setAutoPrintGaji(val);
                              localStorage.setItem('auto_print_gaji', String(val));
                            }} 
                            className="sr-only peer" 
                          />
                          <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-[10px] font-bold uppercase mt-4">
                         <div className="p-4 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-900 flex flex-col justify-center items-center text-center">
                            <i className="fa-solid fa-text-width text-slate-400 mb-2 text-lg"></i>
                            <span className="block text-[9px] text-slate-400 dark:text-slate-500 font-black mb-1">UKURAN KERTAS DUKUNGAN</span>
                            <span className="font-extrabold text-slate-800 dark:text-slate-200">58mm & 80mm</span>
                         </div>
                         <div className="p-4 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-900 flex flex-col justify-center items-center text-center">
                            <i className="fa-solid fa-bolt text-slate-400 mb-2 text-lg"></i>
                            <span className="block text-[9px] text-slate-400 dark:text-slate-500 font-black mb-1">MODE PENCETAKAN</span>
                            <span className="font-extrabold text-slate-800 dark:text-slate-200">ESC/POS Teks Cepat</span>
                         </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'backup' && props.kasirRole === 'owner' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Backup Card */}
                    <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm flex flex-col justify-between">
                      <div>
                        <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-6">
                          <i className="fa-solid fa-file-export text-lg"></i>
                        </div>
                        <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-1">Ekspor Data Lokal</h3>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase mb-4">Unduh salinan cadangan lengkap seluruh riwayat pembukuan kasir</p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-semibold">
                          Data akan diunduh dalam format berkas JSON terenkripsi. Berkas ini dapat digunakan untuk restore data pada perangkat kasir baru atau ketika memindahkan aplikasi.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-4 mt-8">
                        <button
                          onClick={handleExportData}
                          className="w-full bg-blue-600 hover:bg-blue-700 text-white font-black py-4 rounded-xl text-xs uppercase tracking-widest transition-all active:scale-95 shadow-md flex flex-col items-center justify-center gap-1"
                          style={{ color: '#ffffff' }}
                        >
                          <i className="fa-solid fa-file-code text-lg mb-1"></i>
                          JSON Backup
                        </button>
                        <button
                          onClick={handleExportCSV}
                          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-4 rounded-xl text-xs uppercase tracking-widest transition-all active:scale-95 shadow-md flex flex-col items-center justify-center gap-1"
                          style={{ color: '#ffffff' }}
                        >
                          <i className="fa-solid fa-file-excel text-lg mb-1"></i>
                          Excel / CSV
                        </button>
                      </div>
                    </div>

                    {/* Reset Card */}
                    <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm flex flex-col justify-between">
                      <div>
                        <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-6">
                          <i className="fa-solid fa-triangle-exclamation text-lg"></i>
                        </div>
                        <h3 className="text-sm font-black text-rose-600 uppercase tracking-widest mb-1">Reset Sistem Aplikasi</h3>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase mb-4">Kembalikan pengaturan & bersihkan cache lokal aplikasi</p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-semibold">
                          <strong className="text-rose-600">PERINGATAN!</strong> Tindakan ini akan menghapus semua kredensial login kasir, nama toko, subteks, serta data sementara di perangkat ini. Pastikan Anda telah melakukan sinkronisasi cloud terlebih dahulu.
                        </p>
                      </div>
                      <button
                        onClick={handleResetSystem}
                        className="mt-8 w-full bg-rose-600 hover:bg-rose-700 text-white font-black py-4 rounded-xl text-xs uppercase tracking-widest transition-all active:scale-95 shadow-md flex items-center justify-center gap-2"
                        style={{ color: '#ffffff' }}
                      >
                        <i className="fa-solid fa-rotate-left"></i>
                        Reset Sistem
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'cloud' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm">
                    <div className="flex flex-col items-center text-center max-w-xl mx-auto py-4">
                      <div className="w-16 h-16 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center mb-5 border border-purple-100 dark:border-purple-900/50 shadow-inner">
                        <i className={cn("fa-solid text-2xl", isCloudLoading ? "fa-circle-notch fa-spin" : "fa-database")}></i>
                      </div>

                      <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-1">Pengaturan Online Database & Cloud</h3>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase mb-6">Pusat kontrol sinkronisasi data kasir, stok, dan laporan secara realtime</p>

                      {/* Live Database Status Card */}
                      <div className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 mb-5 text-left flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "w-3.5 h-3.5 rounded-full shrink-0",
                            dbStatus === 'connected' ? "bg-emerald-500 animate-pulse shadow-sm shadow-emerald-400" : dbStatus === 'checking' ? "bg-amber-400 animate-spin" : "bg-rose-500"
                          )} />
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-slate-100">
                                {dbStatus === 'connected' ? 'Supabase Online Database' : dbStatus === 'checking' ? 'Memeriksa Server Online...' : 'Koneksi Database Offline'}
                              </h4>
                              <span className={cn(
                                "text-[8px] font-black uppercase px-2 py-0.5 rounded-md",
                                dbStatus === 'connected' ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400" : dbStatus === 'checking' ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700"
                              )}>
                                {dbStatus === 'connected' ? 'Terhubung' : dbStatus === 'checking' ? 'Checking' : 'Terputus'}
                              </span>
                            </div>
                            <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase mt-0.5">
                              {dbStatus === 'connected' && dbPingTime !== null ? `Latensi Jaringan: ${dbPingTime} ms • Sinkron Otomatis Aktif` : dbStatus === 'checking' ? 'Menghubungkan ke server PostgreSQL Supabase...' : 'Perangkat tidak terhubung ke internet'}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => checkDatabaseConnection(true)}
                          disabled={dbStatus === 'checking'}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[9px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
                          title="Cek respon server sekarang"
                        >
                          <i className={cn("fa-solid", dbStatus === 'checking' ? "fa-circle-notch fa-spin text-amber-500" : "fa-bolt text-purple-600")}></i>
                          <span>Tes Ping</span>
                        </button>
                      </div>

                      {/* Detail Status Grid */}
                      <div className="grid grid-cols-3 gap-3 w-full mb-6">
                        <div className="p-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-center">
                          <span className="block text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase mb-1">Penyedia Database</span>
                          <span className="text-[10px] font-black text-slate-800 dark:text-slate-200">Supabase Cloud</span>
                        </div>
                        <div className="p-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-center">
                          <span className="block text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase mb-1">Status Auto-Sync</span>
                          <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400">Aktif Realtime</span>
                        </div>
                        <div className="p-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-center">
                          <span className="block text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase mb-1">Terakhir Sinkron</span>
                          <span className="text-[10px] font-black text-purple-700 dark:text-purple-400">
                            {lastSyncTime ? new Date(lastSyncTime).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : 'Belum Pernah'}
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={handleSyncAll}
                        disabled={isCloudLoading}
                        className="w-full bg-purple-600 hover:bg-purple-700 text-white py-4 px-6 rounded-2xl font-black text-xs shadow-lg shadow-purple-200 dark:shadow-none uppercase tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-50 mb-4"
                        style={{ color: '#ffffff' }}
                      >
                        <i className={isCloudLoading ? "fa-solid fa-circle-notch fa-spin" : "fa-solid fa-arrows-rotate"}></i>
                        {isCloudLoading ? 'Membaca dan Menyinkronkan...' : 'MULAI UPDATE SYNC (UPLOAD & DOWNLOAD)'}
                      </button>

                      <div className="grid grid-cols-2 gap-4 w-full">
                        <button
                          onClick={handleUploadToCloud}
                          disabled={isCloudLoading}
                          className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 py-3.5 px-4 rounded-xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                        >
                          <i className="fa-solid fa-cloud-arrow-up text-purple-600"></i>
                          Upload Data Lokal
                        </button>
                        <button
                          onClick={handleDownloadFromCloud}
                          disabled={isCloudLoading}
                          className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 py-3.5 px-4 rounded-xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                        >
                          <i className="fa-solid fa-cloud-arrow-down text-purple-600"></i>
                          Download Data Cloud
                        </button>
                      </div>

                      <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-tighter mt-6 leading-relaxed">
                        * Update Sync akan mengunggah data lokal Anda ke server cloud terlebih dahulu, lalu mengunduh versi komprehensif terbaru untuk disamakan pada semua perangkat kasir.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'kasirSelf' && props.kasirRole === 'kasir' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm max-w-xl">
                    <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-1">Pengaturan Profil Kasir</h3>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 mb-6 font-bold uppercase">Lengkapi biodata dan atur PIN pengaman kasir Anda</p>

                    <div className="space-y-4">
                      {/* Avatar Upload */}
                      <div className="flex justify-center mb-6">
                        <div 
                          onClick={() => {
                            setAvatarEditorSrc(editKasirAvatar || '');
                            setEditorZoom(1);
                            setEditorOffset({ x: 0, y: 0 });
                            setShowAvatarEditor(true);
                          }}
                          className="w-24 h-24 rounded-full border-4 border-slate-100 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-800 flex items-center justify-center cursor-pointer hover:opacity-90 active:scale-95 transition-all shadow-sm"
                        >
                          {editKasirAvatar ? (
                            <img src={editKasirAvatar} alt="Avatar" className="w-full h-full object-cover" />
                          ) : (
                            <i className="fa-solid fa-user text-3xl text-slate-300 dark:text-slate-600"></i>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">Nama Kasir / Petugas</label>
                          <input
                            type="text"
                            value={editKasirName}
                            onChange={e => setEditKasirName(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800"
                            style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                          />
                        </div>

                        <div>
                          <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">Password Keamanan Kasir (Minimal 4 Karakter)</label>
                          <div className="relative">
                            <input
                              type={showKasirPin ? "text" : "password"}
                              maxLength={30}
                              value={editKasirPin}
                              onChange={e => setEditKasirPin(e.target.value)}
                              placeholder="Masukkan Password"
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800 tracking-widest"
                              style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                            />
                            <button
                              type="button"
                              onClick={() => setShowKasirPin(!showKasirPin)}
                              className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                              title={showKasirPin ? "Sembunyikan Password" : "Lihat Password"}
                            >
                              <i className={showKasirPin ? "fa-solid fa-eye text-sm" : "fa-solid fa-eye-slash text-sm"}></i>
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">Alamat Domisili</label>
                          <input
                            type="text"
                            value={editKasirAlamat}
                            onChange={e => setEditKasirAlamat(e.target.value)}
                            placeholder="Opsional"
                            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800"
                            style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                          />
                        </div>

                        <div className="flex gap-4">
                          <div className="flex-1">
                            <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">Tempat Lahir</label>
                            <input
                              type="text"
                              value={editKasirTempatLahir}
                              onChange={e => setEditKasirTempatLahir(e.target.value)}
                              placeholder="Opsional"
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800"
                              style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                            />
                          </div>
                          <div className="flex-1">
                            <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest block mb-2 ml-1">Tanggal Lahir</label>
                            <input
                              type="date"
                              value={editKasirTanggalLahir}
                              onChange={e => setEditKasirTanggalLahir(e.target.value)}
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800"
                              style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                            />
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={async () => {
                          if (!editKasirName.trim()) {
                            alert("Nama kasir tidak boleh kosong!");
                            return;
                          }
                          if (editKasirPin.length < 4) {
                            alert("Password minimal harus 4 karakter!");
                            return;
                          }
                          try {
                            if (props.onSaveCashierSelf && props.currentUsername) {
                              await props.onSaveCashierSelf(props.currentUsername, {
                                name: editKasirName.trim(),
                                pin: editKasirPin,
                                alamat: editKasirAlamat,
                                tempatLahir: editKasirTempatLahir,
                                tanggalLahir: editKasirTanggalLahir,
                                avatar: editKasirAvatar
                              });
                              setSavedStatus(true);
                              setTimeout(() => setSavedStatus(false), 2000);
                            }
                          } catch (err: any) {
                            alert(err.message || "Gagal menyimpan perubahan kasir");
                          }
                        }}
                        className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black py-4 rounded-xl text-xs uppercase tracking-widest transition-all active:scale-95 shadow-md flex items-center justify-center gap-2 mt-4"
                        style={{ color: '#ffffff' }}
                      >
                        <i className="fa-solid fa-circle-check"></i>
                        Simpan PIN & Nama Kasir
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={cn("page-view hide-scrollbar bg-slate-50/70", props.active && "active")}>
      {renderSettingSavedToast()}
      {/* HEADER TOKO IDENTIK BERANDA */}
      <GlobalHeader 
        storePhoto={props.storePhoto}
        storeName={props.storeName}
        storeSubtext={props.storeSubtext}
        kasirName={props.kasirName}
        kasirRole={props.kasirRole}
        dayName={dayName}
        fullDate={fullDate}
        clockStr={clockStr}
        onMenuClick={() => props.setIsSidePanelOpen?.(true)}
      />

      <div className="mx-1.5 mb-5 mt-[-1.25rem] relative z-[40]">
        <div className="bg-gradient-to-r from-[#004A8B] to-[#0069BA] rounded-t-[1.5rem] rounded-b-[2rem] shadow-lg border-[2px] border-white p-3.5 overflow-hidden relative">
          <div className="flex items-center gap-3">
             <div className="w-10 h-10 rounded-full border border-white/40 bg-white/10 flex items-center justify-center shrink-0">
               <i className="fa-solid fa-user-gear text-lg text-white"></i>
             </div>
             <div className="flex-1 min-w-0">
               <p className="text-[10px] font-bold text-white mb-0.5 truncate">Kelola profil dan keamanan</p>
               <h2 className="text-base font-black text-white leading-none truncate">Pengaturan Akun</h2>
             </div>
          </div>
        </div>
      </div>

      <div className="px-1.5 pb-6">

        <div className="space-y-3">
          {/* Owner Only Settings */}
          {props.kasirRole === 'owner' && (() => {
            const ownerData = props.kasirList?.['owner'] || {};
            const ownerName = ownerData.name || props.kasirName || 'Owner';
            const ownerAvatar = ownerData.avatar || '';
            const ownerJoin = ownerData.tanggalJoin || '';
            const ownerTenure = ownerJoin ? calculateTenure(ownerJoin) : null;
            const ownerStats = calculateAttendanceStats('owner', ownerName, ownerJoin, props.absensiList || [], props.activeStoreId || '');
            const ownerTotal = ownerStats.hadir + ownerStats.izin + ownerStats.tidakAbsen;
            const ownerHadirRate = ownerTotal > 0 ? (ownerStats.hadir / ownerTotal) * 100 : 100;
            let ownerBadge = { label: 'Bintang', icon: '⭐', color: 'bg-amber-100 text-amber-700' };
            if (ownerHadirRate >= 95) ownerBadge = { label: 'Bintang', icon: '⭐', color: 'bg-amber-100 text-amber-700' };
            else if (ownerHadirRate >= 80) ownerBadge = { label: 'Rajin', icon: '🏅', color: 'bg-emerald-100 text-emerald-700' };
            else if (ownerHadirRate >= 60) ownerBadge = { label: 'Cukup', icon: '👍', color: 'bg-blue-100 text-blue-700' };
            return (
            <div className="mb-4 space-y-3">

              {/* KARTU PROFIL OWNER */}
              <div className="bg-gradient-to-br from-indigo-600 to-blue-700 rounded-2xl p-4 shadow-lg">
                <div className="flex items-center gap-3.5">
                  <div className="relative shrink-0">
                    <div className="w-14 h-14 rounded-2xl overflow-hidden bg-white/20 border-2 border-white/40 flex items-center justify-center shadow-inner">
                      {ownerAvatar ? (
                        <img src={ownerAvatar} alt="Avatar" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-2xl font-black text-white">{ownerName.charAt(0).toUpperCase()}</span>
                      )}
                    </div>
                    <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-400 border-2 border-white rounded-full" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[8px] font-black text-white/60 uppercase tracking-widest leading-none mb-0.5">PROFIL OWNER</p>
                    <p className="text-sm font-black text-white leading-tight truncate">{ownerName}</p>
                    <p className="text-[9px] text-blue-200 font-bold mt-0.5 truncate">{props.storeName || 'ALFAZA CELL'} · Owner</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-amber-300/30 text-amber-200">👑 OWNER</span>
                      <span className={cn('text-[9px] font-black px-2 py-0.5 rounded-full', ownerBadge.color)}>{ownerBadge.icon} {ownerBadge.label}</span>
                    </div>
                  </div>
                </div>
                {ownerTenure && (
                  <div className="mt-3 pt-3 border-t border-white/20 flex items-center gap-3">
                    <div className="flex-1">
                      <p className="text-[8px] font-black text-white/50 uppercase tracking-widest">Masa Kerja</p>
                      <p className="text-xs font-black text-white">{ownerTenure.months} Bln {ownerTenure.days} Hr</p>
                    </div>
                    <div className="flex gap-3 text-center">
                      <div><p className="text-sm font-black text-emerald-300">{ownerStats.hadir}</p><p className="text-[7px] font-black text-white/50 uppercase">Hadir</p></div>
                      <div><p className="text-sm font-black text-amber-300">{ownerStats.izin}</p><p className="text-[7px] font-black text-white/50 uppercase">Izin</p></div>
                      <div><p className="text-sm font-black text-rose-300">{ownerStats.tidakAbsen}</p><p className="text-[7px] font-black text-white/50 uppercase">Absen</p></div>
                    </div>
                  </div>
                )}
              </div>

              {/* Akun Google */}
              <div className="bg-white border border-gray-100 p-3.5 rounded-2xl shadow-sm flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-red-50 text-red-500 flex items-center justify-center shrink-0">
                  <i className="fa-brands fa-google text-xs"></i>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[8px] font-bold text-gray-400 uppercase tracking-widest leading-none mb-0.5">AKUN GOOGLE TERTAUT</p>
                  <p className="text-[11px] font-black text-gray-800 truncate">{props.googleEmail || 'Tidak diketahui'}</p>
                </div>
              </div>
            </div>
            );
          })()}

          {/* PROFIL KASIR CARD (di atas Sinkronisasi Cloud) */}
          {props.kasirRole === 'kasir' && (() => {
            const myData = props.kasirList?.[props.currentUsername || ''] || {};
            const myName = myData.name || props.kasirName || props.currentUsername || 'Kasir';
            const myAvatar = myData.avatar || '';
            const myJoin = myData.tanggalJoin || '';
            const myTenure = myJoin ? calculateTenure(myJoin) : null;
            const myStats = calculateAttendanceStats(
              props.currentUsername || '',
              myName,
              myJoin,
              props.absensiList || [],
              props.activeStoreId || ''
            );
            // --- COMPUTATION UNTUK SHIFT & ABSENSI RIIL ---
            const todayD = new Date();
            const currentFilterMonth = todayD.toLocaleDateString('en-CA').substring(0, 7);
            const uLower = (props.currentUsername || '').toLowerCase().trim();
            const nLower = (myName || '').toLowerCase().trim();
            const myAbsensi = (props.absensiList || []).filter(a => {
              if (!a.tanggal || !a.tanggal.startsWith(currentFilterMonth)) return false;
              const aUser = (a.username || '').toLowerCase().trim();
              const aNama = (a.nama || a.nama_kasir || '').toLowerCase().trim();
              return (
                (uLower && aUser === uLower) ||
                (nLower && aNama === nLower) ||
                (nLower && aUser === nLower) ||
                (uLower && aNama === uLower)
              );
            });
            const attendedEntries = myAbsensi.filter(a => a.status !== 'Libur' && a.status !== 'Izin');
            const uniqueAttendedDates = new Set(attendedEntries.map(a => a.tanggal));
            const totalHadir = uniqueAttendedDates.size;
            
            const joinD = myJoin ? new Date(myJoin) : new Date(todayD.getFullYear(), todayD.getMonth(), 1);
            const startD = joinD > new Date(todayD.getFullYear(), todayD.getMonth(), 1) ? joinD : new Date(todayD.getFullYear(), todayD.getMonth(), 1);
            const daysPassed = Math.max(0, Math.floor((todayD.getTime() - startD.getTime()) / (1000 * 3600 * 24)) + 1);
            
            let effectiveDaysPassed = daysPassed;
            if (!uniqueAttendedDates.has(todayD.toLocaleDateString('en-CA'))) {
              effectiveDaysPassed = Math.max(0, todayD.getDate() - 1);
            }
            const totalLibur = Math.max(0, effectiveDaysPassed - totalHadir);

            let pagi = 0;
            let siang = 0;
            const latePagiDates: {tanggal: string, jam: string}[] = [];

            const dailyFirstEntries = new Map<string, any>();
            attendedEntries.forEach(entry => {
              if (!dailyFirstEntries.has(entry.tanggal)) {
                dailyFirstEntries.set(entry.tanggal, entry);
              }
            });

            dailyFirstEntries.forEach(entry => {
              const info = getShiftInfo(entry.jam_masuk, financialSettings, entry.shift);
              if (info.isPagi) {
                pagi++;
                if (info.isLate) {
                  latePagiDates.push({tanggal: entry.tanggal, jam: `${entry.jam_masuk} (-${info.lateMins}m)`});
                }
              } else if (info.isSiang || (!info.isPagi && entry.jam_masuk && entry.jam_masuk !== '-')) {
                siang++;
              }
            });
            latePagiDates.sort((a, b) => b.tanggal.localeCompare(a.tanggal));

            // Hitung badge kinerja & kedisiplinan secara adil berbasis kehadiran & ketepatan waktu
            const lateCount = latePagiDates.length;
            const disciplinedRate = totalHadir > 0 
              ? Math.max(0, Math.round(((totalHadir - lateCount) / totalHadir) * 100))
              : 100;

            let badge = { label: 'Baru', icon: '🌱', color: 'bg-slate-100 text-slate-600' };
            let badgeDesc = 'Belum ada data kehadiran bulan ini.';

            if (totalHadir > 0) {
              if (lateCount === 0 && totalHadir >= 5) {
                badge = { label: 'Bintang', icon: '⭐', color: 'bg-amber-100 text-amber-700' };
                badgeDesc = 'Kehadiran sempurna & selalu tepat waktu! Luar biasa.';
              } else if (lateCount <= 1 && totalHadir >= 2) {
                badge = { label: 'Rajin', icon: '🏅', color: 'bg-emerald-100 text-emerald-700' };
                badgeDesc = `Kehadiran sangat baik (${totalHadir}x hadir). Pertahankan!`;
              } else if (disciplinedRate >= 60 || lateCount <= 2) {
                badge = { label: 'Aktif', icon: '👍', color: 'bg-blue-100 text-blue-700' };
                badgeDesc = `Kasir aktif bertugas (${totalHadir}x hadir). Terus tingkatkan!`;
              } else {
                badge = { label: 'Perlu Evaluasi', icon: '⚠️', color: 'bg-rose-100 text-rose-600' };
                badgeDesc = `Terdapat ${lateCount} catatan keterlambatan dari ${totalHadir} kehadiran.`;
              }
            }

            return (
              <div className="mb-4">
                {/* Profil Card */}
                <button
                  onClick={() => setShowProfilPanel(true)}
                  className="w-full bg-white border border-gray-100 rounded-2xl shadow-sm p-4 flex items-center gap-3.5 active:scale-[0.98] transition-all text-left hover:shadow-md"
                >
                  {/* Avatar */}
                  <div className="relative shrink-0">
                    <div className="w-14 h-14 rounded-2xl overflow-hidden bg-gradient-to-br from-indigo-100 to-blue-100 border-2 border-indigo-200 flex items-center justify-center shadow-sm">
                      {myAvatar ? (
                        <img src={myAvatar} alt="Avatar" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-2xl font-black text-indigo-400">{myName.charAt(0).toUpperCase()}</span>
                      )}
                    </div>
                    {/* Online dot */}
                    <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-500 border-2 border-white rounded-full" />
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-[8px] font-black text-gray-400 uppercase tracking-widest leading-none mb-0.5">PROFIL KASIR</p>
                    <p className="text-sm font-black text-gray-900 leading-tight truncate">{myName}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                        KASIR
                      </span>
                      <span className={cn('text-[9px] font-black px-2 py-0.5 rounded-full', badge.color)}>
                        {badge.icon} {badge.label}
                      </span>
                    </div>
                  </div>

                  {/* Chevron */}
                  <i className="fa-solid fa-chevron-right text-[11px] text-gray-300 shrink-0" />
                </button>

                {/* Bottom Sheet: Detail Profil */}
                {showProfilPanel && (
                  <div className="fixed inset-0 z-[200] flex flex-col justify-end" onClick={() => setShowProfilPanel(false)}>
                    {/* Backdrop */}
                    <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
                    {/* Sheet */}
                    <div
                      className="relative w-full max-w-md mx-auto bg-white rounded-t-[2rem] max-h-[90dvh] overflow-y-auto pb-10 animate-in slide-in-from-bottom-4 duration-300"
                      onClick={e => e.stopPropagation()}
                    >
                      {/* Handle bar */}
                      <div className="flex justify-center pt-3 pb-1">
                        <div className="w-10 h-1 bg-gray-200 rounded-full" />
                      </div>

                      {/* Header */}
                      <div className="px-5 pt-3 pb-4 border-b border-gray-100">
                        <div className="flex items-center gap-4">
                          <div 
                            className="w-16 h-16 rounded-2xl overflow-hidden bg-gradient-to-br from-indigo-100 to-blue-100 border-2 border-indigo-200 flex items-center justify-center shadow-md shrink-0 cursor-pointer relative group"
                            onClick={() => {
                              setAvatarEditorSrc(editKasirAvatar || myAvatar || '');
                              setEditorZoom(1);
                              setEditorOffset({ x: 0, y: 0 });
                              setShowAvatarEditor(true);
                            }}
                          >
                            {myAvatar ? (
                              <img src={myAvatar} alt="Avatar" className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-3xl font-black text-indigo-400">{myName.charAt(0).toUpperCase()}</span>
                            )}
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                              <i className="fa-solid fa-camera text-white text-lg"></i>
                            </div>
                          </div>
                          <div className="flex-1 min-w-0">
                            <h2 className="text-lg font-black text-gray-900 leading-tight">{myName}</h2>
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 inline-flex items-center gap-1">
                                <i className="fa-solid fa-id-badge text-[10px]"></i> KASIR
                              </span>
                              <span className={cn('text-[9px] font-black px-2 py-0.5 rounded-full', badge.color)}>
                                {badge.icon} {badge.label}
                              </span>
                            </div>
                          </div>
                          
                          <button 
                            onClick={() => setShowEditProfilPanel(true)} 
                            className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 shadow-sm active:scale-95 transition-all"
                          >
                            <i className="fa-solid fa-pen-to-square text-xs" />
                          </button>
                          
                          <button onClick={() => setShowProfilPanel(false)} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center shrink-0 active:scale-95 transition-all ml-1">
                            <i className="fa-solid fa-xmark text-gray-500 text-xs" />
                          </button>
                        </div>
                      </div>

                      <div className="px-5 pt-4 space-y-4">

                        {/* Statistik Kehadiran (UI Baru) */}
                        <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 relative overflow-hidden group">
                          <div className="absolute top-0 left-0 w-1 h-full bg-teal-500"></div>
                          <h4 className="text-[11px] font-black text-gray-800 uppercase tracking-widest mb-3 pl-1">
                            {myName}
                          </h4>
                          
                          <div className="grid grid-cols-4 gap-2 text-center">
                            <div className="bg-teal-50/50 rounded-xl p-2 border border-teal-50">
                              <p className="text-[8px] font-bold text-teal-600 uppercase mb-1">Hadir</p>
                              <p className="text-[12px] font-black text-teal-700">{totalHadir}</p>
                            </div>
                            <div 
                              className={cn("bg-orange-50/50 rounded-xl p-2 border transition-all", latePagiDates.length > 0 ? "border-orange-300 cursor-pointer active:scale-95 shadow-sm" : "border-orange-50")}
                              onClick={() => latePagiDates.length > 0 ? setShowSelfLateHistory(!showSelfLateHistory) : undefined}
                            >
                              <div className="flex items-center justify-center gap-1 mb-1">
                                <p className="text-[8px] font-bold text-orange-600 uppercase">Pagi</p>
                                {latePagiDates.length > 0 && <i className="fa-solid fa-circle-exclamation text-[8px] text-red-500 animate-pulse" title="Ada riwayat telat"></i>}
                              </div>
                              <p className="text-[12px] font-black text-orange-700">{pagi}</p>
                            </div>
                            <div className="bg-indigo-50/50 rounded-xl p-2 border border-indigo-50">
                              <p className="text-[8px] font-bold text-indigo-600 uppercase mb-1">Siang</p>
                              <p className="text-[12px] font-black text-indigo-700">{siang}</p>
                            </div>
                            <div className="bg-rose-50/50 rounded-xl p-2 border border-rose-50">
                              <p className="text-[8px] font-bold text-rose-600 uppercase mb-1">Libur</p>
                              <p className="text-[12px] font-black text-rose-700">{totalLibur}</p>
                            </div>
                          </div>
                          
                          {showSelfLateHistory && latePagiDates.length > 0 && (
                            <div className="mt-3 p-3 bg-red-50/80 rounded-xl border border-red-100 animate-in slide-in-from-top-2 fade-in duration-300">
                              <p className="text-[9px] font-black text-red-800 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                                <i className="fa-solid fa-clock-rotate-left text-red-600"></i> Riwayat Telat <span className="lowercase font-bold opacity-80">({latePagiDates.length} x telat)</span>
                              </p>
                              <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1 custom-scrollbar">
                                {latePagiDates.map((late, idx) => {
                                  const [y, m, d] = late.tanggal.split('-');
                                  const dateObj = new Date(Number(y), Number(m)-1, Number(d));
                                  const dateStr = dateObj.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
                                  return (
                                    <div key={idx} className="flex justify-between items-center text-[10px] bg-white px-2.5 py-2 rounded-lg border border-red-50/50 shadow-sm">
                                      <span className="font-bold text-gray-700">{dateStr}</span>
                                      <span className="font-black text-red-600 bg-red-100/50 px-1.5 py-0.5 rounded">{late.jam}</span>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          )}
                        </div>

                        {totalHadir > 0 && (
                          <div className="mt-3">
                            <div className="flex justify-between text-[8px] font-bold text-gray-400 mb-1">
                              <span>Tingkat Ketepatan Waktu</span>
                              <span className="font-black text-gray-700">{disciplinedRate}%</span>
                            </div>
                            <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                              <div className="h-full bg-gradient-to-r from-emerald-400 to-teal-500 rounded-full transition-all" style={{ width: `${disciplinedRate}%` }} />
                            </div>
                          </div>
                        )}

                        {/* Badge Kinerja */}
                        <div className={cn('rounded-2xl p-4 border flex items-center gap-3', badge.color.replace('text-', 'border-').replace('bg-', 'bg-') + '/40')}>
                          <div className={cn('w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shadow-sm border', badge.color)}>
                            {badge.icon}
                          </div>
                          <div>
                            <p className="text-[8px] font-black uppercase tracking-widest opacity-70 mb-0.5">Badge Kinerja</p>
                            <p className="font-black text-sm">{badge.label}</p>
                            <p className="text-[9px] font-bold opacity-60 mt-0.5">
                              {badgeDesc}
                            </p>
                          </div>
                        </div>

                        {/* Masa Kerja */}
                        {myTenure && (
                          <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm">
                            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-2"><i className="fa-solid fa-briefcase mr-1.5"></i>Masa Kerja</p>
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center">
                                <i className="fa-solid fa-calendar-days text-indigo-500 text-sm" />
                              </div>
                              <div>
                                <p className="text-sm font-black text-gray-900">{myTenure.months} Bulan {myTenure.days} Hari</p>
                                <p className="text-[9px] text-gray-400 font-bold">
                                  Mulai {myJoin ? new Date(myJoin).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'}
                                </p>
                              </div>
                              {myTenure.totalMonths > 0 && myTenure.totalMonths % 6 === 0 && (
                                <span className="ml-auto text-[9px] font-black bg-amber-100 text-amber-700 px-2 py-1 rounded-xl animate-bounce"><i className="fa-solid fa-gift mr-1"></i>Bonus!</span>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Data Pribadi */}
                        <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm space-y-3">
                          <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest"><i className="fa-solid fa-address-card mr-1.5"></i>Data Pribadi</p>
                          <div className="space-y-2.5">
                            {[{ label: 'Nama Lengkap', value: myName, icon: 'fa-user' },
                              { label: 'Tempat, Tgl Lahir', value: [myData.tempatLahir, myData.tanggalLahir ? new Date(myData.tanggalLahir).toLocaleDateString('id-ID') : ''].filter(Boolean).join(', ') || '-', icon: 'fa-cake-candles' },
                              { label: 'Alamat', value: myData.alamat || '-', icon: 'fa-map-marker-alt' },
                              { label: 'Awal Join Kerja', value: myJoin ? new Date(myJoin).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Belum diatur', icon: 'fa-calendar-check' },
                            ].map(({ label, value, icon }) => (
                              <div key={label} className="flex items-start gap-3">
                                <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0 mt-0.5">
                                  <i className={cn('fa-solid text-slate-400 text-[10px]', icon)} />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-[8px] font-black text-gray-400 uppercase tracking-widest leading-none mb-0.5">{label}</p>
                                  <p className="text-xs font-bold text-gray-800 leading-snug break-words">{value}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Tombol Edit Profil */}
                        <button
                          onClick={() => { setShowProfilPanel(false); setShowEditProfilPanel(true); }}
                          className="w-full bg-indigo-600 text-white font-black py-3 rounded-2xl text-[11px] uppercase tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all shadow-md shadow-indigo-200"
                          style={{ color: '#ffffff' }}
                        >
                          <i className="fa-solid fa-pen-to-square" />
                          Edit Profil Saya
                        </button>

                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Bottom Sheet: Edit Profil Kasir */}
          {showEditProfilPanel && (
            <div className="fixed inset-0 z-[200] flex flex-col justify-end" onClick={() => setShowEditProfilPanel(false)}>
              <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
              <div
                className="relative w-full max-w-md mx-auto bg-white rounded-t-[2rem] max-h-[90dvh] overflow-y-auto pb-10 animate-in slide-in-from-bottom-4 duration-300"
                onClick={e => e.stopPropagation()}
              >
                <div className="flex justify-center pt-3 pb-1">
                  <div className="w-10 h-1 bg-gray-200 rounded-full" />
                </div>
                
                <div className="px-5 pt-3 pb-4 border-b border-gray-100 flex justify-between items-center">
                  <h3 className="text-[13px] font-black text-gray-900 uppercase tracking-widest"><i className="fa-solid fa-pen-to-square mr-2 text-indigo-500"></i>Edit Profil Saya</h3>
                  <button onClick={() => setShowEditProfilPanel(false)} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center shrink-0 active:scale-95 transition-all">
                    <i className="fa-solid fa-xmark text-gray-500 text-xs" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  {/* Nama Kasir */}
                  <div>
                    <label className="text-[9px] font-black text-indigo-900 uppercase tracking-widest block mb-1">Nama Lengkap</label>
                    <input
                      type="text"
                      value={editKasirName}
                      onChange={e => setEditKasirName(e.target.value)}
                      className="w-full bg-indigo-50/30 border border-indigo-100 rounded-xl px-4 py-3 text-xs text-black outline-none focus:border-indigo-400 font-bold"
                      style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                    />
                  </div>

                  {/* Password */}
                  <div>
                    <label className="text-[9px] font-black text-indigo-900 uppercase tracking-widest block mb-1">Password Kasir (Minimal 4 Karakter)</label>
                    <div className="relative">
                      <input
                        type={showKasirPin ? "text" : "password"}
                        maxLength={30}
                        value={editKasirPin}
                        onChange={e => setEditKasirPin(e.target.value)}
                        placeholder="Masukkan Password"
                        className="w-full bg-indigo-50/30 border border-indigo-100 rounded-xl px-4 py-3 text-xs text-black outline-none focus:border-indigo-400 font-bold tracking-widest"
                        style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowKasirPin(!showKasirPin)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                        title={showKasirPin ? "Sembunyikan Password" : "Lihat Password"}
                      >
                        <i className={showKasirPin ? "fa-solid fa-eye text-xs" : "fa-solid fa-eye-slash text-xs"}></i>
                      </button>
                    </div>
                  </div>

                  {/* Alamat */}
                  <div>
                    <label className="text-[9px] font-black text-indigo-900 uppercase tracking-widest block mb-1">Alamat Domisili</label>
                    <input
                      type="text"
                      value={editKasirAlamat}
                      onChange={e => setEditKasirAlamat(e.target.value)}
                      placeholder="Opsional"
                      className="w-full bg-indigo-50/30 border border-indigo-100 rounded-xl px-4 py-3 text-xs text-black outline-none focus:border-indigo-400 font-bold"
                      style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                    />
                  </div>

                  {/* Tempat, Tgl Lahir */}
                  <div className="flex gap-3">
                    <div className="flex-1">
                      <label className="text-[9px] font-black text-indigo-900 uppercase tracking-widest block mb-1">Tempat Lahir</label>
                      <input
                        type="text"
                        value={editKasirTempatLahir}
                        onChange={e => setEditKasirTempatLahir(e.target.value)}
                        placeholder="Opsional"
                        className="w-full bg-indigo-50/30 border border-indigo-100 rounded-xl px-4 py-3 text-xs text-black outline-none focus:border-indigo-400 font-bold"
                        style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                      />
                    </div>
                    <div className="flex-1">
                      <label className="text-[9px] font-black text-indigo-900 uppercase tracking-widest block mb-1">Tgl Lahir</label>
                      <input
                        type="date"
                        value={editKasirTanggalLahir}
                        onChange={e => setEditKasirTanggalLahir(e.target.value)}
                        className="w-full bg-indigo-50/30 border border-indigo-100 rounded-xl px-4 py-3 text-xs text-black outline-none focus:border-indigo-400 font-bold"
                        style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                      />
                    </div>
                  </div>

                  <button
                    onClick={async () => {
                      if (!editKasirName.trim()) {
                        alert("Nama kasir tidak boleh kosong!");
                        return;
                      }
                      if (editKasirPin.length < 4) {
                        alert("Password minimal harus 4 karakter!");
                        return;
                      }
                      try {
                        if (props.onSaveCashierSelf && props.currentUsername) {
                          await props.onSaveCashierSelf(props.currentUsername, {
                            name: editKasirName.trim(),
                            pin: editKasirPin,
                            alamat: editKasirAlamat,
                            tempatLahir: editKasirTempatLahir,
                            tanggalLahir: editKasirTanggalLahir,
                            avatar: editKasirAvatar
                          });
                          notifySettingSaved('Profil & Password Kasir berhasil disimpan!');
                          setTimeout(() => setShowEditProfilPanel(false), 1200);
                        }
                      } catch (err: any) {
                        alert(err.message || "Gagal menyimpan perubahan kasir");
                      }
                    }}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black py-3.5 rounded-xl text-[11px] uppercase tracking-widest transition-all active:scale-95 shadow-md flex items-center justify-center gap-2 mt-4"
                    style={{ color: '#ffffff' }}
                  >
                    <i className="fa-solid fa-save text-sm"></i>
                    Simpan Perubahan
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── MENU PENGATURAN PER KATEGORI (MOBILE) ── */}
          {(() => {
            const renderPrinterItem = () => (
              <>
            {/* Printer Bluetooth */}
            <button
              onClick={() => setOpenCategory(openCategory === 'printer' ? null : 'printer')}
              className={cn(
                "w-full flex items-center px-4 py-3 transition-colors text-left",
                openCategory === 'printer' ? "bg-slate-100/90 border-l-4 border-l-slate-600" : "hover:bg-gray-50 active:bg-gray-100"
              )}
            >
              <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 mr-3">
                <i className="fa-solid fa-print text-xs"></i>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-[11.5px] font-black text-slate-900 leading-tight">Printer Struk Bluetooth</p>
                      <span className={cn("text-[8px] font-black px-1.5 py-0.5 rounded-full", btMacAddress ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60" : "bg-slate-100 text-slate-500")}>{btMacAddress ? 'Siap Pakai' : 'Belum Diatur'}</span>
                    </div>
                    <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">Sambungkan &amp; tes cetak printer 58mm / 80mm</p>
              </div>
              <i className={cn("fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2 transition-transform duration-200", openCategory === 'printer' && "rotate-90 text-slate-700")} />
            </button>
            {openCategory === 'printer' && (
              <div className="p-4 bg-slate-100/80 border-t border-l-4 border-l-slate-600 border-slate-300 animate-in slide-in-from-top-2 duration-300 space-y-4">
                 {/* Smart Bluetooth Printer Section (Mobile) */}
                 <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-3 h-3 rounded-full ${btMacAddress ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'}`}></div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <h4 className="text-[10px] font-extrabold text-slate-800 uppercase">PRINTER THERMAL</h4>
                            <span className={`text-[7px] font-black px-1.5 py-0.5 rounded uppercase ${
                              btMacAddress ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                            }`}>
                              {btMacAddress ? 'SIAP PAKAI' : 'BELUM DIATUR'}
                            </span>
                          </div>
                          <p className="text-[8px] text-slate-500 font-bold mt-0.5">
                            {btMacAddress ? `${btPrinterName || 'Printer'} (${btMacAddress})` : 'Belum disandingkan'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {btMacAddress ? (
                          <>
                            <button 
                              type="button"
                              onClick={handleTestPrint}
                              className="text-[8px] font-black px-2.5 py-1.5 bg-emerald-600 text-white rounded-lg active:scale-95 shadow-sm"
                              style={{ color: '#ffffff' }}
                            >
                              TES PRINT
                            </button>
                            <button 
                              type="button"
                              onClick={scanBluetoothDevices}
                              disabled={btConnecting || isScanningBt}
                              className="text-[8px] font-black px-2 py-1.5 bg-slate-100 text-slate-700 rounded-lg active:scale-95"
                            >
                              GANTI
                            </button>
                            <button 
                              type="button"
                              onClick={handleForgetPrinter}
                              className="text-[8px] font-black px-2 py-1.5 bg-rose-50 text-rose-600 rounded-lg active:scale-95"
                              title="Lupakan"
                            >
                              <i className="fa-solid fa-trash-can"></i>
                            </button>
                          </>
                        ) : (
                          <button 
                            type="button"
                            onClick={scanBluetoothDevices}
                            disabled={btConnecting || isScanningBt}
                            className="text-[8px] font-black px-3 py-1.5 bg-blue-600 text-white rounded-lg active:scale-95 shadow-sm"
                            style={{ color: '#ffffff' }}
                          >
                            {isScanningBt ? 'MEMINDAI...' : 'CARI'}
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-[7.5px] text-slate-400 font-medium leading-tight">
                      Mode Pintar On-Demand: Printer otomatis tersambung saat Anda menekan tombol Cetak Struk di kasir.
                    </p>
                    
                    {pairedDevices.length > 0 && (
                      <div className="border-t border-slate-100 pt-2.5">
                        <p className="text-[8px] font-bold text-slate-500 mb-1.5">PILIH PRINTER YANG SUDAH DISANDINGKAN (PAIRED):</p>
                        <div className="space-y-1.5 max-h-[140px] overflow-y-auto">
                          {pairedDevices.map((device) => (
                            <button
                              key={device.address}
                              onClick={() => pairAndSavePrinter(device)}
                              disabled={btConnecting}
                              className="w-full flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-lg active:bg-blue-50 text-left"
                            >
                              <div>
                                <p className="text-[9px] font-bold text-slate-800">{device.name || 'Printer Bluetooth'}</p>
                                <p className="text-[7px] font-mono text-slate-400">{device.address}</p>
                              </div>
                              <span className="text-[8px] font-black text-blue-600 bg-blue-100 px-2 py-1 rounded">
                                {btConnecting ? 'MENYAMBUNG...' : 'PILIH & SIMPAN'}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                 </div>

                 <div className="p-4 bg-blue-50/50 border border-blue-100 rounded-xl">
                    <div className="flex items-start gap-3">
                       <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                          <i className="fa-brands fa-bluetooth-b"></i>
                       </div>
                       <div>
                          <h4 className="text-[11px] font-black text-slate-800 uppercase tracking-widest mb-0.5">Driver Printer RawBT</h4>
                          <p className="text-[9px] text-slate-600 font-bold leading-relaxed mb-3">
                            Aplikasi menggunakan intent. Pastikan aplikasi <strong className="text-blue-600">RawBT Print Service</strong> terinstal dari Play Store.
                          </p>
                          <div className="flex gap-2 flex-col">
                            <a 
                              href="https://play.google.com/store/apps/details?id=ru.a402d.rawbtprinter" 
                              target="_blank"
                              rel="noreferrer"
                              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-[9px] font-black uppercase tracking-widest rounded-lg transition-all text-center"
                              style={{ color: '#ffffff' }}
                            >
                              <i className="fa-brands fa-google-play mr-1.5"></i> Download RawBT
                            </a>
                            <button 
                              onClick={handleTestPrint}
                              className="w-full py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-[9px] font-black uppercase tracking-widest rounded-lg transition-all text-center"
                            >
                              <i className="fa-solid fa-print mr-1.5"></i> Tes Print Thermal
                            </button>
                          </div>
                       </div>
                    </div>
                 </div>

                 <div className="grid grid-cols-2 gap-2 text-[9px] text-slate-500 font-semibold uppercase mt-4">
                    <div className="p-3 border border-slate-200 rounded-xl bg-white shadow-sm flex flex-col justify-center items-center text-center">
                       <i className="fa-solid fa-text-width text-slate-400 mb-1.5"></i>
                       <span className="block text-[8px] text-slate-400 font-bold mb-0.5">DUKUNGAN</span>
                       <span className="font-extrabold text-slate-700">58mm & 80mm</span>
                    </div>
                    <div className="p-3 border border-slate-200 rounded-xl bg-white shadow-sm flex flex-col justify-center items-center text-center">
                       <i className="fa-solid fa-bolt text-slate-400 mb-1.5"></i>
                       <span className="block text-[8px] text-slate-400 font-bold mb-0.5">MODE</span>
                       <span className="font-extrabold text-slate-700">ESC/POS</span>
                    </div>
                 </div>
              </div>
            )}
              </>
            );
            const renderCloudItem = () => (
              <>
            {/* Sinkronisasi Cloud */}
            <button
              onClick={() => setOpenCategory(openCategory === 'cloud' ? null : 'cloud')}
              className={cn(
                "w-full flex items-center px-4 py-3 transition-colors text-left",
                openCategory === 'cloud' ? "bg-purple-50/90 border-l-4 border-l-purple-500" : "hover:bg-gray-50 active:bg-gray-100"
              )}
            >
              <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 mr-3">
                <i className="fa-solid fa-database text-xs"></i>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-[11.5px] font-black text-slate-900 leading-tight">{props.kasirRole === 'owner' ? 'Sinkronisasi & Data Online' : 'Sinkronisasi Data Cloud'}</p>
                      <span className={cn("text-[8px] font-black px-1.5 py-0.5 rounded-full", dbStatus === 'connected' ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60" : dbStatus === 'checking' ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700")}>{dbStatus === 'connected' ? 'Online' : dbStatus === 'checking' ? 'Cek...' : 'Offline'}</span>
                    </div>
                    <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">{props.kasirRole === 'owner' ? 'Cek koneksi server, upload & ambil data cloud' : 'Cek jaringan internet & segarkan data kasir'}</p>
              </div>
              <i className={cn("fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2 transition-transform duration-200", openCategory === 'cloud' && "rotate-90 text-purple-600")} />
            </button>
            {openCategory === 'cloud' && (
              <div className="p-4 bg-purple-50/75 border-t border-l-4 border-l-purple-500 border-purple-200 animate-in slide-in-from-top-2 duration-300 space-y-3">
                {/* Live Connection Card */}
                <div className="p-3 bg-white border border-purple-100 rounded-xl flex items-center justify-between shadow-sm">
                  <div className="flex items-center gap-2.5">
                    <div className={cn(
                      "w-3 h-3 rounded-full shrink-0",
                      dbStatus === 'connected' ? "bg-emerald-500 animate-pulse shadow-sm shadow-emerald-400" : dbStatus === 'checking' ? "bg-amber-400 animate-spin" : "bg-rose-500"
                    )} />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-black text-gray-800 uppercase">
                          {dbStatus === 'connected' ? 'DATABASE ONLINE' : dbStatus === 'checking' ? 'MEMERIKSA...' : 'DATABASE OFFLINE'}
                        </span>
                        <span className={cn(
                          "text-[7px] font-black uppercase px-1.5 py-0.2 rounded",
                          dbStatus === 'connected' ? "bg-emerald-100 text-emerald-700" : dbStatus === 'checking' ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700"
                        )}>
                          {dbStatus === 'connected' ? 'TERKONEKSI' : dbStatus === 'checking' ? 'CHECK' : 'TERPUTUS'}
                        </span>
                      </div>
                      <p className="text-[8px] font-bold text-gray-400 mt-0.5">
                        {dbStatus === 'connected' && dbPingTime !== null ? `Supabase Cloud • Respon ${dbPingTime}ms` : 'Periksa jaringan internet Anda'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => checkDatabaseConnection(true)}
                    disabled={dbStatus === 'checking'}
                    className="px-2.5 py-1 bg-purple-50 hover:bg-purple-100 active:scale-95 text-purple-700 text-[8px] font-black rounded-lg border border-purple-200 transition-all flex items-center gap-1"
                  >
                    <i className={cn("fa-solid text-[7px]", dbStatus === 'checking' ? "fa-circle-notch fa-spin text-amber-500" : "fa-bolt")}></i>
                    Ping DB
                  </button>
                </div>

                {/* Status Badges */}
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="p-2 bg-white border border-purple-100 rounded-xl">
                    <span className="block text-[7px] font-bold text-gray-400 uppercase">AUTO-SYNC REALTIME</span>
                    <span className="text-[9px] font-black text-emerald-600">Aktif Antar Kasir</span>
                  </div>
                  <div className="p-2 bg-white border border-purple-100 rounded-xl">
                    <span className="block text-[7px] font-bold text-gray-400 uppercase">TERAKHIR SINKRON</span>
                    <span className="text-[9px] font-black text-purple-700">
                      {lastSyncTime ? new Date(lastSyncTime).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : 'Belum'}
                    </span>
                  </div>
                </div>

                <button
                  onClick={handleSyncAll}
                  disabled={isCloudLoading}
                  className="w-full bg-purple-600 border border-purple-600 text-white py-3 rounded-xl font-black text-[10px] shadow-lg shadow-purple-200 uppercase tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all hover:bg-purple-700 disabled:opacity-50"
                  style={{ color: '#ffffff' }}
                >
                  <i className={isCloudLoading ? "fa-solid fa-circle-notch fa-spin" : "fa-solid fa-arrows-rotate"}></i>
                  {isCloudLoading ? 'Sedang Sinkronisasi...' : 'UPDATE SYNC SEMUA'}
                </button>

                <div className="flex gap-2">
                  <button onClick={handleUploadToCloud} disabled={isCloudLoading} className="flex-1 bg-white border border-purple-200 text-purple-700 py-2.5 rounded-xl font-black text-[9px] shadow-sm uppercase tracking-widest flex items-center justify-center gap-1.5 active:scale-95 transition-all hover:bg-purple-50 disabled:opacity-50">
                    <i className={isCloudLoading ? "fa-solid fa-circle-notch fa-spin" : "fa-solid fa-cloud-arrow-up"}></i>
                    Upload Lokal
                  </button>
                  <button onClick={handleDownloadFromCloud} disabled={isCloudLoading} className="flex-1 bg-white border border-purple-200 text-purple-700 py-2.5 rounded-xl font-black text-[9px] shadow-sm uppercase tracking-widest flex items-center justify-center gap-1.5 active:scale-95 transition-all hover:bg-purple-50 disabled:opacity-50">
                    <i className={isCloudLoading ? "fa-solid fa-circle-notch fa-spin" : "fa-solid fa-cloud-arrow-down"}></i>
                    Download Cloud
                  </button>
                </div>

                <p className="text-[8px] text-gray-500 font-bold uppercase tracking-tighter px-1 text-center mt-1">
                  * Update Sync = Upload data lokal ke server online, lalu ambil pembaruan termutakhir untuk diselaraskan ke semua perangkat kasir.
                </p>
              </div>
            )}
              </>
            );
            const renderOtomatisItem = () => (
              <>
                {/* Harga Modal & Ket Otomatis */}
                <button
                  onClick={() => openOtomatisTab('teks')}
                  className="w-full flex items-center px-4 py-3.5 hover:bg-blue-50/40 active:bg-blue-50 transition-colors text-left"
                >
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mr-3">
                    <i className="fa-solid fa-bolt text-xs"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11.5px] font-black text-slate-900 leading-tight">Harga Modal &amp; Ket Otomatis</p>
                    <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">Atur harga modal, jual, dan keterangan di form transaksi</p>
                  </div>
                  <i className="fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2" />
                </button>
              </>
            );
            const renderAdminOtomatisItem = () => (
              <>
                {/* Biaya Admin Otomatis */}
                <button
                  onClick={() => openOtomatisTab('admin')}
                  className="w-full flex items-center px-4 py-3.5 hover:bg-emerald-50/40 active:bg-emerald-50 transition-colors text-left"
                >
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mr-3">
                    <i className="fa-solid fa-percent text-xs"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11.5px] font-black text-slate-900 leading-tight">Biaya Admin Otomatis</p>
                    <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">Atur tarif admin bertingkat per nominal transaksi</p>
                  </div>
                  <i className="fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2" />
                </button>
              </>
            );
            const renderFeeAplikasiItem = () => (
              <>
                {/* Setting Fee Aplikasi & Tujuan Transaksi */}
                <button
                  onClick={() => openOtomatisTab('fee')}
                  className="w-full flex items-center px-4 py-3.5 hover:bg-amber-50/40 active:bg-amber-50 transition-colors text-left"
                >
                  <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 mr-3">
                    <i className="fa-solid fa-coins text-xs"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11.5px] font-black text-slate-900 leading-tight">Setting Fee Aplikasi</p>
                    <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">Biaya admin aplikasi / potongan fee bank &amp; tujuan</p>
                  </div>
                  <i className="fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2" />
                </button>
              </>
            );
            const renderCustomNamaAplikasiItem = () => (
              <>
                {/* Custom Nama Aplikasi & Tombol (Khusus Owner) */}
                <button
                  onClick={() => openOtomatisTab('tombol')}
                  className="w-full flex items-center px-4 py-3.5 hover:bg-purple-50/40 active:bg-purple-50 transition-colors text-left"
                >
                  <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 mr-3">
                    <i className="fa-solid fa-sliders text-xs"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11.5px] font-black text-slate-900 leading-tight">Custom Nama Aplikasi</p>
                    <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">Kustomisasi nama tombol layanan ke seluruh HP kasir</p>
                  </div>
                  <i className="fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2" />
                </button>
              </>
            );

            if (props.kasirRole === 'owner') {
              return (
                <div className="space-y-4">
                  {/* Kelompok 1: Toko & Karyawan */}
                  <div>
                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1.5 mb-1.5">Toko &amp; Karyawan</p>
                    <div className="bg-white rounded-2xl border border-slate-300/80 shadow-sm overflow-hidden divide-y divide-slate-200/80">
                      <div>
                {/* Edit Profil Toko */}
                <button
                  onClick={() => setOpenCategory(openCategory === 'profil' ? null : 'profil')}
                  className={cn(
                    "w-full flex items-center px-4 py-3 transition-colors text-left",
                    openCategory === 'profil' ? "bg-emerald-50/90 border-l-4 border-l-emerald-500" : "hover:bg-gray-50 active:bg-gray-100"
                  )}
                >
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mr-3">
                    <i className="fa-solid fa-user-pen text-xs"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-[11.5px] font-black text-slate-900 leading-tight">Profil &amp; Identitas Toko</p>
                    </div>
                    <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">Nama konter, logo toko, dan slogan struk</p>
                  </div>
                  <i className={cn("fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2 transition-transform duration-200", openCategory === 'profil' && "rotate-90 text-emerald-600")} />
                </button>
                {openCategory === 'profil' && (
                  <div className="p-3.5 bg-emerald-50/80 border-t border-l-4 border-l-emerald-500 border-emerald-200 animate-in slide-in-from-top-2 duration-300">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-600 shadow-sm border border-emerald-200 shrink-0">
                        <i className="fa-solid fa-store text-xs"></i>
                      </div>
                      <div>
                        <p className="text-[10px] font-black text-emerald-900 uppercase tracking-widest">Identitas Toko</p>
                        <p className="text-[8px] text-emerald-700 font-bold mt-0.5 leading-snug">Ubah nama, slogan, &amp; logo toko.</p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {/* Identitas (Logo & Teks) */}
                      <div className="bg-white rounded-xl p-3 border border-emerald-100 shadow-sm space-y-3">
                        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                          <div className="relative group cursor-pointer shrink-0 mx-auto sm:mx-0" onClick={() => document.getElementById('photoInput')?.click()}>
                            {props.storePhoto ? (
                              <img src={props.storePhoto} alt="Store" className="w-12 h-12 rounded-xl object-cover border border-emerald-50 shadow-sm transition-transform group-hover:scale-105" />
                            ) : (
                              <div className="w-12 h-12 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-400 border border-emerald-100 shadow-sm">
                                <i className="fa-solid fa-camera"></i>
                              </div>
                            )}
                            <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-emerald-600 text-white rounded-full border-2 border-white flex items-center justify-center shadow-md">
                              <i className="fa-solid fa-pen text-[7px]"></i>
                            </div>
                            <input id="photoInput" type="file" accept="image/*" className="hidden" onChange={handlePhotoChange} />
                          </div>
                          
                          <div className="flex-1 min-w-0 w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div className="min-w-0">
                              <label className="text-[8px] font-black text-gray-500 uppercase tracking-tight ml-1 mb-1 block">Nama Toko</label>
                              <input
                                type="text"
                                value={localStoreName}
                                onChange={(e) => setLocalStoreName(e.target.value)}
                                onBlur={() => { if (localStoreName !== props.storeName) props.onSaveStoreName?.(localStoreName) }}
                                placeholder="Ketik Nama Toko"
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-black text-gray-900 focus:ring-2 focus:ring-emerald-200 transition-all outline-none"
                                style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                              />
                            </div>
                            <div className="min-w-0">
                              <label className="text-[8px] font-black text-gray-500 uppercase tracking-tight ml-1 mb-1 block">Slogan Utama</label>
                              <input
                                type="text"
                                value={localStoreSubtext}
                                onChange={(e) => setLocalStoreSubtext(e.target.value)}
                                onBlur={() => { if (localStoreSubtext !== props.storeSubtext) props.onSaveStoreSubtext?.(localStoreSubtext) }}
                                placeholder="Contoh: Konter Pulsa & Aksesoris"
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-black text-gray-900 focus:ring-2 focus:ring-emerald-200 transition-all outline-none"
                                style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                              />
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleSaveProfilTokoManual}
                          className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider shadow-xs active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <i className="fa-solid fa-floppy-disk"></i> Simpan Profil Toko
                        </button>
                      </div>

                      {/* SECTION: PESAN PEMBERITAHUAN MENDADAK */}
                      <div className="bg-white rounded-xl p-3 border border-rose-100 shadow-sm space-y-3">
                        <h4 className="text-[9px] font-black uppercase tracking-widest text-rose-500 flex items-center gap-1.5 border-b border-rose-50 pb-1.5">
                          <i className="fa-solid fa-bullhorn"></i> Pesan Kasir
                        </h4>
                        
                        {isEditingPesan ? (
                          <div className="space-y-2.5">
                            <textarea
                              value={financialSettings.pesanMendadak || ''}
                              onChange={(e) => handleSaveFinancial('pesanMendadak', e.target.value)}
                              placeholder="Tulis pesan (Kosongkan utk hapus)"
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-black text-gray-900 focus:ring-2 focus:ring-rose-200 transition-all outline-none resize-none h-16"
                              style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                            />
                            <div className="flex gap-2">
                              <select
                                value={financialSettings.pesanDurasi || '1'}
                                onChange={(e) => {
                                  handleSaveFinancial('pesanDurasi', e.target.value)
                                  handleSaveFinancial('pesanStartDate', new Date().toISOString().split('T')[0])
                                }}
                                className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-[10px] font-black text-gray-900 focus:ring-2 focus:ring-rose-200 transition-all outline-none appearance-none cursor-pointer"
                                style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                              >
                                <option value="1">1 Hari</option>
                                <option value="3">3 Hari</option>
                                <option value="7">7 Hari</option>
                                <option value="selamanya">Selamanya</option>
                              </select>
                              <button onClick={() => {
                                if (!financialSettings.pesanStartDate && financialSettings.pesanMendadak) {
                                  handleSaveFinancial('pesanStartDate', new Date().toISOString().split('T')[0])
                                }
                                setIsEditingPesan(false)
                                notifySettingSaved('Pesan pemberitahuan kasir berhasil disimpan!')
                              }} className="px-4 bg-rose-600 text-white font-black rounded-lg text-[9px] uppercase tracking-widest active:scale-95 transition-all">
                                Simpan
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col sm:flex-row gap-2 items-center">
                            <div className="flex-1 w-full flex items-center justify-between bg-rose-50 px-3 py-2 rounded-lg border border-rose-100/50">
                              <div className="flex-1 mr-2 min-w-0">
                                <p className="text-[8px] font-black text-rose-800 uppercase tracking-widest">
                                  {financialSettings.pesanMendadak ? 'Pesan Aktif' : 'Tidak Ada Pesan'}
                                </p>
                                {financialSettings.pesanMendadak && (
                                  <p className="text-xs font-bold text-rose-900 mt-0.5 truncate">{financialSettings.pesanMendadak}</p>
                                )}
                              </div>
                              <button onClick={() => setIsEditingPesan(true)} className="w-8 h-8 shrink-0 bg-white text-rose-600 rounded-lg shadow-sm border border-rose-100 flex items-center justify-center active:scale-90 transition-all">
                                <i className="fa-solid fa-pen-to-square text-[10px]"></i>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
                      </div>
                      <div>
                {/* Manajemen Kasir */}
                <button
                  onClick={() => setOpenCategory(openCategory === 'karyawan' ? null : 'karyawan')}
                  className={cn(
                    "w-full flex items-center px-4 py-3 transition-colors text-left",
                    openCategory === 'karyawan' ? "bg-indigo-50/90 border-l-4 border-l-indigo-500" : "hover:bg-gray-50 active:bg-gray-100"
                  )}
                >
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 mr-3">
                    <i className="fa-solid fa-users-gear text-xs"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-[11.5px] font-black text-slate-900 leading-tight">Kasir &amp; Karyawan</p>
                      <span className="text-[8px] font-black px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-600 border border-indigo-200/60">{Object.keys(props.kasirList || {}).filter(k => k !== 'owner').length} Kasir</span>
                    </div>
                    <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">Akun kasir, PIN kasir, masa kerja &amp; absensi</p>
                  </div>
                  <i className={cn("fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2 transition-transform duration-200", openCategory === 'karyawan' && "rotate-90 text-indigo-600")} />
                </button>
                {openCategory === 'karyawan' && (
                    <div className="p-4 bg-indigo-50/75 border-t border-l-4 border-l-indigo-500 border-indigo-200 animate-in slide-in-from-top-2 duration-300 space-y-4">
                      {props.activeStoreId === 'all' ? (
                        <div className="p-4 bg-amber-50 text-amber-800 rounded-2xl border border-amber-200 text-[10px] font-bold text-center uppercase tracking-widest">
                          <i className="fa-solid fa-circle-info block text-xl mb-2"></i> Pilih toko spesifik di atas untuk melihat karyawan
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <h4 className="text-[10px] font-black uppercase tracking-widest text-indigo-900 border-b border-indigo-100 pb-2">Pilih Karyawan</h4>
                          <div className="flex overflow-x-auto gap-3 pb-2 hide-scrollbar snap-x">
                            {Object.entries(props.kasirList || {}).filter(([kId]) => kId !== 'owner').map(([kId, kData]) => (
                              <button
                                key={kId}
                                onClick={() => {
                                  setSelectedKaryawan(kId);
                                  setIsEditingJoinDate(false);
                                  setEditKaryawanGaji(String(kData.gajiPokok || ''));
                                  setEditKaryawanJoin(kData.tanggalJoin || '');
                                  const stats = calculateAttendanceStats(kId, kData.name || '', kData.tanggalJoin, props.absensiList || [], props.activeStoreId || '');
                                  setEditKaryawanOff(String(kData.totalOffBulanIni !== undefined && kData.totalOffBulanIni !== null ? kData.totalOffBulanIni : stats.tidakAbsen));
                                  setEditKaryawanCatatan(kData.catatanAwalKerja || '');
                                }}
                                className={cn(
                                  "flex flex-col items-center gap-2 p-3 min-w-[80px] rounded-2xl border snap-center shrink-0 transition-all",
                                  selectedKaryawan === kId ? "bg-indigo-600 border-indigo-600 text-white shadow-md" : "bg-white border-indigo-100 text-slate-700"
                                )}
                              >
                                <div className="w-10 h-10 rounded-full overflow-hidden bg-indigo-100 text-indigo-400 flex items-center justify-center">
                                  {kData.avatar ? (
                                    <img src={kData.avatar} alt="Avatar" className="w-full h-full object-cover" />
                                  ) : (
                                    <i className="fa-solid fa-user"></i>
                                  )}
                                </div>
                                <span className="text-[9px] font-black uppercase tracking-widest truncate w-full text-center">{kData.name || kId}</span>
                              </button>
                            ))}
                            {Object.entries(props.kasirList || {}).filter(([kId]) => kId !== 'owner').length === 0 && (
                              <p className="text-[9px] text-slate-400 font-bold">Belum ada karyawan.</p>
                            )}
                          </div>

                          {selectedKaryawan && props.kasirList?.[selectedKaryawan] && (
                            <div className="bg-white rounded-2xl p-4 border border-indigo-100 shadow-sm mt-4 animate-in fade-in duration-300 space-y-4">
                              {(() => {
                                const kData = props.kasirList[selectedKaryawan];
                                const tenure = kData ? calculateTenure(kData.tanggalJoin) : null;
                                const isBonus = tenure && tenure.totalMonths > 0 && tenure.totalMonths % 6 === 0;
                                const stats = calculateAttendanceStats(selectedKaryawan, kData?.name || '', kData?.tanggalJoin || '', props.absensiList || [], props.activeStoreId || '');

                                return (
                                  <div className="space-y-4">
                                    {tenure && (
                                      <div className={`p-4 rounded-xl border ${isBonus ? 'bg-amber-50 border-amber-200' : 'bg-indigo-50 border-indigo-100'} flex flex-col gap-2`}>
                                        <div className="flex justify-between items-center">
                                          <div>
                                            <p className={`text-[8px] font-black uppercase tracking-widest ${isBonus ? 'text-amber-700/70' : 'text-indigo-900/70'}`}>Masa Kerja</p>
                                            <p className={`text-sm font-black ${isBonus ? 'text-amber-900' : 'text-indigo-900'}`}>{tenure.months} Bln {tenure.days} Hr</p>
                                          </div>
                                          <button onClick={() => setShowPaymentForm(!showPaymentForm)} className={`px-3 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest text-white shadow-sm active:scale-95 transition-all flex items-center gap-1.5 ${isBonus ? 'bg-amber-500 hover:bg-amber-600' : 'bg-indigo-600 hover:bg-indigo-700'}`}>
                                            <i className={showPaymentForm ? "fa-solid fa-xmark" : "fa-solid fa-money-bills"}></i>
                                            {showPaymentForm ? 'Batal' : 'Bayar'}
                                          </button>
                                        </div>
                                        {isBonus && <p className="text-[10px] font-bold text-amber-600"><i className="fa-solid fa-gift mr-1 animate-bounce"></i> Waktunya Bonus 6 Bulanan!</p>}
                                      </div>
                                    )}

                                    {/* Data yang diisi oleh Kasir */}
                                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                                      <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                                        <h4 className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                                          <i className="fa-solid fa-user-gear text-indigo-600"></i>
                                          Profil Kasir (Diisi oleh Kasir)
                                        </h4>
                                      </div>
                                      
                                      <div className="flex flex-col items-center mb-3">
                                        <div 
                                          onClick={() => {
                                            if (kData.avatar) {
                                              setKaryawanAvatarZoomSrc(kData.avatar);
                                              setShowKaryawanAvatarZoom(true);
                                            }
                                          }}
                                          className={cn(
                                            "w-20 h-20 rounded-full border-4 border-white shadow-sm overflow-hidden bg-indigo-100 flex items-center justify-center transition-all",
                                            kData.avatar ? "cursor-pointer hover:opacity-90 active:scale-95" : ""
                                          )}
                                        >
                                          {kData.avatar ? (
                                            <img src={kData.avatar} alt="Avatar" className="w-full h-full object-cover" />
                                          ) : (
                                            <i className="fa-solid fa-user text-2xl text-indigo-300"></i>
                                          )}
                                        </div>
                                        {kData.avatar && (
                                          <p className="text-[8px] font-bold text-slate-400 mt-1.5 uppercase tracking-widest text-center">Klik foto untuk perbesar</p>
                                        )}
                                      </div>

                                      <div className="grid grid-cols-2 gap-3 text-[10px]">
                                        <div>
                                          <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Nama Lengkap</p>
                                          <p className="font-bold text-slate-800 mt-0.5">{kData.name || '-'}</p>
                                        </div>
                                        <div>
                                          <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">PIN Aplikasi</p>
                                          <p className="font-mono font-bold text-slate-800 bg-slate-200/60 px-1.5 py-0.5 rounded w-max mt-0.5">{kData.pin || '-'}</p>
                                        </div>
                                        <div className="col-span-2">
                                          <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Alamat Domisili</p>
                                          <p className="font-bold text-slate-800 mt-0.5">{kData.alamat || '-'}</p>
                                        </div>
                                        <div className="col-span-2">
                                          <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Tempat, Tanggal Lahir</p>
                                          <p className="font-bold text-slate-800 mt-0.5">
                                            {kData.tempatLahir || kData.tanggalLahir ? (
                                              `${kData.tempatLahir || '-'}${kData.tanggalLahir ? `, ${new Date(kData.tanggalLahir).toLocaleDateString('id-ID', {day: 'numeric', month: 'long', year: 'numeric'})}` : ''}`
                                            ) : '-'}
                                          </p>
                                        </div>
                                      </div>
                                    </div>

                                    {/* Rekap Kehadiran Bulan Ini */}
                                    <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-3.5 space-y-2.5">
                                      <div className="flex items-center justify-between text-indigo-900 border-b border-indigo-100 pb-1.5">
                                        <span className="text-[9px] font-black uppercase tracking-widest flex items-center gap-1">
                                          <i className="fa-solid fa-fingerprint text-indigo-600"></i>
                                          Kehadiran (Absensi)
                                        </span>
                                      </div>
                                      <div className="grid grid-cols-3 gap-2 text-center">
                                        <div className="bg-white border border-indigo-50 rounded-lg p-2">
                                          <p className="text-[7px] font-black text-slate-400 uppercase tracking-widest">Hadir</p>
                                          <p className="text-[11px] font-black text-emerald-600 mt-0.5">{stats.hadir} Hr</p>
                                        </div>
                                        <div className="bg-white border border-indigo-50 rounded-lg p-2">
                                          <p className="text-[7px] font-black text-slate-400 uppercase tracking-widest">Izin</p>
                                          <p className="text-[11px] font-black text-amber-600 mt-0.5">{stats.izin} Hr</p>
                                        </div>
                                        <div className="bg-white border border-indigo-50 rounded-lg p-2">
                                          <p className="text-[7px] font-black text-slate-400 uppercase tracking-widest">Absen</p>
                                          <p className="text-[11px] font-black text-rose-600 mt-0.5">{stats.tidakAbsen} Hr</p>
                                        </div>
                                      </div>
                                    </div>

                                    {/* Pengaturan Owner */}
                                    <div className="space-y-4 pt-2 border-t border-slate-100">
                                      <div>
                                        <div className="flex justify-between items-center mb-1">
                                          <label className="text-[8px] font-black text-indigo-900 uppercase tracking-widest block">Awal Join Kerja</label>
                                          {(!isEditingJoinDate && !!editKaryawanJoin) && (
                                            <button 
                                              type="button"
                                              onClick={() => setIsEditingJoinDate(true)}
                                              className="text-[8px] font-black uppercase tracking-widest text-indigo-600 hover:underline flex items-center gap-0.5"
                                            >
                                              <i className="fa-solid fa-pen text-[7px]"></i> Edit
                                            </button>
                                          )}
                                        </div>
                                        {(!isEditingJoinDate && !!editKaryawanJoin) ? (
                                          <div className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700">
                                            {new Date(editKaryawanJoin).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                                          </div>
                                        ) : (
                                          <input
                                            type="date"
                                            value={editKaryawanJoin}
                                            onChange={e => setEditKaryawanJoin(e.target.value)}
                                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-indigo-500"
                                            style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                                          />
                                        )}
                                      </div>
                                      <div>
                                        <label className="text-[8px] font-black text-indigo-900 uppercase tracking-widest block mb-1">Catatan Awal Kerja</label>
                                        <textarea
                                          value={editKaryawanCatatan}
                                          onChange={e => setEditKaryawanCatatan(e.target.value)}
                                          placeholder="Catatan dari owner..."
                                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-indigo-500 min-h-[60px] resize-y"
                                          style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                                        />
                                      </div>
                                      
                                      <button
                                        onClick={async () => {
                                          try {
                                            if (props.onSaveCashierSelf) {
                                              await props.onSaveCashierSelf(selectedKaryawan, {
                                                ...props.kasirList![selectedKaryawan],
                                                tanggalJoin: editKaryawanJoin,
                                                catatanAwalKerja: editKaryawanCatatan
                                              });
                                              setIsEditingJoinDate(false); // Kunci kembali setelah berhasil disimpan
                                              notifySettingSaved('Data karyawan berhasil disimpan!');
                                            }
                                          } catch (err: any) {
                                            alert(err.message || "Gagal menyimpan HR kasir");
                                          }
                                        }}
                                        className={cn(
                                          "w-full font-black py-3 rounded-xl text-[10px] uppercase tracking-widest transition-all active:scale-95 shadow-sm flex items-center justify-center gap-2 mt-2",
                                          savedStatus
                                            ? "bg-emerald-600 text-white scale-[0.98]"
                                            : "bg-indigo-600 hover:bg-indigo-700 text-white"
                                        )}
                                        style={{ color: '#ffffff' }}
                                      >
                                        {savedStatus ? (
                                          <>
                                            <i className="fa-solid fa-circle-check animate-bounce"></i>
                                            Berhasil Disimpan!
                                          </>
                                        ) : (
                                          <>
                                            <i className="fa-solid fa-floppy-disk"></i>
                                            Simpan Data
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                );
                              })()}

                              {/* Payment Section Mobile */}
                              {showPaymentForm ? (
                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mt-4 animate-in fade-in duration-200 space-y-3">
                                  <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-widest border-b border-slate-200 pb-2">Form Pembayaran</h4>
                                  <div>
                                    <label className="text-[8px] font-black text-slate-500 uppercase tracking-widest block mb-1">Jenis Pembayaran</label>
                                    <select
                                      value={paymentType}
                                      onChange={e => setPaymentType(e.target.value as 'gaji' | 'bonus')}
                                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 outline-none"
                                      style={{ color: '#000000' }}
                                    >
                                      <option value="gaji">Gaji Bulanan</option>
                                      <option value="bonus">Bonus 6 Bulanan</option>
                                    </select>
                                  </div>
                                  <div>
                                    <label className="text-[8px] font-black text-slate-500 uppercase tracking-widest block mb-1">Nominal (Rp)</label>
                                    <input
                                      type="number"
                                      value={paymentAmount}
                                      onChange={e => setPaymentAmount(e.target.value)}
                                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 outline-none"
                                      style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[8px] font-black text-slate-500 uppercase tracking-widest block mb-1">Keterangan / Catatan</label>
                                    <input
                                      type="text"
                                      value={paymentNote}
                                      onChange={e => setPaymentNote(e.target.value)}
                                      placeholder="Opsional"
                                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 outline-none"
                                      style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                                    />
                                  </div>
                                  <button
                                    onClick={async () => {
                                      if (!paymentAmount) return alert("Masukkan nominal!");
                                      try {
                                        const kData = props.kasirList![selectedKaryawan];
                                        const history = kData.paymentHistory || [];
                                        const newEntry = {
                                          id: Date.now().toString(),
                                          date: new Date().toISOString(),
                                          type: paymentType,
                                          amount: Number(paymentAmount),
                                          note: paymentNote,
                                          status: paymentType === 'bonus' ? 'pending' : 'paid' // Bonus default pending, gaji default paid
                                        };
                                        if (props.onSaveCashierSelf) {
                                          await props.onSaveCashierSelf(selectedKaryawan, {
                                            ...kData,
                                            paymentHistory: [newEntry, ...history]
                                          });
                                          setPaymentAmount('');
                                          setPaymentNote('');
                                          setShowPaymentForm(false);
                                          notifySettingSaved('Riwayat gaji/bonus berhasil disimpan!');
                                        }
                                      } catch (e: any) {
                                        alert(e.message || "Gagal mencatat pembayaran");
                                      }
                                    }}
                                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-2.5 rounded-lg text-[9px] uppercase tracking-widest transition-all active:scale-95 shadow-sm mt-1"
                                    style={{ color: '#ffffff' }}
                                  >
                                    Simpan ke Riwayat
                                  </button>
                                </div>
                              ) : (
                                <div className="border border-slate-100 rounded-xl overflow-hidden mt-4 animate-in fade-in duration-200 bg-white shadow-sm">
                                  <div className="bg-slate-50 p-3 border-b border-slate-100 flex items-center gap-2">
                                    <i className="fa-solid fa-clock-rotate-left text-indigo-500 text-[10px]"></i>
                                    <h4 className="text-[9px] font-black text-slate-700 uppercase tracking-widest">Riwayat Pembayaran & Bonus</h4>
                                  </div>
                                  
                                  {/* Mobile Summary Cards */}
                                  <div className="flex gap-2 p-3 bg-slate-50/50 border-b border-slate-100">
                                    <div className="flex-1 bg-white p-2.5 rounded-xl border border-amber-100 flex items-center gap-2">
                                      <div className="w-7 h-7 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
                                        <i className="fa-solid fa-hourglass-half text-[9px]"></i>
                                      </div>
                                      <div>
                                        <p className="text-[7px] font-black text-slate-400 uppercase tracking-widest">Belum Dibayar</p>
                                        <p className="text-[11px] font-black text-amber-600">
                                          Rp {(props.kasirList[selectedKaryawan].paymentHistory || [])
                                            .filter((p: any) => p.status === 'pending')
                                            .reduce((acc: number, cur: any) => acc + cur.amount, 0).toLocaleString('id-ID')}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex-1 bg-white p-2.5 rounded-xl border border-emerald-100 flex items-center gap-2">
                                      <div className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-500 flex items-center justify-center shrink-0">
                                        <i className="fa-solid fa-check-double text-[9px]"></i>
                                      </div>
                                      <div>
                                        <p className="text-[7px] font-black text-slate-400 uppercase tracking-widest">Sudah Dibayar</p>
                                        <p className="text-[11px] font-black text-emerald-600">
                                          Rp {(props.kasirList[selectedKaryawan].paymentHistory || [])
                                            .filter((p: any) => p.status === 'paid' || !p.status)
                                            .reduce((acc: number, cur: any) => acc + cur.amount, 0).toLocaleString('id-ID')}
                                        </p>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                                    {props.kasirList[selectedKaryawan].paymentHistory?.length ? (
                                      props.kasirList[selectedKaryawan].paymentHistory.map((ph: any) => {
                                        const isPending = ph.status === 'pending';
                                        return (
                                          <div key={ph.id} className="p-3 bg-white">
                                            <div className="flex items-start gap-2 mb-2">
                                              <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-[9px] ${isPending ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600'}`}>
                                                <i className={`fa-solid ${ph.type === 'bonus' ? 'fa-gift' : 'fa-money-bill-wave'}`}></i>
                                              </div>
                                              <div className="flex-1">
                                                <div className="flex justify-between items-center">
                                                  <div>
                                                    <span className={`text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded ${ph.type === 'bonus' ? 'bg-amber-50 text-amber-600' : 'bg-indigo-50 text-indigo-600'}`}>
                                                      {ph.type}
                                                    </span>
                                                  </div>
                                                  <p className="text-[11px] font-black text-slate-800">Rp {ph.amount.toLocaleString('id-ID')}</p>
                                                </div>
                                                <p className="text-[8px] font-bold text-slate-400 mt-0.5">{new Date(ph.date).toLocaleDateString('id-ID', {day: 'numeric', month: 'short', year: 'numeric'})}</p>
                                                {ph.note && <p className="text-[8px] font-bold text-slate-500 mt-0.5">{ph.note}</p>}
                                              </div>
                                            </div>
                                            {isPending ? (
                                              <button
                                                onClick={async () => {
                                                  if(window.confirm('Tandai bonus ini sudah dibayarkan ke kasir?')) {
                                                    try {
                                                      const kData = props.kasirList![selectedKaryawan];
                                                      const updatedHistory = kData.paymentHistory.map((item: any) =>
                                                        item.id === ph.id ? { ...item, status: 'paid', paidAt: new Date().toISOString() } : item
                                                      );
                                                      if (props.onSaveCashierSelf) {
                                                        await props.onSaveCashierSelf(selectedKaryawan, { ...kData, paymentHistory: updatedHistory });
                                                        notifySettingSaved('Status pembayaran bonus berhasil diperbarui!');
                                                      }
                                                    } catch(e) { alert('Gagal memproses'); }
                                                  }
                                                }}
                                                className="w-full bg-amber-50 active:bg-amber-100 text-amber-600 py-1.5 rounded-lg text-[8px] font-black uppercase tracking-widest transition-colors border border-amber-100 flex items-center justify-center gap-1"
                                              >
                                                <i className="fa-solid fa-clock"></i> Belum Dibayar - Ketuk untuk Lunasi
                                              </button>
                                            ) : (
                                              <div className="w-full bg-emerald-50 text-emerald-600 py-1.5 rounded-lg text-[8px] font-black uppercase tracking-widest flex items-center justify-center gap-1 border border-emerald-100">
                                                <i className="fa-solid fa-circle-check"></i> Sudah Dibayar {ph.paidAt && `(${new Date(ph.paidAt).toLocaleDateString('id-ID', {day: 'numeric', month: 'short'})})`}
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })
                                    ) : (
                                      <div className="p-8 text-center text-slate-400 bg-white flex flex-col items-center">
                                        <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mb-2 text-slate-300">
                                          <i className="fa-solid fa-folder-open text-xl"></i>
                                        </div>
                                        <p className="text-[8px] font-bold uppercase tracking-widest">Belum ada riwayat</p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                      </div>
                      <div>
                {/* Pengaturan Shift & Absensi */}
                <button
                  onClick={() => setOpenCategory(openCategory === 'shift' ? null : 'shift')}
                  className={cn(
                    "w-full flex items-center px-4 py-3 transition-colors text-left",
                    openCategory === 'shift' ? "bg-amber-50/95 border-l-4 border-l-amber-500" : "hover:bg-gray-50 active:bg-gray-100"
                  )}
                >
                  <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 mr-3">
                    <i className="fa-solid fa-clock text-xs"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-[11.5px] font-black text-slate-900 leading-tight">Jam Shift &amp; Absensi</p>
                    </div>
                    <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">Jam kerja, batas telat, &amp; aturan absen kasir</p>
                  </div>
                  <i className={cn("fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2 transition-transform duration-200", openCategory === 'shift' && "rotate-90 text-amber-600")} />
                </button>
                {openCategory === 'shift' && (
                  <div className="p-3.5 bg-amber-50/85 border-t border-l-4 border-l-amber-500 border-amber-200 animate-in slide-in-from-top-2 duration-300 space-y-3">
                    <div className="flex items-center justify-between border-b border-amber-200/60 pb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center text-amber-700 shadow-sm border border-amber-200 shrink-0">
                          <i className="fa-solid fa-user-clock text-xs"></i>
                        </div>
                        <div>
                          <p className="text-[10px] font-black text-amber-950 uppercase tracking-widest">Shift &amp; Absensi Toko</p>
                          <p className="text-[8px] text-amber-800 font-bold mt-0.5 leading-snug">Atur jam kerja shift &amp; toleransi keterlambatan</p>
                        </div>
                      </div>
                      {/* Toggle ON/OFF Absensi Kasir */}
                      <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-xl border border-amber-200 shadow-xs">
                        <span className="text-[8px] font-black text-gray-500 uppercase">Absen:</span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextVal = financialSettings.absenEnabled === 'false' ? 'true' : 'false';
                            handleSaveFinancial('absenEnabled', nextVal);
                          }}
                          className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider transition-all flex items-center gap-1 ${
                            financialSettings.absenEnabled !== 'false'
                              ? 'bg-emerald-500 text-white shadow-sm'
                              : 'bg-gray-200 text-gray-600'
                          }`}
                        >
                          <i className={`fa-solid ${financialSettings.absenEnabled !== 'false' ? 'fa-check' : 'fa-xmark'}`}></i>
                          {financialSettings.absenEnabled !== 'false' ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </div>
                    </div>

                    {/* Real-time sync badge info */}
                    <div className="flex items-center justify-between bg-white border border-amber-200/70 px-2.5 py-1.5 rounded-xl shadow-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                        <span className="text-[7.5px] font-black text-emerald-800 uppercase tracking-tight">
                          Sinkron Realtime Online (v{APP_VERSION}+)
                        </span>
                      </div>
                      <span className="text-[7px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">
                        Auto-sync HP Kasir
                      </span>
                    </div>

                    {isEditingShift ? (
                      <div className="space-y-3">
                        {/* Pilihan Cepat Mode Shift */}
                        <div>
                          <label className="text-[8px] font-black text-gray-500 uppercase tracking-tight ml-1 mb-1 block">
                            Pilihan Paket Shift
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                            {[
                              { id: '2-shift-siang-malam', label: '2 Shift (Siang & Malam)' },
                              { id: '1-shift-siang', label: '1 Shift (Siang Saja)' },
                              { id: '3-shift', label: '3 Shift (Pagi, Siang, Malam)' },
                              { id: '2-shift-pagi-siang', label: '2 Shift (Pagi & Siang)' },
                              { id: '1-shift-pagi', label: '1 Shift (Pagi Saja)' },
                              { id: 'custom', label: 'Kustom Mandiri' },
                            ].map((p) => {
                              const isCur = (financialSettings.shiftMode || '2-shift-siang-malam') === p.id;
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => {
                                    if (p.id === '2-shift-siang-malam') {
                                      handleSaveMultipleFinancial({
                                        shiftMode: '2-shift-siang-malam',
                                        shiftPagiEnabled: 'false',
                                        shiftSiangEnabled: 'true',
                                        shiftMalamEnabled: 'true',
                                      });
                                    } else if (p.id === '1-shift-siang') {
                                      handleSaveMultipleFinancial({
                                        shiftMode: '1-shift-siang',
                                        shiftPagiEnabled: 'false',
                                        shiftSiangEnabled: 'true',
                                        shiftMalamEnabled: 'false',
                                      });
                                    } else if (p.id === '3-shift') {
                                      handleSaveMultipleFinancial({
                                        shiftMode: '3-shift',
                                        shiftPagiEnabled: 'true',
                                        shiftSiangEnabled: 'true',
                                        shiftMalamEnabled: 'true',
                                      });
                                    } else if (p.id === '2-shift-pagi-siang') {
                                      handleSaveMultipleFinancial({
                                        shiftMode: '2-shift-pagi-siang',
                                        shiftPagiEnabled: 'true',
                                        shiftSiangEnabled: 'true',
                                        shiftMalamEnabled: 'false',
                                      });
                                    } else if (p.id === '1-shift-pagi') {
                                      handleSaveMultipleFinancial({
                                        shiftMode: '1-shift-pagi',
                                        shiftPagiEnabled: 'true',
                                        shiftSiangEnabled: 'false',
                                        shiftMalamEnabled: 'false',
                                      });
                                    } else {
                                      handleSaveFinancial('shiftMode', 'custom');
                                    }
                                  }}
                                  className={`px-2 py-1.5 rounded-lg text-[8px] font-black uppercase text-left transition-all border ${
                                    isCur
                                      ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                                      : 'bg-white text-gray-700 border-amber-200/80 hover:bg-amber-50'
                                  }`}
                                >
                                  {p.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Card Shift Pagi */}
                        <div className="p-2.5 rounded-xl border border-amber-200/80 bg-white space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={
                                  financialSettings.shiftPagiEnabled === 'true' ||
                                  (!financialSettings.shiftPagiEnabled && (financialSettings.shiftMode === '3-shift' || financialSettings.shiftMode === '2-shift-pagi-siang' || financialSettings.shiftMode === '1-shift-pagi'))
                                }
                                onChange={(e) => {
                                  handleSaveMultipleFinancial({
                                    shiftPagiEnabled: e.target.checked ? 'true' : 'false',
                                    shiftMode: 'custom'
                                  });
                                }}
                                className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                              />
                              <span className="text-[10px] font-black text-amber-800 uppercase flex items-center gap-1">
                                <i className="fa-solid fa-cloud-sun text-amber-500"></i> Shift Pagi (Matahari Terbit)
                              </span>
                            </label>
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className="text-[7.5px] font-black text-amber-900 uppercase block mb-1">
                                <i className="fa-solid fa-clock-rotate-left mr-0.5 text-amber-600"></i> Jam Absen
                              </label>
                              <input
                                type="time"
                                value={financialSettings.shiftPagiStart || '06:00'}
                                onChange={(e) => handleSaveFinancial('shiftPagiStart', e.target.value)}
                                className="w-full bg-slate-50 border border-amber-200 rounded-lg px-2 py-1.5 text-xs font-black text-gray-900 outline-none focus:ring-2 focus:ring-amber-300"
                              />
                            </div>
                            <div>
                              <label className="text-[7.5px] font-black text-amber-900 uppercase block mb-1">
                                <i className="fa-solid fa-door-closed mr-0.5 text-rose-600"></i> Jam Closing
                              </label>
                              <input
                                type="time"
                                value={financialSettings.shiftPagiEnd || '11:59'}
                                onChange={(e) => handleSaveFinancial('shiftPagiEnd', e.target.value)}
                                className="w-full bg-slate-50 border border-amber-200 rounded-lg px-2 py-1.5 text-xs font-black text-gray-900 outline-none focus:ring-2 focus:ring-amber-300"
                              />
                            </div>
                            <div>
                              <label className="text-[7.5px] font-black text-amber-900 uppercase block mb-1">
                                <i className="fa-solid fa-hourglass-half mr-0.5 text-amber-600"></i> Telat (m)
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={financialSettings.shiftPagiTolerance ?? '15'}
                                onChange={(e) => handleSaveFinancial('shiftPagiTolerance', e.target.value.replace(/\D/g, ''))}
                                className="w-full bg-slate-50 border border-amber-200 rounded-lg px-2 py-1.5 text-xs font-black text-gray-900 text-center outline-none focus:ring-2 focus:ring-amber-300"
                                placeholder="15"
                              />
                            </div>
                          </div>
                          <div className="text-[8px] font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded-md flex items-center justify-between border border-amber-100">
                            <span>Tampilan di Login:</span>
                            <span className="font-black font-mono">({financialSettings.shiftPagiStart || '06:00'} - {financialSettings.shiftPagiEnd || '11:59'})</span>
                          </div>
                        </div>

                        {/* Card Shift Siang */}
                        <div className="p-2.5 rounded-xl border border-blue-200/80 bg-white space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={
                                  financialSettings.shiftSiangEnabled === 'true' ||
                                  financialSettings.shiftSiangEnabled === undefined ||
                                  (financialSettings.shiftSiangEnabled !== 'false' && financialSettings.shiftMode !== '1-shift-pagi')
                                }
                                onChange={(e) => {
                                  handleSaveMultipleFinancial({
                                    shiftSiangEnabled: e.target.checked ? 'true' : 'false',
                                    shiftMode: 'custom'
                                  });
                                }}
                                className="w-4 h-4 accent-blue-500 rounded cursor-pointer"
                              />
                              <span className="text-[10px] font-black text-blue-800 uppercase flex items-center gap-1">
                                <i className="fa-solid fa-sun text-yellow-500"></i> Shift Siang (Matahari Cerah)
                              </span>
                            </label>
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className="text-[7.5px] font-black text-blue-900 uppercase block mb-1">
                                <i className="fa-solid fa-clock-rotate-left mr-0.5 text-blue-600"></i> Jam Absen
                              </label>
                              <input
                                type="time"
                                value={financialSettings.shiftSiangStart || '12:00'}
                                onChange={(e) => handleSaveFinancial('shiftSiangStart', e.target.value)}
                                className="w-full bg-slate-50 border border-blue-200 rounded-lg px-2 py-1.5 text-xs font-black text-gray-900 outline-none focus:ring-2 focus:ring-blue-300"
                              />
                            </div>
                            <div>
                              <label className="text-[7.5px] font-black text-blue-900 uppercase block mb-1">
                                <i className="fa-solid fa-door-closed mr-0.5 text-rose-600"></i> Jam Closing
                              </label>
                              <input
                                type="time"
                                value={financialSettings.shiftSiangEnd || '17:59'}
                                onChange={(e) => handleSaveFinancial('shiftSiangEnd', e.target.value)}
                                className="w-full bg-slate-50 border border-blue-200 rounded-lg px-2 py-1.5 text-xs font-black text-gray-900 outline-none focus:ring-2 focus:ring-blue-300"
                              />
                            </div>
                            <div>
                              <label className="text-[7.5px] font-black text-blue-900 uppercase block mb-1">
                                <i className="fa-solid fa-hourglass-half mr-0.5 text-blue-600"></i> Telat (m)
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={financialSettings.shiftSiangTolerance ?? '15'}
                                onChange={(e) => handleSaveFinancial('shiftSiangTolerance', e.target.value.replace(/\D/g, ''))}
                                className="w-full bg-slate-50 border border-blue-200 rounded-lg px-2 py-1.5 text-xs font-black text-gray-900 text-center outline-none focus:ring-2 focus:ring-blue-300"
                                placeholder="15"
                              />
                            </div>
                          </div>
                          <div className="text-[8px] font-bold text-blue-700 bg-blue-50 px-2 py-1 rounded-md flex items-center justify-between border border-blue-100">
                            <span>Tampilan di Login:</span>
                            <span className="font-black font-mono">({financialSettings.shiftSiangStart || '12:00'} - {financialSettings.shiftSiangEnd || '17:59'})</span>
                          </div>
                        </div>

                        {/* Card Shift Malam */}
                        <div className="p-2.5 rounded-xl border border-indigo-200/80 bg-white space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={
                                  financialSettings.shiftMalamEnabled === 'true' ||
                                  (!financialSettings.shiftMalamEnabled && (!financialSettings.shiftMode || financialSettings.shiftMode === '2-shift-siang-malam' || financialSettings.shiftMode === '3-shift'))
                                }
                                onChange={(e) => {
                                  handleSaveMultipleFinancial({
                                    shiftMalamEnabled: e.target.checked ? 'true' : 'false',
                                    shiftMode: 'custom'
                                  });
                                }}
                                className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
                              />
                              <span className="text-[10px] font-black text-indigo-900 uppercase flex items-center gap-1">
                                <i className="fa-solid fa-moon text-indigo-500"></i> Shift Malam (Gelap & Bulan)
                              </span>
                            </label>
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className="text-[7.5px] font-black text-indigo-900 uppercase block mb-1">
                                <i className="fa-solid fa-clock-rotate-left mr-0.5 text-indigo-600"></i> Jam Absen
                              </label>
                              <input
                                type="time"
                                value={financialSettings.shiftMalamStart || '18:00'}
                                onChange={(e) => handleSaveFinancial('shiftMalamStart', e.target.value)}
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-black text-gray-900 outline-none focus:ring-2 focus:ring-indigo-300"
                              />
                            </div>
                            <div>
                              <label className="text-[7.5px] font-black text-indigo-900 uppercase block mb-1">
                                <i className="fa-solid fa-door-closed mr-0.5 text-rose-600"></i> Jam Closing
                              </label>
                              <input
                                type="time"
                                value={financialSettings.shiftMalamEnd || '23:59'}
                                onChange={(e) => handleSaveFinancial('shiftMalamEnd', e.target.value)}
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-black text-gray-900 outline-none focus:ring-2 focus:ring-indigo-300"
                              />
                            </div>
                            <div>
                              <label className="text-[7.5px] font-black text-indigo-900 uppercase block mb-1">
                                <i className="fa-solid fa-hourglass-half mr-0.5 text-indigo-600"></i> Telat (m)
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={financialSettings.shiftMalamTolerance ?? '15'}
                                onChange={(e) => handleSaveFinancial('shiftMalamTolerance', e.target.value.replace(/\D/g, ''))}
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-black text-gray-900 text-center outline-none focus:ring-2 focus:ring-indigo-300"
                                placeholder="15"
                              />
                            </div>
                          </div>
                          <div className="text-[8px] font-bold text-indigo-700 bg-indigo-50 px-2 py-1 rounded-md flex items-center justify-between border border-indigo-100">
                            <span>Tampilan di Login:</span>
                            <span className="font-black font-mono">({financialSettings.shiftMalamStart || '18:00'} - {financialSettings.shiftMalamEnd || '23:59'})</span>
                          </div>
                        </div>

                        {/* FITUR BARU: WAJIB FOTO SELFIE SAAT ABSEN (Mobile) */}
                        <div className="p-2.5 rounded-xl border border-teal-200/90 bg-teal-50/50 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-teal-600 text-white flex items-center justify-center text-xs shrink-0">
                              <i className="fa-solid fa-camera"></i>
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <h5 className="text-[10px] font-black text-slate-800 uppercase">Wajib Selfie Absen</h5>
                                <span className={cn(
                                  "text-[7px] font-black px-1.5 py-0.5 rounded uppercase",
                                  financialSettings.absenSelfieEnabled === 'true' 
                                    ? "bg-emerald-100 text-emerald-700" 
                                    : "bg-slate-200 text-slate-600"
                                )}>
                                  {financialSettings.absenSelfieEnabled === 'true' ? 'AKTIF' : 'OFF'}
                                </span>
                              </div>
                              <p className="text-[7.5px] text-slate-500 font-bold leading-tight">
                                Kasir wajib ambil foto selfie di toko saat absen
                              </p>
                            </div>
                          </div>

                          <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-2">
                            <input
                              type="checkbox"
                              checked={financialSettings.absenSelfieEnabled === 'true'}
                              onChange={(e) => handleSaveFinancial('absenSelfieEnabled', e.target.checked ? 'true' : 'false')}
                              className="sr-only peer"
                            />
                            <div className="w-9 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-teal-600"></div>
                          </label>
                        </div>

                        <button
                          onClick={() => {
                            setIsEditingShift(false)
                            notifySettingSaved('Pengaturan Jam Shift & Absensi berhasil disimpan!')
                          }}
                          className="w-full bg-amber-600 hover:bg-amber-700 text-white font-black py-2.5 rounded-xl text-[9px] uppercase tracking-widest active:scale-95 transition-all flex items-center justify-center gap-1.5 shadow-md shadow-amber-600/20"
                        >
                          <i className="fa-solid fa-check"></i> Simpan Pengaturan Shift
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-amber-200/80 shadow-xs">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`px-2 py-0.5 rounded-md text-[8px] font-black uppercase tracking-wider ${
                                financialSettings.absenEnabled !== 'false' ? 'bg-emerald-600 text-white' : 'bg-gray-400 text-white'
                              }`}>
                                {financialSettings.absenEnabled !== 'false' ? 'Absensi Aktif' : 'Absensi Nonaktif'}
                              </span>
                              <span className="text-[9px] font-black text-amber-950 uppercase">
                                {getActiveShifts(financialSettings).length} Shift Aktif
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                              {getActiveShifts(financialSettings).map((s) => (
                                <span
                                  key={s.id}
                                  className={`px-2 py-0.5 rounded-lg text-[8px] font-bold border flex items-center gap-1 ${
                                    s.id === 'PAGI'
                                      ? 'bg-amber-50 text-amber-900 border-amber-300'
                                      : s.id === 'SIANG'
                                      ? 'bg-blue-50 text-blue-900 border-blue-300'
                                      : 'bg-slate-900 text-indigo-100 border-slate-700'
                                  }`}
                                >
                                  <i className={`fa-solid ${s.id === 'PAGI' ? 'fa-cloud-sun' : s.id === 'SIANG' ? 'fa-sun' : 'fa-moon'} text-[8px]`}></i>
                                  {s.name.replace('ABSEN ', '')}: {s.label}
                                </span>
                              ))}
                              {getActiveShifts(financialSettings).length === 0 && (
                                <span className="text-[8px] text-gray-400 italic">Tidak ada shift yang aktif</span>
                              )}
                            </div>
                          </div>
                          <button
                            onClick={() => setIsEditingShift(true)}
                            className="w-8 h-8 bg-amber-50 text-amber-700 rounded-lg shadow-sm border border-amber-200 flex items-center justify-center active:scale-90 transition-all hover:bg-amber-100"
                          >
                            <i className="fa-solid fa-pen-to-square text-[11px]"></i>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                      </div>
                    </div>
                  </div>

                  {/* Kelompok 2: Keamanan & Sistem Kasir */}
                  <div>
                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1.5 mb-1.5">Keamanan &amp; Sistem Kasir</p>
                    <div className="bg-white rounded-2xl border border-slate-300/80 shadow-sm overflow-hidden divide-y divide-slate-200/80">
                      <div>
                {/* Keamanan & Akses */}
                <button
                  onClick={() => setOpenCategory(openCategory === 'keamanan' ? null : 'keamanan')}
                  className={cn(
                    "w-full flex items-center px-4 py-3 transition-colors text-left",
                    openCategory === 'keamanan' ? "bg-blue-50/90 border-l-4 border-l-blue-600" : "hover:bg-gray-50 active:bg-gray-100"
                  )}
                >
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mr-3">
                    <i className="fa-solid fa-shield-halved text-xs"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-[11.5px] font-black text-slate-900 leading-tight">PIN &amp; Keamanan Akun</p>
                      <span className={cn("text-[8px] font-black px-1.5 py-0.5 rounded-full", isPinEnabled ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60" : "bg-slate-100 text-slate-500")}>{isPinEnabled ? 'PIN Aktif' : 'Nonaktif'}</span>
                    </div>
                    <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">PIN masuk, password Owner, PIN darurat &amp; cloud</p>
                  </div>
                  <i className={cn("fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2 transition-transform duration-200", openCategory === 'keamanan' && "rotate-90 text-blue-600")} />
                </button>
                {openCategory === 'keamanan' && (
                  <div className="bg-blue-50/60 border-t border-l-4 border-l-blue-600 border-blue-200 divide-y divide-blue-200/70 overflow-hidden animate-in slide-in-from-top-2 duration-200">
                    {/* 1. Toggle PIN Masuk */}
                    <div className="p-3.5 flex items-center justify-between hover:bg-slate-50/50 transition-colors">
                      <div className="flex items-center gap-3 min-w-0 pr-2">
                        <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                          <i className="fa-solid fa-key text-xs"></i>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-black text-slate-800 leading-none">Gunakan PIN Masuk</p>
                            <span className={cn(
                              "text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-wider",
                              isPinEnabled ? "bg-emerald-50 text-emerald-600 border border-emerald-200/60" : "bg-slate-100 text-slate-400"
                            )}>
                              {isPinEnabled ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </div>
                          <p className="text-[9px] text-slate-400 font-medium truncate mt-1">Wajibkan PIN saat login kasir &amp; owner</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={togglePin}
                        className={cn(
                          "w-11 h-6 rounded-full p-0.5 transition-all duration-300 relative shrink-0 cursor-pointer",
                          isPinEnabled ? "bg-blue-600" : "bg-slate-300"
                        )}
                      >
                        <div className={cn(
                          "w-5 h-5 bg-white rounded-full shadow-xs transition-all duration-300",
                          isPinEnabled ? "translate-x-5" : "translate-x-0"
                        )}></div>
                      </button>
                    </div>

                    {/* Khusus Akun Owner */}
                    {props.kasirRole === 'owner' && (
                      <>
                        {/* 2. Ganti PIN Owner */}
                        <div>
                          <button
                            type="button"
                            onClick={() => setOpenSecuritySub(openSecuritySub === 'ownerPin' ? null : 'ownerPin')}
                            className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50/70 transition-colors text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0 pr-2">
                              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                                <i className="fa-solid fa-user-shield text-xs"></i>
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-black text-slate-800 leading-none">Ganti PIN Owner</p>
                                <p className="text-[9px] text-slate-400 font-medium truncate mt-1">Ubah PIN masuk akun Owner</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[9px] font-bold text-slate-400">
                                {openSecuritySub === 'ownerPin' ? 'Tutup' : 'Ubah'}
                              </span>
                              <div className={cn(
                                "w-6 h-6 rounded-full flex items-center justify-center transition-all duration-200",
                                openSecuritySub === 'ownerPin' ? "bg-amber-50 text-amber-600 rotate-180" : "text-slate-300"
                              )}>
                                <i className="fa-solid fa-chevron-down text-[10px]"></i>
                              </div>
                            </div>
                          </button>

                          {openSecuritySub === 'ownerPin' && (
                            <div className="px-4 pb-4 pt-1 bg-amber-50/20 border-t border-amber-100/60 animate-in slide-in-from-top-2 duration-200 space-y-2.5">
                              <div className="flex items-center justify-between pt-1">
                                <span className="text-[9px] font-black uppercase tracking-wider text-amber-700">Form Password Owner</span>
                                <button
                                  type="button"
                                  onClick={() => setShowOwnerPin(v => !v)}
                                  className="text-[10px] font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1 cursor-pointer"
                                >
                                  <i className={showOwnerPin ? 'fa-solid fa-eye' : 'fa-solid fa-eye-slash'}></i>
                                  <span>{showOwnerPin ? 'Sembunyikan' : 'Lihat Password'}</span>
                                </button>
                              </div>

                              <div className="space-y-2">
                                <input
                                  type={showOwnerPin ? 'text' : 'password'}
                                  maxLength={30}
                                  value={ownerPinOld}
                                  onChange={e => setOwnerPinOld(e.target.value)}
                                  placeholder="Password Lama"
                                  className="w-full bg-white border border-slate-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-100 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 tracking-widest outline-none transition-all placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400"
                                />
                                <div className="grid grid-cols-2 gap-2">
                                  <input
                                    type={showOwnerPin ? 'text' : 'password'}
                                    maxLength={30}
                                    value={ownerPinNew}
                                    onChange={e => setOwnerPinNew(e.target.value)}
                                    placeholder="Password Baru (min 4)"
                                    className="w-full bg-white border border-slate-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-100 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 tracking-widest outline-none transition-all placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400"
                                  />
                                  <input
                                    type={showOwnerPin ? 'text' : 'password'}
                                    maxLength={30}
                                    value={ownerPinConfirm}
                                    onChange={e => setOwnerPinConfirm(e.target.value)}
                                    placeholder="Ulangi Password Baru"
                                    className="w-full bg-white border border-slate-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-100 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 tracking-widest outline-none transition-all placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400"
                                  />
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  if (!ownerPinNew || ownerPinNew.length < 4) return alert('Password baru minimal 4 karakter!');
                                  if (ownerPinNew !== ownerPinConfirm) return alert('Konfirmasi Password tidak cocok!');
                                  const ownerAcc = props.kasirList?.['owner'];
                                  const googleUid = props.googleUid
                                  const localPin = googleUid ? localStorage.getItem(`alphaPro_${googleUid}_ownerPin`) || '0000' : null
                                  const correctOldPin = (ownerAcc?.pin) || localPin
                                  if (correctOldPin && correctOldPin !== ownerPinOld) return alert('Password lama tidak sesuai!');
                                  if (props.onSaveCashierSelf) {
                                    props.onSaveCashierSelf('owner', { name: 'Owner', pin: ownerPinNew, role: 'owner' })
                                      .then(() => {
                                        setOwnerPinOld(''); setOwnerPinNew(''); setOwnerPinConfirm('');
                                        notifySettingSaved('Password / PIN Owner berhasil diperbarui!');
                                        setOpenSecuritySub(null);
                                      })
                                      .catch((err: any) => alert(err.message || 'Gagal menyimpan Password'));
                                  }
                                }}
                                className="w-full bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-white font-black py-2 rounded-xl text-[10px] uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                                style={{ color: '#ffffff' }}
                              >
                                <i className="fa-solid fa-shield-halved text-xs"></i>
                                Simpan Password Owner
                              </button>
                            </div>
                          )}
                        </div>

                        {/* 3. PIN Darurat Ambil Alih Stok */}
                        <div>
                          <button
                            type="button"
                            onClick={() => setOpenSecuritySub(openSecuritySub === 'takeoverPin' ? null : 'takeoverPin')}
                            className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50/70 transition-colors text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0 pr-2">
                              <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                                <i className="fa-solid fa-shield-heart text-xs"></i>
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-xs font-black text-slate-800 leading-none">PIN Darurat Ambil Alih Stok</p>
                                  <span className="text-[7px] font-black uppercase px-1.5 py-0.2 rounded-full bg-rose-50 text-rose-600 border border-rose-200/50">
                                    Otorisasi
                                  </span>
                                </div>
                                <p className="text-[9px] text-slate-400 font-medium truncate mt-1">
                                  Digunakan kasir saat "Ambil Alih Stok (Darurat)"
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[9px] font-mono font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-lg border border-rose-100">
                                {showTakeoverPinField ? takeoverPinValue : '••••'}
                              </span>
                              <div className={cn(
                                "w-6 h-6 rounded-full flex items-center justify-center transition-all duration-200",
                                openSecuritySub === 'takeoverPin' ? "bg-rose-50 text-rose-600 rotate-180" : "text-slate-300"
                              )}>
                                <i className="fa-solid fa-chevron-down text-[10px]"></i>
                              </div>
                            </div>
                          </button>

                          {openSecuritySub === 'takeoverPin' && (
                            <div className="px-4 pb-4 pt-1 bg-rose-50/20 border-t border-rose-100/60 animate-in slide-in-from-top-2 duration-200 space-y-2.5">
                              {/* PIN Aktif bar */}
                              <div className="flex items-center justify-between bg-white rounded-xl px-3 py-2 border border-rose-100">
                                <div>
                                  <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">PIN Aktif Saat Ini</p>
                                  <p className="text-sm font-black text-rose-600 tracking-[0.3em] font-mono">
                                    {showTakeoverPinField ? takeoverPinValue : '••••'}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setShowTakeoverPinField(v => !v)}
                                  className="text-xs text-slate-400 hover:text-slate-700 p-1 transition-colors cursor-pointer"
                                  title={showTakeoverPinField ? 'Sembunyikan' : 'Tampilkan'}
                                >
                                  <i className={showTakeoverPinField ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye'}></i>
                                </button>
                              </div>

                              {/* Input PIN Darurat Baru */}
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type={showTakeoverPinField ? 'text' : 'password'}
                                  inputMode="numeric"
                                  maxLength={8}
                                  value={takeoverPinInput}
                                  onChange={e => setTakeoverPinInput(e.target.value.replace(/\D/g, ''))}
                                  placeholder="PIN Baru (min 4)"
                                  className="w-full bg-white border border-slate-200 focus:border-rose-400 focus:ring-2 focus:ring-rose-100 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 tracking-widest outline-none transition-all placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400"
                                />
                                <input
                                  type={showTakeoverPinField ? 'text' : 'password'}
                                  inputMode="numeric"
                                  maxLength={8}
                                  value={takeoverPinConfirmInput}
                                  onChange={e => setTakeoverPinConfirmInput(e.target.value.replace(/\D/g, ''))}
                                  placeholder="Konfirmasi PIN"
                                  className="w-full bg-white border border-slate-200 focus:border-rose-400 focus:ring-2 focus:ring-rose-100 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 tracking-widest outline-none transition-all placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  if (!takeoverPinInput || takeoverPinInput.length < 4) return alert('PIN Darurat minimal 4 digit!');
                                  if (takeoverPinInput !== takeoverPinConfirmInput) return alert('Konfirmasi PIN tidak cocok!');
                                  try {
                                    localStorage.setItem(takeoverPinKey, takeoverPinInput);
                                    setTakeoverPinValue(takeoverPinInput);
                                    setTakeoverPinInput('');
                                    setTakeoverPinConfirmInput('');
                                    setTakeoverPinSaved(true);
                                    notifySettingSaved('PIN Darurat Ambil Alih Stok berhasil disimpan!');
                                    setTimeout(() => {
                                      setTakeoverPinSaved(false);
                                      setOpenSecuritySub(null);
                                    }, 1500);
                                  } catch { alert('Gagal menyimpan PIN Darurat!'); }
                                }}
                                className={cn(
                                  "w-full font-black py-2 rounded-xl text-[10px] uppercase tracking-wider transition-all active:scale-[0.98] flex items-center justify-center gap-1.5 shadow-xs cursor-pointer",
                                  takeoverPinSaved
                                    ? "bg-emerald-600 text-white"
                                    : "bg-rose-600 hover:bg-rose-700 text-white"
                                )}
                                style={{ color: '#ffffff' }}
                              >
                                <i className={takeoverPinSaved ? 'fa-solid fa-circle-check text-xs' : 'fa-solid fa-lock-open text-xs'}></i>
                                {takeoverPinSaved ? 'PIN Darurat Tersimpan!' : 'Simpan PIN Darurat'}
                              </button>
                            </div>
                          )}
                        </div>

                        {/* 4. Kredensial Login Cloud (Owner) */}
                        <div>
                          <button
                            type="button"
                            onClick={() => setOpenSecuritySub(openSecuritySub === 'cloudAuth' ? null : 'cloudAuth')}
                            className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50/70 transition-colors text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0 pr-2">
                              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                <i className="fa-solid fa-cloud-lock text-xs"></i>
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-black text-slate-800 leading-none">Kredensial Login Cloud</p>
                                <p className="text-[9px] text-slate-400 font-medium truncate mt-1">
                                  Email &amp; Password masuk cloud
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[9px] font-bold text-slate-400">
                                {openSecuritySub === 'cloudAuth' ? 'Tutup' : 'Atur'}
                              </span>
                              <div className={cn(
                                "w-6 h-6 rounded-full flex items-center justify-center transition-all duration-200",
                                openSecuritySub === 'cloudAuth' ? "bg-indigo-50 text-indigo-600 rotate-180" : "text-slate-300"
                              )}>
                                <i className="fa-solid fa-chevron-down text-[10px]"></i>
                              </div>
                            </div>
                          </button>

                          {openSecuritySub === 'cloudAuth' && (
                            <div className="px-4 pb-4 pt-1 bg-indigo-50/20 border-t border-indigo-100/60 animate-in slide-in-from-top-2 duration-200 space-y-2.5">
                              <div className="bg-white border border-indigo-100 rounded-xl p-2.5 flex items-center justify-between">
                                <div className="min-w-0 pr-2">
                                  <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Email Terdaftar</p>
                                  <p className="text-xs font-bold text-slate-800 truncate flex items-center gap-1.5 mt-0.5">
                                    <i className="fa-solid fa-envelope text-indigo-500 text-[10px]"></i>
                                    {props.googleEmail || 'Belum terdeteksi'}
                                  </p>
                                </div>
                                <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600 border border-indigo-200/50 shrink-0">
                                  Terkunci
                                </span>
                              </div>

                              <div className="space-y-2">
                                <div className="relative">
                                  <input
                                    type={showCloudPass ? 'text' : 'password'}
                                    value={cloudPasswordInput}
                                    onChange={e => setCloudPasswordInput(e.target.value)}
                                    placeholder="Password Baru (min 6)"
                                    className="w-full bg-white border border-slate-200 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none transition-all placeholder:font-normal placeholder:text-slate-400"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowCloudPass(v => !v)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer text-xs"
                                  >
                                    <i className={showCloudPass ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye'}></i>
                                  </button>
                                </div>
                                <input
                                  type={showCloudPass ? 'text' : 'password'}
                                  value={cloudPasswordConfirm}
                                  onChange={e => setCloudPasswordConfirm(e.target.value)}
                                  placeholder="Konfirmasi Password Baru"
                                  className="w-full bg-white border border-slate-200 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none transition-all placeholder:font-normal placeholder:text-slate-400"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={handleSaveCloudAuth}
                                disabled={isSavingCloudAuth}
                                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black py-2 rounded-xl text-[10px] uppercase tracking-wider transition-all active:scale-[0.98] flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                                style={{ color: '#ffffff' }}
                              >
                                {isSavingCloudAuth ? <i className="fa-solid fa-circle-notch fa-spin text-xs"></i> : <i className="fa-solid fa-floppy-disk text-xs"></i>}
                                Simpan Password Cloud
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
                      </div>
                    </div>
                  </div>

                  {/* Kelompok Baru: Pengaturan Kasir & Biaya Admin */}
                  <div>
                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1.5 mb-1.5">Pengaturan Kasir &amp; Biaya Admin</p>
                    <div className="bg-white rounded-2xl border border-slate-300/80 shadow-sm overflow-hidden divide-y divide-slate-200/80">
                      <div>
                        {renderOtomatisItem()}
                      </div>
                      <div>
                        {renderAdminOtomatisItem()}
                      </div>
                      <div>
                        {renderFeeAplikasiItem()}
                      </div>
                      <div>
                        {renderCustomNamaAplikasiItem()}
                      </div>
                    </div>
                  </div>

                  {/* Kelompok 3: Tampilan & Notifikasi */}
                  <div>
                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1.5 mb-1.5">Tampilan &amp; Notifikasi</p>
                    <div className="bg-white rounded-2xl border border-slate-300/80 shadow-sm overflow-hidden divide-y divide-slate-200/80">
                      <div>
                {/* Tampilan & Promo */}
                <button
                  onClick={() => setOpenCategory(openCategory === 'promo' ? null : 'promo')}
                  className={cn(
                    "w-full flex items-center px-4 py-3 transition-colors text-left",
                    openCategory === 'promo' ? "bg-orange-50/90 border-l-4 border-l-orange-500" : "hover:bg-gray-50 active:bg-gray-100"
                  )}
                >
                  <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center shrink-0 mr-3">
                    <i className="fa-solid fa-bullhorn text-xs"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-[11.5px] font-black text-slate-900 leading-tight">Banner &amp; Pengumuman Toko</p>
                    </div>
                    <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">Banner promo, teks berjalan &amp; pengumuman</p>
                  </div>
                  <i className={cn("fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2 transition-transform duration-200", openCategory === 'promo' && "rotate-90 text-orange-600")} />
                </button>
                {openCategory === 'promo' && (
                  <div className="p-4 bg-orange-50/75 border-t border-l-4 border-l-orange-500 border-orange-200 animate-in slide-in-from-top-2 duration-300 space-y-5">
                    {/* Foto Banner Promosi Manager */}
                    {renderPromoBannerManager(true)}

                    <div>
                      <label className="text-[9px] font-black text-orange-600 uppercase tracking-tight ml-1 mb-2 block">Teks Utama (Highlight)</label>
                      <input
                        type="text"
                        value={localMainAnnouncement}
                        onChange={(e) => setLocalMainAnnouncement(e.target.value)}
                        onBlur={() => {
                          if (localMainAnnouncement !== props.mainAnnouncement) {
                            props.onSaveMainAnnouncement?.(localMainAnnouncement)
                          }
                        }}
                        placeholder="Contoh: Promo Aksesoris 20%..."
                        className="w-full bg-white border border-orange-100 rounded-xl px-4 py-3 text-xs font-black text-gray-900 placeholder:text-gray-400 focus:ring-4 focus:ring-orange-100 transition-all outline-none"
                      />
                    </div>

                    <div className="pt-2">
                      <div className="flex items-center justify-between mb-3 px-1">
                        <label className="text-[9px] font-black text-gray-400 uppercase tracking-tight">Teks Tambahan (Max 15 Baris)</label>
                        <span className="text-[8px] font-bold text-orange-600 bg-orange-100 px-2 py-0.5 rounded-full">Slide Berjalan</span>
                      </div>
                      <div className="relative group/textarea">
                        <textarea
                          rows={8}
                          value={localRunningTextsText}
                          onChange={(e) => setLocalRunningTextsText(e.target.value)}
                          onBlur={() => {
                            const lines = localRunningTextsText.split('\n');
                            const newTexts = Array(15).fill('');
                            lines.slice(0, 15).forEach((line, i) => {
                              newTexts[i] = line;
                            });
                            props.onSaveRunningTexts?.(newTexts);
                          }}
                          placeholder="Tulis pesan per baris di sini...&#10;Baris 1: Promo Pulsa&#10;Baris 2: Promo Aksesoris&#10;..."
                          className="w-full bg-white border border-gray-100 group-hover/textarea:border-orange-200 rounded-2xl px-4 py-3 text-[11px] font-bold text-gray-900 placeholder:text-gray-300 focus:bg-white focus:ring-4 focus:ring-orange-50 transition-all outline-none resize-none min-h-[200px]"
                        />
                        <div className="absolute bottom-3 right-4 text-[8px] font-black text-gray-300 pointer-events-none">
                          ENTER UNTUK BARIS BARU
                        </div>
                      </div>
                      <p className="text-[8px] text-gray-400 mt-2 ml-1 italic">* Setiap baris akan muncul bergantian di dashboard.</p>
                      <button
                        type="button"
                        onClick={handleSavePromoManual}
                        className="w-full mt-3 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-[10px] font-black uppercase tracking-wider shadow-xs active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <i className="fa-solid fa-floppy-disk"></i> Simpan Pengumuman &amp; Teks Berjalan
                      </button>
                    </div>
                  </div>
                )}
                      </div>
                      <div>
                {/* Notifikasi Audio Transaksi */}
                <button
                  onClick={() => setOpenCategory(openCategory === 'audio' ? null : 'audio')}
                  className={cn(
                    "w-full flex items-center px-4 py-3 transition-colors text-left",
                    openCategory === 'audio' ? "bg-purple-50/90 border-l-4 border-l-purple-500" : "hover:bg-gray-50 active:bg-gray-100"
                  )}
                >
                  <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 mr-3">
                    <i className="fa-solid fa-volume-high text-xs"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-[11.5px] font-black text-slate-900 leading-tight">Suara Notifikasi Transaksi</p>
                    </div>
                    <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">Bunyi bel saat transaksi berhasil disimpan</p>
                  </div>
                  <i className={cn("fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2 transition-transform duration-200", openCategory === 'audio' && "rotate-90 text-purple-600")} />
                </button>
                {openCategory === 'audio' && (
                  <div className="p-3.5 bg-purple-50/75 border-t border-l-4 border-l-purple-500 border-purple-200 animate-in slide-in-from-top-2 duration-300 flex flex-col gap-3">
                    
                    {/* 1. Header & Pilihan Toko */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[9.5px] font-black text-purple-900 uppercase tracking-widest flex items-center gap-1.5">
                          <i className="fa-solid fa-store text-purple-600"></i> Pilih Toko yang Diatur:
                        </span>
                        {audioStoresList.find(s => s.id === selectedAudioStoreId) && (
                          <span className="text-[8.5px] font-bold text-purple-600 bg-purple-100/80 px-2 py-0.5 rounded-full">
                            Aktif: {audioStoresList.find(s => s.id === selectedAudioStoreId)?.name}
                          </span>
                        )}
                      </div>

                      {/* Store Tabs */}
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                        {audioStoresList.map(st => {
                          const isSel = st.id === selectedAudioStoreId;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => setSelectedAudioStoreId(st.id)}
                              className={cn(
                                "px-3 py-1.5 rounded-xl text-[9.5px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shrink-0 border cursor-pointer",
                                isSel 
                                  ? "bg-[#0066ff] text-white border-[#0066ff] shadow-md shadow-blue-500/20 scale-[1.02]" 
                                  : "bg-white text-slate-700 border-purple-200 hover:border-blue-300 hover:bg-blue-50/50"
                              )}
                            >
                              <i className="fa-solid fa-store text-[8.5px]"></i>
                              <span>{st.name}</span>
                              {isSel && <i className="fa-solid fa-check text-[7.5px] ml-0.5"></i>}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Toast Notification */}
                    {audioSaveToast && (
                      <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-black flex items-center gap-2 animate-in fade-in">
                        <i className="fa-solid fa-circle-check text-xs"></i>
                        <span>{audioSaveToast}</span>
                      </div>
                    )}

                    {/* 2. Daftar Preset Suara Siap Pakai */}
                    <div>
                      <p className="text-[9px] font-black text-slate-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                        <i className="fa-solid fa-music text-purple-600"></i> Koleksi Nada Siap Pakai (Klik untuk pilih & simpan):
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {AUDIO_PRESETS.map((preset) => {
                          const isSelected = activeSoundPreset === preset.id;
                          const isPlaying = isPlayingSoundId === preset.id;

                          return (
                            <div
                              key={preset.id}
                              onClick={() => handleSelectSoundPreset(preset.id)}
                              className={cn(
                                "p-2.5 rounded-xl border-2 transition-all cursor-pointer flex items-center justify-between gap-2 bg-white group",
                                isSelected 
                                  ? "border-blue-600 ring-2 ring-blue-100 shadow-sm bg-blue-50/30" 
                                  : "border-purple-100 hover:border-purple-300 hover:bg-purple-50/40"
                              )}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className={cn(
                                  "w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors",
                                  isSelected ? "bg-blue-600 text-white" : "bg-purple-100 text-purple-600 group-hover:bg-purple-200"
                                )}>
                                  <i className={cn("fa-solid text-[11px]", preset.icon)}></i>
                                </div>
                                <div className="min-w-0">
                                  <p className={cn("text-[10px] font-black leading-tight uppercase tracking-tight truncate", isSelected ? "text-blue-900" : "text-slate-800")}>
                                    {preset.name}
                                  </p>
                                  <p className="text-[8px] font-medium text-slate-400 leading-tight mt-0.5 truncate">
                                    {preset.description}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  title="Dengar suara ini"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setIsPlayingSoundId(preset.id);
                                    playPresetSound(preset.id);
                                    setTimeout(() => setIsPlayingSoundId(null), 1000);
                                  }}
                                  className={cn(
                                    "w-7 h-7 rounded-lg flex items-center justify-center border transition-all active:scale-90",
                                    isPlaying 
                                      ? "bg-purple-600 text-white border-purple-600 shadow-sm scale-105" 
                                      : "bg-white text-purple-600 border-purple-200 hover:bg-purple-100"
                                  )}
                                >
                                  <i className={cn("fa-solid text-[10px]", isPlaying ? "fa-volume-high animate-pulse" : "fa-play")}></i>
                                </button>
                                {isSelected ? (
                                  <div className="w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center text-[8px]">
                                    <i className="fa-solid fa-check"></i>
                                  </div>
                                ) : (
                                  <div className="w-4 h-4 rounded-full border border-slate-300"></div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 3. Suara Custom Upload Sendiri */}
                    <div className="pt-2 border-t border-purple-200/60 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-[9.5px] font-black text-purple-900 uppercase tracking-wider">Upload Suara Custom Sendiri</p>
                          <p className="text-[8px] text-slate-500 font-medium leading-tight">File .mp3 / .wav (maks 250KB)</p>
                        </div>
                        {activeSoundPreset === 'custom' && (
                          <span className="text-[8px] font-black text-emerald-700 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full uppercase tracking-wider">
                            Sedang Dipakai
                          </span>
                        )}
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => document.getElementById('customAudioInput')?.click()}
                          className="flex-1 bg-white border border-purple-200 text-purple-700 hover:bg-purple-50 rounded-xl py-2 text-[9.5px] font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-xs active:scale-95 transition-all cursor-pointer"
                        >
                          <i className="fa-solid fa-cloud-arrow-up text-xs"></i>
                          <span>{activeCustomAudioUrl ? 'Ganti File Audio' : 'Upload File Audio'}</span>
                        </button>
                        <input
                          id="customAudioInput"
                          type="file"
                          accept="audio/mp3,audio/wav,audio/*"
                          className="hidden"
                          onChange={handleUploadCustomSound}
                        />

                        {activeCustomAudioUrl && (
                          <>
                            <button
                              type="button"
                              title="Dengar suara custom"
                              onClick={() => {
                                setIsPlayingSoundId('custom');
                                playPresetSound('custom', activeCustomAudioUrl);
                                setTimeout(() => setIsPlayingSoundId(null), 1200);
                              }}
                              className="px-3 bg-purple-100 text-purple-700 border border-purple-300 rounded-xl flex items-center gap-1.5 text-[9px] font-bold active:scale-95 transition-all"
                            >
                              <i className={cn("fa-solid", isPlayingSoundId === 'custom' ? "fa-volume-high animate-pulse" : "fa-play")}></i>
                              <span>Tes</span>
                            </button>

                            <button
                              type="button"
                              title="Hapus suara custom"
                              onClick={handleDeleteCustomSound}
                              className="w-9 bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 rounded-xl flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                            >
                              <i className="fa-solid fa-trash-can text-xs"></i>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                  </div>
                )}

                <div className="w-full bg-black/20" style={{ height: '0.5px' }} />

                {/* Pengaturan Beban & Finansial Toko */}
                <button
                  style={{ display: 'none' }}
                  onClick={() => setOpenCategory(openCategory === 'finansial' ? null : 'finansial')}
                  className="w-full flex items-center px-4 py-3 hover:bg-gray-50 active:bg-gray-100 transition-colors text-left"
                >
                  <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0 mr-3">
                    <i className="fa-solid fa-wallet text-xs"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-black text-gray-900 leading-tight">Beban &amp; Finansial Toko</p>
                    <p className="text-[9px] text-gray-400 font-medium mt-0.5">Sewa toko, listrik, WiFi (Otomatis Laba Bersih)</p>
                  </div>
                  <i className={cn("fa-solid fa-chevron-right text-[10px] text-slate-300 ml-2 transition-transform duration-200", openCategory === 'finansial' && "rotate-90 text-blue-500")} />
                </button>
                {openCategory === 'finansial' && (
                  <div className="mt-2 p-5 bg-orange-50 border border-orange-200 rounded-[2rem] animate-in slide-in-from-top-2 duration-300 shadow-sm">
                    <div className="flex items-center gap-3 mb-5">
                      <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center text-orange-600 shadow-sm border border-orange-200">
                        <i className="fa-solid fa-store"></i>
                      </div>
                      <div>
                        <p className="text-[11px] font-black text-orange-900 uppercase tracking-widest">Pengaturan Operasional</p>
                        <p className="text-[9px] text-orange-700 font-bold mt-0.5">Catat pengeluaran rutin untuk kalkulasi otomatis.</p>
                      </div>
                    </div>

                    <div className="space-y-4">
                      {/* SECTION: SEWA TOKO */}
                      <div className="bg-white rounded-2xl p-4 border border-orange-100 shadow-sm space-y-4">
                        <h4 className="text-[9px] font-black uppercase tracking-widest text-orange-500 flex items-center gap-1.5 border-b border-orange-50 pb-2">
                          <i className="fa-solid fa-house-chimney"></i> Info Sewa Toko
                        </h4>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <div className="flex justify-between items-center mb-1.5">
                              <label className="text-[9px] font-black text-gray-500 uppercase tracking-tight ml-1 block">Mulai Buka/Sewa</label>
                              {financialSettings.startDate && !isEditingFinancialStart && (
                                <button onClick={() => setIsEditingFinancialStart(true)} className="text-[9px] font-black text-orange-600 hover:underline">Edit</button>
                              )}
                            </div>
                            {financialSettings.startDate && !isEditingFinancialStart ? (
                              <div 
                                onClick={() => setIsEditingFinancialStart(true)}
                                className="w-full bg-orange-50 border border-orange-100 rounded-xl px-3 py-2.5 text-xs font-black text-orange-800 flex items-center gap-2.5 cursor-pointer shadow-sm"
                              >
                                <i className="fa-solid fa-calendar-check text-orange-500"></i>
                                {new Date(financialSettings.startDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                              </div>
                            ) : (
                              <input
                                type="date"
                                value={financialSettings.startDate}
                                onChange={(e) => {
                                  handleSaveFinancial('startDate', e.target.value)
                                  setIsEditingFinancialStart(false)
                                }}
                                autoFocus
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-black text-gray-900 focus:ring-2 focus:ring-orange-200 transition-all outline-none"
                                style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                              />
                            )}
                          </div>

                          <div>
                            <label className="text-[9px] font-black text-gray-500 uppercase tracking-tight ml-1 mb-1.5 block">Periode Sewa</label>
                            <select
                              value={financialSettings.rentPeriod}
                              onChange={(e) => handleSaveFinancial('rentPeriod', e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-black text-gray-900 focus:ring-2 focus:ring-orange-200 transition-all outline-none appearance-none cursor-pointer"
                              style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                            >
                              <option value="bulanan">Bulanan</option>
                              <option value="per2bulan">Per 2 Bulan</option>
                              <option value="per3bulan">Per 3 Bulan</option>
                              <option value="per6bulan">Per 6 Bulan</option>
                              <option value="tahunan">Tahunan</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-[9px] font-black text-gray-500 uppercase tracking-tight ml-1 mb-1.5 block">
                              Biaya Sewa / {financialSettings.rentPeriod === 'tahunan' ? 'Tahun' : financialSettings.rentPeriod === 'per6bulan' ? '6 Bulan' : financialSettings.rentPeriod === 'per3bulan' ? '3 Bulan' : financialSettings.rentPeriod === 'per2bulan' ? '2 Bulan' : 'Bulan'}
                            </label>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-black text-gray-400">Rp</span>
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="0"
                                value={financialSettings.rentAmount ? Number(financialSettings.rentAmount).toLocaleString('id-ID') : ''}
                                onChange={(e) => {
                                  const val = e.target.value.replace(/\D/g, '')
                                  handleSaveFinancial('rentAmount', val)
                                }}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2.5 text-xs font-black text-gray-900 focus:ring-2 focus:ring-orange-200 transition-all outline-none"
                                style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                              />
                            </div>
                          </div>

                          <div>
                            <label className="text-[9px] font-black text-gray-500 uppercase tracking-tight ml-1 mb-1.5 block">Tgl Jatuh Tempo</label>
                            <select
                              value={financialSettings.rentDueDate}
                              onChange={(e) => handleSaveFinancial('rentDueDate', e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-black text-gray-900 focus:ring-2 focus:ring-orange-200 transition-all outline-none appearance-none cursor-pointer"
                              style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                            >
                              <option value="">-- Pilih --</option>
                              {Array.from({length: 31}, (_, i) => i + 1).map(d => (
                                <option key={d} value={d}>Tgl {d}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>

                      {/* SECTION: TAGIHAN UTILITAS */}
                      <div className="bg-white rounded-2xl p-4 border border-orange-100 shadow-sm space-y-4">
                        <h4 className="text-[9px] font-black uppercase tracking-widest text-orange-500 flex items-center gap-1.5 border-b border-orange-50 pb-2">
                          <i className="fa-solid fa-plug"></i> Tagihan Utilitas (Bulan)
                        </h4>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="text-[9px] font-black text-gray-500 uppercase tracking-tight ml-1 mb-1.5 block">Listrik/Air</label>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-black text-gray-400">Rp</span>
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="0"
                                value={financialSettings.electricityBill ? Number(financialSettings.electricityBill).toLocaleString('id-ID') : ''}
                                onChange={(e) => {
                                  const val = e.target.value.replace(/\D/g, '')
                                  handleSaveFinancial('electricityBill', val)
                                }}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2.5 text-xs font-black text-gray-900 focus:ring-2 focus:ring-orange-200 transition-all outline-none"
                                style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                              />
                            </div>
                          </div>

                          <div>
                            <label className="text-[9px] font-black text-gray-500 uppercase tracking-tight ml-1 mb-1.5 block">WiFi/Internet</label>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-black text-gray-400">Rp</span>
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="0"
                                value={financialSettings.wifiBill ? Number(financialSettings.wifiBill).toLocaleString('id-ID') : ''}
                                onChange={(e) => {
                                  const val = e.target.value.replace(/\D/g, '')
                                  handleSaveFinancial('wifiBill', val)
                                }}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2.5 text-xs font-black text-gray-900 focus:ring-2 focus:ring-orange-200 transition-all outline-none"
                                style={{ color: '#000000', WebkitTextFillColor: '#000000' }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>


                    </div>
                  </div>
                )}
                      </div>
                    </div>
                  </div>

                  {/* Kelompok 4: Perangkat & Data Cloud */}
                  <div>
                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1.5 mb-1.5">Perangkat &amp; Data Cloud</p>
                    <div className="bg-white rounded-2xl border border-slate-300/80 shadow-sm overflow-hidden divide-y divide-slate-200/80">
                      <div>
                        {renderPrinterItem()}
                      </div>
                      <div>
                        {renderCloudItem()}
                      </div>
                    </div>
                  </div>

                  {/* Hidden legacy hooks */}
                  <div className="hidden">
                {/* Pantau Dashboard */}
                <button
                  style={{ display: 'none' }}
                  onClick={() => setOpenCategory(openCategory === 'pantau' ? null : 'pantau')}
                  className="w-full flex items-center px-4 py-3 hover:bg-gray-50 active:bg-gray-100 transition-colors text-left"
                >
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 mr-3">
                    <i className="fa-solid fa-eye text-xs"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-black text-gray-900 leading-tight">Pantau Dashboard</p>
                    <p className="text-[9px] text-gray-400 font-medium mt-0.5">Monitor aktivitas dan filter per kasir</p>
                  </div>
                  <i className={cn("fa-solid fa-chevron-down text-[10px] text-gray-300 ml-2 transition-transform duration-200", openCategory === 'pantau' && "rotate-180")} />
                </button>
                {openCategory === 'pantau' && (
                  <div className="mt-2 p-5 bg-indigo-50/50 border border-indigo-100 rounded-[2rem] animate-in slide-in-from-top-2 duration-300 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-indigo-600 shadow-sm border border-indigo-100">
                          <i className="fa-solid fa-filter text-[10px]"></i>
                        </div>
                        <div>
                          <p className="text-xs font-bold text-gray-800">Filter Kasir di Beranda</p>
                          <p className="text-[9px] text-gray-500 font-medium">Tampilkan opsi cek per kasir</p>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          const current = localStorage.getItem(storageKeyFilter) !== 'false';
                          localStorage.setItem(storageKeyFilter, (!current).toString());
                          window.dispatchEvent(new Event('storage')); // Trigger update if needed
                          setSavedStatus(true);
                          setTimeout(() => setSavedStatus(false), 2000);
                        }}
                        className={cn(
                          "w-12 h-6 rounded-full p-1 transition-all duration-300 relative",
                          (localStorage.getItem(storageKeyFilter) !== 'false') ? "bg-indigo-600" : "bg-gray-300"
                        )}
                      >
                        <div className={cn(
                          "w-4 h-4 bg-white rounded-full shadow-sm transition-all duration-300",
                          (localStorage.getItem(storageKeyFilter) !== 'false') ? "translate-x-6" : "translate-x-0"
                        )}></div>
                      </button>
                    </div>
                    <p className="text-[8px] text-gray-400 font-bold uppercase tracking-tighter px-1 text-center">
                      Aktifkan untuk memantau performa kasir tertentu langsung dari kartu Owner Control.
                    </p>
                  </div>
                )}

                <div className="w-full bg-black/20" style={{ height: '0.5px' }} />

                {/* Backup & Keamanan */}
                <button
                  style={{ display: 'none' }}
                  onClick={() => setOpenCategory(openCategory === 'backup' ? null : 'backup')}
                  className="w-full flex items-center px-4 py-3 hover:bg-gray-50 active:bg-gray-100 transition-colors text-left"
                >
                  <div className="w-8 h-8 rounded-xl bg-red-50 text-red-500 flex items-center justify-center shrink-0 mr-3">
                    <i className="fa-solid fa-cloud-arrow-down text-xs"></i>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-black text-gray-900 leading-tight">Backup &amp; Keamanan</p>
                    <p className="text-[9px] text-gray-400 font-medium mt-0.5">Export data JSON/CSV dan reset sistem</p>
                  </div>
                  <i className={cn("fa-solid fa-chevron-down text-[10px] text-gray-300 ml-2 transition-transform duration-200", openCategory === 'backup' && "rotate-180")} />
                </button>

                {openCategory === 'backup' && (
                  <div className="mt-2 p-5 bg-red-50/30 border border-red-100 rounded-[2rem] animate-in slide-in-from-top-2 duration-300 space-y-4">
                    <button
                      onClick={handleExportData}
                      className="w-full flex items-center gap-4 p-4 bg-white border border-red-100 rounded-2xl hover:bg-red-50 transition-all"
                    >
                      <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white shadow-md">
                        <i className="fa-solid fa-file-code text-sm"></i>
                      </div>
                      <div className="text-left">
                        <p className="text-[11px] font-black text-gray-800 uppercase tracking-widest leading-none">BACKUP (JSON)</p>
                        <p className="text-[9px] text-gray-400 font-bold mt-1">Format raw data aplikasi</p>
                      </div>
                    </button>

                    <button
                      onClick={handleExportCSV}
                      className="w-full flex items-center gap-4 p-4 bg-white border border-red-100 rounded-2xl hover:bg-red-50 transition-all"
                    >
                      <div className="w-10 h-10 rounded-full bg-emerald-600 flex items-center justify-center text-white shadow-md">
                        <i className="fa-solid fa-file-excel text-sm"></i>
                      </div>
                      <div className="text-left">
                        <p className="text-[11px] font-black text-gray-800 uppercase tracking-widest leading-none">BACKUP EXCEL (CSV)</p>
                        <p className="text-[9px] text-gray-400 font-bold mt-1">Dapat dibuka di Excel & app lain</p>
                      </div>
                    </button>

                    <button
                      onClick={handleResetSystem}
                      className="w-full flex items-center gap-4 p-4 bg-white border border-red-100 rounded-2xl hover:bg-red-50 transition-all"
                    >
                      <div className="w-10 h-10 rounded-full bg-red-600 flex items-center justify-center text-white shadow-md">
                        <i className="fa-solid fa-rotate text-sm"></i>
                      </div>
                      <div className="text-left">
                        <p className="text-[11px] font-black text-red-600 uppercase tracking-widest leading-none">RESET SISTEM</p>
                        <p className="text-[9px] text-gray-400 font-bold mt-1">Kembalikan pengaturan ke awal</p>
                      </div>
                    </button>

                    <p className="text-[8px] text-gray-400 font-bold text-center uppercase tracking-tighter px-4">
                      Selalu lakukan backup sebelum melakukan update besar atau pindah perangkat.
                    </p>
                  </div>
                )}
                  </div>
                </div>
              );
            }

            return (
              <div className="space-y-4">
                {/* Kelompok 1 (Kasir): Alat & Kerja Kasir */}
                <div>
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1.5 mb-1.5">Alat &amp; Kerja Kasir</p>
                  <div className="bg-white rounded-2xl border border-slate-300/80 shadow-sm overflow-hidden divide-y divide-slate-200/80">
                    <div>
                      {renderPrinterItem()}
                    </div>
                  </div>
                </div>

                {/* Kelompok 2 (Kasir): Pengaturan Kasir & Biaya Admin */}
                <div>
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1.5 mb-1.5">Pengaturan Kasir &amp; Biaya Admin</p>
                  <div className="bg-white rounded-2xl border border-slate-300/80 shadow-sm overflow-hidden divide-y divide-slate-200/80">
                    <div>
                      {renderOtomatisItem()}
                    </div>
                    <div>
                      {renderAdminOtomatisItem()}
                    </div>
                    <div>
                      {renderFeeAplikasiItem()}
                    </div>
                  </div>
                </div>

                {/* Kelompok 2 (Kasir): Koneksi & Data */}
                <div>
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1.5 mb-1.5">Koneksi &amp; Data</p>
                  <div className="bg-white rounded-2xl border border-slate-300/80 shadow-sm overflow-hidden divide-y divide-slate-200/80">
                    <div>
                      {renderCloudItem()}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="mt-5 p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/70 flex items-center justify-center gap-2 text-[10px] font-bold text-emerald-800 text-center">
            <i className="fa-solid fa-shield-check text-emerald-600"></i>
            <span>Setiap perubahan pengaturan dilengkapi konfirmasi &amp; status tersimpan</span>
          </div>

          <button
            onClick={() => {
              props.onRequestLogout?.();
            }}
            className="w-full bg-red-50 text-red-600 rounded-2xl font-bold py-4 px-5 text-sm mt-3 shadow-sm hover:bg-red-100 transition-all flex items-center justify-center gap-2"
          >
            <i className="fa-solid fa-right-from-bracket"></i>
            Keluar Aplikasi
          </button>
        </div>

        <p className="text-center text-[10px] text-gray-300 mt-10">ALPHA Pro v{APP_VERSION} (Production)</p>
      </div>

      {/* Ã¢â€â‚¬Ã¢â€â‚¬ Avatar Crop & Detail Modal Ã¢â€â‚¬Ã¢â€â‚¬ */}
      {showAvatarEditor && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex flex-col items-center justify-center z-[999] p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-800 rounded-[2.5rem] p-6 max-w-sm w-full shadow-2xl border border-slate-100 dark:border-slate-700 flex flex-col items-center">
            <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-1">Foto Profil Kasir</h3>
            <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-6">Geser & Zoom untuk memposisikan foto</p>

            {/* Crop Area Container */}
            <div className="relative w-64 h-64 rounded-full border-4 border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100 dark:bg-slate-900 shadow-inner flex items-center justify-center mb-6">
              {avatarEditorSrc ? (
                <div 
                  className="w-full h-full relative overflow-hidden select-none touch-none"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{ cursor: isDraggingEditor ? 'grabbing' : 'grab' }}
                >
                  <img 
                    src={avatarEditorSrc} 
                    alt="Editor Preview" 
                    className="absolute max-w-none pointer-events-none select-none"
                    style={{
                      width: '256px',
                      height: '256px',
                      objectFit: 'cover',
                      left: '0px',
                      top: '0px',
                      transform: `translate(${editorOffset.x}px, ${editorOffset.y}px) scale(${editorZoom})`,
                      transformOrigin: 'center'
                    }}
                  />
                </div>
              ) : (
                <i className="fa-solid fa-user text-5xl text-slate-300 dark:text-slate-700"></i>
              )}
            </div>

            {/* Slider Zoom */}
            {avatarEditorSrc && (
              <div className="w-full px-6 mb-6">
                <div className="flex justify-between items-center text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
                  <span>Zoom</span>
                  <span>{Math.round(editorZoom * 100)}%</span>
                </div>
                <input 
                  type="range" 
                  min="1" 
                  max="3" 
                  step="0.05"
                  value={editorZoom} 
                  onChange={(e) => setEditorZoom(parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-slate-100 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-3 w-full">
              <button 
                onClick={() => setShowAvatarEditor(false)}
                className="flex-1 py-3 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-50 dark:hover:bg-slate-800 transition-all active:scale-95"
              >
                Batal
              </button>
              
              {/* Hidden File Input */}
              <input 
                type="file" 
                id="avatar-editor-file-input"
                accept="image/*" 
                className="hidden" 
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    try {
                      // Compress to base64 first
                      const base64 = await compressImage(file, 800, 800, 0.85);
                      setAvatarEditorSrc(base64);
                      setEditorZoom(1);
                      setEditorOffset({ x: 0, y: 0 });
                    } catch (err) {
                      alert("Gagal memproses foto");
                    }
                  }
                }} 
              />
              <button 
                onClick={() => document.getElementById('avatar-editor-file-input')?.click()}
                className="flex-1 py-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 flex items-center justify-center gap-1.5"
              >
                <i className="fa-solid fa-camera"></i> Ganti Foto
              </button>

              {avatarEditorSrc && (
                <button 
                  onClick={handleSaveCroppedImage}
                  className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 shadow-md flex items-center justify-center gap-1.5"
                  style={{ color: '#ffffff' }}
                >
                  <i className="fa-solid fa-check"></i> Simpan
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Atur Posisi / Geser & Zoom Foto Banner ── */}
      {showBannerEditor && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex flex-col items-center justify-center z-[1000] p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-5 sm:p-6 max-w-sm sm:max-w-md w-full shadow-2xl border border-slate-100 dark:border-slate-700 flex flex-col items-center relative">
            {/* Header Modal */}
            <div className="flex items-center justify-between w-full mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <i className="fa-solid fa-pen-to-square text-xs"></i>
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest leading-none">
                    Edit Foto Banner
                  </h3>
                  <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide mt-0.5">
                    Geser posisi atau ganti foto baru
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowBannerEditor(false)}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <i className="fa-solid fa-xmark text-xs"></i>
              </button>
            </div>

            {/* Info Ukuran Pas Banner */}
            <div className="flex items-center justify-between w-[320px] sm:w-[336px] px-3 py-1.5 mb-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-[10px]">
              <span className="font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                <i className="fa-solid fa-ruler-combined text-blue-600 dark:text-blue-400"></i>
                Ukuran Pas: <strong>1200 × 500 px</strong>
              </span>
              <span className="text-[9px] font-black text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-900/60 px-2 py-0.5 rounded-md">
                Rasio 2.4 : 1
              </span>
            </div>

            {/* Framing Box (Preview Pemotongan Sesuai Rasio Banner 2.4 : 1) */}
            <div className="relative w-[320px] sm:w-[336px] h-[133px] sm:h-[140px] rounded-t-[1.25rem] rounded-b-[1.5rem] border-2 border-blue-500 shadow-xl overflow-hidden bg-slate-950 flex items-center justify-center mb-4 ring-4 ring-blue-500/20">
              {bannerEditorSrc && (
                <div
                  className="w-full h-full relative overflow-hidden select-none touch-none"
                  onPointerDown={handleBannerPointerDown}
                  onPointerMove={handleBannerPointerMove}
                  onPointerUp={handleBannerPointerUp}
                  onPointerCancel={handleBannerPointerUp}
                  style={{ cursor: isDraggingBannerEditor ? 'grabbing' : 'grab' }}
                >
                  <img
                    src={bannerEditorSrc}
                    alt="Editor Preview"
                    className="absolute max-w-none pointer-events-none select-none"
                    style={{
                      width: `${bannerInitialSize.w * bannerEditorZoom}px`,
                      height: `${bannerInitialSize.h * bannerEditorZoom}px`,
                      left: '50%',
                      top: '50%',
                      transform: `translate(calc(-50% + ${bannerEditorOffset.x}px), calc(-50% + ${bannerEditorOffset.y}px))`,
                    }}
                  />

                  {/* Grid garis bantu tipis pemandu posisi (Rule of Thirds) */}
                  <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3 border border-white/20 opacity-30">
                    <div className="border-r border-b border-white/20"></div>
                    <div className="border-r border-b border-white/20"></div>
                    <div className="border-b border-white/20"></div>
                    <div className="border-r border-b border-white/20"></div>
                    <div className="border-r border-b border-white/20"></div>
                    <div className="border-b border-white/20"></div>
                    <div className="border-r border-white/20"></div>
                    <div className="border-r border-white/20"></div>
                    <div></div>
                  </div>
                </div>
              )}
            </div>

            {/* Toolbar Tombol Opsi: Ganti Photo, Pusatkan, Hapus */}
            <div className="flex items-center gap-2 w-full mb-3 px-1">
              <input
                type="file"
                id="banner-editor-replace-file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (file) {
                    try {
                      const base64 = await compressImage(file, 1600, 1600, 0.9)
                      setupBannerEditorImage(base64, bannerEditorIndex)
                    } catch (err) {
                      alert("Gagal memuat foto baru")
                    }
                  }
                  e.target.value = ''
                }}
              />

              {/* Tombol Ganti Foto Baru */}
              <button
                type="button"
                onClick={() => document.getElementById('banner-editor-replace-file')?.click()}
                className="flex-1 py-2 px-2.5 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300 text-[10px] font-black uppercase tracking-wider hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shadow-sm"
              >
                <i className="fa-solid fa-camera text-xs"></i>
                <span>Ganti Foto</span>
              </button>

              {/* Tombol Pusatkan Posisi */}
              <button
                type="button"
                onClick={() => {
                  setBannerEditorOffset({ x: 0, y: 0 })
                  setBannerEditorZoom(1)
                }}
                className="flex-1 py-2 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-black uppercase tracking-wider hover:bg-slate-200 dark:hover:bg-slate-600 transition-all flex items-center justify-center gap-1.5 active:scale-95 shadow-sm cursor-pointer"
              >
                <i className="fa-solid fa-arrows-to-dot text-xs"></i>
                <span>Pusatkan</span>
              </button>

              {/* Tombol Hapus Foto Banner */}
              {bannerEditorIndex !== null && (
                <button
                  type="button"
                  onClick={() => {
                    const idxToDelete = bannerEditorIndex
                    setShowBannerEditor(false)
                    handleDeletePromoBanner(idxToDelete)
                  }}
                  className="py-2 px-3 rounded-xl bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-300 text-[10px] font-black uppercase tracking-wider hover:bg-red-100 dark:hover:bg-red-900/50 transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shadow-sm"
                  title="Hapus foto banner ini"
                >
                  <i className="fa-solid fa-trash-can text-xs"></i>
                  <span>Hapus</span>
                </button>
              )}
            </div>

            {/* Slider Zoom */}
            <div className="w-full px-1 mb-4">
              <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1.5">
                <span className="flex items-center gap-1 font-black text-slate-700 dark:text-slate-200 text-[9px]">
                  <i className="fa-solid fa-magnifying-glass-plus text-blue-500"></i> Zoom Foto
                </span>
                <span className="tabular-nums font-mono font-black text-blue-600 dark:text-blue-400 text-[10px]">
                  {Math.round(bannerEditorZoom * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.8"
                max="3"
                step="0.02"
                value={bannerEditorZoom}
                onChange={(e) => setBannerEditorZoom(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2.5 w-full">
              <button
                type="button"
                disabled={isUploadingBanner}
                onClick={() => setShowBannerEditor(false)}
                className="flex-1 py-2.5 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-wider hover:bg-slate-50 dark:hover:bg-slate-800 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={isUploadingBanner}
                onClick={handleSaveBannerCropped}
                className="flex-[1.5] py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-wider transition-all active:scale-95 shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                style={{ color: '#ffffff' }}
              >
                {isUploadingBanner ? (
                  <>
                    <i className="fa-solid fa-circle-notch fa-spin"></i>
                    <span>Mengunggah HD...</span>
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-cloud-arrow-up"></i>
                    <span>Simpan & Upload HD</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}



      {/* Ã¢â€â‚¬Ã¢â€â‚¬ Karyawan Avatar Zoom Lightbox Ã¢â€â‚¬Ã¢â€â‚¬ */}
      {showKaryawanAvatarZoom && (
        <div 
          onClick={() => setShowKaryawanAvatarZoom(false)}
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex flex-col items-center justify-center z-[1000] p-4 animate-in fade-in duration-200"
        >
          <div 
            onClick={e => e.stopPropagation()} 
            className="relative max-w-xs w-full flex flex-col items-center animate-in zoom-in-95 duration-200"
          >
            {/* Round Avatar Zoom */}
            <div className="w-64 h-64 rounded-full border-4 border-white shadow-2xl overflow-hidden bg-slate-900 flex items-center justify-center mb-6">
              <img src={karyawanAvatarZoomSrc} alt="Avatar Zoom" className="w-full h-full object-cover" />
            </div>

            {/* Tutup Button */}
            <button 
              onClick={() => setShowKaryawanAvatarZoom(false)}
              className="py-3 px-8 bg-white/10 hover:bg-white/20 text-white rounded-full text-[10px] font-black uppercase tracking-widest transition-all border border-white/20 backdrop-blur-sm shadow-md"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default AkunView
