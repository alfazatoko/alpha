import React, { useState, useEffect, useRef, useCallback } from 'react'
import { App as CapApp } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { parseNominal, formatRupiah, formatInputRupiah, cn, getLocalISOString, getLocalDateString, APP_VERSION } from './lib/utils'
import type { Transaction, OperkanSaldo } from './types'

// Components
import Navigation from './components/Navigation'
import AssistantBot from './components/AssistantBot'
import SidePanel from './components/SidePanel'
import SidebarPC from './components/SidebarPC'
import { GlobalHeader } from './components/GlobalHeader'
import { WalletBreakdownModal } from './components/WalletBreakdownModal'
import TransactionForm from './components/TransactionForm'
import SummaryCards from './components/SummaryCards'
import LoginScreen, { type KasirAccount } from './components/LoginScreen'
import { GoogleAuthScreen } from './components/GoogleAuthScreen'
import { supabase, ensureValidSupabaseSession } from './lib/supabase'
import { SelectorScreen } from './components/SelectorScreen'
import PromoBannerSlider from './components/PromoBannerSlider'
import type { Store } from './types'
import { preloadTransactionSound, playTransactionSound } from './lib/audioManager'
import { PrinterReconnectModal } from './components/PrinterReconnectModal'
import {
  isDigitalTransferTx,
  isPpobTx,
  getStoredCustomLabels,
  getTransactionFinancials,
  resolveWalletEndpoint,
  resolveClosingChannelEndpoint,
  WALLET_CH_TAG_REGEX,
  getChannelDisplayLabel,
  sumWalletCashAndBankDeltas,
  matchVoucherHandoverKasir,
  getTarikCashKeluar,
  calculateWalletBalances,
  isWalletModeEnabled,
  type TransferSystemId,
  type WalletEndpointId,
  type WalletChannelKey
} from './lib/categoryHelper'
import { 
  getOfflineQueue, 
  saveToOfflineQueue, 
  syncOfflineTransactions, 
  fetchStoreTotalTransactionCount, 
  incrementStoreTotalCount 
} from './lib/offlineSyncService'


// Views
import BerandaView from './views/BerandaView'
import RiwayatView from './views/RiwayatView'
import LaporanView from './views/LaporanView'
import PerformaKasirView from './views/PerformaKasirView'
import AkunView from './views/AkunView'
import IsiSaldoView from './views/IsiSaldoView'
import KasbonView from './views/KasbonView'
import KontakView from './views/KontakView'
import VoucherView from './views/VoucherView'
import PaketDataView from './views/paket-data/PaketDataView'
import {
  computePaketDataMainAppSummary,
  markPaketDataAbsenPendingOpen,
  PAKET_DATA_SUPABASE_SCHEMA,
} from './views/paket-data/storage'
import { fetchPaketDataClosingsFromCloud } from './views/paket-data/supabaseSync'
import {
  computePosKasirMainAppSummary,
  fetchPosTransactionsFromCloud,
} from './lib/posSummaryHelper'
import KalenderView from './views/KalenderView'
import NotaView from './views/NotaView'
import OtomatisView from './views/OtomatisView'
import PosKasirView from './views/PosKasirView'
import LaporanPosView from './views/LaporanPosView'
declare global {
  namespace JSX {
    interface IntrinsicElements {
      'ion-icon': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement> & { name?: string }, HTMLElement>;
    }
  }
}

// Constants and helpers

// ── Motivasi Slider Component ──
const MotivasiSlider: React.FC<{ storeName?: string, runningTexts?: string[] }> = ({ storeName, runningTexts = [] }) => {
  const customTexts = runningTexts.filter(t => t && t.trim() !== '');

  const defaultSlides = [
    { text: `✨ Selamat Datang di ${storeName || 'ALFAZA CELL'}! Semoga harimu penuh berkah dan rezeki.` },
    { text: '💪 Semangat bekerja! Rezeki tidak akan lari kemana, terus berikan yang terbaik.' },
    { text: '🌟 Pelayanan terbaik adalah investasi terbaik. Senyum satu pelanggan = loyalitas selamanya.' },
    { text: '🚀 Satu transaksi lebih baik dari tidak sama sekali. Terus bergerak, terus bertumbuh!' },
    { text: '💰 Kerja keras hari ini adalah buah manis yang kamu nikmati esok hari.' },
    { text: '🎯 Fokus, disiplin, dan konsisten adalah tiga kunci utama menuju kesuksesan.' },
    { text: '🌈 Setiap transaksi yang kamu catat adalah langkah nyata menuju bisnis yang lebih sehat.' }
  ];

  const gradients = [
    'from-[#0f0c29] via-[#302b63] to-[#24243e]',
    'from-[#004A8B] via-[#0066cc] to-[#0099ff]',
    'from-[#1a1a2e] via-[#16213e] to-[#0f3460]',
    'from-[#0d324d] via-[#7f5a83] to-[#a64ac9]',
    'from-[#005C97] via-[#363795] to-[#005C97]',
    'from-[#004A8B] via-[#004080] to-[#002855]',
    'from-[#0f2027] via-[#203a43] to-[#2c5364]'
  ];

  const slides = customTexts.length > 0 
    ? customTexts.map((text, i) => ({ text, grad: gradients[i % gradients.length] }))
    : defaultSlides.map((s, i) => ({ text: s.text, grad: gradients[i % gradients.length] }));

  const [slideIdx, setSlideIdx] = useState(0);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setSlideIdx(i => (i + 1) % slides.length);
        setVisible(true);
      }, 400);
    }, 5000);
    return () => clearInterval(timer);
  }, []);
  const s = slides[slideIdx];
  return (
    <div className="mx-1.5 mb-3 mt-[-1.25rem] relative z-[40]">
      <div className={`bg-gradient-to-r ${s.grad} rounded-t-[1.5rem] rounded-b-[2rem] shadow-lg border-[2px] border-white p-3.5 overflow-hidden relative transition-all duration-500`}>
        {/* Geometric SVG */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-30">
          <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg">
            <circle cx="90%" cy="50%" r="40" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="1" />
            <circle cx="90%" cy="50%" r="60" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
            <circle cx="5%" cy="80%" r="30" fill="rgba(255,255,255,0.15)" />
            <circle cx="50%" cy="20%" r="5" fill="#fff" opacity="0.8" />
            <circle cx="80%" cy="15%" r="3" fill="#fff" opacity="0.9" />
          </svg>
        </div>
        <div className="flex items-center gap-3 relative z-10">
          <div className="w-10 h-10 rounded-full border border-white/40 bg-white/10 flex items-center justify-center shrink-0">
            <i className="fa-solid fa-star text-base text-white"></i>
          </div>
          <div className="flex-1 min-w-0">
            <p
              className="text-[12px] font-black text-white leading-snug"
              style={{ opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(6px)', transition: 'opacity 0.4s ease, transform 0.4s ease' }}
            >
              {s.text}
            </p>
          </div>
        </div>
        <div className="flex justify-center gap-1 mt-2 relative z-10">
          {slides.map((_, i) => (
            <div key={i} className={`h-1 rounded-full transition-all duration-300 ${i === slideIdx ? 'w-3.5 bg-white' : 'w-1.5 bg-white/40'}`} />
          ))}
        </div>
      </div>
    </div>
  );
};

const App: React.FC = () => {
  const hasBypass = typeof window !== 'undefined' && window.location.search.includes('bypass=true')

  // ── Google Auth State ──
  const [googleSession, setGoogleSession] = useState<any>(hasBypass ? { user: { id: 'bypass-google-uid', email: 'demo@alfaza.com' } } : null)
  const [isCheckingAuth, setIsCheckingAuth] = useState(hasBypass ? false : true)

  // ── Multi-Store States ──
  const [selectedRole, setSelectedRole] = useState<'owner' | 'kasir' | null>(null)
  const [activeStoreId, setActiveStoreId] = useState<string | 'all'>('all')
  const [activeStore, setActiveStore] = useState<Store | null>(null)

  // ── Kasir Profile State ──
  const [isLoggedIn, setIsLoggedIn] = useState(hasBypass ? true : false)
  const [currentUsername, setCurrentUsername] = useState(hasBypass ? 'demo_owner' : '')
  const [currentAccount, setCurrentAccount] = useState<KasirAccount | null>(hasBypass ? { name: 'Demo Owner', role: 'owner', pin: '1234' } : null)
  const [kasirList, setKasirList] = useState<Record<string, KasirAccount>>({})
  
  // ── Financial & Shift Settings State (Realtime Cloud Sync) ──
  const [financialSettings, setFinancialSettings] = useState<Record<string, string>>(() => {
    try {
      const key = activeStoreId !== 'all' ? `alphaPro_${activeStoreId}_financial` : 'alphaPro_financial'
      const saved = localStorage.getItem(key) || localStorage.getItem('alphaPro_financial')
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  // Sync financialSettings when activeStoreId changes
  useEffect(() => {
    const key = activeStoreId !== 'all' ? `alphaPro_${activeStoreId}_financial` : 'alphaPro_financial'
    const saved = localStorage.getItem(key) || localStorage.getItem('alphaPro_financial')
    if (saved) {
      try {
        setFinancialSettings(JSON.parse(saved))
      } catch (e) {}
    } else {
      setFinancialSettings({})
    }
  }, [activeStoreId])

  // ── UI States ──
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  // Check Supabase Auth
  useEffect(() => {
    if (hasBypass) return
    supabase.auth.getSession().then(({ data: { session } }) => {
      setGoogleSession(session)
      setIsCheckingAuth(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setGoogleSession(session)
    })

    // Tangani Deep Link untuk Capacitor (Login Google/Email)
    const handleAppUrlOpen = async (event: any) => {
      try {
        const url = new URL(event.url.replace('#', '?'));
        const code = url.searchParams.get('code');
        const accessToken = url.searchParams.get('access_token');
        const refreshToken = url.searchParams.get('refresh_token');

        if (code) {
          // Flow PKCE
          await supabase.auth.exchangeCodeForSession(code);
        } else if (accessToken && refreshToken) {
          // Flow Implicit (Token langsung di URL)
          await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
        }

        // Tutup browser internal jika masih terbuka
        if (Capacitor.isNativePlatform()) {
          await Browser.close();
        }
      } catch (err) {
        console.error('Gagal memproses deep link:', err);
      }
    };

    const urlOpenSub = CapApp.addListener('appUrlOpen', handleAppUrlOpen);

    // Refresh sesi otomatis + sinkron transaksi ketika aplikasi HP kembali dibuka dari background
    const handleAppStateChange = async (state: { isActive: boolean }) => {
      if (state.isActive) {
        await ensureValidSupabaseSession();
        window.dispatchEvent(new Event('alphaAppResume'));
      }
    };
    const appStateSub = CapApp.addListener('appStateChange', handleAppStateChange);

    return () => {
      subscription.unsubscribe();
      urlOpenSub.then(h => h.remove()).catch(() => {});
      appStateSub.then(h => h.remove()).catch(() => {});
    }
  }, [])

  // Check persisted login on mount
  useEffect(() => {
    const storedLoggedIn = localStorage.getItem('alphaPro_loggedIn')
    const storedUsername = localStorage.getItem('alphaPro_username')
    const storedRole = localStorage.getItem('alphaPro_active_role') as 'owner' | 'kasir' | null
    const storedStoreId = localStorage.getItem('alphaPro_active_store_id') || 'all'
    const storedStore = localStorage.getItem('alphaPro_active_store')

    if (storedRole) {
      setSelectedRole(storedRole)
      setActiveStoreId(storedStoreId)
      if (storedStore) {
        try { setActiveStore(JSON.parse(storedStore)) } catch(e){}
      }

      if (storedRole === 'owner') {
        setIsLoggedIn(true)
        setCurrentUsername('owner')
        setCurrentAccount({ name: 'Owner', role: 'owner', pin: '' })
      } else if (storedLoggedIn === 'true' && storedUsername) {
        const storeKasirs = localStorage.getItem(`alphaPro_${storedStoreId}_kasir_list`)
        let kList: Record<string, KasirAccount> = {}
        
        if (storeKasirs) {
          try {
            kList = JSON.parse(storeKasirs)
          } catch(e){}
        }
        
        
        if (kList[storedUsername]) {
          setIsLoggedIn(true)
          setCurrentUsername(storedUsername)
          setCurrentAccount(kList[storedUsername])
          setKasirList(kList)
        }
      }
    }
  }, [])

  // Fetch store settings when activeStoreId changes
  // NOTE: Use googleSession?.user?.id (stable string) instead of googleSession object
  // to avoid re-running this effect on every auth state change
  useEffect(() => {
    const googleUid = googleSession?.user?.id
    if (!googleUid || activeStoreId === 'all') return

    const fetchStoreSettings = async () => {
      try {
        const { data, error } = await supabase
          .from('store_settings')
          .select('*')
          .eq('store_id', activeStoreId)
          .maybeSingle()

        if (error) throw error

        // Ambil data akun dari SQL store_cashiers
        let sqlCashiers: Record<string, KasirAccount> = {};
        let migratedAny = false;
        try {
          const { data: sData } = await supabase.from('store_cashiers').select('*').eq('store_id', activeStoreId);
          if (sData) {
            sData.forEach(c => {
              sqlCashiers[c.username] = {
                name: c.name,
                password: c.password,
                role: c.role,
                pin: c.pin || ''
              }
            });
          }
        } catch(e) {}

        // Ambil data profil dari SQL
        let sqlProfiles: any[] = [];
        try {
          const { data: pData } = await supabase.from('cashier_profiles').select('*').eq('store_id', activeStoreId);
          if (pData) sqlProfiles = pData;
        } catch(e) {}

        if (data) {
          const cList = data.cashiers || {}
          
          // Migrate old cashiers that are not in SQL yet (skip owner)
          const upserts = [];
          for (const username in cList) {
            if (username.toLowerCase() === 'owner') {
              sqlCashiers[username] = { ...cList[username], role: 'owner' };
              continue;
            }
            if (!sqlCashiers[username]) {
              const acct = cList[username];
              upserts.push({
                id: `${activeStoreId}_${username}`,
                store_id: activeStoreId,
                username: username,
                name: acct.name,
                password: acct.password,
                role: acct.role || 'kasir',
                pin: acct.pin || ''
              });
              sqlCashiers[username] = { ...acct, role: acct.role || 'kasir' };
              migratedAny = true;
            }
          }
          if (upserts.length > 0) {
            supabase.from('store_cashiers').upsert(upserts).then();
          }

          // Gunakan cList (store_settings.cashiers) sebagai dasar atribut tambahan (avatar, alamat, gajiConfig, dll)
          // lalu timpa field kredensial/identitas utama dari store_cashiers SQL
          const finalCashiers: Record<string, KasirAccount> = {};
          const allUsernames = new Set([...Object.keys(cList), ...Object.keys(sqlCashiers)]);
          allUsernames.forEach(uname => {
            finalCashiers[uname] = {
              ...(cList[uname] || {}),
              ...(sqlCashiers[uname] || {})
            } as KasirAccount;
          });

          // Timpa/Update dengan data dari sqlProfiles jika ada
          sqlProfiles.forEach(p => {
             if (finalCashiers[p.kasir_username]) {
                finalCashiers[p.kasir_username].tanggalJoin = p.tanggal_join;
                finalCashiers[p.kasir_username].catatanAwalKerja = p.catatan_owner;
             }
          });

          setKasirList(finalCashiers)
          localStorage.setItem(`alphaPro_${activeStoreId}_kasir_list`, JSON.stringify(finalCashiers))

          // Sync financial_settings (jam absen shift & operasional)
          if (data.financial_settings && typeof data.financial_settings === 'object') {
            setFinancialSettings(data.financial_settings)
            localStorage.setItem(`alphaPro_${activeStoreId}_financial`, JSON.stringify(data.financial_settings))
          }

          if (data.promo_banners && Array.isArray(data.promo_banners) && data.promo_banners.length > 0) {
            localStorage.setItem(`alphaPro_${activeStoreId}_promoBanners`, JSON.stringify(data.promo_banners))
            localStorage.setItem('alphaPro_promoBanners', JSON.stringify(data.promo_banners))
          }

          // Sync presets (popupLists, customLabels, dsb.) per-toko
          if (data.presets && Array.isArray(data.presets)) {
            const popupObj = data.presets.find((p: any) => p && p.id === '_POPUP_LISTS_');
            if (popupObj && popupObj.data) {
              localStorage.setItem(`alphaPro_${activeStoreId}_popup_lists`, JSON.stringify(popupObj.data));
              localStorage.setItem('alphaPro_popup_lists', JSON.stringify(popupObj.data));
              window.dispatchEvent(new CustomEvent('alphaPopupListsChanged', {
                detail: { lists: popupObj.data, storeId: activeStoreId }
              }));
            }
            const labelObj = data.presets.find((p: any) => p && p.id === '_CUSTOM_LABELS_');
            if (labelObj && labelObj.data) {
              localStorage.setItem(`alphaPro_${activeStoreId}_custom_labels`, JSON.stringify(labelObj.data));
              window.dispatchEvent(new CustomEvent('alphaCustomLabelsUpdated', {
                detail: { labels: labelObj.data, storeId: activeStoreId }
              }));
            }
          }
          
          // Preload custom sound if any
          preloadTransactionSound(activeStoreId);
        } else {
          try {
            const storedList = localStorage.getItem(`alphaPro_${activeStoreId}_kasir_list`)
            if (storedList) setKasirList(JSON.parse(storedList))
            else setKasirList({})
          } catch {
            setKasirList({})
          }
        }
      } catch (err) {
        console.error('Error fetching store settings:', err)
        try {
          const storedList = localStorage.getItem(`alphaPro_${activeStoreId}_kasir_list`)
          if (storedList) setKasirList(JSON.parse(storedList))
        } catch {
          // Fallback ignore
        }
      }
    }

    fetchStoreSettings()
  }, [activeStoreId, googleSession?.user?.id])

  // Realtime subscription khusus sebelum login (LoginScreen); setelah login ditangani bannerChannel MainApp
  useEffect(() => {
    const googleUid = googleSession?.user?.id
    if (!googleUid || activeStoreId === 'all' || isLoggedIn) return

    let storeSettingsChannel: any = null
    try {
      const channelName = `rt_store_settings_${activeStoreId}_${Date.now()}_${Math.random().toString(36).substring(7)}`
      storeSettingsChannel = supabase
        .channel(channelName)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'store_settings',
            filter: `store_id=eq.${activeStoreId}`
          },
          (payload: any) => {
            if (payload.new && payload.new.financial_settings) {
              const newFin = payload.new.financial_settings
              setFinancialSettings(newFin)
              localStorage.setItem(`alphaPro_${activeStoreId}_financial`, JSON.stringify(newFin))
            }
            if (payload.new && payload.new.presets && Array.isArray(payload.new.presets)) {
              const incomingPresets = payload.new.presets
              const popupObj = incomingPresets.find((p: any) => p && p.id === '_POPUP_LISTS_')
              if (popupObj && popupObj.data) {
                localStorage.setItem(`alphaPro_${activeStoreId}_popup_lists`, JSON.stringify(popupObj.data))
                localStorage.setItem('alphaPro_popup_lists', JSON.stringify(popupObj.data))
                window.dispatchEvent(new CustomEvent('alphaPopupListsChanged', {
                  detail: { lists: popupObj.data, storeId: activeStoreId }
                }))
              }
              const labelObj = incomingPresets.find((p: any) => p && p.id === '_CUSTOM_LABELS_')
              if (labelObj && labelObj.data) {
                localStorage.setItem(`alphaPro_${activeStoreId}_custom_labels`, JSON.stringify(labelObj.data))
                window.dispatchEvent(new CustomEvent('alphaCustomLabelsUpdated', {
                  detail: { labels: labelObj.data, storeId: activeStoreId }
                }))
              }
            }
          }
        )
        .subscribe()
    } catch(e) {
      console.warn('store_settings realtime warning:', e)
    }

    return () => {
      if (storeSettingsChannel) {
        try {
          supabase.removeChannel(storeSettingsChannel)
        } catch(e) {}
      }
    }
  }, [activeStoreId, googleSession?.user?.id, isLoggedIn])

  // ── Login / Logout Handlers ──
  const handleLogin = useCallback((username: string, account: KasirAccount, alasan_telat?: string, shiftName?: string) => {
    localStorage.setItem('alphaPro_loggedIn', 'true')
    localStorage.setItem('alphaPro_username', username)
    localStorage.setItem('alphaPro_name', account.name)
    localStorage.setItem('alphaPro_role', account.role)
    localStorage.setItem('alphaPro_login_date', getLocalDateString())
    if (alasan_telat) {
      localStorage.setItem('alphaPro_temp_alasan_telat', alasan_telat)
    }
    if (shiftName) {
      localStorage.setItem('alphaPro_temp_shift', shiftName)
      localStorage.setItem('alphaPro_active_shift', shiftName)
      if (account.role !== 'owner' && username.toLowerCase() !== 'owner') {
        const storedId = localStorage.getItem('alphaPro_active_store_id') || 'default'
        const safeStoreId = storedId && storedId !== 'all' ? storedId : 'default'
        markPaketDataAbsenPendingOpen(safeStoreId, account.name, shiftName)
      }
    } else if (account.role === 'owner' || username.toLowerCase() === 'owner') {
      localStorage.removeItem('alphaPro_active_shift')
    }
    setIsLoggedIn(true)
    setCurrentUsername(username)
    setCurrentAccount(account)
    window.location.hash = '#/beranda'
  }, [])

  const handleSelectRole = (role: 'owner' | 'kasir', storeId: string | 'all', store?: Store) => {
    setSelectedRole(role)
    setActiveStoreId(storeId)
    setActiveStore(store || null)
    localStorage.setItem('alphaPro_active_role', role)
    localStorage.setItem('alphaPro_active_store_id', storeId)
    if (store) {
      localStorage.setItem('alphaPro_active_store', JSON.stringify(store))
    } else {
      localStorage.removeItem('alphaPro_active_store')
    }

    window.location.hash = '#/beranda'

    // ── ISOLASI KASIRLIST PER-TOKO ──
    // Reset kasirList dulu, lalu load dari localStorage toko yang dipilih.
    setKasirList({})
    if (storeId && storeId !== 'all') {
      try {
        const storedList = localStorage.getItem(`alphaPro_${storeId}_kasir_list`)
        if (storedList) setKasirList(JSON.parse(storedList))
      } catch(e) {
        console.error('Gagal load kasirList dari localStorage:', e)
      }
    }

    if (role === 'owner') {
      localStorage.setItem('alphaPro_loggedIn', 'true')
      localStorage.setItem('alphaPro_username', 'owner')
      localStorage.setItem('alphaPro_name', 'Owner')
      localStorage.setItem('alphaPro_role', 'owner')
      localStorage.setItem('alphaPro_login_date', getLocalDateString())
      setIsLoggedIn(true)
      setCurrentUsername('owner')
      setCurrentAccount({ name: 'Owner', role: 'owner', pin: '' })
    } else {
      localStorage.removeItem('alphaPro_loggedIn')
      localStorage.removeItem('alphaPro_username')
      localStorage.removeItem('alphaPro_name')
      localStorage.removeItem('alphaPro_role')
      setIsLoggedIn(false)
      setCurrentUsername('')
      setCurrentAccount(null)
    }
  }

  const handleExitStore = useCallback(() => {
    setIsLoggingOut(true)
    setTimeout(() => {
      localStorage.removeItem('alphaPro_loggedIn')
      localStorage.removeItem('alphaPro_username')
      localStorage.removeItem('alphaPro_name')
      localStorage.removeItem('alphaPro_role')
      localStorage.removeItem('alphaPro_active_role')
      localStorage.removeItem('alphaPro_active_store_id')
      localStorage.removeItem('alphaPro_active_store')
      sessionStorage.removeItem('alphaPro_pesan_dismissed')
      setSelectedRole(null)
      setActiveStoreId('all')
      setActiveStore(null)
      setIsLoggedIn(false)
      setCurrentUsername('')
      setCurrentAccount(null)
      window.location.hash = '#/beranda'
      setIsLoggingOut(false)
    }, 400) // 400ms delay to let the loading screen paint smoothly before destroying MainApp
  }, [])

  const handleLogoutCashierOnly = useCallback(() => {
    setIsLoggingOut(true)
    setTimeout(() => {
      localStorage.removeItem('alphaPro_loggedIn')
      localStorage.removeItem('alphaPro_username')
      localStorage.removeItem('alphaPro_name')
      localStorage.removeItem('alphaPro_role')
      sessionStorage.removeItem('alphaPro_pesan_dismissed')
      setIsLoggedIn(false)
      setCurrentUsername('')
      setCurrentAccount(null)
      window.location.hash = '#/beranda'
      setIsLoggingOut(false)
    }, 400)
  }, [])

  const handleLogoutGoogle = async () => {
    localStorage.clear()
    setSelectedRole(null)
    setActiveStoreId('all')
    setActiveStore(null)
    setIsLoggedIn(false)
    setCurrentUsername('')
    setCurrentAccount(null)
    window.location.hash = '#/beranda'
    await supabase.auth.signOut()
  }



  // ── Show loading if checking auth ──
  if (isCheckingAuth) {
    return <div className="h-screen w-screen flex items-center justify-center bg-gray-50"><i className="fa-solid fa-circle-notch fa-spin text-blue-600 text-3xl"></i></div>
  }

  // ── Show Google Login if not authenticated ──
  if (!googleSession) {
    return (
      <GoogleAuthScreen />
    )
  }

  // ── Show Selector Screen if role not selected ──
  if (!selectedRole) {
    return (
      <SelectorScreen 
        googleUid={googleSession.user.id} 
        googleEmail={googleSession.user.email} 
        onSelectRole={handleSelectRole} 
        onLogoutGoogle={handleLogoutGoogle} 
      />
    )
  }

  // ── Show Profile Selection (Kasir) if not logged in ──
  if (!isLoggedIn || !currentAccount) {
    return (
      <div className="relative">
        <button 
          onClick={handleExitStore} 
          className="absolute top-4 right-4 z-50 bg-white/80 backdrop-blur-md px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider text-blue-600 border border-blue-100 hover:bg-blue-50 transition-all shadow-md flex items-center gap-1.5"
        >
          <i className="fa-solid fa-store text-blue-500"></i>
          Pilih Toko Lain
        </button>
        <LoginScreen 
          onLogin={handleLogin} 
          storeName={activeStore?.name} 
          storeId={activeStoreId}
          storePhoto={activeStore?.photo_url || (activeStoreId && activeStoreId !== 'all' ? localStorage.getItem(`alphaPro_${activeStoreId}_store_photo`) : null) || localStorage.getItem('alphaPro_store_photo') || undefined}
          kasirListOverride={kasirList} 
          financialSettings={financialSettings}
          googleUid={googleSession?.user?.id}
        />
      </div>
    )
  }

  // ── Everything below only renders when fully logged in ──
  return (
    <>
      {isLoggingOut && (
        <div className="fixed inset-0 z-[9999] bg-white flex flex-col items-center justify-center animate-in fade-in duration-300">
          <div className="w-16 h-16 rounded-full border-4 border-indigo-100 border-t-indigo-600 animate-spin mb-4"></div>
          <h2 className="text-lg font-black text-slate-800">Keluar dari sistem...</h2>
          <p className="text-xs font-semibold text-slate-500 mt-1">Mengamankan data lokal Anda</p>
        </div>
      )}
      <MainApp 
        username={currentUsername} 
        account={currentAccount} 
        googleUid={googleSession.user.id} 
        googleEmail={googleSession.user.email}
        onLogout={selectedRole === 'owner' ? handleExitStore : handleLogoutCashierOnly}
        onExitStore={handleExitStore}
        onSelectRole={handleSelectRole}
        kasirList={kasirList}
        setKasirList={setKasirList}
        refreshKasirList={(newList) => { if (newList) setKasirList(newList) }}
        isLoggedIn={isLoggedIn}
        activeStoreId={activeStoreId}
        activeRole={selectedRole}
        activeStore={activeStore}
        onUpdateActiveCashier={(uname, acc) => {
          setCurrentUsername(uname)
          setCurrentAccount(acc)
        }}
        financialSettings={financialSettings}
        setFinancialSettings={setFinancialSettings}
      />
    </>
  )
}

// ════════════════════════════════════════════════
// MainApp — the original App, now receiving kasir info
// ════════════════════════════════════════════════
interface MainAppProps {
  username: string
  account: KasirAccount
  googleUid: string
  googleEmail?: string
  onLogout: () => void
  onExitStore?: () => void
  onSelectRole?: (role: 'owner' | 'kasir', storeId: string | 'all', store?: Store) => void
  kasirList: Record<string, KasirAccount>
  setKasirList: React.Dispatch<React.SetStateAction<Record<string, KasirAccount>>>
  refreshKasirList: (newList?: Record<string, KasirAccount>) => void
  isLoggedIn: boolean
  activeStoreId: string | 'all'
  activeRole: 'owner' | 'kasir'
  activeStore: Store | null
  onUpdateActiveCashier: (username: string, account: KasirAccount) => void
  financialSettings: Record<string, string>
  setFinancialSettings: React.Dispatch<React.SetStateAction<Record<string, string>>>
}

const MainApp: React.FC<MainAppProps> = ({ 
  username, 
  account, 
  googleUid, 
  googleEmail, 
  onLogout, 
  onExitStore,
  onSelectRole,
  kasirList, 
  setKasirList,
  refreshKasirList, 
  isLoggedIn,
  activeStoreId,
  activeRole,
  activeStore,
  onUpdateActiveCashier,
  financialSettings,
  setFinancialSettings
}) => {

  // PWA Update State
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  // Navigation State
  const [activeView, setActiveViewState] = useState('view-beranda')
  const [pdClosingsRefreshTick, setPdClosingsRefreshTick] = useState(0)
  const [botSearchQuery, setBotSearchQuery] = useState<string | undefined>(undefined)
  const [botActiveTab, setBotActiveTab] = useState<string | undefined>(undefined)
  const [geminiApiKey, setGeminiApiKey] = useState<string>(() => localStorage.getItem('alphaPro_gemini_api_key') || '')

  // ── Multi-Store States & Derived Store Info ──
  const [pantauStoreId, setPantauStoreId] = useState<string | 'all'>(() => {
    const saved = localStorage.getItem('alphaPro_pantau_store_id')
    return saved || 'all'
  })
  const [stores, setStores] = useState<Store[]>(() => {
    try {
      const saved = localStorage.getItem('alphaPro_cached_stores')
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })
  const targetStoreId = activeRole === 'owner' ? pantauStoreId : activeStoreId

  useEffect(() => {
    if (activeRole === 'owner') {
      localStorage.setItem('alphaPro_pantau_store_id', pantauStoreId)
      if (pantauStoreId !== 'all') {
        try {
          const storedList = localStorage.getItem(`alphaPro_${pantauStoreId}_kasir_list`)
          if (storedList) setKasirList(JSON.parse(storedList))
        } catch (e) {}
      }
    }
  }, [pantauStoreId, activeRole])

  // NOTE: kasirList fetch is already handled in the App-level useEffect.
  // This duplicate was removed to prevent double-fetch and state flickering
  // that caused the app to appear to "reload".

  // Sync activeView with URL Hash
  useEffect(() => {
    const viewToHash: Record<string, string> = {
      'view-beranda': 'beranda',
      'view-transaksi': 'riwayat',
      'view-isi-saldo': 'isi-saldo',
      'view-laporan': 'laporan',
      'view-akun': 'akun',
      'view-kasbon': 'kasbon',
      'view-kontak': 'kontak',
      'view-stok-voucher': 'voucher',
      'view-kalender': 'kalender',
      'view-nota': 'nota',
      'view-owner-monitor': 'owner-monitor',
      'view-owner-laporan': 'owner-laporan',
      'view-owner-grafik': 'owner-grafik',
      'view-owner-performa': 'owner-performa',
      'view-owner-absen': 'owner-absen',
      'view-owner-izin': 'owner-izin',
      'view-owner-gaji': 'owner-gaji',
      'view-owner-backup': 'owner-backup',
      'view-owner-saldo': 'owner-saldo',
      'view-owner-paket-data': 'owner-paket-data',
      'view-input-transaksi': 'input-transaksi',
      'view-laporan-pos': 'laporan-pos'
    }
    const hashToView: Record<string, string> = Object.fromEntries(
      Object.entries(viewToHash).map(([v, h]) => [h, v])
    )

    const handleHashChange = () => {
      const hash = window.location.hash.replace('#/', '')
      if (hashToView[hash]) {
        setActiveViewState(hashToView[hash])
      } else if (hash === '' || hash === '/') {
        setActiveViewState('view-beranda')
      }
    }

    window.addEventListener('hashchange', handleHashChange)
    handleHashChange() // Initial check on load

    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    const viewToHash: Record<string, string> = {
      'view-beranda': 'beranda',
      'view-transaksi': 'riwayat',
      'view-isi-saldo': 'isi-saldo',
      'view-laporan': 'laporan',
      'view-akun': 'akun',
      'view-kasbon': 'kasbon',
      'view-kontak': 'kontak',
      'view-stok-voucher': 'voucher',
      'view-kalender': 'kalender',
      'view-nota': 'nota',
      'view-owner-monitor': 'owner-monitor',
      'view-owner-laporan': 'owner-laporan',
      'view-owner-grafik': 'owner-grafik',
      'view-owner-performa': 'owner-performa',
      'view-owner-absen': 'owner-absen',
      'view-owner-izin': 'owner-izin',
      'view-owner-gaji': 'owner-gaji',
      'view-owner-backup': 'owner-backup',
      'view-owner-saldo': 'owner-saldo',
      'view-owner-paket-data': 'owner-paket-data',
      'view-input-transaksi': 'input-transaksi',
      'view-laporan-pos': 'laporan-pos'
    }
    const hash = viewToHash[activeView] || activeView.replace('view-', '')
    if (window.location.hash !== `#/${hash}`) {
      window.history.pushState(null, '', `#/${hash}`)
    }
  }, [activeView])
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'light')
  const [screenSize, setScreenSize] = useState(localStorage.getItem('screen') || 'tablet')
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(false)
  const [showGlobalWalletModal, setShowGlobalWalletModal] = useState(false)
  
  const [appMode, setAppMode] = useState<'BRILINK' | 'POS' | 'PAKET_DATA'>(() => {
    return (localStorage.getItem('global_app_mode') as 'BRILINK' | 'POS' | 'PAKET_DATA') || 'BRILINK'
  })

  const setActiveView = useCallback((view: string) => {
    if (view === 'view-paket-data') {
      setAppMode('PAKET_DATA')
      return
    }
    if (view === 'view-paket-data-quick-sale') {
      try {
        sessionStorage.setItem('alphaPro_paket_data_pending_quick_sale', '1')
      } catch {}
      setAppMode('PAKET_DATA')
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('open-paket-data-quick-sale'))
      }, 80)
      return
    }
    setActiveViewState(view)
  }, [])

  useEffect(() => {
    if (!targetStoreId || targetStoreId === 'all') return
    let cancelled = false
    const loadPdClosings = async () => {
      const [pdData, posData] = await Promise.all([
        fetchPaketDataClosingsFromCloud(targetStoreId),
        fetchPosTransactionsFromCloud(targetStoreId),
      ])
      if (!cancelled && (pdData || posData)) {
        setPdClosingsRefreshTick(t => t + 1)
      }
    }
    void loadPdClosings()

    const ch = supabase
      .channel(`main-pd-pos-${targetStoreId}-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: PAKET_DATA_SUPABASE_SCHEMA, table: 'shift_closings', filter: `store_id=eq.${targetStoreId}` },
        () => { void loadPdClosings() }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pos_transactions', filter: `store_id=eq.${targetStoreId}` },
        () => { void loadPdClosings() }
      )
      .subscribe()

    return () => {
      cancelled = true
      void supabase.removeChannel(ch)
    }
  }, [targetStoreId, appMode])

  // Sync appMode with cashier_settings in Supabase
  useEffect(() => {
    const user = username || localStorage.getItem('alphaPro_username');
    if (!user || user === 'unknown') return;

    supabase.from('cashier_settings').select('preferences').eq('username', user).maybeSingle()
      .then(({ data, error }) => {
        if (!error && data?.preferences?.appMode) {
          setAppMode(data.preferences.appMode);
          localStorage.setItem('global_app_mode', data.preferences.appMode);
        }
      });
  }, [username]);

  const isAppModeFirstRender = useRef(true);
  useEffect(() => {
    if (isAppModeFirstRender.current) {
      isAppModeFirstRender.current = false;
      return;
    }
    localStorage.setItem('global_app_mode', appMode);
    
    const user = username || localStorage.getItem('alphaPro_username');
    if (user && user !== 'unknown') {
      supabase.from('cashier_settings').select('preferences').eq('username', user).maybeSingle()
        .then(({ data }) => {
           const currentPrefs = data?.preferences || {};
           const newPrefs = { ...currentPrefs, appMode };
           supabase.from('cashier_settings').upsert({ username: user, preferences: newPrefs }, { onConflict: 'username' }).then();
        });
    }
  }, [appMode, username]);

  // Apply theme class to <html> element and persist to localStorage
  useEffect(() => {
    const root = document.documentElement
    root.classList.remove('theme-light', 'theme-blue', 'theme-neon')
    root.classList.add(`theme-${theme}`)
    localStorage.setItem('theme', theme)
  }, [theme])

  const isOwnerView = activeView.startsWith('view-owner-') && activeView !== 'view-owner-performa' && activeView !== 'view-owner-paket-data'

  // Persist screen size to localStorage
  useEffect(() => {
    localStorage.setItem('screen', screenSize)
  }, [screenSize])
  
  // App Data State — synced with Supabase
  const [saldoBank, setSaldoBank] = useState<number>(0)
  const [totalPenjualan, setTotalPenjualan] = useState<number>(0)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [gajiBonusList, setGajiBonusList] = useState<any[]>([])
  const [kasModal, setKasModal] = useState<number>(0)
  const [absensi, setAbsensi] = useState<any[]>([])
  const [todayAbsen, setTodayAbsen] = useState<string>('--:--:--')

  // ── Operan Saldo State ──
  const [pendingOperkan, setPendingOperkan] = useState<OperkanSaldo | null>(null)

  // Running Text State
  const [runningTexts, setRunningTexts] = useState<string[]>(() => {
    try {
      const key = activeStoreId !== 'all' ? `alphaPro_${activeStoreId}_runningTexts` : 'alphaPro_runningTexts'
      const saved = localStorage.getItem(key)
      const parsed = saved ? JSON.parse(saved) : null
      return Array.isArray(parsed) ? parsed : Array(15).fill('')
    } catch (e) {
      return Array(15).fill('')
    }
  })
  const [mainAnnouncement, setMainAnnouncement] = useState<string>(() => {
    const key = activeStoreId !== 'all' ? `alphaPro_${activeStoreId}_mainAnnouncement` : 'alphaPro_mainAnnouncement'
    return localStorage.getItem(key) || 'Selamat Datang di ALFAZA CELL'
  })

  // Promo Banners State (1 - 5 foto promosi di halaman transaksi)
  const [promoBanners, setPromoBanners] = useState<string[]>(() => {
    try {
      const key = activeStoreId !== 'all' ? `alphaPro_${activeStoreId}_promoBanners` : 'alphaPro_promoBanners'
      const saved = localStorage.getItem(key) || localStorage.getItem('alphaPro_promoBanners')
      const parsed = saved ? JSON.parse(saved) : null
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : []
    } catch (e) {
      return []
    }
  })

  // Presets Otomatis State
  const [presets, setPresets] = useState<any[]>(() => {
    try {
      const key = activeStoreId !== 'all' ? `alphaPro_${googleUid}_${activeStoreId}_presets` : `alphaPro_${googleUid}_presets`
      const saved = localStorage.getItem(key)
      const parsed = saved ? JSON.parse(saved) : null
      return Array.isArray(parsed) ? parsed : []
    } catch (e) {
      return []
    }
  })

  // Admin Rules State
  const [adminRules, setAdminRules] = useState<Record<string, any>>(() => {
    try {
      const key = activeStoreId !== 'all' ? `alphaPro_${googleUid}_${activeStoreId}_adminRules` : `alphaPro_${googleUid}_adminRules`
      const saved = localStorage.getItem(key)
      if (saved) return JSON.parse(saved)
    } catch(e) {}
    return {
      'Transfer Bank': [],
      'DANA': [],
      'FLIP': [],
      'Tarik Tunai': []
    }
  })

  useEffect(() => {
    if (googleUid) {
      const key = activeStoreId !== 'all' ? `alphaPro_${googleUid}_${activeStoreId}_presets` : `alphaPro_${googleUid}_presets`
      const saved = localStorage.getItem(key)
      if (saved) {
        try {
          setPresets(JSON.parse(saved))
        } catch(e){}
      } else {
        setPresets([])
      }
      
      const adminKey = activeStoreId !== 'all' ? `alphaPro_${googleUid}_${activeStoreId}_adminRules` : `alphaPro_${googleUid}_adminRules`
      const savedAdmin = localStorage.getItem(adminKey)
      if (savedAdmin) {
        try {
          setAdminRules(JSON.parse(savedAdmin))
        } catch(e){}
      } else {
        setAdminRules({ 'Transfer Bank': [], 'DANA': [], 'FLIP': [], 'Tarik Tunai': [] })
      }
    }
  }, [googleUid, activeStoreId])

  // Sinkronkan financialSettings per-toko secara instan setiap kali Owner ganti pantauStoreId / activeStoreId
  useEffect(() => {
    const eff = activeRole === 'owner'
      ? (pantauStoreId !== 'all' ? pantauStoreId : (activeStoreId !== 'all' ? activeStoreId : (activeStore?.id !== 'all' ? activeStore?.id : null)))
      : (activeStoreId !== 'all' ? activeStoreId : null)
    if (!eff) {
      setFinancialSettings({})
      return
    }
    try {
      const saved = localStorage.getItem(`alphaPro_${eff}_financial`)
      setFinancialSettings(saved ? JSON.parse(saved) : {})
    } catch {
      setFinancialSettings({})
    }
  }, [activeRole, pantauStoreId, activeStoreId, activeStore?.id])

  // Sync & Realtime promoBanners: otomatis ambil dari cloud Supabase saat login / buka aplikasi,
  // dan dengarkan secara realtime saat Owner ganti banner agar HP kasir langsung ter-update seketika
  useEffect(() => {
    const effectiveStoreId = activeRole === 'owner'
      ? (pantauStoreId !== 'all' ? pantauStoreId : (activeStoreId !== 'all' ? activeStoreId : (activeStore?.id !== 'all' ? activeStore?.id : null)))
      : (activeStoreId !== 'all' ? activeStoreId : null)

    if (!effectiveStoreId) return

    // 1. Ambil dari localStorage terlebih dahulu sebagai cache instan (tanpa loading flicker)
    const key = `alphaPro_${effectiveStoreId}_promoBanners`
    const saved = localStorage.getItem(key) || localStorage.getItem('alphaPro_promoBanners')
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) {
          setPromoBanners(parsed)
        }
      } catch (e) {}
    }

    // 2. Fetch data banner & presets langsung dari Supabase store_settings & store_presets
    const fetchFreshBanners = async () => {
      try {
        // 2a. Fetch presets & admin rules langsung dari tabel mandiri store_presets (per-toko)
        try {
          const { data: pRow } = await supabase
            .from('store_presets')
            .select('presets, admin_rules')
            .eq('store_id', effectiveStoreId)
            .maybeSingle()

          if (pRow) {
            if (Array.isArray(pRow.presets)) {
              setPresets(pRow.presets)
              if (googleUid) {
                localStorage.setItem(`alphaPro_${googleUid}_${effectiveStoreId}_presets`, JSON.stringify(pRow.presets))
              }
              localStorage.setItem(`alphaPro_${effectiveStoreId}_presets`, JSON.stringify(pRow.presets))
            }
            if (pRow.admin_rules && typeof pRow.admin_rules === 'object') {
              setAdminRules(pRow.admin_rules)
              if (googleUid) {
                localStorage.setItem(`alphaPro_${googleUid}_${effectiveStoreId}_adminRules`, JSON.stringify(pRow.admin_rules))
              }
              localStorage.setItem(`alphaPro_${effectiveStoreId}_adminRules`, JSON.stringify(pRow.admin_rules))
            }
          }
        } catch (e) {}

        const { data, error } = await supabase
          .from('store_settings')
          .select('promo_banners, presets, financial_settings')
          .eq('store_id', effectiveStoreId)
          .maybeSingle()

        if (!error && data?.financial_settings && typeof data.financial_settings === 'object') {
          setFinancialSettings(data.financial_settings)
          localStorage.setItem(`alphaPro_${effectiveStoreId}_financial`, JSON.stringify(data.financial_settings))
        }

        if (!error && data?.promo_banners && Array.isArray(data.promo_banners) && data.promo_banners.length > 0) {
          setPromoBanners(data.promo_banners)
          localStorage.setItem(`alphaPro_${effectiveStoreId}_promoBanners`, JSON.stringify(data.promo_banners))
          localStorage.setItem('alphaPro_promoBanners', JSON.stringify(data.promo_banners))
        }

        if (!error && data?.presets && Array.isArray(data.presets)) {
          const popupObj = data.presets.find((p: any) => p && p.id === '_POPUP_LISTS_')
          if (popupObj && popupObj.data) {
            localStorage.setItem(`alphaPro_${effectiveStoreId}_popup_lists`, JSON.stringify(popupObj.data))
            localStorage.setItem('alphaPro_popup_lists', JSON.stringify(popupObj.data))
            window.dispatchEvent(new CustomEvent('alphaPopupListsChanged', {
              detail: { lists: popupObj.data, storeId: effectiveStoreId }
            }))
          }
          const labelObj = data.presets.find((p: any) => p && p.id === '_CUSTOM_LABELS_')
          if (labelObj && labelObj.data) {
            localStorage.setItem(`alphaPro_${effectiveStoreId}_custom_labels`, JSON.stringify(labelObj.data))
            window.dispatchEvent(new CustomEvent('alphaCustomLabelsUpdated', {
              detail: { labels: labelObj.data, storeId: effectiveStoreId }
            }))
          }
          const adminObj = data.presets.find((p: any) => p && p.id === '_ADMIN_RULES_')
          if (adminObj && adminObj.data) {
            setAdminRules(adminObj.data)
            if (googleUid) {
              localStorage.setItem(`alphaPro_${googleUid}_${effectiveStoreId}_adminRules`, JSON.stringify(adminObj.data))
            }
            localStorage.setItem(`alphaPro_${effectiveStoreId}_adminRules`, JSON.stringify(adminObj.data))
          }
          setPresets(data.presets)
          if (googleUid) {
            localStorage.setItem(`alphaPro_${googleUid}_${effectiveStoreId}_presets`, JSON.stringify(data.presets))
          }
          localStorage.setItem(`alphaPro_${effectiveStoreId}_presets`, JSON.stringify(data.presets))
        }

        // Ambil label toko dari store_custom_labels (Prioritas Utama untuk tombol & kategori per toko)
        try {
          const { data: clData } = await supabase
            .from('store_custom_labels')
            .select('labels')
            .eq('store_id', effectiveStoreId)
            .maybeSingle()
          if (clData?.labels && typeof clData.labels === 'object') {
            localStorage.setItem(`alphaPro_${effectiveStoreId}_custom_labels`, JSON.stringify(clData.labels))
            window.dispatchEvent(new CustomEvent('alphaCustomLabelsUpdated', {
              detail: { labels: clData.labels, storeId: effectiveStoreId }
            }))
          }
        } catch (e) {}
      } catch (err) {}
    }

    if (targetStoreId === 'all') {
      fetchFreshBanners()
    }

    // 3. Realtime subscription: saat Owner ganti banner atau edit pilihan fee/nama transaksi di HP lain,
    // semua HP di toko tersebut langsung ter-update otomatis tanpa perlu refresh atau login ulang
    const channelName = `rt_promo_banners_${effectiveStoreId}_${Date.now()}`
    const bannerChannel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'store_settings',
          filter: `store_id=eq.${effectiveStoreId}`
        },
        (payload: any) => {
          if (payload.new && Array.isArray(payload.new.promo_banners)) {
            const incoming = payload.new.promo_banners
            setPromoBanners(incoming)
            localStorage.setItem(`alphaPro_${effectiveStoreId}_promoBanners`, JSON.stringify(incoming))
            localStorage.setItem('alphaPro_promoBanners', JSON.stringify(incoming))
          }
          // ── SINKRONISASI SUARA NOTIFIKASI REAL-TIME ──
          // Saat Owner mengubah setting suara di HP manapun, semua HP kasir
          // yang terhubung ke toko yang sama langsung update localStorage audio_settings-nya.
          if (payload.new && payload.new.audio_settings && typeof payload.new.audio_settings === 'object') {
            const incomingAudio = payload.new.audio_settings
            localStorage.setItem(`alphaPro_${effectiveStoreId}_audio_settings`, JSON.stringify(incomingAudio))
            console.log('[Audio Sync] Setting suara notifikasi diperbarui oleh Owner, berlaku sekarang.')
          }
          if (payload.new && payload.new.financial_settings && typeof payload.new.financial_settings === 'object') {
            setFinancialSettings(payload.new.financial_settings)
            localStorage.setItem(`alphaPro_${effectiveStoreId}_financial`, JSON.stringify(payload.new.financial_settings))
          }
          if (payload.new && Array.isArray(payload.new.presets)) {
            const incomingPresets = payload.new.presets
            const popupObj = incomingPresets.find((p: any) => p && p.id === '_POPUP_LISTS_')
            if (popupObj && popupObj.data) {
              localStorage.setItem(`alphaPro_${effectiveStoreId}_popup_lists`, JSON.stringify(popupObj.data))
              localStorage.setItem('alphaPro_popup_lists', JSON.stringify(popupObj.data))
              window.dispatchEvent(new CustomEvent('alphaPopupListsChanged', {
                detail: { lists: popupObj.data, storeId: effectiveStoreId }
              }))
            }
            const labelObj = incomingPresets.find((p: any) => p && p.id === '_CUSTOM_LABELS_')
            if (labelObj && labelObj.data) {
              localStorage.setItem(`alphaPro_${effectiveStoreId}_custom_labels`, JSON.stringify(labelObj.data))
              window.dispatchEvent(new CustomEvent('alphaCustomLabelsUpdated', {
                detail: { labels: labelObj.data, storeId: effectiveStoreId }
              }))
            }
            const adminObj = incomingPresets.find((p: any) => p && p.id === '_ADMIN_RULES_')
            if (adminObj && adminObj.data) {
              setAdminRules(adminObj.data)
              if (googleUid) {
                localStorage.setItem(`alphaPro_${googleUid}_${effectiveStoreId}_adminRules`, JSON.stringify(adminObj.data))
              }
              localStorage.setItem(`alphaPro_${effectiveStoreId}_adminRules`, JSON.stringify(adminObj.data))
            }
            setPresets(incomingPresets)
            if (googleUid) {
              localStorage.setItem(`alphaPro_${googleUid}_${effectiveStoreId}_presets`, JSON.stringify(incomingPresets))
            }
            localStorage.setItem(`alphaPro_${effectiveStoreId}_presets`, JSON.stringify(incomingPresets))
          }
        }
      )
      .subscribe()

    // 3a. Realtime listener khusus tabel store_presets per-toko (Cepat & Akurat tanpa konflik)
    const presetChannelName = `rt_store_presets_${effectiveStoreId}_${Date.now()}`
    const presetChannel = supabase
      .channel(presetChannelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'store_presets',
          filter: `store_id=eq.${effectiveStoreId}`
        },
        (payload: any) => {
          if (payload.new) {
            if (Array.isArray(payload.new.presets)) {
              setPresets(payload.new.presets)
              const labelObj = payload.new.presets.find((p: any) => p && p.id === '_CUSTOM_LABELS_')
              if (labelObj && labelObj.data && typeof labelObj.data === 'object') {
                localStorage.setItem(`alphaPro_${effectiveStoreId}_custom_labels`, JSON.stringify(labelObj.data))
                window.dispatchEvent(new CustomEvent('alphaCustomLabelsUpdated', {
                  detail: { labels: labelObj.data, storeId: effectiveStoreId }
                }))
              }
              if (googleUid) {
                localStorage.setItem(`alphaPro_${googleUid}_${effectiveStoreId}_presets`, JSON.stringify(payload.new.presets))
              }
              localStorage.setItem(`alphaPro_${effectiveStoreId}_presets`, JSON.stringify(payload.new.presets))
            }
            if (payload.new.admin_rules && typeof payload.new.admin_rules === 'object') {
              setAdminRules(payload.new.admin_rules)
              if (googleUid) {
                localStorage.setItem(`alphaPro_${googleUid}_${effectiveStoreId}_adminRules`, JSON.stringify(payload.new.admin_rules))
              }
              localStorage.setItem(`alphaPro_${effectiveStoreId}_adminRules`, JSON.stringify(payload.new.admin_rules))
            }
          }
        }
      )
      .subscribe()

    // 3b. Realtime listener khusus tabel store_custom_labels per-toko
    const clChannelName = `rt_store_custom_labels_${effectiveStoreId}_${Date.now()}`
    const clChannel = supabase
      .channel(clChannelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'store_custom_labels',
          filter: `store_id=eq.${effectiveStoreId}`
        },
        (payload: any) => {
          if (payload.new && payload.new.labels && typeof payload.new.labels === 'object') {
            localStorage.setItem(`alphaPro_${effectiveStoreId}_custom_labels`, JSON.stringify(payload.new.labels))
            window.dispatchEvent(new CustomEvent('alphaCustomLabelsUpdated', {
              detail: { labels: payload.new.labels, storeId: effectiveStoreId }
            }))
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(bannerChannel)
      supabase.removeChannel(presetChannel)
      supabase.removeChannel(clChannel)
    }
  }, [activeStoreId, pantauStoreId, activeRole, isLoggedIn, activeStore?.id])

  // ── SINKRONISASI SUARA SAAT APP DIBUKA KEMBALI (visibilitychange) ──
  // Setiap kali HP kasir membuka kembali aplikasi (dari background / layar nyala),
  // setting suara terbaru dari Supabase langsung diambil dan disimpan ke localStorage lokal.
  // Dengan ini, jika Owner ganti suara saat kasir sedang tidak aktif,
  // suara baru langsung berlaku pada transaksi pertama setelah HP aktif kembali.
  useEffect(() => {
    if (!activeStoreId || activeStoreId === 'all') return

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const targetId = activeRole === 'owner'
          ? (pantauStoreId !== 'all' ? pantauStoreId : activeStoreId)
          : activeStoreId
        if (!targetId || targetId === 'all') return
        preloadTransactionSound(targetId)
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [activeStoreId, activeRole, pantauStoreId])

  // Realtime subscription: sinkronisasi PIN Owner ke localStorage secara instan saat diubah dari perangkat lain
  useEffect(() => {
    if (!googleUid) return

    const ownerSecChannel = supabase
      .channel(`rt_owner_security_main_${googleUid}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'owner_security',
          filter: `user_id=eq.${googleUid}`
        },
        (payload: any) => {
          if (payload.new?.pin) {
            localStorage.setItem(`alphaPro_${googleUid}_ownerPin`, payload.new.pin)
            console.log('[App PIN Sync] PIN Owner diperbarui dari perangkat lain secara real-time.')
          }
          if (payload.new?.owner_name) {
            localStorage.setItem(`alphaPro_${googleUid}_ownerName`, payload.new.owner_name)
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(ownerSecChannel)
    }
  }, [googleUid])

  const handleUploadToCloud = async () => {
    if (!googleUid || targetStoreId === 'all') return
    
    // Save locally
    localStorage.setItem(`alphaPro_${targetStoreId}_kasir_list`, JSON.stringify(kasirList))
    localStorage.setItem(`alphaPro_${googleUid}_${targetStoreId}_presets`, JSON.stringify(presets))
    localStorage.setItem(`alphaPro_${targetStoreId}_runningTexts`, JSON.stringify(runningTexts))
    localStorage.setItem(`alphaPro_${targetStoreId}_promoBanners`, JSON.stringify(promoBanners))
    localStorage.setItem(`alphaPro_${targetStoreId}_mainAnnouncement`, mainAnnouncement)

    const isPin = localStorage.getItem(`alphaPro_${targetStoreId}_isPinEnabled`) !== 'false'

    const basePresets = presets.filter(p => p && !p.id?.startsWith?.('_'))
    const combinedPresets = [
      ...basePresets,
      { id: '_ADMIN_RULES_', data: adminRules }
    ]
    const popupPreset = presets.find((p: any) => p.id === '_POPUP_LISTS_')
    if (popupPreset) combinedPresets.push(popupPreset)
    const transferPreset = presets.find((p: any) => p.id === '_TRANSFER_METHODS_')
    if (transferPreset) combinedPresets.push(transferPreset)

    try {
      await supabase.from('store_presets').upsert({
        store_id: targetStoreId,
        presets: basePresets,
        admin_rules: adminRules,
        updated_at: new Date().toISOString()
      }, { onConflict: 'store_id' });
    } catch (e) {}

    try {
      const customFaq = JSON.parse(localStorage.getItem(`alphaPro_${targetStoreId}_custom_faq`) || '[]');
      await supabase.from('store_configs').upsert({
        store_id: targetStoreId,
        main_announcement: mainAnnouncement,
        is_pin_enabled: isPin,
        gemini_api_key: geminiApiKey || null,
        running_texts: runningTexts,
        presets: combinedPresets,
        custom_faq: customFaq,
        updated_at: new Date().toISOString()
      });
    } catch(e) {}

    const uploadPayload: any = {
      store_id: targetStoreId,
      cashiers: kasirList,
      presets: combinedPresets,
      running_texts: runningTexts,
      main_announcement: mainAnnouncement,
      is_pin_enabled: isPin,
      gemini_api_key: geminiApiKey || null,
      updated_at: new Date().toISOString()
    }

    let { error } = await supabase.from('store_settings').upsert({
      ...uploadPayload,
      promo_banners: promoBanners
    })

    if (error && (error.message?.includes('promo_banners') || error.code === 'PGRST204')) {
      const retry = await supabase.from('store_settings').upsert(uploadPayload)
      error = retry.error
    }
    
    // Sync to store_cashiers SQL (Hanya kasir non-owner)
    try {
      const cashierUpserts = Object.keys(kasirList)
        .filter(username => username.toLowerCase() !== 'owner' && (kasirList[username]?.role || '').toLowerCase() !== 'owner')
        .map(username => {
          const cAcct = kasirList[username];
          return {
            id: `${targetStoreId}_${username}`,
            store_id: targetStoreId,
            username: username,
            name: cAcct.name,
            password: cAcct.password,
            role: cAcct.role,
            pin: cAcct.pin || ''
          };
        });
      if (cashierUpserts.length > 0) {
        await supabase.from('store_cashiers').upsert(cashierUpserts);
      }
      
      // Hapus kasir yang sudah tidak ada di kasirList dari store_cashiers (termasuk bersihkan record 'owner' jika pernah masuk)
      const { data: existingCashiers } = await supabase.from('store_cashiers').select('id, username').eq('store_id', targetStoreId);
      if (existingCashiers) {
        const currentUsernames = new Set(Object.keys(kasirList).filter(u => u.toLowerCase() !== 'owner' && (kasirList[u]?.role || '').toLowerCase() !== 'owner'));
        const toDeleteIds = existingCashiers.filter(c => !currentUsernames.has(c.username) || c.username.toLowerCase() === 'owner').map(c => c.id);
        if (toDeleteIds.length > 0) {
          await supabase.from('store_cashiers').delete().in('id', toDeleteIds);
        }
      }
    } catch(e) {}

    if (error) {
      console.error("Gagal sync upload ke cloud:", error.message)
    } else {
      showToast("PENGATURAN DISINKRONKAN KE CLOUD!")
    }
  }

  // ── Simpan Gemini API Key ke localStorage + Supabase ──
  const handleSaveGeminiKey = async (key: string) => {
    const trimmedKey = key.trim()
    localStorage.setItem('alphaPro_gemini_api_key', trimmedKey)
    setGeminiApiKey(trimmedKey)
    const effectiveStoreId = targetStoreId !== 'all' ? targetStoreId : (activeStoreId !== 'all' ? activeStoreId : null)
    if (!effectiveStoreId) return

    // Simpan juga ke store_voucher_app_data agar aman tersinkron tanpa ketergantungan kolom SQL
    try {
      const { data: vRow } = await supabase.from('store_voucher_app_data').select('voucher_app_data').eq('store_id', effectiveStoreId).maybeSingle()
      const existingData = vRow?.voucher_app_data || {}
      await supabase.from('store_voucher_app_data').upsert({
        store_id: effectiveStoreId,
        voucher_app_data: { ...existingData, gemini_api_key: trimmedKey }
      }, { onConflict: 'store_id' })
    } catch (e) {}

    const isPin = localStorage.getItem(`alphaPro_${effectiveStoreId}_isPinEnabled`) !== 'false'
    try {
      await supabase.from('store_settings').upsert({
        store_id: effectiveStoreId,
        cashiers: kasirList,
        presets,
        running_texts: runningTexts,
        main_announcement: mainAnnouncement,
        is_pin_enabled: isPin,
        gemini_api_key: trimmedKey || null,
        updated_at: new Date().toISOString()
      })
    } catch (e) {}

    showToast('GEMINI KEY DISIMPAN & DISINKRONKAN!')
  }

  const handleSaveGeminiKeyClear = async () => {
    localStorage.removeItem('alphaPro_gemini_api_key')
    setGeminiApiKey('')
    const effectiveStoreId = targetStoreId !== 'all' ? targetStoreId : (activeStoreId !== 'all' ? activeStoreId : null)
    if (!effectiveStoreId) return
    try {
      const { data: vRow } = await supabase.from('store_voucher_app_data').select('voucher_app_data').eq('store_id', effectiveStoreId).maybeSingle()
      if (vRow?.voucher_app_data) {
        const copy = { ...vRow.voucher_app_data }
        delete copy.gemini_api_key
        await supabase.from('store_voucher_app_data').upsert({
          store_id: effectiveStoreId,
          voucher_app_data: copy
        }, { onConflict: 'store_id' })
      }
    } catch (e) {}
    try {
      await supabase.from('store_settings').upsert({
        store_id: effectiveStoreId,
        gemini_api_key: null,
        updated_at: new Date().toISOString()
      })
    } catch (e) {}
  }

  const handleSaveCashierSelf = async (targetUsername: string, updatedAccount: { name: string, pin: string, alamat?: string, tempatLahir?: string, tanggalLahir?: string, avatar?: string, [key: string]: any }) => {
    // ── LANGKAH 1: Jika ini adalah update PIN Owner, SELALU sync ke owner_security cloud
    // SEBELUM pengecekan storeId, sehingga PIN tersimpan meski mode 'Semua Toko'
    if (targetUsername === 'owner' && updatedAccount.pin && googleUid) {
      localStorage.setItem(`alphaPro_${googleUid}_ownerPin`, updatedAccount.pin)
      try {
        await supabase.from('owner_security').upsert({
          user_id: googleUid,
          email: googleEmail || '',
          owner_name: updatedAccount.name || 'Owner',
          pin: updatedAccount.pin,
          updated_at: new Date().toISOString()
        })
        console.log('[PIN Sync] PIN Owner berhasil disimpan ke cloud owner_security.')
      } catch (secErr) {
        console.warn('[PIN Sync] Gagal sync owner_security ke cloud, tersimpan lokal:', secErr)
      }
    }

    // ── LANGKAH 2: Sisanya (store_settings) hanya jika ada storeId yang valid
    const effectiveStoreId = targetStoreId !== 'all' ? targetStoreId : (activeStoreId !== 'all' ? activeStoreId : null)
    if (!effectiveStoreId) return

    // Pastikan jika targetUsername === 'owner', role selalu dipertahankan sebagai 'owner'
    const accountToSave = targetUsername.toLowerCase() === 'owner'
      ? { ...updatedAccount, role: 'owner' as const }
      : updatedAccount

    const updatedList = {
      ...kasirList,
      [targetUsername]: {
        ...kasirList[targetUsername],
        ...accountToSave
      }
    }
    setKasirList(updatedList)
    localStorage.setItem(`alphaPro_${effectiveStoreId}_kasir_list`, JSON.stringify(updatedList))
    
    // Update active session locally only if we are modifying the currently logged-in cashier
    if (targetUsername === username) {
      onUpdateActiveCashier(targetUsername, updatedList[targetUsername])
      localStorage.setItem('alphaPro_name', updatedAccount.name)
    }

    // Sync directly to cloud
    const isPin = localStorage.getItem(`alphaPro_${effectiveStoreId}_isPinEnabled`) !== 'false'
    const basePresets = presets.filter(p => p.id !== '_ADMIN_RULES_' && p.id !== '_POPUP_LISTS_' && p.id !== '_TRANSFER_METHODS_')
    const combinedPresets = [...basePresets, { id: '_ADMIN_RULES_', data: adminRules }]
    const popupPreset = presets.find((p: any) => p.id === '_POPUP_LISTS_')
    if (popupPreset) combinedPresets.push(popupPreset)
    const transferPreset = presets.find((p: any) => p.id === '_TRANSFER_METHODS_')
    if (transferPreset) combinedPresets.push(transferPreset)
    const { error } = await supabase.from('store_settings').upsert({
      store_id: effectiveStoreId,
      cashiers: updatedList,
      presets: combinedPresets,
      running_texts: runningTexts,
      main_announcement: mainAnnouncement,
      is_pin_enabled: isPin,
      updated_at: new Date().toISOString()
    })

    if (error) {
      console.error("Gagal sinkronisasi data kasir baru ke cloud:", error.message)
      throw new Error("Gagal menyimpan ke Cloud, namun data lokal terupdate.")
    }

    // Sync to store_cashiers SQL (Hanya untuk kasir non-owner)
    try {
      if (targetUsername.toLowerCase() !== 'owner') {
        const cAcct = updatedList[targetUsername];
        if (cAcct) {
          await supabase.from('store_cashiers').upsert({
            id: `${effectiveStoreId}_${targetUsername}`,
            store_id: effectiveStoreId,
            username: targetUsername,
            name: cAcct.name,
            password: cAcct.password,
            role: cAcct.role,
            pin: cAcct.pin || ''
          });
        }
      }
    } catch(e) {}

    // Sync Cashier Profiles to SQL table (Owner Only Data)
    try {
      if (updatedAccount.tanggalJoin !== undefined || updatedAccount.catatanAwalKerja !== undefined) {
          await supabase.from('cashier_profiles').upsert({
            id: `cp_${effectiveStoreId}_${targetUsername}`,
            store_id: effectiveStoreId,
            kasir_username: targetUsername,
            tanggal_join: updatedAccount.tanggalJoin || null,
            catatan_owner: updatedAccount.catatanAwalKerja || null,
            updated_at: new Date().toISOString()
          });
      }
    } catch(e) {}
  }

  const handleDownloadFromCloud = async (silent: boolean = false) => {
    if (!googleUid) return
    
    if (targetStoreId === 'all') {
      setKasirList({})
      setPresets([])
      setRunningTexts(Array(15).fill(''))
      setMainAnnouncement('Selamat Datang di ALFAZA CELL')
      // Restore promo banners from candidate store or localStorage fallback instead of clearing
      const candidateStoreId = stores.length > 0 ? stores[0].id : (activeStore?.id || null)
      if (candidateStoreId) {
        supabase.from('store_settings').select('promo_banners').eq('store_id', candidateStoreId).maybeSingle()
          .then(({ data: sData }) => {
            if (sData?.promo_banners && Array.isArray(sData.promo_banners) && sData.promo_banners.length > 0) {
              setPromoBanners(sData.promo_banners)
              localStorage.setItem('alphaPro_promoBanners', JSON.stringify(sData.promo_banners))
              localStorage.setItem(`alphaPro_${candidateStoreId}_promoBanners`, JSON.stringify(sData.promo_banners))
            }
          })
      }
      const savedBanners = localStorage.getItem('alphaPro_promoBanners')
      if (savedBanners) {
        try {
          const parsed = JSON.parse(savedBanners)
          if (Array.isArray(parsed) && parsed.length > 0) setPromoBanners(parsed)
        } catch(e) {}
      }
      return
    }
    
    const { data, error } = await supabase.from('store_settings').select('*').eq('store_id', targetStoreId).maybeSingle()
    
    if (error) {
      console.error("Gagal sync download dari cloud:", error.message)
      return
    }

    if (data) {
      let changed = false
      
      try {
        let directPresetsFound = false
        try {
          const { data: spRow } = await supabase
            .from('store_presets')
            .select('presets, admin_rules')
            .eq('store_id', targetStoreId)
            .maybeSingle()

          if (spRow) {
            directPresetsFound = true
            if (Array.isArray(spRow.presets) && spRow.presets.length > 0) {
              data.presets = spRow.presets
            }
            if (spRow.admin_rules && typeof spRow.admin_rules === 'object') {
              const localAdmin = localStorage.getItem(`alphaPro_${googleUid}_${targetStoreId}_adminRules`)
              const remoteAdminStr = JSON.stringify(spRow.admin_rules)
              if (localAdmin !== remoteAdminStr) {
                localStorage.setItem(`alphaPro_${googleUid}_${targetStoreId}_adminRules`, remoteAdminStr)
                localStorage.setItem(`alphaPro_${targetStoreId}_adminRules`, remoteAdminStr)
                setAdminRules(spRow.admin_rules)
                changed = true
              }
            }
          }
        } catch (e) {}

        try {
          const { data: clRow } = await supabase.from('store_custom_labels').select('labels').eq('store_id', targetStoreId).maybeSingle();
          if (clRow && clRow.labels && typeof clRow.labels === 'object') {
            localStorage.setItem(`alphaPro_${targetStoreId}_custom_labels`, JSON.stringify(clRow.labels));
            window.dispatchEvent(new CustomEvent('alphaCustomLabelsUpdated', { detail: { labels: clRow.labels, storeId: targetStoreId } }));
          }
        } catch (e) {}

        const { data: configData } = await supabase.from('store_configs').select('*').eq('store_id', targetStoreId).maybeSingle();
        if (configData) {
          if (!directPresetsFound && configData.presets) data.presets = configData.presets;
          if (configData.running_texts) data.running_texts = configData.running_texts;
          if (configData.main_announcement) data.main_announcement = configData.main_announcement;
          if (configData.is_pin_enabled !== null) data.is_pin_enabled = configData.is_pin_enabled;
          if (configData.gemini_api_key) data.gemini_api_key = configData.gemini_api_key;
          if (configData.custom_faq) data.custom_faq = configData.custom_faq;
        }

        const { data: financeData } = await supabase.from('store_finances').select('*').eq('store_id', targetStoreId).maybeSingle();
        if (financeData) {
          data.financial_settings = {
            ...(data.financial_settings || {}),
            startDate: financeData.start_date || (data.financial_settings?.startDate || ''),
            rentPeriod: financeData.rent_period || (data.financial_settings?.rentPeriod || 'bulanan'),
            rentAmount: financeData.rent_amount || (data.financial_settings?.rentAmount || ''),
            rentDueDate: financeData.rent_due_date || (data.financial_settings?.rentDueDate || ''),
            electricityBill: financeData.electricity_bill || (data.financial_settings?.electricityBill || ''),
            wifiBill: financeData.wifi_bill || (data.financial_settings?.wifiBill || '')
          };
        }

        const { data: voucherData } = await supabase.from('store_voucher_app_data').select('*').eq('store_id', targetStoreId).maybeSingle();
        if (voucherData && voucherData.voucher_app_data) {
          data.voucher_app_data = voucherData.voucher_app_data;
        }
      } catch (e) {}

      if (data.cashiers) {
        const local = localStorage.getItem(`alphaPro_${targetStoreId}_kasir_list`)
        const remoteStr = JSON.stringify(data.cashiers)
        if (local !== remoteStr) {
          localStorage.setItem(`alphaPro_${targetStoreId}_kasir_list`, remoteStr)
          setKasirList(data.cashiers)
          changed = true
        }
      }
      if (data.presets) {
        let incomingPresets = data.presets
        let incomingAdminRules = null
        if (Array.isArray(incomingPresets)) {
          const popupObj = incomingPresets.find((p: any) => p && p.id === '_POPUP_LISTS_')
          if (popupObj && popupObj.data) {
            localStorage.setItem(`alphaPro_${targetStoreId}_popup_lists`, JSON.stringify(popupObj.data))
            localStorage.setItem('alphaPro_popup_lists', JSON.stringify(popupObj.data))
            window.dispatchEvent(new CustomEvent('alphaPopupListsChanged', {
              detail: { lists: popupObj.data, storeId: targetStoreId }
            }))
          }

          const labelObj = incomingPresets.find((p: any) => p && p.id === '_CUSTOM_LABELS_')
          if (labelObj && labelObj.data) {
            localStorage.setItem(`alphaPro_${targetStoreId}_custom_labels`, JSON.stringify(labelObj.data))
            window.dispatchEvent(new CustomEvent('alphaCustomLabelsUpdated', {
              detail: { labels: labelObj.data, storeId: targetStoreId }
            }))
          }

          const adminIdx = incomingPresets.findIndex((p: any) => p.id === '_ADMIN_RULES_')
          if (adminIdx >= 0) {
            incomingAdminRules = incomingPresets[adminIdx].data
          }
        }

        const local = localStorage.getItem(`alphaPro_${googleUid}_${targetStoreId}_presets`)
        const remoteStr = JSON.stringify(incomingPresets)
        if (local !== remoteStr) {
          localStorage.setItem(`alphaPro_${googleUid}_${targetStoreId}_presets`, remoteStr)
          localStorage.setItem(`alphaPro_${targetStoreId}_presets`, remoteStr)
          setPresets(incomingPresets)
          changed = true
        }

        if (incomingAdminRules) {
          const localAdmin = localStorage.getItem(`alphaPro_${googleUid}_${targetStoreId}_adminRules`)
          const remoteAdminStr = JSON.stringify(incomingAdminRules)
          if (localAdmin !== remoteAdminStr) {
            localStorage.setItem(`alphaPro_${googleUid}_${targetStoreId}_adminRules`, remoteAdminStr)
            localStorage.setItem(`alphaPro_${targetStoreId}_adminRules`, remoteAdminStr)
            setAdminRules(incomingAdminRules)
            changed = true
          }
        }
      }

      if (data.promo_banners && Array.isArray(data.promo_banners) && data.promo_banners.length > 0) {
        const remoteBannerStr = JSON.stringify(data.promo_banners)
        const local = localStorage.getItem(`alphaPro_${targetStoreId}_promoBanners`)
        if (local !== remoteBannerStr) {
          localStorage.setItem(`alphaPro_${targetStoreId}_promoBanners`, remoteBannerStr)
          localStorage.setItem('alphaPro_promoBanners', remoteBannerStr)
          setPromoBanners(data.promo_banners)
          changed = true
        }
      }
      if (data.running_texts) {
        const local = localStorage.getItem(`alphaPro_${targetStoreId}_runningTexts`)
        const remoteStr = JSON.stringify(data.running_texts)
        if (local !== remoteStr) {
          localStorage.setItem(`alphaPro_${targetStoreId}_runningTexts`, remoteStr)
          setRunningTexts(data.running_texts)
          changed = true
        }
      }
      if (data.promo_banners) {
        let incomingBanners: string[] = []
        if (Array.isArray(data.promo_banners)) {
          incomingBanners = data.promo_banners
        } else if (typeof data.promo_banners === 'string') {
          try { incomingBanners = JSON.parse(data.promo_banners) } catch (e) {}
        }
        if (incomingBanners.length > 0) {
          const remoteStr = JSON.stringify(incomingBanners)
          localStorage.setItem(`alphaPro_${targetStoreId}_promoBanners`, remoteStr)
          localStorage.setItem('alphaPro_promoBanners', remoteStr)
          setPromoBanners(incomingBanners)
          changed = true
        }
      }
      if (data.main_announcement) {
        const local = localStorage.getItem(`alphaPro_${targetStoreId}_mainAnnouncement`)
        if (local !== data.main_announcement) {
          localStorage.setItem(`alphaPro_${targetStoreId}_mainAnnouncement`, data.main_announcement)
          setMainAnnouncement(data.main_announcement)
          changed = true
        }
      }
      if (data.is_pin_enabled !== undefined) {
        const local = localStorage.getItem(`alphaPro_${targetStoreId}_isPinEnabled`)
        const remoteStr = String(data.is_pin_enabled)
        if (local !== remoteStr) {
          localStorage.setItem(`alphaPro_${targetStoreId}_isPinEnabled`, remoteStr)
          changed = true
        }
      }

      // Sync Gemini API Key
      if (data.gemini_api_key) {
        const local = localStorage.getItem('alphaPro_gemini_api_key')
        if (local !== data.gemini_api_key) {
          localStorage.setItem('alphaPro_gemini_api_key', data.gemini_api_key)
          setGeminiApiKey(data.gemini_api_key)
          changed = true
        }
      }
      try {
        const { data: vData } = await supabase.from('store_voucher_app_data').select('voucher_app_data').eq('store_id', targetStoreId).maybeSingle()
        if (vData?.voucher_app_data?.gemini_api_key) {
          const local = localStorage.getItem('alphaPro_gemini_api_key')
          if (!local || local !== vData.voucher_app_data.gemini_api_key) {
            localStorage.setItem('alphaPro_gemini_api_key', vData.voucher_app_data.gemini_api_key)
            setGeminiApiKey(vData.voucher_app_data.gemini_api_key)
            changed = true
          }
        }
      } catch (e) {}

      // Sync Kasbon
      try {
        const { data: kasbonData, error: kasbonErr } = await supabase.from('cash_advances').select('*').eq('store_id', targetStoreId);
        let mergedKasbon: any[] = [];
        
        // 1. Ambil data dari SQL (jika ada)
        if (!kasbonErr && kasbonData) {
          mergedKasbon = kasbonData.map(h => ({
            id: h.id,
            tanggal: h.tanggal,
            nama: h.nama,
            nominal: h.nominal,
            keterangan: h.keterangan || '',
            lunas: h.lunas || false,
            tglLunas: h.tanggal_lunas || '',
            kasir: h.kasir || ''
          }));
        }

        // 2. Gabungkan dengan data lama di store_settings (jika ada)
        let oldKasbon = data.kasbon_data;
        if (typeof oldKasbon === 'string') { try { oldKasbon = JSON.parse(oldKasbon); } catch(e){} }
        if (oldKasbon && typeof oldKasbon === 'object' && !Array.isArray(oldKasbon)) { oldKasbon = Object.values(oldKasbon); }
        
        if (oldKasbon && Array.isArray(oldKasbon)) {
          const sqlIds = new Set(mergedKasbon.map(k => k.id));
          for (const old of oldKasbon) {
            if (old && !sqlIds.has(old.id)) {
              mergedKasbon.push(old);
            }
          }
        }

        // 3. Simpan ke local
        if (mergedKasbon.length > 0) {
          const local = localStorage.getItem(`alphaPro_${targetStoreId}_kasbon_list`)
          const remoteStr = JSON.stringify(mergedKasbon)
          if (local !== remoteStr) {
            localStorage.setItem(`alphaPro_${targetStoreId}_kasbon_list`, remoteStr)
            changed = true
          }
        }
      } catch (e) {}

      // Sync Kontak
      try {
        const { data: contactsData, error: contactsErr } = await supabase.from('contacts').select('*').eq('store_id', targetStoreId);
        let mergedContacts: any[] = [];
        
        if (!contactsErr && contactsData) {
          mergedContacts = contactsData.map(c => ({
            id: c.id,
            nama: c.nama,
            nomor: c.nomor || '',
            keterangan: c.keterangan || '',
            photoUrl: c.photo_url || '',
            kasir: c.kasir || ''
          }));
        }

        let oldContacts = data.kontak_data;
        if (typeof oldContacts === 'string') { try { oldContacts = JSON.parse(oldContacts); } catch(e){} }
        if (oldContacts && typeof oldContacts === 'object' && !Array.isArray(oldContacts)) { oldContacts = Object.values(oldContacts); }

        if (oldContacts && Array.isArray(oldContacts)) {
          const sqlIds = new Set(mergedContacts.map(c => c.id));
          for (const old of oldContacts) {
            if (old && !sqlIds.has(old.id)) {
              mergedContacts.push(old);
            }
          }
        }

        if (mergedContacts.length > 0) {
          const local = localStorage.getItem(`alphaPro_${targetStoreId}_kontak_list`)
          const remoteStr = JSON.stringify(mergedContacts)
          if (local !== remoteStr) {
            localStorage.setItem(`alphaPro_${targetStoreId}_kontak_list`, remoteStr)
            changed = true
          }
        }
      } catch (e) {}
      
      // Sync Catatan Owner
      try {
        const { data: notesData, error: notesErr } = await supabase.from('owner_notes').select('*').or(`store_id.eq.${targetStoreId},store_id.eq.all`);
        let mergedNotes: any[] = [];
        
        if (!notesErr && notesData) {
          mergedNotes = notesData.map(n => ({
            id: n.id,
            judul: n.judul,
            isi: n.isi,
            kategori: n.kategori || 'Penting',
            tanggal: n.tanggal,
            selesai: n.selesai || false,
            favorit: !!n.favorit,
            foto: n.foto || undefined
          }));
        }

        let oldNotes = data.catatan_owner_data;
        if (typeof oldNotes === 'string') { try { oldNotes = JSON.parse(oldNotes); } catch(e){} }
        if (oldNotes && typeof oldNotes === 'object' && !Array.isArray(oldNotes)) { oldNotes = Object.values(oldNotes); }

        if (oldNotes && Array.isArray(oldNotes)) {
          const sqlIds = new Set(mergedNotes.map(n => n.id));
          for (const old of oldNotes) {
            if (old && !sqlIds.has(old.id)) {
              mergedNotes.push(old);
            }
          }
        }

        if (mergedNotes.length > 0) {
          const local = localStorage.getItem(`alphaPro_${targetStoreId}_catatan_owner`)
          const remoteStr = JSON.stringify(mergedNotes)
          if (local !== remoteStr) {
            localStorage.setItem(`alphaPro_${targetStoreId}_catatan_owner`, remoteStr)
            localStorage.setItem('alphaPro_global_catatanOwner', remoteStr)
            changed = true
          }
        }
      } catch (e) {}

      // Sync Cashier Profiles
      try {
        const { data: profileData, error: profileErr } = await supabase.from('cashier_profiles').select('*').eq('store_id', targetStoreId);
        
        if (!profileErr && profileData && data.cashiers) {
           let updatedCashiers = { ...data.cashiers };
           let hasProfileChange = false;
           
           profileData.forEach(p => {
              if (updatedCashiers[p.kasir_username]) {
                 if (updatedCashiers[p.kasir_username].tanggalJoin !== p.tanggal_join || 
                     updatedCashiers[p.kasir_username].catatanAwalKerja !== p.catatan_owner) {
                     updatedCashiers[p.kasir_username].tanggalJoin = p.tanggal_join;
                     updatedCashiers[p.kasir_username].catatanAwalKerja = p.catatan_owner;
                     hasProfileChange = true;
                 }
              }
           });
           
           if (hasProfileChange) {
              const local = localStorage.getItem(`alphaPro_${targetStoreId}_kasir_list`);
              const remoteStr = JSON.stringify(updatedCashiers);
              if (local !== remoteStr) {
                localStorage.setItem(`alphaPro_${targetStoreId}_kasir_list`, remoteStr);
                setKasirList(updatedCashiers);
                changed = true;
              }
           }
        }
      } catch (e) {}

      // Sync Voucher
      if (data.voucher_data) {
        for (const date in data.voucher_data) {
          if (data.voucher_data[date].voucher) {
            localStorage.setItem(`alphaPro_${targetStoreId}_stok_voucher_${date}`, JSON.stringify(data.voucher_data[date].voucher))
          }
          if (data.voucher_data[date].qris) {
            localStorage.setItem(`alphaPro_${targetStoreId}_stok_qris_${date}`, JSON.stringify(data.voucher_data[date].qris))
          }
        }
        // Always trigger update for voucher just in case
        changed = true;
      }

      // Sync Voucher App Data (Transactions & Handovers) for LaporanView
      if (data.voucher_app_data) {
        if (data.voucher_app_data['all_detailed_handovers']) {
          const key = `v_${targetStoreId}_all_detailed_handovers`;
          const local = localStorage.getItem(key);
          const remoteStr = JSON.stringify(data.voucher_app_data['all_detailed_handovers']);
          if (local !== remoteStr) {
            localStorage.setItem(key, remoteStr);
            changed = true;
          }
        }
        
        Object.keys(data.voucher_app_data).forEach(cashierId => {
           if (cashierId.startsWith('c_')) {
              const cData = data.voucher_app_data[cashierId];
              if (cData.transactions) {
                 const tKey = `v_${targetStoreId}_${cashierId}_transactions`;
                 const tLocal = localStorage.getItem(tKey);
                 const tRemoteStr = JSON.stringify(cData.transactions);
                 if (tLocal !== tRemoteStr) {
                    localStorage.setItem(tKey, tRemoteStr);
                    changed = true;
                 }
              }
           }
        });
      }

      // Sync Financial Settings
      if (data.financial_settings) {
        if (targetStoreId === activeStoreId) {
          setFinancialSettings(data.financial_settings)
        }
        const local = localStorage.getItem(`alphaPro_${targetStoreId}_financial`)
        const remoteStr = JSON.stringify(data.financial_settings)
        if (local !== remoteStr) {
          localStorage.setItem(`alphaPro_${targetStoreId}_financial`, remoteStr)
          changed = true
        }
      }

      // Sync Owner Notifications
      try {
        const { data: notifData, error: notifErr } = await supabase.from('owner_notifications').select('*').eq('store_id', targetStoreId);
        let mergedNotifs: any[] = [];
        
        if (!notifErr && notifData) {
          mergedNotifs = notifData.map(n => ({
            id: n.id,
            title: n.title,
            message: n.message,
            date: n.date,
            type: n.type,
            isRead: n.is_read,
            actionView: n.action_view,
            actionLabel: n.action_label
          }));
        }

        let oldNotifs = data.owner_notifications_data;
        if (typeof oldNotifs === 'string') { try { oldNotifs = JSON.parse(oldNotifs); } catch(e){} }
        if (oldNotifs && typeof oldNotifs === 'object' && !Array.isArray(oldNotifs)) { oldNotifs = Object.values(oldNotifs); }

        if (oldNotifs && Array.isArray(oldNotifs)) {
          const sqlIds = new Set(mergedNotifs.map(n => n.id));
          for (const old of oldNotifs) {
            if (old && !sqlIds.has(old.id)) {
              mergedNotifs.push(old);
            }
          }
        }

        if (mergedNotifs.length > 0) {
          const local = localStorage.getItem(`alphaPro_${targetStoreId}_notification_history`)
          const remoteStr = JSON.stringify(mergedNotifs)
          if (local !== remoteStr) {
            localStorage.setItem(`alphaPro_${targetStoreId}_notification_history`, remoteStr)
            changed = true
          }
        }
      } catch (e) {}



      // Sync Custom FAQ
      if (data.custom_faq) {
        const local = localStorage.getItem(`alphaPro_${targetStoreId}_custom_faq`)
        const remoteStr = JSON.stringify(data.custom_faq)
        if (local !== remoteStr) {
          localStorage.setItem(`alphaPro_${targetStoreId}_custom_faq`, remoteStr)
          changed = true
        }
      }

      if (changed) {
        window.dispatchEvent(new Event('alphaSyncUpdate'))
      }

      if (changed && !silent) {
        showToast("PENGATURAN DISINKRONKAN DARI CLOUD!")
      }
    }
  }

  // Auto-download settings when targetStoreId changes
  useEffect(() => {
    if (googleUid) {
      // Load local data FIRST for the new targetStoreId before fetching cloud
      if (targetStoreId === 'all') {
        setKasirList({})
        setPresets([])
        setAdminRules({ 'Transfer Bank': [], 'DANA': [], 'FLIP': [], 'Tarik Tunai': [] })
        setRunningTexts(Array(15).fill(''))
        setMainAnnouncement('Selamat Datang di ALFAZA CELL')
        try {
          const lb = localStorage.getItem('alphaPro_promoBanners')
          if (lb) {
            const parsed = JSON.parse(lb)
            if (Array.isArray(parsed) && parsed.length > 0) setPromoBanners(parsed)
          }
        } catch(e) {}
      } else {
        try { const lk = localStorage.getItem(`alphaPro_${targetStoreId}_kasir_list`); setKasirList(lk ? JSON.parse(lk) : {}); } catch(e){}
        try { const lp = localStorage.getItem(`alphaPro_${googleUid}_${targetStoreId}_presets`); setPresets(lp ? JSON.parse(lp) : []); } catch(e){}
        try { const la = localStorage.getItem(`alphaPro_${googleUid}_${targetStoreId}_adminRules`); setAdminRules(la ? JSON.parse(la) : { 'Transfer Bank': [], 'DANA': [], 'FLIP': [], 'Tarik Tunai': [] }); } catch(e){}
        try { const lr = localStorage.getItem(`alphaPro_${targetStoreId}_runningTexts`); setRunningTexts(lr ? JSON.parse(lr) : Array(15).fill('')); } catch(e){}
        setMainAnnouncement(localStorage.getItem(`alphaPro_${targetStoreId}_mainAnnouncement`) || 'Selamat Datang di ALFAZA CELL')
        try {
          const lb = localStorage.getItem(`alphaPro_${targetStoreId}_promoBanners`) || localStorage.getItem('alphaPro_promoBanners')
          if (lb) {
            const parsed = JSON.parse(lb)
            if (Array.isArray(parsed) && parsed.length > 0) setPromoBanners(parsed)
          }
        } catch(e) {}
      }

      handleDownloadFromCloud(true)
    }
  }, [googleUid, targetStoreId])

  const savePresets = async (newPresets: any[]) => {
    setPresets(newPresets)
    const targetId = targetStoreId !== 'all' ? targetStoreId : activeStoreId
    if (targetId && targetId !== 'all') {
      const key = googleUid ? `alphaPro_${googleUid}_${targetId}_presets` : `alphaPro_${targetId}_presets`
      localStorage.setItem(key, JSON.stringify(newPresets))
      localStorage.setItem(`alphaPro_${targetId}_presets`, JSON.stringify(newPresets))
      
      const basePresets = newPresets.filter(p => p && !p.id?.startsWith?.('_'))
      
      // 1. Simpan ke tabel mandiri store_presets (realtime cepat tanpa konflik)
      try {
        await supabase.from('store_presets').upsert({
          store_id: targetId,
          presets: basePresets,
          admin_rules: adminRules,
          updated_at: new Date().toISOString()
        }, { onConflict: 'store_id' })
      } catch (e) {
        console.warn('Gagal upsert store_presets:', e)
      }

      // 2. Simpan juga ke store_settings & store_configs untuk kompatibilitas penuh
      try {
        const isPin = localStorage.getItem(`alphaPro_${targetId}_isPinEnabled`) !== 'false'
        const combinedPresets = [...basePresets, { id: '_ADMIN_RULES_', data: adminRules }]
        const popupPreset = presets.find((p: any) => p && p.id === '_POPUP_LISTS_')
        if (popupPreset) combinedPresets.push(popupPreset)
        const transferPreset = presets.find((p: any) => p && p.id === '_TRANSFER_METHODS_')
        if (transferPreset) combinedPresets.push(transferPreset)
        const labelPreset = presets.find((p: any) => p && p.id === '_CUSTOM_LABELS_')
        if (labelPreset) combinedPresets.push(labelPreset)

        await supabase.from('store_settings').upsert({
          store_id: targetId,
          cashiers: kasirList,
          presets: combinedPresets,
          running_texts: runningTexts,
          main_announcement: mainAnnouncement,
          is_pin_enabled: isPin,
          updated_at: new Date().toISOString()
        })

        await supabase.from('store_configs').upsert({
          store_id: targetId,
          presets: combinedPresets,
          updated_at: new Date().toISOString()
        }, { onConflict: 'store_id' })
      } catch (e) {}
    }
  }

  useEffect(() => {
    const handleUpdatePopupLists = (e: any) => {
      if (e.detail) {
        if (e.detail.lists) {
          savePopupLists(e.detail.lists, e.detail.storeId)
        } else {
          savePopupLists(e.detail)
        }
      }
    }
    const handleUpdateCustomLabels = (e: any) => {
      if (e.detail) {
        if (e.detail.labels) {
          saveCustomLabels(e.detail.labels, e.detail.storeId)
        } else {
          saveCustomLabels(e.detail)
        }
      }
    }
    const handleUpdateTransferMethods = (e: any) => {
      if (e.detail) {
        saveTransferMethods(e.detail)
      }
    }
    window.addEventListener('alphaUpdatePopupLists', handleUpdatePopupLists)
    window.addEventListener('alphaUpdateCustomLabels', handleUpdateCustomLabels)
    window.addEventListener('alphaUpdateTransferMethods', handleUpdateTransferMethods)
    return () => {
      window.removeEventListener('alphaUpdatePopupLists', handleUpdatePopupLists)
      window.removeEventListener('alphaUpdateCustomLabels', handleUpdateCustomLabels)
      window.removeEventListener('alphaUpdateTransferMethods', handleUpdateTransferMethods)
    }
  }, [presets, adminRules, activeStoreId, targetStoreId, kasirList, runningTexts, mainAnnouncement, googleUid])

  const saveTransferMethods = async (methods: string[]) => {
    const targetId = targetStoreId !== 'all' ? targetStoreId : activeStoreId
    if (googleUid) {
      if (targetId && targetId !== 'all') {
        const isPin = localStorage.getItem(`alphaPro_${targetId}_isPinEnabled`) !== 'false'
        const basePresets = presets.filter(p => p.id !== '_ADMIN_RULES_' && p.id !== '_POPUP_LISTS_' && p.id !== '_TRANSFER_METHODS_' && p.id !== '_CUSTOM_LABELS_')
        const combinedPresets = [...basePresets, { id: '_ADMIN_RULES_', data: adminRules }]
        const popupPreset = presets.find((p: any) => p.id === '_POPUP_LISTS_')
        if (popupPreset) combinedPresets.push(popupPreset)
        combinedPresets.push({ id: '_TRANSFER_METHODS_', data: methods })
        const labelPreset = presets.find((p: any) => p.id === '_CUSTOM_LABELS_')
        if (labelPreset) combinedPresets.push(labelPreset)
        
        setPresets(combinedPresets)
        localStorage.setItem(`alphaPro_${googleUid}_${targetId}_presets`, JSON.stringify(combinedPresets))
        
        try {
          await supabase.from('store_presets').upsert({
            store_id: targetId,
            presets: combinedPresets,
            admin_rules: adminRules,
            updated_at: new Date().toISOString()
          }, { onConflict: 'store_id' })
        } catch(e) {}

        await supabase.from('store_settings').upsert({
          store_id: targetId,
          cashiers: kasirList,
          presets: combinedPresets,
          running_texts: runningTexts,
          main_announcement: mainAnnouncement,
          is_pin_enabled: isPin,
          updated_at: new Date().toISOString()
        })
      }
    }
  }

  const savePopupLists = async (newLists: Record<string, any[]>, storeIdOverride?: string) => {
    let targetId = storeIdOverride || (targetStoreId !== 'all' ? targetStoreId : activeStoreId)
    if (!targetId || targetId === 'all') {
      const stored = localStorage.getItem('alphaPro_active_store_id') || localStorage.getItem('alphaPro_pantau_store_id');
      if (stored && stored !== 'all') targetId = stored;
    }

    localStorage.setItem('alphaPro_popup_lists', JSON.stringify(newLists))
    if (targetId && targetId !== 'all') {
      localStorage.setItem(`alphaPro_${targetId}_popup_lists`, JSON.stringify(newLists))
    }

    const basePresets = presets.filter(p => p.id !== '_ADMIN_RULES_' && p.id !== '_POPUP_LISTS_' && p.id !== '_TRANSFER_METHODS_' && p.id !== '_CUSTOM_LABELS_')
    const combinedPresets = [
      ...basePresets, 
      { id: '_ADMIN_RULES_', data: adminRules }, 
      { id: '_POPUP_LISTS_', data: newLists }
    ]
    const transferPreset = presets.find((p: any) => p.id === '_TRANSFER_METHODS_')
    if (transferPreset) combinedPresets.push(transferPreset)
    const labelPreset = presets.find((p: any) => p.id === '_CUSTOM_LABELS_')
    if (labelPreset) combinedPresets.push(labelPreset)

    setPresets(combinedPresets)

    if (targetId && targetId !== 'all') {
      const isPin = localStorage.getItem(`alphaPro_${targetId}_isPinEnabled`) !== 'false'
      if (googleUid) {
        localStorage.setItem(`alphaPro_${googleUid}_${targetId}_presets`, JSON.stringify(combinedPresets))
      }

      window.dispatchEvent(new CustomEvent('alphaPopupListsChanged', {
        detail: { lists: newLists, storeId: targetId }
      }))
      
      try {
        await supabase.from('store_settings').upsert({
          store_id: targetId,
          cashiers: kasirList,
          presets: combinedPresets,
          running_texts: runningTexts,
          main_announcement: mainAnnouncement,
          is_pin_enabled: isPin,
          updated_at: new Date().toISOString()
        }, { onConflict: 'store_id' })
      } catch(e) {}

      try {
        await supabase.from('store_popup_lists').upsert({
          store_id: targetId,
          lists: newLists,
          updated_at: new Date().toISOString()
        }, { onConflict: 'store_id' })
      } catch(e) {}

      try {
        await supabase.from('store_configs').upsert({
          store_id: targetId,
          presets: combinedPresets,
          updated_at: new Date().toISOString()
        }, { onConflict: 'store_id' })
      } catch(e) {}
    } else {
      window.dispatchEvent(new CustomEvent('alphaPopupListsChanged', {
        detail: { lists: newLists }
      }))
    }
  }

  const saveCustomLabels = async (newLabels: Record<string, any>, storeIdOverride?: string) => {
    let targetId = storeIdOverride || (activeRole === 'owner' ? (pantauStoreId !== 'all' ? pantauStoreId : activeStoreId) : activeStoreId)
    if (!targetId || targetId === 'all') {
      const stored = localStorage.getItem('alphaPro_active_store_id') || localStorage.getItem('alphaPro_pantau_store_id');
      if (stored && stored !== 'all') targetId = stored;
    }

    if (targetId && targetId !== 'all') {
      const isPin = localStorage.getItem(`alphaPro_${targetId}_isPinEnabled`) !== 'false'
      const basePresets = presets.filter(p => p.id !== '_ADMIN_RULES_' && p.id !== '_POPUP_LISTS_' && p.id !== '_TRANSFER_METHODS_' && p.id !== '_CUSTOM_LABELS_')
      const combinedPresets = [
        ...basePresets, 
        { id: '_ADMIN_RULES_', data: adminRules }, 
        { id: '_CUSTOM_LABELS_', data: newLabels }
      ]
      const popupPreset = presets.find((p: any) => p.id === '_POPUP_LISTS_')
      if (popupPreset) combinedPresets.push(popupPreset)
      const transferPreset = presets.find((p: any) => p.id === '_TRANSFER_METHODS_')
      if (transferPreset) combinedPresets.push(transferPreset)

      setPresets(combinedPresets)
      if (googleUid) {
        localStorage.setItem(`alphaPro_${googleUid}_${targetId}_presets`, JSON.stringify(combinedPresets))
      }
      localStorage.setItem(`alphaPro_${targetId}_custom_labels`, JSON.stringify(newLabels))

      window.dispatchEvent(new CustomEvent('alphaCustomLabelsUpdated', {
        detail: { labels: newLabels, storeId: targetId }
      }))

      // 1. Simpan ke store_custom_labels
      try {
        await supabase.from('store_custom_labels').upsert({
          store_id: targetId,
          labels: newLabels,
          updated_at: new Date().toISOString()
        }, { onConflict: 'store_id' })
      } catch(e) {}
      
      // 2. Simpan ke store_presets (Cadangan kuat & anti-timpa)
      try {
        await supabase.from('store_presets').upsert({
          store_id: targetId,
          presets: combinedPresets,
          admin_rules: adminRules,
          updated_at: new Date().toISOString()
        }, { onConflict: 'store_id' })
      } catch(e) {}

      // 3. Simpan ke store_settings
      await supabase.from('store_settings').upsert({
        store_id: targetId,
        cashiers: kasirList,
        presets: combinedPresets,
        running_texts: runningTexts,
        main_announcement: mainAnnouncement,
        is_pin_enabled: isPin,
        updated_at: new Date().toISOString()
      }, { onConflict: 'store_id' })

      try {
        await supabase.from('store_configs').upsert({
          store_id: targetId,
          presets: combinedPresets,
          updated_at: new Date().toISOString()
        })
      } catch(e) {}
    }
  }

  const saveAdminRules = async (newRules: Record<string, any>) => {
    setAdminRules(newRules)
    const targetId = targetStoreId !== 'all' ? targetStoreId : activeStoreId
    if (targetId && targetId !== 'all') {
      const key = googleUid ? `alphaPro_${googleUid}_${targetId}_adminRules` : `alphaPro_${targetId}_adminRules`
      localStorage.setItem(key, JSON.stringify(newRules))
      localStorage.setItem(`alphaPro_${targetId}_adminRules`, JSON.stringify(newRules))
      
      const basePresets = presets.filter(p => p && !p.id?.startsWith?.('_'))

      // 1. Simpan ke tabel mandiri store_presets
      try {
        await supabase.from('store_presets').upsert({
          store_id: targetId,
          presets: basePresets,
          admin_rules: newRules,
          updated_at: new Date().toISOString()
        }, { onConflict: 'store_id' })
      } catch (e) {
        console.warn('Gagal upsert store_presets (admin rules):', e)
      }

      // 2. Simpan juga ke store_settings & store_configs
      try {
        const isPin = localStorage.getItem(`alphaPro_${targetId}_isPinEnabled`) !== 'false'
        const combinedPresets = [...basePresets, { id: '_ADMIN_RULES_', data: newRules }]
        const popupPreset = presets.find((p: any) => p && p.id === '_POPUP_LISTS_')
        if (popupPreset) combinedPresets.push(popupPreset)
        const transferPreset = presets.find((p: any) => p && p.id === '_TRANSFER_METHODS_')
        if (transferPreset) combinedPresets.push(transferPreset)
        const labelPreset = presets.find((p: any) => p && p.id === '_CUSTOM_LABELS_')
        if (labelPreset) combinedPresets.push(labelPreset)

        await supabase.from('store_settings').upsert({
          store_id: targetId,
          cashiers: kasirList,
          presets: combinedPresets,
          running_texts: runningTexts,
          main_announcement: mainAnnouncement,
          is_pin_enabled: isPin,
          updated_at: new Date().toISOString()
        })

        await supabase.from('store_configs').upsert({
          store_id: targetId,
          presets: combinedPresets,
          updated_at: new Date().toISOString()
        }, { onConflict: 'store_id' })
      } catch (e) {}
    }
  }


  const [storeName, setStoreName] = useState('ALFAZA CELL')
  const [storeSubtext, setStoreSubtext] = useState('Pembukuan Agen brilink & Konter')
  const [storePhoto, setStorePhoto] = useState('')

  // Keep pantauStoreId in sync with activeStoreId if cashier
  useEffect(() => {
    if (activeRole === 'kasir') {
      setPantauStoreId(activeStoreId)
    }
  }, [activeStoreId, activeRole])

  // Fetch stores list for owner & store switcher
  useEffect(() => {
    if (!googleUid) return
    const fetchStores = async () => {
      const { data, error } = await supabase
        .from('stores')
        .select('*')
        .eq('user_id', googleUid)
        .order('created_at', { ascending: true })
      if (!error && data) {
        setStores(data)
        localStorage.setItem('alphaPro_cached_stores', JSON.stringify(data))
        if (data.length > 0) {
          const storeIds = data.map(s => s.id)
          supabase
            .from('store_settings')
            .select('promo_banners')
            .in('store_id', storeIds)
            .then(({ data: bData }) => {
              if (bData) {
                for (const row of bData) {
                  if (row.promo_banners && Array.isArray(row.promo_banners) && row.promo_banners.length > 0) {
                    setPromoBanners(row.promo_banners)
                    localStorage.setItem('alphaPro_promoBanners', JSON.stringify(row.promo_banners))
                    break
                  }
                }
              }
            })
        }
      }
    }
    fetchStores()
  }, [googleUid])

  const handleSwitchStore = useCallback((newStoreId: string, targetStore?: Store) => {
    if (!newStoreId) return
    const storeObj = targetStore || stores.find(s => s.id === newStoreId)

    setPantauStoreId(newStoreId)
    localStorage.setItem('alphaPro_pantau_store_id', newStoreId)
    localStorage.setItem('alphaPro_active_store_id', newStoreId)

    if (storeObj) {
      setStoreName(storeObj.name)
      setStoreSubtext(storeObj.subtext || '')
      setStorePhoto(storeObj.photo_url || '')
      localStorage.setItem('alphaPro_active_store', JSON.stringify(storeObj))
    }

    if (activeRole === 'owner') {
      if (onSelectRole) {
        onSelectRole('owner', newStoreId, storeObj)
      } else {
        try {
          const storedList = localStorage.getItem(`alphaPro_${newStoreId}_kasir_list`)
          if (storedList) setKasirList(JSON.parse(storedList))
          const storedFin = localStorage.getItem(`alphaPro_${newStoreId}_financial`)
          if (storedFin && setFinancialSettings) setFinancialSettings(JSON.parse(storedFin))
        } catch (e) {}
      }
    } else {
      if (onSelectRole && storeObj) {
        onSelectRole('kasir', newStoreId, storeObj)
      } else if (onExitStore) {
        onExitStore()
      }
    }
  }, [stores, activeRole, onSelectRole, onExitStore, setKasirList, setFinancialSettings])

  // Sync active store details based on pantauStoreId or activeStore
  useEffect(() => {
    if (activeRole === 'kasir' && activeStore) {
      setStoreName(activeStore.name)
      setStoreSubtext(activeStore.subtext || '')
      setStorePhoto(activeStore.photo_url || '')
    } else if (activeRole === 'owner') {
      if (pantauStoreId === 'all') {
        setStoreName('Pusat Monitoring')
        setStoreSubtext('Memantau Semua Toko')
        setStorePhoto('')
      } else {
        const s = stores.find(st => st.id === pantauStoreId)
        if (s) {
          setStoreName(s.name)
          setStoreSubtext(s.subtext || '')
          setStorePhoto(s.photo_url || '')
        }
      }
    }
  }, [activeRole, activeStore, pantauStoreId, stores])

  const saveStoreName = async (name: string) => {
    const targetId = activeRole === 'owner' ? pantauStoreId : activeStoreId
    if (targetId === 'all') return
    const { error } = await supabase.from('stores').update({ name }).eq('id', targetId)
    if (!error) {
      setStores(prev => prev.map(s => s.id === targetId ? { ...s, name } : s))
      if (activeStore && targetId === activeStore.id) {
        const updated = { ...activeStore, name }
        localStorage.setItem('alphaPro_active_store', JSON.stringify(updated))
      }
      setStoreName(name)
    }
  }

  const saveStoreSubtext = async (subtext: string) => {
    const targetId = activeRole === 'owner' ? pantauStoreId : activeStoreId
    if (targetId === 'all') return
    const { error } = await supabase.from('stores').update({ subtext }).eq('id', targetId)
    if (!error) {
      setStores(prev => prev.map(s => s.id === targetId ? { ...s, subtext } : s))
      if (activeStore && targetId === activeStore.id) {
        const updated = { ...activeStore, subtext }
        localStorage.setItem('alphaPro_active_store', JSON.stringify(updated))
      }
      setStoreSubtext(subtext)
    }
  }

  const saveStorePhoto = async (photo_url: string) => {
    const targetId = activeRole === 'owner' ? pantauStoreId : activeStoreId
    if (targetId === 'all') return
    const { error } = await supabase.from('stores').update({ photo_url }).eq('id', targetId)
    if (!error) {
      setStores(prev => prev.map(s => s.id === targetId ? { ...s, photo_url } : s))
      if (activeStore && targetId === activeStore.id) {
        const updated = { ...activeStore, photo_url }
        localStorage.setItem('alphaPro_active_store', JSON.stringify(updated))
      }
      setStorePhoto(photo_url)
    }
  }

  const saveRunningTexts = async (texts: string[]) => {
    setRunningTexts(texts)
    const targetId = activeRole === 'owner' ? pantauStoreId : activeStoreId
    const key = targetId !== 'all' ? `alphaPro_${targetId}_runningTexts` : 'alphaPro_runningTexts'
    localStorage.setItem(key, JSON.stringify(texts))

    if (targetId !== 'all') {
      const isPin = localStorage.getItem(`alphaPro_${targetId}_isPinEnabled`) !== 'false'
      try {
        await supabase.from('store_configs').upsert({
          store_id: targetId,
          running_texts: texts,
          updated_at: new Date().toISOString()
        })
      } catch(e) {}
      const runPayload: any = {
        store_id: targetId,
        cashiers: kasirList,
        presets: presets,
        running_texts: texts,
        main_announcement: mainAnnouncement,
        is_pin_enabled: isPin,
        updated_at: new Date().toISOString()
      }
      let { error: runErr } = await supabase.from('store_settings').upsert({
        ...runPayload,
        promo_banners: promoBanners
      })
      if (runErr && (runErr.code === 'PGRST204' || runErr.message?.includes('promo_banners'))) {
        await supabase.from('store_settings').upsert(runPayload)
      }
    }
  }

  const savePromoBanners = async (banners: string[]) => {
    setPromoBanners(banners)
    try {
      localStorage.setItem('alphaPro_promoBanners', JSON.stringify(banners))
    } catch (e) {}

    const targetId = activeRole === 'owner' ? pantauStoreId : activeStoreId
    const storeIdsToUpsert = new Set<string>()
    if (targetId && targetId !== 'all') {
      storeIdsToUpsert.add(targetId)
    } else {
      if (activeStore?.id && activeStore.id !== 'all') storeIdsToUpsert.add(activeStore.id)
      stores.forEach(s => { if (s.id && s.id !== 'all') storeIdsToUpsert.add(s.id) })
    }

    if (storeIdsToUpsert.size > 0) {
      try {
        for (const sId of storeIdsToUpsert) {
          try {
            localStorage.setItem(`alphaPro_${sId}_promoBanners`, JSON.stringify(banners))
          } catch (e) {}

          // Kamar Mandiri: Upsert murni ke kolom promo_banners tanpa mengotori presets
          const { error: upsertErr } = await supabase
            .from('store_settings')
            .upsert({
              store_id: sId,
              promo_banners: banners,
              updated_at: new Date().toISOString()
            })

          if (upsertErr) {
            console.error(`Gagal upsert promo_banners ke store ${sId}:`, upsertErr)
            throw upsertErr
          }
        }
        showToast('FOTO BANNER HD DISINKRONKAN KE SEMUA HP!')
      } catch (e: any) {
        console.error('Gagal sinkron promo_banners ke Supabase:', e)
        showToast('GAGAL SINKRON CLOUD: ' + (e.message || 'Error koneksi'))
      }
    } else {
      showToast('FOTO PROMOSI DISIMPAN LOKAL!')
    }
  }

  const saveMainAnnouncement = async (text: string) => {
    setMainAnnouncement(text)
    const targetId = activeRole === 'owner' ? pantauStoreId : activeStoreId
    const key = targetId !== 'all' ? `alphaPro_${targetId}_mainAnnouncement` : 'alphaPro_mainAnnouncement'
    localStorage.setItem(key, text)

    if (targetId !== 'all') {
      const isPin = localStorage.getItem(`alphaPro_${targetId}_isPinEnabled`) !== 'false'
      try {
        await supabase.from('store_configs').upsert({
          store_id: targetId,
          main_announcement: text,
          updated_at: new Date().toISOString()
        })
      } catch(e) {}
      const annPayload: any = {
        store_id: targetId,
        cashiers: kasirList,
        presets: presets,
        running_texts: runningTexts,
        main_announcement: text,
        is_pin_enabled: isPin,
        updated_at: new Date().toISOString()
      }
      let { error: annErr } = await supabase.from('store_settings').upsert({
        ...annPayload,
        promo_banners: promoBanners
      })
      if (annErr && (annErr.code === 'PGRST204' || annErr.message?.includes('promo_banners'))) {
        await supabase.from('store_settings').upsert(annPayload)
      }
    }
  }

  // Save Financial Settings (Beban Operasional & Shift Absensi) online ke Supabase
  const saveFinancial = async (settings: Record<string, string>) => {
    const targetId = activeRole === 'owner'
      ? (pantauStoreId !== 'all' ? pantauStoreId : (activeStoreId !== 'all' ? activeStoreId : 'all'))
      : activeStoreId
    if (!targetId || targetId === 'all') {
      showToast('Pilih toko spesifik terlebih dahulu!')
      return
    }

    // PENTING: Pertahankan pengaturan shift dan absensi yang sudah ada di toko ini agar tidak terhapus
    let existingSettings: Record<string, string> = {}
    try {
      const stored = localStorage.getItem(`alphaPro_${targetId}_financial`)
      if (stored) existingSettings = JSON.parse(stored)
    } catch (e) {}

    const payloadSettings: Record<string, any> = {
      ...existingSettings,
      ...(financialSettings || {}),
      ...settings,
      min_app_version: '1.3.2',
      app_version: APP_VERSION,
      updated_at: new Date().toISOString()
    }

    // Update state langsung untuk toko aktif/dipantau (jangan hanya cek targetId === activeStoreId!)
    setFinancialSettings(payloadSettings)
    localStorage.setItem(`alphaPro_${targetId}_financial`, JSON.stringify(payloadSettings))

    // Upload ke Supabase via store_finances
    try {
      await supabase.from('store_finances').upsert({
        store_id: targetId,
        start_date: payloadSettings.startDate || settings.startDate || '',
        rent_period: payloadSettings.rentPeriod || settings.rentPeriod || 'bulanan',
        rent_amount: payloadSettings.rentAmount || settings.rentAmount || '',
        rent_due_date: payloadSettings.rentDueDate || settings.rentDueDate || '',
        electricity_bill: payloadSettings.electricityBill || settings.electricityBill || '',
        wifi_bill: payloadSettings.wifiBill || settings.wifiBill || '',
        updated_at: new Date().toISOString()
      })
      // Backup ke store_settings (terhubung realtime ke HP kasir v1.3.2+)
      await supabase.from('store_settings').upsert({
        store_id: targetId,
        financial_settings: payloadSettings,
        updated_at: new Date().toISOString()
      })
    } catch (e) {
      console.error('Gagal simpan financial ke cloud:', e)
    }
  }

  const handleToggleWalletMode = async (nextVal: boolean) => {
    if (activeRole !== 'owner') {
      showToast('Hanya Owner yang dapat mengubah Mode Dompet!')
      return
    }
    const targetId = pantauStoreId !== 'all' ? pantauStoreId : (activeStoreId !== 'all' ? activeStoreId : 'all')
    if (!targetId || targetId === 'all') {
      showToast('Pilih toko spesifik terlebih dahulu (bukan Semua Cabang)!')
      return
    }
    await saveFinancial({ walletModeEnabled: nextVal ? 'true' : 'false' })
    showToast(
      nextVal
        ? 'Mode Dompet Digital AKTIF (ON) untuk toko ini'
        : 'Mode Dompet Digital NONAKTIF (OFF) — kembali ke mode standar'
    )
  }


  // Fetch from Supabase (with instant local cache, incremental realtime & resume auto-sync)
  const [fetchedDates, setFetchedDates] = useState<Set<string>>(new Set())
  const lastTxStoreKeyRef = useRef<string | null>(null)
  const txFetchSeqRef = useRef(0)

  useEffect(() => {
    if (!googleUid) return

    let isCancelled = false
    const todayStr = getLocalDateString()
    const storeKey = `${googleUid}_${targetStoreId}`
    const cacheStorageKey = `alphaPro_txCache_${storeKey}_${todayStr}`

    // Bersihkan state HANYA jika user benar-benar berpindah toko/akun (hindari saldo kedip Rp 0 saat refresh)
    if (lastTxStoreKeyRef.current !== storeKey) {
      lastTxStoreKeyRef.current = storeKey
      setFetchedDates(new Set())
      let hydratedFromCache = false
      try {
        const cachedRaw = localStorage.getItem(cacheStorageKey)
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw)
          if (Array.isArray(parsed)) {
            setTransactions(parsed)
            hydratedFromCache = true
          }
        }
      } catch {}
      if (!hydratedFromCache) {
        setTransactions([])
      }
    }

    const mapDbRowToTx = (row: any): Transaction => ({
      id: row.id,
      kategori: row.kategori,
      nominal: Number(row.nominal),
      adminFee: Number(row.admin_fee),
      keterangan: row.keterangan || '-',
      timestamp: row.timestamp,
      kasir_id: row.kasir_id,
      store_id: row.store_id,
      trx_seq_lifetime: row.trx_seq_lifetime != null ? Number(row.trx_seq_lifetime) : undefined,
      trx_seq_daily: row.trx_seq_daily != null ? Number(row.trx_seq_daily) : undefined
    })

    const saveTodayCache = (txList: Transaction[]) => {
      try {
        const todayOnly = txList.filter(t => t.timestamp && t.timestamp.startsWith(todayStr))
        localStorage.setItem(cacheStorageKey, JSON.stringify(todayOnly.slice(0, 1500)))
      } catch {}
    }

    const fetchTransactions = async () => {
      const seq = ++txFetchSeqRef.current
      const activeTodayStr = getLocalDateString()
      let allRawData: any[] = []
      let from = 0
      const step = 1000
      let hasMore = true
      let hadError = false

      while (hasMore && !isCancelled && seq === txFetchSeqRef.current) {
        let query = supabase
          .from('transactions')
          .select('*')
          .eq('user_id', googleUid)
          .gte('timestamp', `${activeTodayStr}T00:00:00`)
          .lte('timestamp', `${activeTodayStr}T23:59:59`)
          .order('timestamp', { ascending: false })
          .range(from, from + step - 1)

        if (targetStoreId !== 'all') {
          query = query.eq('store_id', targetStoreId)
        }

        const { data, error } = await query
        if (error) {
          console.error('Error fetching today transactions:', error)
          hadError = true
          hasMore = false
        } else if (data && data.length > 0) {
          allRawData = [...allRawData, ...data]
          from += step
          if (data.length < step) hasMore = false
        } else {
          hasMore = false
        }

        if (from >= 15000) hasMore = false
      }

      if (isCancelled || seq !== txFetchSeqRef.current || hadError) return

      const mappedToday = allRawData.map(mapDbRowToTx)
      const offlinePending = getOfflineQueue()
        .filter((tx: any) =>
          tx &&
          tx.timestamp?.startsWith(activeTodayStr) &&
          (targetStoreId === 'all' || tx.store_id === targetStoreId)
        )
        .map(mapDbRowToTx)

      setTransactions(prev => {
        const pastRows = prev.filter(t => t.timestamp && !t.timestamp.startsWith(activeTodayStr))
        const combined = [...offlinePending, ...mappedToday, ...pastRows]
        const unique = Array.from(new Map(combined.map(item => [item.id, item])).values())
        unique.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
        saveTodayCache(unique)
        return unique
      })
    }

    void fetchTransactions()

    // Realtime Subscription Inkremental: update langsung 1 baris yang berubah tanpa mengosongkan/re-download semua data
    const channel = supabase
      .channel(`schema-db-changes-${googleUid}-${targetStoreId}-${Date.now()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'transactions',
          filter: `user_id=eq.${googleUid}`
        },
        (payload: any) => {
          const activeTodayStr = getLocalDateString()
          const row = payload.new || payload.old
          if (targetStoreId !== 'all' && row && row.store_id !== targetStoreId) {
            return
          }

          if (payload.eventType === 'DELETE' && payload.old?.id) {
            setTransactions(prev => {
              const next = prev.filter(t => t.id !== payload.old.id)
              saveTodayCache(next)
              return next
            })
            return
          }

          if (payload.new) {
            const mapped = mapDbRowToTx(payload.new)
            // Abaikan event realtime untuk hari lain kecuali memang sedang dilihat di list
            setTransactions(prev => {
              const existsInList = prev.some(t => t.id === mapped.id)
              const isToday = mapped.timestamp?.startsWith(activeTodayStr)
              if (!isToday && !existsInList) return prev
              const filtered = prev.filter(t => t.id !== mapped.id)
              const next = [mapped, ...filtered].sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
              saveTodayCache(next)
              return next
            })
          }
        }
      )
      .subscribe()

    // Auto silent re-sync saat aplikasi HP dibuka kembali dari background / layar menyala
    let lastResumeSyncAt = Date.now()
    const handleResumeSync = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return
      const now = Date.now()
      if (now - lastResumeSyncAt < 2000) return
      lastResumeSyncAt = now
      void ensureValidSupabaseSession().then(() => {
        if (!isCancelled) void fetchTransactions()
      })
    }

    document.addEventListener('visibilitychange', handleResumeSync)
    window.addEventListener('alphaAppResume', handleResumeSync)

    return () => {
      isCancelled = true
      document.removeEventListener('visibilitychange', handleResumeSync)
      window.removeEventListener('alphaAppResume', handleResumeSync)
      supabase.removeChannel(channel)
    }
  }, [googleUid, targetStoreId, activeRole])



  // Fetch and Record Attendance
  useEffect(() => {
    if (!googleUid || !isLoggedIn || !username) return

    const today = getLocalDateString()
    
    const manageAbsensi = async () => {
      // 1. Check/Record today's attendance for current user and current store
      let checkQuery = supabase
        .from('absensi')
        .select('*')
        .eq('username', username)
        .eq('tanggal', today)

      if (activeStoreId !== 'all') {
        checkQuery = checkQuery.eq('store_id', activeStoreId)
      } else if (googleUid) {
        checkQuery = checkQuery.eq('user_id', googleUid)
      }

      // Ambil seluruh absen kasir di hari ini yang diurutkan dari jam masuk paling awal
      // HINDARI .maybeSingle() yang error bila kasir memiliki lebih dari 1 baris di database
      const { data: existingRows, error: checkError } = await checkQuery.order('jam_masuk', { ascending: true })

      if (checkError) {
        console.error("Absensi Fetch Error:", checkError.message || checkError)
      }

      if (existingRows && existingRows.length > 0) {
        // SUDAH ABSEN HARI INI: Kunci jam masuk yang paling awal di hari ini (jangan pernah ditimpa)
        setTodayAbsen(existingRows[0].jam_masuk)
      } else if (account.role === 'kasir' && username.toLowerCase() !== 'owner') {
        // Hanya kasir yang belum tercatat sama sekali di database yang disinkronkan
        const now = new Date()
        const jam = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
        
        const alasanTelat = localStorage.getItem('alphaPro_temp_alasan_telat')
        const shiftName = localStorage.getItem('alphaPro_temp_shift')
        const payload: any = {
          user_id: googleUid,
          username,
          nama: account.name,
          tanggal: today,
          jam_masuk: jam,
          status: 'Hadir',
          store_id: activeStoreId !== 'all' ? activeStoreId : null
        }
        
        if (alasanTelat) {
          payload.alasan_telat = alasanTelat
        }
        if (shiftName) {
          payload.shift = shiftName
        }
        
        let { error: insertError } = await supabase.from('absensi').insert(payload)
        
        if (insertError && (insertError.message?.toLowerCase().includes('shift') || insertError.details?.toLowerCase().includes('shift'))) {
          delete payload.shift
          insertError = (await supabase.from('absensi').insert(payload)).error
        }
        
        localStorage.removeItem('alphaPro_temp_alasan_telat')
        localStorage.removeItem('alphaPro_temp_shift')

        if (insertError) {
          console.error("Absensi Insert Error:", insertError.message || insertError)
        }

        // Tetap set state lokal agar UI kasir tidak menampilkan --:--:--
        setTodayAbsen(jam)
      }

      // 2. Fetch all attendance for owner view or current store for cashier (tanpa blank flicker)
      fetchAttendanceList()
    }

    const fetchAttendanceList = async () => {
      let allQuery = supabase
        .from('absensi')
        .select('*')
        .eq('user_id', googleUid)

      if (targetStoreId !== 'all') {
        allQuery = allQuery.or(`store_id.eq.${targetStoreId},store_id.is.null`)
      }

      const { data: allData } = await allQuery.order('tanggal', { ascending: false })
      if (allData) setAbsensi(allData)
    }

    manageAbsensi()

    // Realtime attendance updates: difilter per user_id agar tidak terpicu transaksi/absen akun lain
    const channel = supabase
      .channel(`absensi-changes-${googleUid}-${targetStoreId}-${Date.now()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'absensi',
          filter: `user_id=eq.${googleUid}`
        },
        (payload: any) => {
          const row = payload.new || payload.old
          if (targetStoreId !== 'all' && row?.store_id && row.store_id !== targetStoreId) return
          fetchAttendanceList()
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  // NOTE: account?.name removed from deps - the account object reference changes every render
  // causing an infinite re-fetch loop. We use account.name only inside the effect (stable via closure).
  }, [googleUid, isLoggedIn, username, activeStoreId, activeRole, targetStoreId])


  // Filter State
  const [filterTanggalMulai, setFilterTanggalMulai] = useState(getLocalDateString())
  const [filterTanggalAkhir, setFilterTanggalAkhir] = useState(getLocalDateString())
  const [filterPencarian, setFilterPencarian] = useState('')
  const [filterKategori, setFilterKategori] = useState<string[]>(['Semua'])
  const [activeSaldoFilter, setActiveSaldoFilter] = useState('Semua')
  const [filterKasir, setFilterKasir] = useState('Semua')

  // Pastikan filter kasir tidak pernah terkunci di 'owner' karena owner bukan kasir
  useEffect(() => {
    if (filterKasir && filterKasir.toLowerCase() === 'owner') {
      setFilterKasir('Semua')
    }
  }, [filterKasir])
  
  // Laporan Date Filter
  const [filterTanggalLaporan, setFilterTanggalLaporan] = useState(getLocalDateString())
  const [dailyReport, setDailyReport] = useState<any>(null)
  
  // Audit Sync Trigger
  const [syncPast30Days, setSyncPast30Days] = useState(false)

  // Jurnal Modal Trigger (from BerandaView shortcut)
  const [jurnalModalTrigger, setJurnalModalTrigger] = useState(0)

  // --- DYNAMIC DATA FETCHER FOR PAST DATES ---
  const fetchGajiBonus = useCallback(async () => {
    if (!googleUid) return;
    const effectiveStoreId = activeStoreId !== 'all' ? activeStoreId : pantauStoreId;
    if (!effectiveStoreId || effectiveStoreId === 'all') {
      setGajiBonusList([]);
      return;
    }
    const { data, error } = await supabase
      .from('gaji_bonus')
      .select('*')
      .eq('user_id', googleUid)
      .eq('store_id', effectiveStoreId)
      .order('timestamp', { ascending: false })
      .limit(500);
    if (!error && data) {
      setGajiBonusList(data);
    }
  }, [activeStoreId, pantauStoreId, googleUid]);

  useEffect(() => {
    if (!googleUid) return;
    
    const fetchRange = async (start: string, end: string, label: string) => {
      if (fetchedDates.has(label)) return;
      setFetchedDates(prev => new Set(prev).add(label));

      let allRawData: any[] = [];
      let from = 0;
      const step = 1000;
      let hasMore = true;

      while (hasMore) {
        let query = supabase
          .from('transactions')
          .select('*')
          .eq('user_id', googleUid)
          .gte('timestamp', `${start}T00:00:00`)
          .lte('timestamp', `${end}T23:59:59`)
          .range(from, from + step - 1);

        if (targetStoreId !== 'all') {
          query = query.eq('store_id', targetStoreId)
        }

        const { data, error } = await query;
        if (error) {
          hasMore = false;
        } else if (data && data.length > 0) {
          allRawData = [...allRawData, ...data];
          from += step;
          if (data.length < step) hasMore = false;
        } else {
          hasMore = false;
        }
        
        if (from >= 15000) hasMore = false; // safeguard
      }

      if (allRawData.length > 0) {
        const mappedTx = allRawData.map(row => ({
          id: row.id,
          kategori: row.kategori,
          nominal: Number(row.nominal),
          adminFee: Number(row.admin_fee),
          keterangan: row.keterangan || '-',
          timestamp: row.timestamp,
          kasir_id: row.kasir_id,
          store_id: row.store_id,
          trx_seq_lifetime: row.trx_seq_lifetime != null ? Number(row.trx_seq_lifetime) : undefined,
          trx_seq_daily: row.trx_seq_daily != null ? Number(row.trx_seq_daily) : undefined
        }))
        
        setTransactions(prev => {
          const merged = [...prev, ...mappedTx];
          const unique = Array.from(new Map(merged.map(item => [item.id, item])).values());
          return unique.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        });
      }
    };

    // Fetch Laporan Date
    if (filterTanggalLaporan && filterTanggalLaporan !== getLocalDateString()) {
      fetchRange(filterTanggalLaporan, filterTanggalLaporan, `Laporan_${filterTanggalLaporan}`);
    }

    // Fetch Riwayat Range
    if (filterTanggalMulai && filterTanggalAkhir) {
      if (filterTanggalMulai !== getLocalDateString() || filterTanggalAkhir !== getLocalDateString()) {
         fetchRange(filterTanggalMulai, filterTanggalAkhir, `Riwayat_${filterTanggalMulai}_${filterTanggalAkhir}`);
      }
    }

    // Fetch Past 30 Days (for Audit)
    if (syncPast30Days) {
      const today = new Date();
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(today.getDate() - 30);
      fetchRange(thirtyDaysAgo.toISOString().split('T')[0], today.toISOString().split('T')[0], `Past30Days`);
      setSyncPast30Days(false);
    }

    // Fetch Gaji & Bonus History
    fetchGajiBonus();

  }, [filterTanggalLaporan, filterTanggalMulai, filterTanggalAkhir, syncPast30Days, googleUid, fetchedDates, targetStoreId, fetchGajiBonus])

  // Recalculate daily balances whenever transactions change
  useEffect(() => {
    let relevantTxs = transactions;
    if (account.role === 'owner') {
      if (pantauStoreId !== 'all') {
        relevantTxs = relevantTxs.filter(t => t.store_id === pantauStoreId)
      }
      if (filterKasir !== 'Semua') {
        relevantTxs = relevantTxs.filter(t => t.kasir_id === filterKasir)
      }
    } else {
      relevantTxs = transactions.filter(t => t.kasir_id === username);
    }

    const todayISO = getLocalDateString()
    const todayTxs = relevantTxs.filter(t => t.timestamp.startsWith(todayISO))
    
    let calcSaldoBank = 0
    let calcKasModal = 0
    let calcPenjualan = 0
    let calcAdminFee = 0
    let calcTarikTunai = 0

    const effectLabelsCache = new Map<string, Record<string, any>>()
    const getEffectLabels = (sid?: string | null) => {
      const k = sid || targetStoreId || 'default'
      let cached = effectLabelsCache.get(k)
      if (!cached) {
        cached = getStoredCustomLabels(sid || targetStoreId)
        effectLabelsCache.set(k, cached)
      }
      return cached
    }

    todayTxs.forEach(tx => {
      const isKhusus = (tx.keterangan || '').includes('[KHUSUS]');
      const isNonTunai = (tx.keterangan || '').includes('[NON_TUNAI]');
      const isAdminDalam = (tx.keterangan || '').includes('[ADMIN_DALAM]');
      const isAksesoris = tx.kategori === 'Aksesoris';
      
      const storeLabels = getEffectLabels(tx.store_id);
      const fin = getTransactionFinancials(tx, storeLabels);

      if (tx.kategori === 'Isi Saldo Bank') calcSaldoBank += tx.nominal
      if (tx.kategori === 'Isi Modal Tunai Kasir') calcKasModal += tx.nominal
      
      if (isDigitalTransferTx(tx, storeLabels)) {
        calcSaldoBank -= fin.modalRiil
        // Jika KHUSUS atau NON_TUNAI, masuk ke Kas Lainnya, bukan Penjualan Digital
        if (!(isKhusus || isNonTunai)) {
          calcPenjualan += fin.modalRiil
        }
      }

      if (isAksesoris) {
        calcPenjualan += tx.nominal
      }

      if (tx.kategori === 'Tarik Tunai') {
        calcTarikTunai += tx.nominal
      }

      if (tx.kategori === 'Kas Lainnya') {
        // Obsolete
      }

      // Hitung Admin Fee (Laba Bersih setelah Fee Aplikasi)
      if (!(isAdminDalam || isNonTunai || isKhusus)) {
        calcAdminFee += fin.adminBersih
      }
    })

    const { bankDelta } = sumWalletCashAndBankDeltas(todayTxs)
    setSaldoBank(calcSaldoBank + bankDelta)
    setKasModal(calcKasModal)
    setTotalPenjualan(calcPenjualan)
  }, [transactions, account?.role, username, filterKasir, pantauStoreId])

  // Fetch Aggregated Report for LaporanView
  useEffect(() => {
    const fetchDailyReport = async () => {

      let query = supabase
        .from('daily_reports')
        .select('*')
        .eq('user_id', googleUid)
        .eq('tanggal', filterTanggalLaporan)
        
      if (targetStoreId !== 'all') {
        query = query.eq('store_id', targetStoreId)
      }

      const { data } = await query.maybeSingle()

      const dateTxs = transactions.filter(t => t.timestamp.startsWith(filterTanggalLaporan))
      let filteredTxs = (account?.role === 'owner' && targetStoreId !== 'all')
        ? dateTxs.filter(t => t.store_id === targetStoreId)
        : dateTxs;
      if (account?.role !== 'owner') {
        filteredTxs = filteredTxs.filter(t => t.kasir_id === username)
      } else if (filterKasir !== 'Semua') {
        filteredTxs = filteredTxs.filter(t => t.kasir_id === filterKasir)
      }
      const { bankDelta, laciOutDelta } = sumWalletCashAndBankDeltas(filteredTxs)
      const tarikAdminDalamAdjust = filteredTxs
        .filter(tx => {
          const isLain = (tx.keterangan || '').includes('[KHUSUS]') || (tx.keterangan || '').includes('[NON_TUNAI]')
          const isAdminDalam = (tx.keterangan || '').includes('[ADMIN_DALAM]')
          return tx.kategori === 'Tarik Tunai' && !isLain && isAdminDalam
        })
        .reduce((s, tx) => s + getTransactionFinancials(tx, getStoredCustomLabels(tx.store_id || pantauStoreId)).adminBersih, 0)
      
      if (data) {
        const adjustedTotalTarik = Math.max(0, Number(data.total_tarik) - tarikAdminDalamAdjust)
        setDailyReport({
          saldoBank: Number(data.saldo_bank) + bankDelta,
          kasModal: Number(data.modal_kasir),
          penjualanDigital: Number(data.penjualan_digital),
          totalAksesoris: Number(data.penjualan_aksesoris),
          totalAdmin: Number(data.total_admin),
          totalTarik: adjustedTotalTarik,
          kasLainnya: Number(data.kas_lainnya || 0),
          saldoReal: Number(data.saldo_real || 0),
          totalSaldoKas: Number(data.modal_kasir) + Number(data.penjualan_digital) + Number(data.penjualan_aksesoris) + Number(data.total_admin) - adjustedTotalTarik - laciOutDelta
        })
      } else {
        // Fallback: Calculate manually
        let sBank = 0, kMod = 0, pDig = 0, pAks = 0, tAdm = 0, tTar = 0, kKhusus = 0, kNonTunai = 0, kAdminDalam = 0;
        filteredTxs.forEach(tx => {
          const isKhusus = (tx.keterangan || '').includes('[KHUSUS]');
          const isNonTunai = (tx.keterangan || '').includes('[NON_TUNAI]');
          const isAdminDalam = (tx.keterangan || '').includes('[ADMIN_DALAM]');
          const isLain = isKhusus || isNonTunai;
          const isAksesoris = tx.kategori === 'Aksesoris';
          
          if (tx.kategori === 'Isi Saldo Bank') sBank += tx.nominal;
          if (tx.kategori === 'Isi Modal Tunai Kasir') kMod += tx.nominal;
          
          const storeLabels = getStoredCustomLabels(tx.store_id || pantauStoreId);
          const fin = getTransactionFinancials(tx, storeLabels);
          if (isDigitalTransferTx(tx, storeLabels)) {
            sBank -= fin.modalRiil;
            if (!isLain) pDig += fin.modalRiil;
          }
          
          if (isAksesoris && !isLain) pAks += tx.nominal;
          if (tx.kategori === 'Tarik Tunai' && !isLain) tTar += getTarikCashKeluar(tx, storeLabels);
          if (!isLain) tAdm += fin.adminBersih;

          // Hitung detail Kas Lainnya untuk laporan
          if (isKhusus) kKhusus += (fin.modalRiil + fin.adminBersih);
          if (isNonTunai) kNonTunai += (fin.modalRiil + fin.adminBersih);
          if (isAdminDalam) kAdminDalam += fin.adminBersih;
        });

        setDailyReport({
          saldoBank: sBank + bankDelta,
          kasModal: kMod,
          penjualanDigital: pDig,
          totalAksesoris: pAks,
          totalAdmin: tAdm,
          totalTarik: tTar,
          kasLainnya: kAdminDalam + kKhusus + kNonTunai,
          totalKhusus: kKhusus,
          totalNonTunai: kNonTunai,
          totalAdminDalam: kAdminDalam,
          saldoReal: 0,
          totalSaldoKas: kMod + pDig + pAks + tAdm - tTar - laciOutDelta
        })
      }
    }

    if (googleUid && isLoggedIn) {
      fetchDailyReport()
    }
  }, [googleUid, isLoggedIn, filterTanggalLaporan, filterKasir, username, account?.role, transactions])
  
  // Form State removed to prevent global re-render lag

  
  // Isi Saldo State
  const [isiJenis, setIsiJenis] = useState('')
  const [isiNominal, setIsiNominal] = useState('')
  const [isiKeterangan, setIsiKeterangan] = useState('')

  // Filter states moved above useEffect
  // Edit Transaction State
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)
  const [editKategori, setEditKategori] = useState('')
  const [editNominal, setEditNominal] = useState('')
  const [editAdmin, setEditAdmin] = useState('')
  const [editKeterangan, setEditKeterangan] = useState('')
  
  // Loading & Notification State
  const [isSaving, setIsSaving] = useState(false)
  const [toast, setToast] = useState<{ show: boolean, message: string } | null>(null)
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const [confirmDialog, setConfirmDialog] = useState<{ show: boolean, title: string, message: string, onConfirm: () => void } | null>(null)

  const editNominalRef = useRef<HTMLInputElement>(null)
  const editAdminRef = useRef<HTMLInputElement>(null)
  const editKeteranganRef = useRef<HTMLTextAreaElement>(null)

  const handleEditKeyDown = (e: React.KeyboardEvent, nextRef?: React.RefObject<any>, isLast: boolean = false) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (isLast) {
        handleSaveEdit()
      } else {
        nextRef?.current?.focus()
      }
    }
  }

  // Daily Reset Check & Auto Logout on Day Change
  useEffect(() => {
    const checkReset = () => {
      const today = new Date().toLocaleDateString('id-ID')
      const lastReset = localStorage.getItem(`alphaPro_${googleUid}_${username}_last_reset_date`)

      if (lastReset && lastReset !== today) {
        showToast(`HARI BARU: ${today}`);
        
        // Otomatis logout ketika berganti hari
        onLogout();
      }
      localStorage.setItem(`alphaPro_${googleUid}_${username}_last_reset_date`, today)
    }

    checkReset()
    const interval = setInterval(checkReset, 60000)
    return () => clearInterval(interval)
  }, [googleUid, username, onLogout])

  const [offlineQueueCount, setOfflineQueueCount] = useState<number>(() => getOfflineQueue().length)

  // Inisialisasi total hitungan transaksi toko seumur hidup saat store aktif berubah
  useEffect(() => {
    const targetStore = activeRole === 'owner' ? (pantauStoreId === 'all' ? null : pantauStoreId) : activeStoreId
    if (targetStore && targetStore !== 'all') {
      fetchStoreTotalTransactionCount(targetStore)
    }
  }, [activeRole, pantauStoreId, activeStoreId])

  // Listener untuk update antrean offline queue
  useEffect(() => {
    const handleQueueUpdated = (e: any) => {
      setOfflineQueueCount(e.detail?.count ?? getOfflineQueue().length)
    }
    window.addEventListener('alphaOfflineQueueUpdated', handleQueueUpdated)
    return () => window.removeEventListener('alphaOfflineQueueUpdated', handleQueueUpdated)
  }, [])

  // Auto-Sync saat koneksi internet kembali online atau interval berkala tiap 10 detik
  useEffect(() => {
    const triggerSync = async () => {
      if (navigator.onLine && getOfflineQueue().length > 0) {
        const res = await syncOfflineTransactions((syncedTx) => {
          setTransactions(prev => {
            const exists = prev.some(t => t.id === syncedTx.id)
            return exists
              ? prev.map(t => t.id === syncedTx.id
                  ? { ...t, trx_seq_lifetime: syncedTx.trx_seq_lifetime, trx_seq_daily: syncedTx.trx_seq_daily }
                  : t)
              : [syncedTx, ...prev]
          })
        })
        if (res.success > 0) {
          showToast(`✅ ${res.success} Transaksi Offline Berhasil Disinkronkan!`)
        }
      }
    }

    const handleOnline = () => {
      triggerSync()
    }

    window.addEventListener('online', handleOnline)
    const interval = setInterval(triggerSync, 10000)

    return () => {
      window.removeEventListener('online', handleOnline)
      clearInterval(interval)
    }
  }, [])

  // Handlers
  const showToast = (msg: string) => {
    setToast({ show: true, message: msg })
    setTimeout(() => setToast(null), 3000)
  }

  const handleConfirm = (title: string, message: string, onConfirm: () => void) => {
    setConfirmDialog({ show: true, title, message, onConfirm })
  }

  const handleSimpanTransaksi = (
    data?: { kategori: string, nominal: string, admin: string, keterangan: string },
    options?: { activeTab: string, subTab: string, isAdminNonTunai: boolean, isSplit?: boolean, nonTunaiAmount?: number, tunaiAmount?: number }, 
    bypassDuplicateCheck = false
  ) => {
    if (!data) return
    if (isSaving) return
    const totalNominal = parseNominal(data.nominal)
    const nonTunaiAmount = options?.nonTunaiAmount ?? 0
    const admin = parseNominal(data.admin)
    
    if (!data.kategori) return showToast('Pilih kategori transaksi!')
    if (totalNominal <= 0) return showToast('Masukkan nominal yang valid!')

    const nominal = totalNominal
    let finalNominal = nominal
    let finalAdmin = admin

    const storeLabelsForSave = getStoredCustomLabels(activeRole === 'owner' ? (pantauStoreId === 'all' ? activeStoreId : pantauStoreId) : activeStoreId)
    if (data.kategori === 'Order Kuota' || isPpobTx({ kategori: data.kategori, keterangan: data.keterangan }, storeLabelsForSave)) {
      finalAdmin = admin - nominal
      finalNominal = nominal
    }

    let baseKet = (data.keterangan || '').trim()
    // Bersihkan jika ada duplikasi tag sebelumnya
    baseKet = baseKet.replace(/\[NON_TUNAI\](\s*\[NON_TUNAI\])+/gi, '[NON_TUNAI]').trim()

    if (options) {
      if (options.isAdminNonTunai && !baseKet.toUpperCase().includes('[ADMIN_DALAM]')) {
        baseKet += ' [ADMIN_DALAM]'
      }
      if (options.subTab === 'NON_TUNAI' && !baseKet.toUpperCase().includes('[NON_TUNAI]')) {
        baseKet += ' [NON_TUNAI]'
      }
      if (options.activeTab === 'LAIN') {
        if (options.subTab.toLowerCase() === 'khusus' && !baseKet.toUpperCase().includes('[KHUSUS]')) {
          baseKet += ' [KHUSUS]'
        }
        if (options.subTab.toLowerCase() === 'non_tunai' && !baseKet.toUpperCase().includes('[NON_TUNAI]')) {
          baseKet += ' [NON_TUNAI]'
        }
      }
    }

    let finalKeterangan = baseKet.trim()
    if (!finalKeterangan) finalKeterangan = '-'

    // Pengecekan Transaksi Ganda (Dalam 5 Menit Terakhir)
    if (!bypassDuplicateCheck) {
      const fiveMinsAgo = new Date(Date.now() - 5 * 60 * 1000).getTime()
      const duplicateTx = transactions.find(t => {
        const txTime = new Date(t.timestamp).getTime()
        return t.kategori === data.kategori && 
               t.nominal === finalNominal && 
               t.kasir_id === username &&
               txTime >= fiveMinsAgo
      })

      if (duplicateTx) {
        handleConfirm(
          '⚠️ Indikasi Transaksi Ganda',
          `Kamu baru saja mencatat transaksi ${data.kategori} sebesar Rp ${finalNominal.toLocaleString('id-ID')} beberapa menit yang lalu.\n\nApakah ini transaksi yang baru (berbeda pembeli), atau tidak sengaja tercatat 2x?\n\nTekan Lanjutkan jika ini transaksi baru.`,
          () => handleSimpanTransaksi(data, options, true)
        )
        return
      }
    }

    setIsSaving(true)

    const id = Date.now().toString()
    const finalStoreId = activeRole === 'owner' ? (pantauStoreId === 'all' ? null : pantauStoreId) : activeStoreId
    if (!finalStoreId) {
      setIsSaving(false)
      return showToast('Pilih cabang (toko) terlebih dahulu!')
    }
    const newTx = {
      id,
      user_id: googleUid,
      kasir_id: username,
      kategori: data.kategori,
      nominal: finalNominal,
      admin_fee: finalAdmin,
      keterangan: finalKeterangan,
      timestamp: getLocalISOString(),
      store_id: finalStoreId
    }

    // Helper untuk update UI lokal setelah simpan (baik online maupun offline)
    const handleSuccessSavedLocally = (isOfflineMode: boolean = false, serverRow?: any) => {
      incrementStoreTotalCount(finalStoreId)
      const optimisticTx: Transaction = {
        id: newTx.id,
        kategori: newTx.kategori,
        nominal: newTx.nominal,
        adminFee: newTx.admin_fee,
        keterangan: newTx.keterangan,
        timestamp: newTx.timestamp,
        kasir_id: newTx.kasir_id,
        store_id: newTx.store_id || undefined,
        trx_seq_lifetime: serverRow?.trx_seq_lifetime != null ? Number(serverRow.trx_seq_lifetime) : undefined,
        trx_seq_daily: serverRow?.trx_seq_daily != null ? Number(serverRow.trx_seq_daily) : undefined
      }
      setTransactions(prev => [optimisticTx, ...prev])
      
      // Play notification sound
      playTransactionSound(finalStoreId)

      // Jika 2-Opsi aktif, buat transaksi penyesuaian Non Tunai otomatis
      if (options?.isSplit && nonTunaiAmount > 0) {
        const adjId = (Date.now() + 1).toString()
        const tunaiAmount = options?.tunaiAmount ?? (finalNominal - nonTunaiAmount)
        const totalSplitNominal = tunaiAmount + nonTunaiAmount
        const adjKet = `Transfer Opsi 2x bayar\nNominal Tunai : ${tunaiAmount.toLocaleString('id-ID')}\nNominal Non tunai : ${nonTunaiAmount.toLocaleString('id-ID')}\nTotal ${totalSplitNominal.toLocaleString('id-ID')}`
        const adjTx = {
          id: adjId,
          user_id: googleUid,
          kasir_id: username,
          kategori: 'Tarik Tunai',
          nominal: nonTunaiAmount,
          admin_fee: 0,
          keterangan: adjKet,
          timestamp: getLocalISOString(),
          store_id: finalStoreId
        }

        if (isOfflineMode || !navigator.onLine) {
          saveToOfflineQueue(adjTx)
          const optimisticAdj: Transaction = {
            id: adjTx.id,
            kategori: adjTx.kategori,
            nominal: adjTx.nominal,
            adminFee: 0,
            keterangan: adjTx.keterangan,
            timestamp: adjTx.timestamp,
            kasir_id: adjTx.kasir_id,
            store_id: adjTx.store_id || undefined
          }
          setTransactions(prev => [optimisticAdj, ...prev])
        } else {
          supabase.from('transactions').insert(adjTx).select().then(({ data: adjData, error: adjErr }) => {
            if (adjErr) {
              saveToOfflineQueue(adjTx)
            }
            const adjServerRow = adjData?.[0]
            const optimisticAdj: Transaction = {
              id: adjTx.id,
              kategori: adjTx.kategori,
              nominal: adjTx.nominal,
              adminFee: 0,
              keterangan: adjTx.keterangan,
              timestamp: adjTx.timestamp,
              kasir_id: adjTx.kasir_id,
              store_id: adjTx.store_id || undefined,
              trx_seq_lifetime: adjServerRow?.trx_seq_lifetime != null ? Number(adjServerRow.trx_seq_lifetime) : undefined,
              trx_seq_daily: adjServerRow?.trx_seq_daily != null ? Number(adjServerRow.trx_seq_daily) : undefined
            }
            setTransactions(prev => [optimisticAdj, ...prev])
          })
        }
      }

      setIsSaving(false)
      if (isOfflineMode) {
        showToast('⚠️ Disimpan Offline (Menunggu Sinyal)')
      } else {
        showToast('Transaksi Berhasil Disimpan!')
      }
    }

    // STRATEGI ONLINE-FIRST:
    // Jika ada koneksi internet, coba kirim langsung ke Supabase terlebih dahulu
    if (navigator.onLine) {
      (async () => {
        try {
          const { data: insertedRows, error } = await supabase.from('transactions').insert(newTx).select()
          if (error) {
            console.warn('Gagal online, simpan ke antrean offline:', error.message)
            saveToOfflineQueue(newTx)
            handleSuccessSavedLocally(true)
          } else {
            handleSuccessSavedLocally(false, insertedRows?.[0])
          }
        } catch (err: any) {
          console.warn('Network catch error, simpan offline:', err)
          saveToOfflineQueue(newTx)
          handleSuccessSavedLocally(true)
        }
      })()
    } else {
      // Jika memang sedang tidak ada sinyal sama sekali, langsung simpan ke antrean lokal
      saveToOfflineQueue(newTx)
      handleSuccessSavedLocally(true)
    }
  }


  const handleOwnerTambahModal = (kasirId: string, nominal: number, kategori: string) => {
    if (isSaving) return
    setIsSaving(true)

    const id = Date.now().toString()
    const finalStoreId = activeRole === 'owner' ? (pantauStoreId === 'all' ? null : pantauStoreId) : activeStoreId
    if (!finalStoreId) {
      setIsSaving(false)
      return showToast('Pilih cabang (toko) terlebih dahulu!')
    }
    const newTx = {
      id,
      user_id: googleUid,
      kasir_id: kasirId,
      kategori: kategori,
      nominal,
      admin_fee: 0,
      keterangan: 'Topup Modal by Owner',
      timestamp: getLocalISOString(),
      store_id: finalStoreId
    }

    supabase.from('transactions').insert(newTx).then(({ error }) => {
      setIsSaving(false)
      if (error) {
        showToast('Gagal tambah modal: ' + error.message)
      } else {
        const optimisticTx: Transaction = {
          id: newTx.id,
          kategori: newTx.kategori,
          nominal: newTx.nominal,
          adminFee: newTx.admin_fee,
          keterangan: newTx.keterangan,
          timestamp: newTx.timestamp,
          kasir_id: newTx.kasir_id,
          store_id: newTx.store_id || undefined
        }
        setTransactions(prev => [optimisticTx, ...prev])
        showToast(`Modal ${kasirId} berhasil ditambahkan!`)
      }
    })
  }

  const commitSaldoTransaction = (
    newTx: {
      id: string
      user_id: string
      kasir_id: string
      kategori: string
      nominal: number
      admin_fee: number
      keterangan: string
      timestamp: string
      store_id: string
    },
    successMessage: string,
    onDone?: (isOffline: boolean) => void
  ) => {
    const applyOptimisticAndDone = (isOffline: boolean, serverRow?: any) => {
      const optimisticTx: Transaction = {
        id: serverRow?.id ? String(serverRow.id) : newTx.id,
        kategori: newTx.kategori,
        nominal: newTx.nominal,
        adminFee: newTx.admin_fee,
        keterangan: newTx.keterangan,
        timestamp: newTx.timestamp,
        kasir_id: newTx.kasir_id,
        store_id: newTx.store_id || undefined
      }
      setTransactions(prev => [optimisticTx, ...prev])
      setIsSaving(false)
      showToast(isOffline ? '⚠️ Disimpan Offline (Menunggu Sinyal)' : successMessage)
      onDone?.(isOffline)
    }

    if (navigator.onLine) {
      supabase.from('transactions').insert(newTx).select().then(({ data: insertedRows, error }) => {
        if (error) {
          console.warn('Gagal simpan mutasi saldo online, simpan ke antrean offline:', error.message)
          saveToOfflineQueue(newTx)
          applyOptimisticAndDone(true)
        } else {
          applyOptimisticAndDone(false, insertedRows?.[0])
        }
      })
    } else {
      saveToOfflineQueue(newTx)
      applyOptimisticAndDone(true)
    }
  }

  const handleSimpanIsiSaldo = (
    bypassDuplicateCheck: any = false,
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
  ) => {
    if (isSaving) return
    const isBypass = bypassDuplicateCheck === true
    const targetJenis = override ? override.jenis : isiJenis
    const nominal = override ? override.nominal : parseNominal(isiNominal)
    if (!targetJenis) return showToast('Pilih jenis saldo!')
    if (nominal <= 0) return showToast('Nominal tidak valid!')

    const expectedKategori = 'Isi ' + targetJenis
    const finalStoreId = activeRole === 'owner' ? (pantauStoreId === 'all' ? null : pantauStoreId) : activeStoreId
    if (!finalStoreId) {
      return showToast('Pilih cabang (toko) terlebih dahulu!')
    }

    const resolvedOwnerTargetKasir =
      override?.targetKasirId ||
      (filterKasir && filterKasir !== 'Semua' && filterKasir !== 'owner' ? filterKasir : '')
    if (activeRole === 'owner' && (!resolvedOwnerTargetKasir || resolvedOwnerTargetKasir === 'Semua' || resolvedOwnerTargetKasir === 'owner')) {
      return showToast('Pilih nama kasir terlebih dahulu! Owner tidak membuat transaksi.')
    }
    const finalKasirId = activeRole === 'owner' ? resolvedOwnerTargetKasir : username

    const storeLabels = getStoredCustomLabels(finalStoreId)
    let finalKeterangan = (override ? override.keterangan : isiKeterangan).trim()
    if (override?.channelId && targetJenis === 'Saldo Bank') {
      const chLabel = getChannelDisplayLabel(override.channelId, storeLabels)
      const baseNote = finalKeterangan || (override.isSaldoAwal ? `Saldo Awal ${chLabel}` : `Tambah Saldo ${chLabel}`)
      const awalTag = override.isSaldoAwal ? ' [SALDO_AWAL]' : ''
      finalKeterangan = `${baseNote}${awalTag} [CH:${override.channelId}]`
    } else {
      finalKeterangan = finalKeterangan || 'Setoran Saldo'
    }

    // Pengecekan Transaksi Ganda
    if (!isBypass) {
      const fiveMinsAgo = new Date(Date.now() - 5 * 60 * 1000).getTime()
      const duplicateTx = transactions.find(t => {
        const txTime = new Date(t.timestamp).getTime()
        const sameCh = override?.channelId
          ? (t.keterangan || '').includes(`[CH:${override.channelId}]`)
          : true
        return t.kategori === expectedKategori &&
          t.nominal === nominal &&
          t.kasir_id === finalKasirId &&
          sameCh &&
          txTime >= fiveMinsAgo
      })

      if (duplicateTx) {
        const dupLabel = override?.channelId && targetJenis === 'Saldo Bank'
          ? getChannelDisplayLabel(override.channelId, storeLabels)
          : targetJenis
        handleConfirm(
          '⚠️ Indikasi Pencatatan Ganda',
          `Kasir ${kasirList[finalKasirId]?.name || finalKasirId} baru saja mencatat pengisian saldo ${dupLabel} sebesar Rp ${nominal.toLocaleString('id-ID')} beberapa menit yang lalu.\n\nApakah ini pengisian yang baru, atau pencatatan ganda?\n\nTekan Lanjutkan jika ini memang isi saldo baru.`,
          () => handleSimpanIsiSaldo(true, override)
        )
        return
      }
    }

    setIsSaving(true)

    const id = Date.now().toString()
    const newTx = {
      id,
      user_id: googleUid,
      kasir_id: finalKasirId,
      kategori: expectedKategori,
      nominal,
      admin_fee: 0,
      keterangan: finalKeterangan,
      timestamp: getLocalISOString(),
      store_id: finalStoreId
    }

    const kasirLabel = kasirList[finalKasirId]?.name || finalKasirId
    const successMsg = override?.channelId && targetJenis === 'Saldo Bank'
      ? `Saldo ${getChannelDisplayLabel(override.channelId, storeLabels)} +Rp ${nominal.toLocaleString('id-ID')} (${kasirLabel}) berhasil ditambahkan!`
      : activeRole === 'owner'
        ? `Saldo ${kasirLabel} Berhasil Diperbarui!`
        : 'Saldo Berhasil Diperbarui!'

    commitSaldoTransaction(newTx, successMsg, () => {
      if (override && !override.isLegacyFlow) {
        override.onSuccess?.()
      } else {
        setIsiJenis('')
        setIsiNominal('')
        setIsiKeterangan('')
        setActiveView('view-beranda')
        override?.onSuccess?.()
      }
    })
  }

  const handleSimpanPindahSaldo = (
    payload: {
      fromId: WalletEndpointId
      toId: WalletChannelKey
      nominal: number
      adminPindah: number
      keterangan: string
      targetKasirId?: string
      onSuccess?: () => void
    },
    bypassDuplicateCheck = false
  ) => {
    if (isSaving) return
    const { fromId, toId, nominal, adminPindah, keterangan, targetKasirId, onSuccess } = payload
    if (!fromId || !toId || fromId === toId) {
      return showToast('Dompet asal dan tujuan tidak boleh sama!')
    }
    if (nominal <= 0) {
      return showToast('Nominal pindah harus lebih dari 0!')
    }
    if (adminPindah < 0) {
      return showToast('Biaya admin pindah tidak valid!')
    }

    const finalStoreId = activeRole === 'owner' ? (pantauStoreId === 'all' ? null : pantauStoreId) : activeStoreId
    if (!finalStoreId) {
      return showToast('Pilih cabang (toko) terlebih dahulu!')
    }

    const resolvedOwnerTargetKasir =
      targetKasirId ||
      (filterKasir && filterKasir !== 'Semua' && filterKasir !== 'owner' ? filterKasir : '')
    if (activeRole === 'owner' && (!resolvedOwnerTargetKasir || resolvedOwnerTargetKasir === 'Semua' || resolvedOwnerTargetKasir === 'owner')) {
      return showToast('Pilih nama kasir terlebih dahulu! Owner tidak membuat transaksi.')
    }
    const finalKasirId = activeRole === 'owner' ? resolvedOwnerTargetKasir : username

    const storeLabels = getStoredCustomLabels(finalStoreId)
    const getEpLabel = (ep: WalletEndpointId) => {
      if (ep === 'LACI') return 'Laci Kasir'
      if (ep === 'OWNER_NON_TUNAI') return 'Dompet Owner'
      if (ep === 'UMUM') return 'Saldo Umum'
      return getChannelDisplayLabel(ep, storeLabels)
    }

    const pindahTag = `[PINDAH:${fromId}->${toId}]`
    const adminTag = adminPindah > 0 ? ` [ADMIN_PINDAH:${adminPindah}]` : ''
    const defaultNote = fromId === 'LACI'
      ? `Setor Tunai Laci ke ${getEpLabel(toId)}`
      : `Pindah Saldo ${getEpLabel(fromId)} -> ${getEpLabel(toId)}`
    const finalKeterangan = `${keterangan.trim() || defaultNote} ${pindahTag}${adminTag}`

    if (!bypassDuplicateCheck) {
      const fiveMinsAgo = new Date(Date.now() - 5 * 60 * 1000).getTime()
      const duplicateTx = transactions.find(t => {
        const txTime = new Date(t.timestamp).getTime()
        return t.kategori === 'Isi Pindah Saldo' &&
          t.nominal === nominal &&
          t.kasir_id === finalKasirId &&
          (t.keterangan || '').includes(pindahTag) &&
          txTime >= fiveMinsAgo
      })

      if (duplicateTx) {
        handleConfirm(
          '⚠️ Indikasi Pindah Saldo Ganda',
          `Kasir ${kasirList[finalKasirId]?.name || finalKasirId} baru saja memindahkan Rp ${nominal.toLocaleString('id-ID')} dari ${getEpLabel(fromId)} ke ${getEpLabel(toId)} beberapa menit yang lalu.\n\nApakah ini pemindahan baru, atau pencatatan ganda?`,
          () => handleSimpanPindahSaldo(payload, true)
        )
        return
      }
    }

    setIsSaving(true)

    const id = Date.now().toString()
    const newTx = {
      id,
      user_id: googleUid,
      kasir_id: finalKasirId,
      kategori: 'Isi Pindah Saldo',
      nominal,
      admin_fee: 0,
      keterangan: finalKeterangan,
      timestamp: getLocalISOString(),
      store_id: finalStoreId
    }

    const kasirLabel = kasirList[finalKasirId]?.name || finalKasirId
    const totalKeluar = nominal + adminPindah
    const toastMsg = adminPindah > 0
      ? `Berhasil pindah Rp ${totalKeluar.toLocaleString('id-ID')} (Masuk Rp ${nominal.toLocaleString('id-ID')}, Admin Rp ${adminPindah.toLocaleString('id-ID')}) (${getEpLabel(fromId)} → ${getEpLabel(toId)}) • ${kasirLabel}`
      : `Berhasil pindah Rp ${nominal.toLocaleString('id-ID')} (${getEpLabel(fromId)} → ${getEpLabel(toId)}) • ${kasirLabel}`
    commitSaldoTransaction(
      newTx,
      toastMsg,
      () => {
        onSuccess?.()
      }
    )
  }

  const handleSimpanAmbilTunaiOwner = (
    payload: {
      nominal: number
      keterangan: string
      targetKasirId?: string
      onSuccess?: () => void
    },
    bypassDuplicateCheck = false
  ) => {
    if (isSaving) return
    const { nominal, keterangan, targetKasirId, onSuccess } = payload
    if (nominal <= 0) {
      return showToast('Nominal ambil tunai harus lebih dari 0!')
    }

    const finalStoreId = activeRole === 'owner' ? (pantauStoreId === 'all' ? null : pantauStoreId) : activeStoreId
    if (!finalStoreId) {
      return showToast('Pilih cabang (toko) terlebih dahulu!')
    }

    const resolvedOwnerTargetKasir =
      targetKasirId ||
      (filterKasir && filterKasir !== 'Semua' && filterKasir !== 'owner' ? filterKasir : '')
    if (activeRole === 'owner' && (!resolvedOwnerTargetKasir || resolvedOwnerTargetKasir === 'Semua' || resolvedOwnerTargetKasir === 'owner')) {
      return showToast('Pilih nama kasir terlebih dahulu! Owner tidak membuat transaksi.')
    }
    const finalKasirId = activeRole === 'owner' ? resolvedOwnerTargetKasir : username

    const finalKeterangan = `${keterangan.trim() || 'Setoran Tunai Laci ke Owner'} [AMBIL_OWNER]`

    if (!bypassDuplicateCheck) {
      const fiveMinsAgo = new Date(Date.now() - 5 * 60 * 1000).getTime()
      const duplicateTx = transactions.find(t => {
        const txTime = new Date(t.timestamp).getTime()
        return t.kategori === 'Isi Ambil Tunai Owner' &&
          t.nominal === nominal &&
          t.kasir_id === finalKasirId &&
          txTime >= fiveMinsAgo
      })

      if (duplicateTx) {
        handleConfirm(
          '⚠️ Indikasi Pengambilan Tunai Ganda',
          `Pengambilan tunai Owner Rp ${nominal.toLocaleString('id-ID')} (${kasirList[finalKasirId]?.name || finalKasirId}) baru saja dicatat beberapa menit yang lalu.\n\nApakah ini pengambilan baru, atau pencatatan ganda?`,
          () => handleSimpanAmbilTunaiOwner(payload, true)
        )
        return
      }
    }

    setIsSaving(true)

    const id = Date.now().toString()
    const newTx = {
      id,
      user_id: googleUid,
      kasir_id: finalKasirId,
      kategori: 'Isi Ambil Tunai Owner',
      nominal,
      admin_fee: 0,
      keterangan: finalKeterangan,
      timestamp: getLocalISOString(),
      store_id: finalStoreId
    }

    const kasirLabel = kasirList[finalKasirId]?.name || finalKasirId
    commitSaldoTransaction(
      newTx,
      `Ambil Tunai Owner Rp ${nominal.toLocaleString('id-ID')} (${kasirLabel}) berhasil dicatat!`,
      () => {
        onSuccess?.()
      }
    )
  }

  const handleSimpanSaldoAwalBatch = (
    payload: {
      items: Array<
        | { kind: 'channel'; channelId: TransferSystemId; nominal: number }
        | { kind: 'laci'; nominal: number }
      >
      keterangan: string
      targetKasirId?: string
      onSuccess?: () => void
    },
    bypassDuplicateCheck = false
  ) => {
    if (isSaving) return
    const validItems = (payload.items || []).filter(it => Number(it.nominal || 0) > 0)
    if (validItems.length === 0) {
      return showToast('Isi minimal satu nominal Saldo Awal lebih dari 0!')
    }

    const finalStoreId = activeRole === 'owner' ? (pantauStoreId === 'all' ? null : pantauStoreId) : activeStoreId
    if (!finalStoreId) {
      return showToast('Pilih cabang (toko) terlebih dahulu!')
    }

    const resolvedOwnerTargetKasir =
      payload.targetKasirId ||
      (filterKasir && filterKasir !== 'Semua' && filterKasir !== 'owner' ? filterKasir : '')
    if (activeRole === 'owner' && (!resolvedOwnerTargetKasir || resolvedOwnerTargetKasir === 'Semua' || resolvedOwnerTargetKasir === 'owner')) {
      return showToast('Pilih nama kasir terlebih dahulu! Owner tidak membuat transaksi.')
    }
    const finalKasirId = activeRole === 'owner' ? resolvedOwnerTargetKasir : username

    const storeLabels = getStoredCustomLabels(finalStoreId)
    const nowTs = Date.now()
    const nowISO = getLocalISOString()
    const baseNote = (payload.keterangan || '').trim()

    const newTxs = validItems.map((item, idx) => {
      if (item.kind === 'laci') {
        return {
          id: `${nowTs}-awal-${idx}`,
          user_id: googleUid,
          kasir_id: finalKasirId,
          kategori: 'Isi Modal Tunai Kasir',
          nominal: item.nominal,
          admin_fee: 0,
          keterangan: `${baseNote || 'Saldo Awal Laci Kasir'} [SALDO_AWAL]`,
          timestamp: nowISO,
          store_id: finalStoreId
        }
      }
      const chLabel = getChannelDisplayLabel(item.channelId, storeLabels)
      return {
        id: `${nowTs}-awal-${idx}`,
        user_id: googleUid,
        kasir_id: finalKasirId,
        kategori: 'Isi Saldo Bank',
        nominal: item.nominal,
        admin_fee: 0,
        keterangan: `${baseNote || `Saldo Awal ${chLabel}`} [SALDO_AWAL] [CH:${item.channelId}]`,
        timestamp: nowISO,
        store_id: finalStoreId
      }
    })

    if (!bypassDuplicateCheck) {
      const fiveMinsAgo = Date.now() - 5 * 60 * 1000
      const hasRecentSame = newTxs.some(ntx =>
        transactions.some(t => {
          const txTime = new Date(t.timestamp).getTime()
          return (
            t.kategori === ntx.kategori &&
            t.nominal === ntx.nominal &&
            t.kasir_id === finalKasirId &&
            (t.keterangan || '').includes('[SALDO_AWAL]') &&
            txTime >= fiveMinsAgo
          )
        })
      )
      if (hasRecentSame) {
        const kasirLabel = kasirList[finalKasirId]?.name || finalKasirId
        handleConfirm(
          '⚠️ Indikasi Saldo Awal Ganda',
          `Sebagian nominal Saldo Awal untuk ${kasirLabel} baru saja dicatat dalam 5 menit terakhir.\n\nApakah ini pencatatan baru atau dobel?`,
          () => handleSimpanSaldoAwalBatch(payload, true)
        )
        return
      }
    }

    setIsSaving(true)
    const kasirLabel = kasirList[finalKasirId]?.name || finalKasirId

    const finishBatchSave = (isOffline: boolean, insertedRows?: any[]) => {
      const optimisticTxs: Transaction[] = newTxs.map((tx, idx) => ({
        id: insertedRows?.[idx]?.id ? String(insertedRows[idx].id) : tx.id,
        kategori: tx.kategori,
        nominal: tx.nominal,
        adminFee: tx.admin_fee,
        keterangan: tx.keterangan,
        timestamp: tx.timestamp,
        kasir_id: tx.kasir_id,
        store_id: tx.store_id || undefined
      }))
      setTransactions(prev => [...optimisticTxs, ...prev])
      setIsSaving(false)
      showToast(
        isOffline
          ? '⚠️ Saldo Awal Disimpan Offline (Menunggu Sinyal)'
          : `Saldo Awal (${newTxs.length} dompet • ${kasirLabel}) berhasil disimpan!`
      )
      payload.onSuccess?.()
    }

    if (navigator.onLine) {
      supabase.from('transactions').insert(newTxs).select().then(({ data: insertedRows, error }) => {
        if (error) {
          console.warn('Gagal simpan Saldo Awal batch online, simpan offline:', error.message)
          newTxs.forEach(tx => saveToOfflineQueue(tx))
          finishBatchSave(true)
        } else {
          finishBatchSave(false, insertedRows)
        }
      })
    } else {
      newTxs.forEach(tx => saveToOfflineQueue(tx))
      finishBatchSave(true)
    }
  }

  const handleSimpanSaldoRealAplikasi = async (
    rows: { nominal: number; keterangan: string; channelId?: TransferSystemId }[],
    operkanInfo?: { isOperkan: boolean; targetKasirId: string; replaceExisting?: boolean; targetDateStr?: string }
  ) => {
    if (isSaving || rows.length === 0) return
    const validRows = rows.filter(r => r.nominal > 0)
    if (validRows.length === 0) return showToast('Nominal tidak valid!')

    setIsSaving(true)

    const finalStoreId = activeRole === 'owner' ? (pantauStoreId === 'all' ? null : pantauStoreId) : activeStoreId
    if (!finalStoreId) {
      setIsSaving(false)
      return showToast('Pilih cabang (toko) terlebih dahulu!')
    }

    const targetDate = operkanInfo?.targetDateStr || todayISO
    const nowLocal = getLocalISOString()
    const saveISO = targetDate === todayISO ? nowLocal : `${targetDate}${nowLocal.slice(10)}`
    const storeLabels = getStoredCustomLabels(finalStoreId)

    const newTxs: any[] = validRows.map((row, index) => {
      const rawKet = (row.keterangan || 'Update Saldo Real HP').trim()
      const baseKet = rawKet.replace(/\[\s*CH:[^\]]+\]/gi, '').trim() || 'Update Saldo Real HP'
      const resolvedId = row.channelId || (() => {
        const ep = resolveClosingChannelEndpoint(rawKet, storeLabels)
        return ep !== 'UMUM' && ep !== 'LACI' && ep !== 'OWNER_NON_TUNAI' ? (ep as TransferSystemId) : undefined
      })()
      const chTag = resolvedId ? ` [CH:${resolvedId}]` : ''
      return {
        id: Date.now().toString() + '-' + index,
        user_id: googleUid,
        kasir_id: username,
        kategori: 'Isi Saldo Real Aplikasi',
        nominal: row.nominal,
        admin_fee: 0,
        keterangan: `${baseKet}${chTag}`,
        timestamp: saveISO,
        store_id: finalStoreId
      }
    })

    // Opsi Timpa/Perbarui: hapus batch closing hari & kasir bersangkutan agar nominal tidak dobel
    const idsToDelete = operkanInfo?.replaceExisting
      ? transactions
          .filter(t =>
            t.kategori === 'Isi Saldo Real Aplikasi' &&
            (t.store_id ? t.store_id === finalStoreId : true) &&
            t.timestamp.startsWith(targetDate) &&
            (activeRole !== 'owner'
              ? t.kasir_id === username
              : (filterKasir && filterKasir !== 'Semua' ? t.kasir_id === filterKasir : true))
          )
          .map(t => t.id)
      : []

    try {
      if (idsToDelete.length > 0) {
        const { error: delError } = await supabase
          .from('transactions')
          .delete()
          .in('id', idsToDelete)
        if (delError) {
          showToast('Gagal memperbarui data lama: ' + delError.message)
          return
        }
      }

      // CATATAN: Operkan saldo menggunakan sistem titipan (2 tahap).
      const { error } = await supabase.from('transactions').insert(newTxs)
      if (error) {
        showToast('Gagal update: ' + error.message)
        return
      }

      const optimisticTxs: Transaction[] = newTxs.map(tx => ({
        id: tx.id,
        kategori: tx.kategori,
        nominal: tx.nominal,
        adminFee: tx.admin_fee,
        keterangan: tx.keterangan,
        timestamp: tx.timestamp,
        kasir_id: tx.kasir_id,
        store_id: tx.store_id || undefined
      }))
      setTransactions(prev => [
        ...optimisticTxs,
        ...prev.filter(t => !idsToDelete.includes(t.id))
      ])

      // Trigger Closing Snapshot on Saldo Real Input
      const totalSaldoRealInput = validRows.reduce((s, r) => s + r.nominal, 0)
      saveClosingSnapshot(username, finalStoreId, totalSaldoRealInput)

      // Kirim operan sebagai titipan (sistem 2 tahap) jika diaktifkan — pertahankan [CH:<ID>] untuk 10 dompet
      if (operkanInfo?.isOperkan && operkanInfo.targetKasirId) {
        const operanRows = validRows.map(r => {
          const clean = (r.keterangan || '').replace(/\[\s*CH:[^\]]+\]/gi, '').trim()
          const resolvedEp = r.channelId || resolveClosingChannelEndpoint(r.keterangan, storeLabels)
          const chTag = resolvedEp && resolvedEp !== 'UMUM' && resolvedEp !== 'LACI' && resolvedEp !== 'OWNER_NON_TUNAI'
            ? ` [CH:${resolvedEp}]`
            : ''
          return {
            nominal: r.nominal,
            keterangan: `${clean}${chTag}`.trim()
          }
        })
        handleKirimOperkanSaldo(operanRows, operkanInfo.targetKasirId, finalStoreId)
      } else {
        showToast(idsToDelete.length > 0 ? 'Saldo Real Closing Diperbarui!' : 'Saldo Real Aplikasi Disimpan!')
      }
    } finally {
      setIsSaving(false)
    }
  }

  // ── Kirim operan saldo sebagai titipan (belum masuk ke kasir penerima) ──
  const handleKirimOperkanSaldo = async (
    rows: { nominal: number; keterangan: string }[],
    targetKasirId: string,
    storeId: string
  ) => {
    const targetName = kasirList[targetKasirId]?.name || targetKasirId
    const nowISO = getLocalISOString()
    const operkanId = `operkan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const totalNominal = rows.reduce((s, r) => s + r.nominal, 0)

    const record: OperkanSaldo = {
      id: operkanId,
      store_id: storeId,
      pengirim_id: username,
      pengirim_name: account.name,
      penerima_id: targetKasirId,
      penerima_name: targetName,
      nominal_total: totalNominal,
      items: rows,
      status: 'PENDING',
      tanggal_kirim: nowISO,
    }

    const { error } = await supabase.from('operkan_saldo').insert({
      ...record,
      items: JSON.stringify(record.items)
    })

    if (error) {
      showToast('Gagal kirim operan: ' + error.message)
    } else {
      setPendingOperkan(record)
      showToast(`Saldo dikirim ke ${targetName}! Menunggu konfirmasi kasir penerima.`)
    }
  }

  // ── Ambil data operan PENDING untuk kasir yang sedang login ──
  const fetchPendingOperkan = async () => {
    const finalStoreId = activeRole === 'owner'
      ? (pantauStoreId === 'all' ? null : pantauStoreId)
      : activeStoreId
    if (!finalStoreId || !username) return

    const { data, error } = await supabase
      .from('operkan_saldo')
      .select('*')
      .eq('store_id', finalStoreId)
      .eq('status', 'PENDING')
      .or(`pengirim_id.eq.${username},penerima_id.eq.${username}`)
      .order('tanggal_kirim', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error) {
      console.warn('fetchPendingOperkan error:', error.message)
      return
    }

    if (data) {
      setPendingOperkan({
        ...data,
        items: typeof data.items === 'string' ? JSON.parse(data.items) : (data.items || [])
      } as OperkanSaldo)
    } else {
      setPendingOperkan(null)
    }
  }

  // ── Terima atau Ambil Kembali operan saldo ──
  const handleTerimaOperkan = async (operkan: OperkanSaldo) => {
    const isTerima = operkan.penerima_id === username
    const isAmbilKembali = operkan.pengirim_id === username
    if (!isTerima && !isAmbilKembali) return

    const newStatus = isTerima ? 'DITERIMA' : 'DIAMBIL_KEMBALI'
    const nowISO = getLocalISOString()

    const { error } = await supabase
      .from('operkan_saldo')
      .update({
        status: newStatus,
        diterima_oleh: username,
        diterima_name: account.name,
        tanggal_terima: nowISO,
      })
      .eq('id', operkan.id)
      .eq('status', 'PENDING') // double-check: hanya update jika masih PENDING

    if (error) {
      showToast('Gagal konfirmasi operan: ' + error.message)
      return
    }

    const finalStoreId = activeRole === 'owner'
      ? (pantauStoreId === 'all' ? null : pantauStoreId)
      : activeStoreId

    if (finalStoreId) {
      // Tentukan kasir target: penerima jika DITERIMA, pengirim jika AMBIL KEMBALI
      const targetKasirId = isTerima ? operkan.penerima_id : operkan.pengirim_id
      const labelPrefix = isTerima
        ? `Operan Saldo dari ${operkan.pengirim_name}`
        : `Saldo Diambil Kembali (batal operan ke ${operkan.penerima_name})`

      const storeLabels = getStoredCustomLabels(finalStoreId)
      const newTxs = operkan.items.map((row, index) => {
        const rawKet = row.keterangan || ''
        const cleanKet = rawKet.replace(/\[\s*CH:[^\]]+\]/gi, '').trim()
        const resolvedEp = resolveClosingChannelEndpoint(rawKet, storeLabels)
        const chTag = resolvedEp !== 'UMUM' && resolvedEp !== 'LACI' && resolvedEp !== 'OWNER_NON_TUNAI'
          ? ` [CH:${resolvedEp}]`
          : ''
        return {
          id: `${operkan.id}-${newStatus.toLowerCase()}-${index}`,
          user_id: googleUid,
          kasir_id: targetKasirId,
          kategori: 'Isi Saldo Bank',
          nominal: row.nominal,
          admin_fee: 0,
          keterangan: `${labelPrefix} (${cleanKet || resolvedEp})${chTag}`,
          timestamp: nowISO,
          store_id: finalStoreId
        }
      })

      const { error: txError } = await supabase.from('transactions').insert(newTxs)
      if (!txError) {
        const optimisticTxs: Transaction[] = newTxs.map(tx => ({
          id: tx.id,
          kategori: tx.kategori as any,
          nominal: tx.nominal,
          adminFee: tx.admin_fee,
          keterangan: tx.keterangan,
          timestamp: tx.timestamp,
          kasir_id: tx.kasir_id,
          store_id: tx.store_id
        }))
        setTransactions(prev => [...optimisticTxs, ...prev])
      }
    }

    if (isTerima) {
      showToast(`Saldo ${new Intl.NumberFormat('id-ID').format(operkan.nominal_total)} berhasil diterima!`)
    } else {
      showToast(`Saldo ${new Intl.NumberFormat('id-ID').format(operkan.nominal_total)} berhasil diambil kembali!`)
    }

    setPendingOperkan(null)
  }

  // ── Polling: cek operan PENDING setiap 30 detik ──
  useEffect(() => {
    if (!isLoggedIn || !username || !activeStoreId || activeStoreId === 'all') return
    fetchPendingOperkan()
    const interval = setInterval(fetchPendingOperkan, 30000)
    return () => clearInterval(interval)
  }, [isLoggedIn, username, activeStoreId, pantauStoreId])

  const saveClosingSnapshot = async (kasirUsername: string, targetStore: string, totalSaldoRealInput: number) => {
    try {
      const todayStr = getLocalDateString()
      const todayTxs = transactions.filter(t => 
        t.timestamp.substring(0, 10) === todayStr &&
        (!targetStore || targetStore === 'all' || t.store_id === targetStore)
      )

      let omset = 0
      let adminFee = 0
      let pengeluaran = 0
      let tambahSaldo = 0
      let count = 0

      todayTxs.forEach(t => {
        const isKhusus = (t.keterangan || '').includes('[KHUSUS]')
        const isIsi = String(t.kategori).startsWith('Isi')

        if (isIsi) {
          if (t.kasir_id === kasirUsername || kasirUsername === 'all') {
            tambahSaldo += Number(t.nominal) || 0
          }
        } else if (!isKhusus) {
          if (t.kasir_id === kasirUsername || kasirUsername === 'all') {
            const fin = getTransactionFinancials(t, getStoredCustomLabels(t.store_id || targetStore));
            count++
            adminFee += fin.adminBersih
            if (t.kategori === 'Tarik Tunai') {
              pengeluaran += Number(t.nominal) || 0
            } else {
              omset += fin.modalRiil
            }
          }
        }
      })

      let voucherProfit = 0
      let stokAwal = 0
      let stokAkhir = 0
      if (targetStore && targetStore !== 'all') {
        const pdSnapSummary = computePaketDataMainAppSummary({
          storeId: targetStore,
          dateStr: todayStr,
          targetKasir: kasirUsername,
          kasirList,
          fallbackCashierName: account?.name,
        })
        voucherProfit = pdSnapSummary.totalProfit
        stokAwal = pdSnapSummary.totalInitialStock
        stokAkhir = pdSnapSummary.totalFinalStock
      }

      const totalLaba = adminFee + voucherProfit

      const record = {
        user_id: googleUid,
        store_id: targetStore,
        kasir_id: kasirUsername,
        tanggal: todayStr,
        omset,
        laba: totalLaba,
        laba_admin: adminFee,
        laba_voucher: voucherProfit,
        pengeluaran,
        tambah_saldo: tambahSaldo,
        saldo_real: totalSaldoRealInput,
        stok_awal_voucher: stokAwal,
        stok_akhir_voucher: stokAkhir,
        total_transaksi: count,
        timestamp: getLocalISOString()
      }

      localStorage.setItem(`alphaPro_${targetStore}_closing_${todayStr}_${kasirUsername}`, JSON.stringify(record))

      const { data: existing } = await supabase
        .from('performa_harian')
        .select('id')
        .eq('user_id', googleUid)
        .eq('kasir_id', kasirUsername)
        .eq('tanggal', todayStr)
        .single()

      if (existing && existing.id) {
        await supabase.from('performa_harian').update(record).eq('id', existing.id)
      } else {
        await supabase.from('performa_harian').insert([record])
      }
    } catch (err) {
      console.error('Snapshot closing error:', err)
    }
  }


  const handleStartEdit = (tx: Transaction) => {
    setEditingTx(tx)
    setEditKategori(tx.kategori)
    const storeLabels = getStoredCustomLabels(tx.store_id || targetStoreId)
    const fin = getTransactionFinancials(tx, storeLabels)
    const isPpob = tx.kategori === 'Order Kuota' || isPpobTx(tx, storeLabels)

    setEditNominal(fin.modalRiil.toLocaleString('id-ID').replace(/,/g, '.'))
    
    if (isPpob) {
      setEditAdmin((fin.modalRiil + fin.adminBersih).toLocaleString('id-ID').replace(/,/g, '.'))
    } else {
      setEditAdmin(fin.adminBersih.toLocaleString('id-ID').replace(/,/g, '.'))
    }
    
    let editKet = tx.keterangan || ''
    if (fin.isLegacyGrossFee && !/\[\s*FEE_NET\s*\]/i.test(editKet)) {
      editKet = `${editKet} [FEE_NET]`.trim()
    }
    setEditKeterangan(editKet)
  }

  const handleSaveEdit = () => {
    if (!editingTx || isSaving) return
    const newNominal = parseNominal(editNominal)
    let newAdmin = parseNominal(editAdmin)

    const storeLabels = getStoredCustomLabels(editingTx.store_id || targetStoreId)
    if (editKategori === 'Order Kuota' || isPpobTx({ kategori: editKategori, keterangan: editKeterangan }, storeLabels)) {
      newAdmin = newAdmin - newNominal;
    }

    setIsSaving(true)

    supabase.from('transactions').update({
      kategori: editKategori,
      nominal: newNominal,
      admin_fee: newAdmin,
      keterangan: editKeterangan,
    }).eq('id', editingTx.id).then(({ error }) => {
      setIsSaving(false)
      if (error) {
        showToast('Gagal edit: ' + error.message)
      } else {
        // Optimistic UI Update
        setTransactions(prev => prev.map(t => {
          if (t.id === editingTx.id) {
            return {
              ...t,
              kategori: editKategori,
              nominal: newNominal,
              adminFee: newAdmin,
              keterangan: editKeterangan,
              isEdited: true,
            }
          }
          return t
        }))

        setEditingTx(null)
        showToast('Transaksi Berhasil Diperbarui!')
      }
    })
  }

  const handleDeleteTx = (tx: Transaction) => {
    handleConfirm('HAPUS TRANSAKSI', 'Hapus permanen transaksi ini?', () => {
      supabase.from('transactions').delete().eq('id', tx.id).then(({ error }) => {
        if (error) {
          showToast('Gagal menghapus: ' + error.message)
        } else {
          setTransactions(prev => prev.filter(t => t.id !== tx.id))
          showToast('Berhasil Dihapus!')
        }
      })
    })
  }

  // Today's Date in Local Time (YYYY-MM-DD)
  const todayISO = new Date().toLocaleDateString('en-CA')
  
  // Apply Store and Kasir Filter (Owner sees all/filtered store, Kasir ONLY sees active store)
  const storeFilteredTransactions = activeRole === 'owner'
    ? (pantauStoreId !== 'all' ? transactions.filter(t => t.store_id === pantauStoreId) : transactions)
    : transactions;

  const displayTransactions = account.role === 'owner' 
    ? (filterKasir !== 'Semua' ? storeFilteredTransactions.filter(t => t.kasir_id === filterKasir) : storeFilteredTransactions)
    : storeFilteredTransactions.filter(t => t.kasir_id === username);

  // Filtered Transactions for Dashboard (Today Only)
  const todayTransactions = displayTransactions.filter(t => t.timestamp.startsWith(todayISO))

  const walletModeEnabled = isWalletModeEnabled(financialSettings)

  // Cache label custom per toko untuk mencegah JSON.parse(localStorage) berulang di dalam loop reduce
  const renderStoreLabelsCache = new Map<string, Record<string, any>>()
  const getCachedStoreLabels = (sid?: string | null) => {
    const key = sid || targetStoreId || 'default'
    let cached = renderStoreLabelsCache.get(key)
    if (!cached) {
      cached = getStoredCustomLabels(sid || targetStoreId)
      renderStoreLabelsCache.set(key, cached)
    }
    return cached
  }

  // Derived Calculations (Dashboard - Today Only)
  // Exclude [KHUSUS] and [NON_TUNAI] from totals that affect Cashier Drawer, but ALWAYS include Aksesoris
  
  const totalTarik = todayTransactions
    .filter(t => t.kategori === 'Tarik Tunai' && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]'))
    .reduce((s, t) => s + getTarikCashKeluar(t, getCachedStoreLabels(t.store_id)), 0)

  const totalAdmin = todayTransactions
    .filter(t => !t.kategori.startsWith('Isi') && !(t.keterangan || '').includes('[ADMIN_DALAM]') && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]'))
    .reduce((s, t) => s + getTransactionFinancials(t, getCachedStoreLabels(t.store_id)).adminBersih, 0)

  const totalAksesoris = todayTransactions
    .filter(t => t.kategori === 'Aksesoris' && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]'))
    .reduce((s, t) => s + t.nominal, 0)

  const totalVolume = todayTransactions
    .filter(t => !t.kategori.startsWith('Isi'))
    .reduce((s, t) => s + getTransactionFinancials(t, getCachedStoreLabels(t.store_id)).modalRiil, 0)
  
  // Penjualan Digital: Transfer + DANA + FLIP + Kuota (Today Only, Cashier drawer only)
  const penjualanDigital = todayTransactions
    .filter(t => isDigitalTransferTx(t, getCachedStoreLabels(t.store_id)) && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]'))
    .reduce((s, t) => s + getTransactionFinancials(t, getCachedStoreLabels(t.store_id)).modalRiil, 0)

  // Saldo Real Aplikasi: Akumulasi dari input manual di Isi Saldo (Today Only)
  const totalSaldoReal = todayTransactions
    .filter(t => t.kategori === 'Isi Saldo Real Aplikasi')
    .reduce((s, t) => s + t.nominal, 0)

  const totalKhusus = todayTransactions
    .filter(t => (t.keterangan || '').includes('[KHUSUS]'))
    .reduce((s, t) => {
      const fin = getTransactionFinancials(t, getCachedStoreLabels(t.store_id));
      return s + (fin.modalRiil + fin.adminBersih);
    }, 0)

  const totalNonTunai = todayTransactions
    .filter(t => (t.keterangan || '').includes('[NON_TUNAI]'))
    .reduce((s, t) => {
      const fin = getTransactionFinancials(t, getCachedStoreLabels(t.store_id));
      return s + (fin.modalRiil + fin.adminBersih);
    }, 0)

  const totalAdminDalam = todayTransactions
    .filter(t => (t.keterangan || '').includes('[ADMIN_DALAM]'))
    .reduce((s, t) => s + getTransactionFinancials(t, getCachedStoreLabels(t.store_id)).adminBersih, 0)

  const kasLainnya = totalAdminDalam + totalKhusus + totalNonTunai

  // Calculate Penjualan Paket Data & POS Kasir (Tunai & QRIS) for Today
  const {
    penjualanVoucherTunai,
    penjualanPaketDataQris,
    penjualanPosTunai,
    penjualanPosQris,
  } = (() => {
    void pdClosingsRefreshTick;
    if (!targetStoreId || targetStoreId === 'all') {
      return {
        penjualanVoucherTunai: 0,
        penjualanPaketDataQris: 0,
        penjualanPosTunai: 0,
        penjualanPosQris: 0,
      };
    }
    const effectiveKasir = activeRole !== 'owner' ? username : filterKasir;
    const pdSum = computePaketDataMainAppSummary({
      storeId: targetStoreId,
      dateStr: todayISO,
      targetKasir: effectiveKasir,
      kasirList,
      fallbackCashierName: account?.name,
    });
    const posSum = computePosKasirMainAppSummary({
      storeId: targetStoreId,
      dateStr: todayISO,
      targetKasir: effectiveKasir,
      kasirList,
      fallbackCashierName: account?.name,
    });
    return {
      penjualanVoucherTunai: pdSum.totalCashAmount,
      penjualanPaketDataQris: pdSum.totalQrisAmount,
      penjualanPosTunai: posSum.totalCashAmount,
      penjualanPosQris: posSum.totalQrisAmount,
    };
  })();

  const todayWalletBalances = React.useMemo(() => {
    const activeSid = activeRole === 'owner' ? (pantauStoreId !== 'all' ? pantauStoreId : activeStoreId) : activeStoreId
    const labels = getStoredCustomLabels(activeSid)
    return calculateWalletBalances(todayTransactions, labels, {
      voucherTunai: penjualanVoucherTunai + penjualanPosTunai,
      paketDataQris: penjualanPaketDataQris,
      posQris: penjualanPosQris,
    })
  }, [todayTransactions, activeRole, pantauStoreId, activeStoreId, penjualanVoucherTunai, penjualanPosTunai, penjualanPaketDataQris, penjualanPosQris])

  const todayWalletChannelBalances = React.useMemo(() => {
    if (!walletModeEnabled) return undefined
    return {
      BANK: todayWalletBalances.channels.BANK.saldoAkhir,
      ewallet: todayWalletBalances.channels.ewallet.saldoAkhir,
      BANK_2: todayWalletBalances.channels.BANK_2.saldoAkhir,
      PPOB: todayWalletBalances.channels.PPOB.saldoAkhir,
      PPOB_2: todayWalletBalances.channels.PPOB_2.saldoAkhir,
    }
  }, [walletModeEnabled, todayWalletBalances])

  const todayWalletDeltas = sumWalletCashAndBankDeltas(todayTransactions)

  // Saldo Laci Kasir (Cumulative Calculation)
  const totalSaldoKas = kasModal + penjualanDigital + totalAksesoris + totalAdmin - totalTarik + penjualanVoucherTunai + penjualanPosTunai - todayWalletDeltas.laciOutDelta;

  const totalSaldoBank = todayTransactions
    .filter(t => t.kategori === 'Isi Saldo Bank')
    .reduce((s, t) => s + t.nominal, 0)

  return (
    <div className={cn("app-container", `theme-${theme}`, screenSize !== 'auto' && screenSize)}>
      {appMode === 'PAKET_DATA' ? (
         <div className="absolute inset-0 overflow-y-auto overflow-x-hidden w-full max-w-full bg-slate-50 dark:bg-slate-900 flex flex-col animate-in fade-in duration-300">
            <PaketDataView
              active={true}
              isPc={screenSize === 'pc'}
              screenSize={screenSize}
              setActiveView={(v) => {
                setAppMode('BRILINK')
                setActiveView(v)
              }}
              onResetAppMode={() => setAppMode('BRILINK')}
              onOpenSidePanel={() => setIsSidePanelOpen(true)}
              showToast={showToast}
              onConfirm={handleConfirm}
              activeStoreId={activeRole === 'owner' ? (pantauStoreId !== 'all' ? pantauStoreId : activeStoreId) : activeStoreId}
              storeName={storeName}
              storeSubtext={storeSubtext}
              storePhoto={storePhoto}
              kasirName={account?.name}
              kasirUsername={username}
              googleUid={googleUid}
              kasirRole={activeRole}
              kasirList={kasirList}
              filterKasir={filterKasir}
              setFilterKasir={setFilterKasir}
              pantauStoreId={pantauStoreId}
              setPantauStoreId={setPantauStoreId}
              stores={stores}
            />
            <SidePanel 
              isOpen={isSidePanelOpen}
              setIsOpen={setIsSidePanelOpen}
              theme={theme}
              setTheme={setTheme}
              screenSize={screenSize}
              setScreenSize={setScreenSize}
              appMode={appMode}
              setAppMode={setAppMode}
              jamAbsen={todayAbsen}
              kasirName={account?.name}
              storeName={storeName}
              storeSubtext={storeSubtext}
            />
         </div>
      ) : appMode === 'POS' ? (
         <div className="absolute inset-0 overflow-y-auto overflow-x-hidden w-full max-w-full bg-[#F7F7F7] dark:bg-slate-900 pb-24 flex flex-col animate-in fade-in duration-300">
            {activeView === 'view-laporan-pos' ? (
               <LaporanPosView storeId={activeStoreId} onBack={() => setActiveView('view-beranda')} />
            ) : (
            <PosKasirView 
              kasirName={account?.name}
              kasirRole={account?.role}
              storeName={storeName}
              storeSubtext={storeSubtext}
              storePhoto={storePhoto}
              dayName={new Date().toLocaleDateString('id-ID', { weekday: 'long' })}
              fullDate={new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
              clockStr={todayAbsen}
              storeId={activeStoreId}
              onBack={() => setIsSidePanelOpen(true)}
              onGoToLaporan={() => setActiveView('view-laporan-pos')}
            />
            )}
            <SidePanel 
              isOpen={isSidePanelOpen}
              setIsOpen={setIsSidePanelOpen}
              theme={theme}
              setTheme={setTheme}
              screenSize={screenSize}
              setScreenSize={setScreenSize}
              appMode={appMode}
              setAppMode={setAppMode}
              jamAbsen={todayAbsen}
              kasirName={account?.name}
              storeName={storeName}
              storeSubtext={storeSubtext}
            />
         </div>
      ) : (
        <>
          {screenSize === 'pc' && (
            <SidebarPC 
              activeView={activeView} 
              setActiveView={setActiveView} 
              storeName={storeName}
              storeSubtext={storeSubtext}
              storePhoto={storePhoto}
              kasirName={account?.name}
              kasirRole={activeRole || account?.role}
              setIsSidePanelOpen={setIsSidePanelOpen}
              onLogout={() => setShowLogoutConfirm(true)}
              stores={stores}
              currentStoreId={activeRole === 'owner' ? pantauStoreId : activeStoreId}
              onSwitchStore={handleSwitchStore}
              onExitStore={onExitStore || onLogout}
              kasirList={kasirList}
              filterKasir={filterKasir}
              setFilterKasir={setFilterKasir}
              onUpdateActiveCashier={onUpdateActiveCashier}
            />
          )}
      {screenSize === 'pc' ? (
        <div className="flex-1 flex gap-4 p-4 h-full bg-slate-50 dark:bg-slate-900 overflow-hidden fade-in modular-pc">
          


          {/* Right Column: Dynamic View Container */}
          <div className="flex-1 h-full relative rounded-[2rem] overflow-hidden shadow-xl ring-1 ring-slate-100 bg-white dark:bg-slate-800 dark:ring-slate-600 flex flex-col">
            {activeView !== 'view-akun' && activeView !== 'view-laporan' && activeView !== 'view-transaksi' && activeView !== 'view-beranda' && activeView !== 'view-input-transaksi' && activeView !== 'view-pos-kasir' && !activeView.startsWith('view-owner-') && (
              <div className="flex items-center justify-between px-4 py-2 bg-white dark:bg-slate-800 rounded-t-[2rem] shadow-md">
                <h2 className="text-lg font-black text-slate-800 dark:text-slate-200 capitalize">{(() => {
                  const titles: Record<string, string> = {
                    'view-beranda': 'Beranda',
                    'view-input-transaksi': 'Input Transaksi',
                    'view-pos-kasir': 'POS Kasir',
                    'view-laporan-pos': 'Laporan POS Kasir',
                    'view-transaksi': 'Riwayat',
                    'view-laporan': 'Laporan',
                    'view-akun': 'Pengaturan & Akun',
                    'view-isi-saldo': 'Isi Saldo & Modal',
                    'view-kasbon': 'Kasbon',
                    'view-kontak': 'Kontak',
                    'view-stok-voucher': 'Voucher',
                    'view-kalender': 'Kalender',
                    'view-nota': 'Nota',
                    'view-otomatis': 'Preset Otomatis',
                    'view-owner-monitor': 'Monitor Toko',
                    'view-owner-laporan': 'Profit & Laba Admin',
                    'view-owner-grafik': 'Grafik Penjualan',
                    'view-owner-performa': 'Performa Kasir',
                    'view-owner-absen': 'Absensi Karyawan',
                    'view-owner-izin': 'Izin Karyawan',
                    'view-owner-gaji': 'Penggajian',
                    'view-owner-backup': 'Backup & Restore',
                    'view-owner-saldo': 'Manajemen Saldo',
                    'view-owner-profit': 'Profit Keuntungan',
                    'view-owner-audit': 'Audit Laci Kasir'
                  };
                  return titles[activeView] || 'Dashboard';
                })()}</h2>
              </div>
            )}
            {(() => {
              switch (activeView) {
                case 'view-pos-kasir':
                  return (
                    <div className="h-full flex-1 flex flex-col bg-[#F7F7F7] dark:bg-slate-900 overflow-y-auto">
                      <PosKasirView 
                        kasirName={account?.name}
                        kasirRole={account?.role}
                        storeName={storeName}
                        storeSubtext={storeSubtext}
                        storePhoto={storePhoto}
                        dayName={new Date().toLocaleDateString('id-ID', { weekday: 'long' })}
                        fullDate={new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                        clockStr={todayAbsen}
                        storeId={targetStoreId}
                        onBack={() => setActiveView('view-beranda')}
                        onGoToLaporan={() => setActiveView('view-laporan-pos')}
                      />
                    </div>
                  );
                case 'view-laporan-pos':
                  return (
                    <div className="h-full flex-1 flex flex-col bg-[#F7F7F7] dark:bg-slate-900 overflow-y-auto">
                      <LaporanPosView 
                        storeId={targetStoreId} 
                        onBack={() => setActiveView('view-pos-kasir')} 
                      />
                    </div>
                  );
                case 'view-input-transaksi':
                  return (
                    <div className="h-full flex flex-col p-6 gap-6 bg-slate-50 dark:bg-slate-900 overflow-y-auto custom-scrollbar">
                      <div className="grid grid-cols-5 gap-4 shrink-0">
                        <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-700/50 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                            <i className="fa-solid fa-building-columns"></i>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Saldo Bank</p>
                            <p className="text-sm font-black text-slate-800 dark:text-white truncate mt-0.5" title={formatRupiah(totalSaldoBank)}>{formatRupiah(totalSaldoBank).replace(',00', '')}</p>
                          </div>
                        </div>
                        <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-700/50 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                            <i className="fa-solid fa-cash-register"></i>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Saldo Laci Kasir</p>
                            <p className="text-sm font-black text-slate-800 dark:text-white truncate mt-0.5" title={formatRupiah(totalSaldoKas)}>{formatRupiah(totalSaldoKas).replace(',00', '')}</p>
                          </div>
                        </div>
                        <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-700/50 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
                            <i className="fa-solid fa-mobile-screen"></i>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Total Digital</p>
                            <p className="text-sm font-black text-slate-800 dark:text-white truncate mt-0.5" title={formatRupiah(penjualanDigital)}>{formatRupiah(penjualanDigital).replace(',00', '')}</p>
                          </div>
                        </div>
                        <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-700/50 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                            <i className="fa-solid fa-money-bill-wave"></i>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Total Tarik Tunai</p>
                            <p className="text-sm font-black text-slate-800 dark:text-white truncate mt-0.5" title={formatRupiah(totalTarik)}>{formatRupiah(totalTarik).replace(',00', '')}</p>
                          </div>
                        </div>
                        <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-700/50 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                            <i className="fa-solid fa-headphones"></i>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Aksesoris</p>
                            <p className="text-sm font-black text-slate-800 dark:text-white truncate mt-0.5" title={formatRupiah(totalAksesoris)}>{formatRupiah(totalAksesoris).replace(',00', '')}</p>
                          </div>
                        </div>
                      </div>

                      <div className="flex gap-6 flex-1 min-h-0">
                        {/* Transaction Form (Left/Main side) */}
                        <div className="flex-[1.2] min-h-0 min-w-0 bg-white dark:bg-slate-800 rounded-[2rem] p-6 lg:p-8 shadow-xl ring-1 ring-slate-100 dark:ring-slate-700/50 flex flex-col relative overflow-hidden">
                          <div className="flex items-center justify-between mb-6 shrink-0">
                            <div className="flex items-center gap-3">
                              <div className="w-1.5 h-6 bg-blue-600 rounded-full"></div>
                              <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-widest">Input Transaksi Kasir</h3>
                            </div>
                            <button
                              onClick={() => setActiveView('view-beranda')}
                              className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all active:scale-95"
                            >
                              <i className="fa-solid fa-house text-[10px]"></i>
                              <span>Ke Beranda</span>
                            </button>
                          </div>
                          <div className="overflow-y-auto flex-1 pr-2 custom-scrollbar pb-6">
                            <TransactionForm 
                              onSave={handleSimpanTransaksi as any} isSaving={isSaving} presets={presets} activeStoreId={activeRole === 'owner' ? (pantauStoreId !== 'all' ? pantauStoreId : activeStoreId) : activeStoreId} adminRules={adminRules}
                              isOwner={activeRole === 'owner'}
                              walletMode={walletModeEnabled}
                              walletBalances={todayWalletChannelBalances}
                              onOpenWalletModal={() => {
                                if (walletModeEnabled) {
                                  setShowGlobalWalletModal(true)
                                } else {
                                  setActiveView('view-isi-saldo')
                                }
                              }}
                              lastTx={todayTransactions.find(t => !t.kategori.startsWith('Isi'))}
                              onOpenVoucherJualCepat={() => {
                                setActiveView('view-paket-data-quick-sale');
                              }}
                              onOpenRiwayatDetail={(tx) => {
                                setActiveView('view-transaksi');
                                setTimeout(() => {
                                  window.dispatchEvent(new CustomEvent('openRiwayatDetail', { detail: tx.id }));
                                }, 300);
                              }}
                              onOpenTeksOtomatis={() => {
                                sessionStorage.setItem('alphaPro_otomatis_return_view', activeView || 'view-input-transaksi');
                                sessionStorage.setItem('alphaPro_otomatis_tab', 'teks');
                                window.dispatchEvent(new CustomEvent('open-otomatis-tab', { detail: 'teks' }));
                                setActiveView('view-otomatis');
                              }}
                              onOpenClosingModal={() => {
                                setActiveView('view-laporan');
                                setJurnalModalTrigger(prev => prev + 1);
                              }}
                            />
                          </div>
                        </div>
                        
                        {/* Right Side: Summary Cards & Akses Cepat (Diperbesar ke samping kiri) */}
                        <div className="flex-1 flex flex-col gap-5 overflow-y-auto custom-scrollbar pr-2 pb-6 min-w-[360px] max-w-[480px]">
                          {/* Card Rekap Transaksi Hari Ini */}
                          <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-5 shadow-xl ring-1 ring-slate-100 dark:ring-slate-700/50 shrink-0">
                            <div className="flex items-center justify-between mb-3.5">
                              <div className="flex items-center gap-2">
                                <div className="w-1.5 h-4 bg-blue-600 rounded-full"></div>
                                <h3 className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider">Rekap Kasir Hari Ini</h3>
                              </div>
                              <span className="text-[8px] font-black px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/30 uppercase tracking-wider">
                                Live Stat
                              </span>
                            </div>

                            <div className="space-y-2.5">
                              {/* Total Transaksi */}
                              <div className="p-3 rounded-2xl bg-gradient-to-r from-blue-50/70 to-indigo-50/40 dark:from-blue-950/30 dark:to-indigo-950/20 border border-blue-100/80 dark:border-blue-900/40 flex items-center justify-between transition-all hover:shadow-xs">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/20 shrink-0">
                                    <i className="fa-solid fa-receipt text-xs"></i>
                                  </div>
                                  <div>
                                    <span className="text-[10px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-wider block">
                                      Transaksi
                                    </span>
                                    <span className="text-[9px] font-medium text-slate-400 dark:text-slate-500">
                                      Total nota tercatat hari ini
                                    </span>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <p className="text-lg font-black text-slate-900 dark:text-white tabular-nums leading-none">
                                    {todayTransactions.length}
                                    <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 ml-1">Trx</span>
                                  </p>
                                </div>
                              </div>

                              {/* Total Volume */}
                              <div className="p-3 rounded-2xl bg-gradient-to-r from-purple-50/70 to-indigo-50/40 dark:from-purple-950/30 dark:to-indigo-950/20 border border-purple-100/80 dark:border-purple-900/40 flex items-center justify-between transition-all hover:shadow-xs">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-sm shadow-purple-600/20 shrink-0">
                                    <i className="fa-solid fa-chart-line text-xs"></i>
                                  </div>
                                  <div>
                                    <span className="text-[10px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-wider block">
                                      Volume
                                    </span>
                                    <span className="text-[9px] font-medium text-slate-400 dark:text-slate-500">
                                      Perputaran uang bruto
                                    </span>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <p className="text-sm font-black text-slate-900 dark:text-white tabular-nums leading-none" title={formatRupiah(totalVolume)}>
                                    {formatRupiah(totalVolume)}
                                  </p>
                                </div>
                              </div>

                              {/* Profit (Laba Kasir) */}
                              <div className="p-3 rounded-2xl bg-gradient-to-r from-emerald-50/80 to-teal-50/40 dark:from-emerald-950/30 dark:to-teal-950/20 border border-emerald-100/80 dark:border-emerald-900/40 flex items-center justify-between transition-all hover:shadow-xs">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shadow-emerald-600/20 shrink-0">
                                    <i className="fa-solid fa-wallet text-xs"></i>
                                  </div>
                                  <div>
                                    <span className="text-[10px] font-black text-emerald-700 dark:text-emerald-400 uppercase tracking-wider block">
                                      Profit
                                    </span>
                                    <span className="text-[9px] font-medium text-emerald-600/80 dark:text-emerald-400/80">
                                      Keuntungan admin kasir
                                    </span>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <p className="text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums leading-none" title={formatRupiah(totalAdmin)}>
                                    +{formatRupiah(totalAdmin)}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Card Akses Cepat */}
                          <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-5 shadow-xl ring-1 ring-slate-100 dark:ring-slate-700/50 shrink-0">
                            <div className="flex items-center justify-between mb-3.5">
                              <div className="flex items-center gap-2">
                                <div className="w-1.5 h-4 bg-purple-600 rounded-full"></div>
                                <h3 className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider">Akses Cepat</h3>
                              </div>
                              <span className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Fitur Kasir</span>
                            </div>

                            <div className="space-y-2">
                              {[
                                { id: 'view-kasbon', label: 'KASBON', desc: 'Catat kasbon kasir & piutang pelanggan', icon: 'fa-file-invoice', color: 'from-blue-500 to-indigo-600', shadow: 'shadow-blue-500/20', hoverBorder: 'hover:border-blue-300 dark:hover:border-blue-800' },
                                { id: 'view-kontak', label: 'KONTAK', desc: 'Buku nomor HP & kontak pelanggan', icon: 'fa-address-book', color: 'from-emerald-500 to-teal-600', shadow: 'shadow-emerald-500/20', hoverBorder: 'hover:border-emerald-300 dark:hover:border-emerald-800' },
                                { id: 'view-paket-data', label: 'PAKET DATA', desc: 'Stok paket data & jual cepat QRIS', icon: 'fa-box-open', color: 'from-amber-500 to-orange-600', shadow: 'shadow-amber-500/20', hoverBorder: 'hover:border-amber-300 dark:hover:border-amber-800' },
                                { id: 'view-kalender', label: 'KALENDER', desc: 'Jadwal kerja & agenda pengingat toko', icon: 'fa-calendar-days', color: 'from-rose-500 to-red-600', shadow: 'shadow-rose-500/20', hoverBorder: 'hover:border-rose-300 dark:hover:border-rose-800' },
                                { id: 'view-nota', label: 'NOTA', desc: 'Cetak & buat struk nota belanja', icon: 'fa-receipt', color: 'from-purple-500 to-violet-600', shadow: 'shadow-purple-500/20', hoverBorder: 'hover:border-purple-300 dark:hover:border-purple-800' },
                              ].map((item) => (
                                <button 
                                  key={item.id} 
                                  onClick={() => setActiveView(item.id)} 
                                  className={cn(
                                    "w-full p-2.5 px-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700/50 hover:bg-white dark:hover:bg-slate-800/90 transition-all duration-200 flex items-center justify-between group active:scale-[0.98] shadow-xs cursor-pointer",
                                    item.hoverBorder,
                                    activeView === item.id ? "ring-2 ring-violet-500 bg-white dark:bg-slate-800" : ""
                                  )}
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div className={cn("w-8 h-8 rounded-lg bg-gradient-to-br flex items-center justify-center text-white shadow-sm shrink-0 transition-transform duration-200 group-hover:scale-105", item.color, item.shadow)}>
                                      <i className={cn("fa-solid text-xs", item.icon)}></i>
                                    </div>
                                    <div className="text-left min-w-0">
                                      <h4 className="text-[11px] font-black text-slate-800 dark:text-white uppercase tracking-wider group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                                        {item.label}
                                      </h4>
                                      <p className="text-[9px] font-medium text-slate-400 dark:text-slate-500 mt-0.5 leading-tight">
                                        {item.desc}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 group-hover:bg-blue-50 dark:group-hover:bg-blue-950/40 text-slate-400 group-hover:text-blue-600 flex items-center justify-center shrink-0 ml-2 transition-all">
                                    <i className="fa-solid fa-chevron-right text-[8px] group-hover:translate-x-0.5 transition-transform"></i>
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                case 'view-transaksi':
                  return (
                    <RiwayatView
                      active={true}
                      activeView={activeView}
                      isPc={screenSize === 'pc'}
                      setActiveView={setActiveView}
                      activeStoreId={activeRole === 'owner' ? (pantauStoreId !== 'all' ? pantauStoreId : activeStoreId) : activeStoreId}
                      transactions={displayTransactions}
                      filterTanggalMulai={filterTanggalMulai}
                      setFilterTanggalMulai={setFilterTanggalMulai}
                      filterTanggalAkhir={filterTanggalAkhir}
                      setFilterTanggalAkhir={setFilterTanggalAkhir}
                      filterPencarian={filterPencarian}
                      setFilterPencarian={setFilterPencarian}
                      filterKategori={filterKategori}
                      setFilterKategori={setFilterKategori}
                      activeSaldoFilter={activeSaldoFilter}
                      setActiveSaldoFilter={setActiveSaldoFilter}
                      kasirRole={activeRole}
                      filterKasir={filterKasir}
                      setFilterKasir={setFilterKasir}
                      kasirList={kasirList}
                      onEdit={handleStartEdit}
                      onDelete={handleDeleteTx}
                      storeName={storeName}
                      storeSubtext={storeSubtext}
                      storePhoto={storePhoto}
                      kasirName={account.name}
                      setIsSidePanelOpen={setIsSidePanelOpen}
                      stores={stores}
                      pantauStoreId={pantauStoreId}
                      setPantauStoreId={setPantauStoreId}
                    />
                  );
                case 'view-laporan':
                  return (
                    <LaporanView
                      active={true}
                      isPc={screenSize === 'pc'}
                      setActiveView={setActiveView}
                      saldoBank={dailyReport ? dailyReport.saldoBank : saldoBank}
                      totalPenjualan={dailyReport ? (dailyReport.penjualanDigital + dailyReport.totalAksesoris) : totalPenjualan}
                      transactions={displayTransactions.filter(t => t.timestamp.startsWith(filterTanggalLaporan))}
                      allTransactions={displayTransactions}
                      totalTarik={dailyReport ? dailyReport.totalTarik : totalTarik}
                      totalAdmin={dailyReport ? dailyReport.totalAdmin : totalAdmin}
                      totalAksesoris={dailyReport ? dailyReport.totalAksesoris : totalAksesoris}
                      totalVolume={totalVolume}
                      totalSaldoKas={dailyReport ? dailyReport.totalSaldoKas : totalSaldoKas}
                      penjualanDigital={dailyReport ? dailyReport.penjualanDigital : penjualanDigital}
                      kasModal={dailyReport ? dailyReport.kasModal : kasModal}
                      kasLainnya={dailyReport ? dailyReport.kasLainnya : kasLainnya}
                      kasirRole={activeRole}
                      filterKasir={filterKasir}
                      setFilterKasir={setFilterKasir}
                      filterTanggal={filterTanggalLaporan}
                      setFilterTanggal={setFilterTanggalLaporan}
                      saldoReal={filterTanggalLaporan === todayISO ? totalSaldoReal : displayTransactions.filter(t => t.timestamp.startsWith(filterTanggalLaporan) && t.kategori === 'Isi Saldo Real Aplikasi').reduce((s, t) => s + t.nominal, 0)}
                      onUpdateSaldoReal={handleSimpanSaldoRealAplikasi}
                      isSaving={isSaving}
                      onEdit={handleStartEdit}
                      onDelete={handleDeleteTx}
                      kasirList={kasirList}
                      storeName={storeName}
                      storeSubtext={storeSubtext}
                      storePhoto={storePhoto}
                      kasirName={account.name}
                      currentUsername={username}
                      setIsSidePanelOpen={setIsSidePanelOpen}
                      activeStoreId={activeRole === 'owner' ? (pantauStoreId !== 'all' ? pantauStoreId : activeStoreId) : activeStoreId}
                      openJurnalModal={jurnalModalTrigger}
                      stores={stores}
                      pantauStoreId={pantauStoreId}
                      setPantauStoreId={setPantauStoreId}
                      financialSettings={financialSettings}
                    />
                  );
                case 'view-akun':
                case 'view-akun-karyawan':
                  return (
                    <AkunView
                      active={true}
                      isPc={screenSize === 'pc'}
                      setActiveView={setActiveView}
                      kasirName={account.name}
                      kasirRole={activeRole}
                      googleEmail={googleEmail}
                      googleUid={googleUid}
                      stores={stores}
                      onLogout={onLogout}
                      onUploadToCloud={handleUploadToCloud}
                      onDownloadFromCloud={handleDownloadFromCloud}
                      onRequestLogout={() => setShowLogoutConfirm(true)}
                      runningTexts={runningTexts}
                      mainAnnouncement={mainAnnouncement}
                      onSaveRunningTexts={saveRunningTexts}
                      onSaveMainAnnouncement={saveMainAnnouncement}
                      promoBanners={promoBanners}
                      onSavePromoBanners={savePromoBanners}
                      storeName={storeName}
                      storeSubtext={storeSubtext}
                      storePhoto={storePhoto}
                      onSaveStoreName={saveStoreName}
                      onSaveStoreSubtext={saveStoreSubtext}
                      onSaveStorePhoto={saveStorePhoto}
                      setIsSidePanelOpen={setIsSidePanelOpen}
                      onConfirm={handleConfirm}
                      currentUsername={username}
                      kasirList={kasirList}
                      onSaveCashierSelf={handleSaveCashierSelf}
                      activeStoreId={activeRole === 'owner' ? (pantauStoreId !== 'all' ? pantauStoreId : activeStoreId) : activeStoreId}
                      transactions={transactions}
                      forceTab={activeView === 'view-akun-karyawan' ? 'karyawan' : undefined}
                      absensiList={absensi}
                      financialSettings={financialSettings}
                      onSaveFinancial={saveFinancial}
                    />
                  );
                case 'view-isi-saldo':
                  return (
                    <IsiSaldoView
                      active={true}
                      isPc={screenSize === 'pc'}
                      setActiveView={setActiveView}
                      isiJenis={isiJenis}
                      setIsiJenis={setIsiJenis}
                      isiNominal={isiNominal}
                      setIsiNominal={setIsiNominal}
                      isiKeterangan={isiKeterangan}
                      setIsiKeterangan={setIsiKeterangan}
                      handleSimpanIsiSaldo={handleSimpanIsiSaldo}
                      onSimpanPindahSaldo={handleSimpanPindahSaldo}
                      onSimpanAmbilTunaiOwner={handleSimpanAmbilTunaiOwner}
                      onSimpanSaldoAwalBatch={handleSimpanSaldoAwalBatch}
                      googleUid={googleUid}
                      onToggleWalletMode={handleToggleWalletMode}
                      isAllStoreSelected={(targetStoreId !== 'all' ? targetStoreId : activeStoreId) === 'all'}
                      transactions={todayTransactions}
                      financialSettings={financialSettings}
                      penjualanVoucherTunai={penjualanVoucherTunai}
                      penjualanPaketDataQris={penjualanPaketDataQris}
                      penjualanPosTunai={penjualanPosTunai}
                      penjualanPosQris={penjualanPosQris}
                      isSaving={isSaving}
                      showToast={showToast}
                      storeName={storeName}
                      storeSubtext={storeSubtext}
                      storePhoto={storePhoto}
                      kasirName={account.name}
                      kasirRole={activeRole}
                      filterKasir={filterKasir}
                      setFilterKasir={setFilterKasir}
                      kasirList={kasirList}
                      activeStoreId={targetStoreId !== 'all' ? targetStoreId : activeStoreId}
                      setIsSidePanelOpen={setIsSidePanelOpen}
                      pendingOperkan={pendingOperkan}
                      currentUsername={username}
                      onTerimaOperkan={handleTerimaOperkan}
                    />
                  );
                case 'view-kasbon':
                  return <KasbonView active={true} isPc={screenSize === 'pc'} setActiveView={setActiveView} kasirName={account.name} showToast={showToast} onConfirm={handleConfirm} activeStoreId={targetStoreId} />;
                case 'view-kontak':
                  return <KontakView active={true} isPc={screenSize === 'pc'} setActiveView={setActiveView} kasirName={account.name} showToast={showToast} onConfirm={handleConfirm} activeStoreId={targetStoreId} />;
                case 'view-stok-voucher':
                  return <VoucherView active={true} isPc={screenSize === 'pc'} setActiveView={setActiveView} showToast={showToast} onConfirm={handleConfirm} activeStoreId={targetStoreId} kasirRole={activeRole} kasirName={account.name} googleUid={googleUid} currentUsername={username} kasirList={kasirList} externalSearchQuery={botSearchQuery} externalTab={botActiveTab} />;
                case 'view-kalender':
                  return <KalenderView active={true} isPc={screenSize === 'pc'} setActiveView={setActiveView} showToast={showToast} onConfirm={handleConfirm} />;
                case 'view-nota':
                  return <NotaView active={true} isPc={screenSize === 'pc'} setActiveView={setActiveView} showToast={showToast} onConfirm={handleConfirm} storeName={storeName} storeSubtext={storeSubtext} kasirName={account.name} />;
                case 'view-otomatis':
                  return (
                    <OtomatisView
                      active={true}
                      isPc={screenSize === 'pc'}
                      setActiveView={setActiveView}
                      showToast={showToast}
                      presets={presets}
                      setPresets={savePresets}
                      adminRules={adminRules}
                      setAdminRules={saveAdminRules}
                      storeName={storeName}
                      storeSubtext={storeSubtext}
                      storePhoto={storePhoto}
                      kasirName={account.name}
                      kasirRole={activeRole}
                      setIsSidePanelOpen={setIsSidePanelOpen}
                      onConfirm={handleConfirm}
                      activeStoreId={activeRole === 'owner' ? (pantauStoreId !== 'all' ? pantauStoreId : activeStoreId) : activeStoreId}
                    />
                  );
                case 'view-owner-performa':
                  return (
                    <PerformaKasirView
                      active={true}
                      isPc={screenSize === 'pc'}
                      setActiveView={setActiveView}
                      transactions={storeFilteredTransactions}
                      kasirList={kasirList}
                      storeName={storeName}
                      storePhoto={storePhoto}
                      storeSubtext={storeSubtext}
                      kasirName={account.name}
                      kasirRole={activeRole}
                      googleUid={googleUid}
                      targetStoreId={targetStoreId}
                    />
                  );
                case 'view-owner-paket-data':
                  return (
                    <PaketDataView
                      active={true}
                      isPc={true}
                      screenSize={screenSize}
                      setActiveView={setActiveView}
                      onResetAppMode={() => setAppMode('BRILINK')}
                      onOpenSidePanel={() => setIsSidePanelOpen(true)}
                      showToast={showToast}
                      onConfirm={handleConfirm}
                      activeStoreId={targetStoreId}
                      storeName={storeName}
                      storeSubtext={storeSubtext}
                      storePhoto={storePhoto}
                      kasirName={account.name}
                      kasirUsername={username}
                      googleUid={googleUid}
                      kasirRole={activeRole}
                      kasirList={kasirList}
                      filterKasir={filterKasir}
                      setFilterKasir={setFilterKasir}
                      pantauStoreId={pantauStoreId}
                      setPantauStoreId={setPantauStoreId}
                      stores={stores}
                    />
                  );
                case 'view-beranda':
                case 'view-owner-monitor':
                case 'view-owner-laporan':
                case 'view-owner-grafik':
                case 'view-owner-absen':
                case 'view-owner-izin':
                case 'view-owner-gaji':
                case 'view-owner-backup':
                case 'view-owner-saldo':
                case 'view-owner-profit':
                case 'view-owner-audit':
                  return (
                    <BerandaView
                      active={true}
                      activeView={activeView}
                      setIsSidePanelOpen={setIsSidePanelOpen}
                      setActiveView={setActiveView}
                      saldoBank={saldoBank}
                      totalPenjualan={totalPenjualan}
                      lastTx={todayTransactions.find(t => !t.kategori.startsWith('Isi'))}
                      handleSimpanTransaksi={handleSimpanTransaksi as any}
                      handleSimpanIsiSaldo={handleSimpanIsiSaldo}
                      onSimpanPindahSaldo={handleSimpanPindahSaldo}
                      handleSyncPast30Days={() => setSyncPast30Days(true)}
                      transactions={todayTransactions}
                      allTransactions={activeRole === 'owner' ? storeFilteredTransactions : displayTransactions}
                      isSaving={isSaving}
                      totalAdmin={totalAdmin}
                      totalVolume={totalVolume}
                      totalAksesoris={totalAksesoris}
                      totalTarik={totalTarik}
                      setFilterTanggal={setFilterTanggalLaporan}
                      totalSaldoKas={totalSaldoKas}
                      penjualanDigital={penjualanDigital}
                      penjualanVoucherTunai={penjualanVoucherTunai}
                      penjualanPaketDataQris={penjualanPaketDataQris}
                      penjualanPosTunai={penjualanPosTunai}
                      penjualanPosQris={penjualanPosQris}
                      kasModal={kasModal}
                      kasirName={account.name}
                      kasirRole={activeRole}
                      filterKasir={filterKasir}
                      setFilterKasir={setFilterKasir}
                      onLogout={onLogout}
                      kasirList={kasirList}
                      refreshKasirList={refreshKasirList}
                      jamAbsen={todayAbsen}
                      absensiList={absensi}
                      userId={googleUid}
                      runningTexts={runningTexts}
                      mainAnnouncement={mainAnnouncement}
                      storeName={storeName}
                      storeSubtext={storeSubtext}
                      storePhoto={storePhoto}
                      handleOwnerTambahModal={handleOwnerTambahModal}
                      kasLainnya={kasLainnya}
                      totalKhusus={totalKhusus}
                      totalNonTunai={totalNonTunai}
                      totalAdminDalam={totalAdminDalam}
                      username={username}
                      showToast={showToast}
                      onConfirm={handleConfirm}
                      presets={presets}
                      adminRules={adminRules}
                      activeStoreId={activeStoreId}
                      pantauStoreId={pantauStoreId}
                      setPantauStoreId={setPantauStoreId}
                      stores={stores}
                      isPc={screenSize === 'pc'}
                      googleEmail={googleEmail}
                      onUploadToCloud={handleUploadToCloud}
                      onDownloadFromCloud={handleDownloadFromCloud}
                      gajiBonusList={gajiBonusList}
                      fetchGajiBonus={fetchGajiBonus}
                      financialSettings={financialSettings}
                      onSaveFinancial={saveFinancial}
                      onSaveCashierSelf={handleSaveCashierSelf}
                      onJurnalClick={() => setJurnalModalTrigger(prev => prev + 1)}
                    />
                  );
                default:
                  return null;
              }
            })()}
          </div>
        </div>
      ) : (
        <>
          <BerandaView 
            active={activeView === 'view-beranda' || activeView === 'view-pos-kasir' || isOwnerView} 
            activeView={activeView}
            userId={googleUid}
            setIsSidePanelOpen={setIsSidePanelOpen}
            setActiveView={setActiveView}
            saldoBank={saldoBank}
            totalPenjualan={totalPenjualan}
            lastTx={todayTransactions.find(t => !t.kategori.startsWith('Isi'))}
            handleSimpanTransaksi={handleSimpanTransaksi as any}
            handleSimpanIsiSaldo={handleSimpanIsiSaldo}
            onSimpanPindahSaldo={handleSimpanPindahSaldo}
            handleSyncPast30Days={() => setSyncPast30Days(true)}
            transactions={todayTransactions}
            allTransactions={activeRole === 'owner' ? storeFilteredTransactions : displayTransactions}
            isSaving={isSaving}
            totalAdmin={totalAdmin}
            totalVolume={totalVolume}
            totalAksesoris={totalAksesoris}
            totalTarik={totalTarik}
            setFilterTanggal={setFilterTanggalLaporan}
            totalSaldoKas={totalSaldoKas}
            penjualanDigital={penjualanDigital}
            penjualanVoucherTunai={penjualanVoucherTunai}
            penjualanPaketDataQris={penjualanPaketDataQris}
            penjualanPosTunai={penjualanPosTunai}
            penjualanPosQris={penjualanPosQris}
            kasModal={kasModal}
            kasirName={account.name}
            kasirRole={activeRole}
            filterKasir={filterKasir}
            setFilterKasir={setFilterKasir}
            onLogout={onLogout}
            kasirList={kasirList}
            refreshKasirList={refreshKasirList}
            jamAbsen={todayAbsen}
            absensiList={absensi}
            runningTexts={runningTexts}
            mainAnnouncement={mainAnnouncement}
            storeName={storeName}
            storeSubtext={storeSubtext}
            storePhoto={storePhoto}
            handleOwnerTambahModal={handleOwnerTambahModal}
            kasLainnya={kasLainnya}
            totalKhusus={totalKhusus}
            totalNonTunai={totalNonTunai}
            totalAdminDalam={totalAdminDalam}
            username={username}
            showToast={showToast}
            onConfirm={handleConfirm}
            presets={presets}
            adminRules={adminRules}
            activeStoreId={activeStoreId}
            pantauStoreId={pantauStoreId}
            setPantauStoreId={setPantauStoreId}
            stores={stores}
            googleEmail={googleEmail}
            onUploadToCloud={handleUploadToCloud}
            onDownloadFromCloud={handleDownloadFromCloud}
            gajiBonusList={gajiBonusList}
            fetchGajiBonus={fetchGajiBonus}
            financialSettings={financialSettings}
            onSaveFinancial={saveFinancial}
            onSaveCashierSelf={handleSaveCashierSelf}
            onJurnalClick={() => setJurnalModalTrigger(prev => prev + 1)}
          />

          <RiwayatView 
            active={activeView === 'view-transaksi'}
            setActiveView={setActiveView}
            activeStoreId={activeRole === 'owner' ? (pantauStoreId !== 'all' ? pantauStoreId : activeStoreId) : activeStoreId}
            transactions={displayTransactions}
            filterTanggalMulai={filterTanggalMulai}
            setFilterTanggalMulai={setFilterTanggalMulai}
            filterTanggalAkhir={filterTanggalAkhir}
            setFilterTanggalAkhir={setFilterTanggalAkhir}
            filterPencarian={filterPencarian}
            setFilterPencarian={setFilterPencarian}
            filterKategori={filterKategori}
            setFilterKategori={setFilterKategori}
            activeSaldoFilter={activeSaldoFilter}
            setActiveSaldoFilter={setActiveSaldoFilter}
            kasirRole={activeRole}
            filterKasir={filterKasir}
            setFilterKasir={setFilterKasir}
            kasirList={kasirList}
            onEdit={handleStartEdit}
            onDelete={handleDeleteTx}
            storeName={storeName}
            storeSubtext={storeSubtext}
            storePhoto={storePhoto}
            kasirName={account.name}
            setIsSidePanelOpen={setIsSidePanelOpen}
            stores={stores}
            pantauStoreId={pantauStoreId}
            setPantauStoreId={setPantauStoreId}
          />

          <LaporanView 
            active={activeView === 'view-laporan'}
            setActiveView={setActiveView}
            saldoBank={dailyReport ? dailyReport.saldoBank : saldoBank}
            totalPenjualan={dailyReport ? (dailyReport.penjualanDigital + dailyReport.totalAksesoris) : totalPenjualan}
            transactions={displayTransactions.filter(t => t.timestamp.startsWith(filterTanggalLaporan))}
            allTransactions={displayTransactions}
            totalTarik={dailyReport ? dailyReport.totalTarik : totalTarik}
            totalAdmin={dailyReport ? dailyReport.totalAdmin : totalAdmin}
            totalAksesoris={dailyReport ? dailyReport.totalAksesoris : totalAksesoris}
            totalVolume={totalVolume}
            totalSaldoKas={dailyReport ? dailyReport.totalSaldoKas : totalSaldoKas}
            penjualanDigital={dailyReport ? dailyReport.penjualanDigital : penjualanDigital}
            kasModal={dailyReport ? dailyReport.kasModal : kasModal}
            kasLainnya={dailyReport ? dailyReport.kasLainnya : kasLainnya}
            kasirRole={activeRole}
            filterKasir={filterKasir}
            setFilterKasir={setFilterKasir}
            filterTanggal={filterTanggalLaporan}
            setFilterTanggal={setFilterTanggalLaporan}
            saldoReal={
              filterTanggalLaporan === todayISO 
                ? displayTransactions.filter(t => t.timestamp.startsWith(todayISO) && t.kategori === 'Isi Saldo Real Aplikasi').reduce((s, t) => s + t.nominal, 0)
                : displayTransactions
                    .filter(t => t.timestamp.startsWith(filterTanggalLaporan) && t.kategori === 'Isi Saldo Real Aplikasi')
                    .reduce((s, t) => s + t.nominal, 0)
            }
            onUpdateSaldoReal={handleSimpanSaldoRealAplikasi}
            isSaving={isSaving}
            onEdit={handleStartEdit}
            onDelete={handleDeleteTx}
            kasirList={kasirList}
            storeName={storeName}
            storeSubtext={storeSubtext}
            storePhoto={storePhoto}
            kasirName={account.name}
            currentUsername={username}
            setIsSidePanelOpen={setIsSidePanelOpen}
            activeStoreId={activeRole === 'owner' ? (pantauStoreId !== 'all' ? pantauStoreId : activeStoreId) : activeStoreId}
            openJurnalModal={jurnalModalTrigger}
            stores={stores}
            pantauStoreId={pantauStoreId}
            setPantauStoreId={setPantauStoreId}
            financialSettings={financialSettings}
          />

          <AkunView 
            active={activeView === 'view-akun' || activeView === 'view-akun-karyawan'} 
            setActiveView={setActiveView}
            kasirName={account.name}
            kasirRole={activeRole}
            googleEmail={googleEmail}
            googleUid={googleUid}
            stores={stores}
            onLogout={onLogout}
            onUploadToCloud={handleUploadToCloud}
            onDownloadFromCloud={handleDownloadFromCloud}
            onRequestLogout={() => setShowLogoutConfirm(true)}
            runningTexts={runningTexts}
            mainAnnouncement={mainAnnouncement}
            onSaveRunningTexts={saveRunningTexts}
            onSaveMainAnnouncement={saveMainAnnouncement}
            promoBanners={promoBanners}
            onSavePromoBanners={savePromoBanners}
            storeName={storeName}
            storeSubtext={storeSubtext}
            storePhoto={storePhoto}
            onSaveStoreName={saveStoreName}
            onSaveStoreSubtext={saveStoreSubtext}
            onSaveStorePhoto={saveStorePhoto}
            setIsSidePanelOpen={setIsSidePanelOpen}
            onConfirm={handleConfirm}
            currentUsername={username}
            kasirList={kasirList}
            onSaveCashierSelf={handleSaveCashierSelf}
            activeStoreId={activeRole === 'owner' ? (pantauStoreId !== 'all' ? pantauStoreId : activeStoreId) : activeStoreId}
            transactions={transactions}
            forceTab={activeView === 'view-akun-karyawan' ? 'karyawan' : undefined}
            absensiList={absensi}
            financialSettings={financialSettings}
            onSaveFinancial={saveFinancial}
          />

          <IsiSaldoView 
            active={activeView === 'view-isi-saldo'}
            setActiveView={setActiveView}
            isiJenis={isiJenis}
            setIsiJenis={setIsiJenis}
            isiNominal={isiNominal}
            setIsiNominal={setIsiNominal}
            isiKeterangan={isiKeterangan}
            setIsiKeterangan={setIsiKeterangan}
            handleSimpanIsiSaldo={handleSimpanIsiSaldo}
            onSimpanPindahSaldo={handleSimpanPindahSaldo}
            onSimpanAmbilTunaiOwner={handleSimpanAmbilTunaiOwner}
            onSimpanSaldoAwalBatch={handleSimpanSaldoAwalBatch}
            googleUid={googleUid}
            onToggleWalletMode={handleToggleWalletMode}
            isAllStoreSelected={(targetStoreId !== 'all' ? targetStoreId : activeStoreId) === 'all'}
            transactions={todayTransactions}
            financialSettings={financialSettings}
            penjualanVoucherTunai={penjualanVoucherTunai}
            penjualanPaketDataQris={penjualanPaketDataQris}
            penjualanPosTunai={penjualanPosTunai}
            penjualanPosQris={penjualanPosQris}
            isSaving={isSaving}
            showToast={showToast}
            storeName={storeName}
            storeSubtext={storeSubtext}
            storePhoto={storePhoto}
            kasirName={account.name}
            kasirRole={activeRole}
            filterKasir={filterKasir}
            setFilterKasir={setFilterKasir}
            kasirList={kasirList}
            activeStoreId={targetStoreId !== 'all' ? targetStoreId : activeStoreId}
            setIsSidePanelOpen={setIsSidePanelOpen}
            pendingOperkan={pendingOperkan}
            currentUsername={username}
            onTerimaOperkan={handleTerimaOperkan}
          />

          <KasbonView active={activeView === 'view-kasbon'} setActiveView={setActiveView} kasirName={account.name} showToast={showToast} onConfirm={handleConfirm} activeStoreId={targetStoreId} />
          <KontakView active={activeView === 'view-kontak'} setActiveView={setActiveView} kasirName={account.name} showToast={showToast} onConfirm={handleConfirm} activeStoreId={targetStoreId} />
          <VoucherView active={activeView === 'view-stok-voucher'} isPc={false} setActiveView={setActiveView} showToast={showToast} onConfirm={handleConfirm} activeStoreId={targetStoreId} kasirRole={activeRole} kasirName={account.name} googleUid={googleUid} currentUsername={username} kasirList={kasirList} externalSearchQuery={botSearchQuery} externalTab={botActiveTab} />
          <PaketDataView active={activeView === 'view-owner-paket-data'} isPc={false} screenSize={screenSize} setActiveView={setActiveView} onResetAppMode={() => setAppMode('BRILINK')} onOpenSidePanel={() => setIsSidePanelOpen(true)} showToast={showToast} onConfirm={handleConfirm} activeStoreId={targetStoreId} storeName={storeName} storeSubtext={storeSubtext} storePhoto={storePhoto} kasirName={account.name} kasirUsername={username} googleUid={googleUid} kasirRole={activeRole} kasirList={kasirList} filterKasir={filterKasir} setFilterKasir={setFilterKasir} pantauStoreId={pantauStoreId} setPantauStoreId={setPantauStoreId} stores={stores} />
          <KalenderView active={activeView === 'view-kalender'} setActiveView={setActiveView} showToast={showToast} onConfirm={handleConfirm} />
          <NotaView active={activeView === 'view-nota'} setActiveView={setActiveView} showToast={showToast} onConfirm={handleConfirm} storeName={storeName} storeSubtext={storeSubtext} kasirName={account.name} />
          <OtomatisView 
            active={activeView === 'view-otomatis'} 
            setActiveView={setActiveView} 
            showToast={showToast} 
            presets={presets}
            setPresets={savePresets}
            adminRules={adminRules}
            setAdminRules={saveAdminRules}
            storeName={storeName}
            storeSubtext={storeSubtext}
            storePhoto={storePhoto}
            kasirName={account.name}
            kasirRole={activeRole}
            setIsSidePanelOpen={setIsSidePanelOpen}
            onConfirm={handleConfirm}
            activeStoreId={activeRole === 'owner' ? (pantauStoreId !== 'all' ? pantauStoreId : activeStoreId) : activeStoreId}
          />

          <PerformaKasirView
            active={activeView === 'view-owner-performa'}
            isPc={false}
            setActiveView={setActiveView}
            transactions={storeFilteredTransactions}
            kasirList={kasirList}
            storeName={storeName}
            storePhoto={storePhoto}
            storeSubtext={storeSubtext}
            kasirName={account.name}
            kasirRole={activeRole}
            googleUid={googleUid}
            targetStoreId={targetStoreId}
          />

          {activeView === 'view-input-transaksi' && (
            <div className="absolute inset-0 overflow-y-auto bg-slate-50 dark:bg-slate-900 pb-48 animate-in fade-in duration-300">
              <GlobalHeader 
                storePhoto={storePhoto}
                storeName={storeName}
                storeSubtext={storeSubtext}
                kasirName={account.name}
                kasirRole={activeRole}
                onMenuClick={() => setIsSidePanelOpen(true)}
                compactMode={true}
                extraBgPadding={true}
              />

              {/* Pure Promo Banner Slider (1 - 5 Foto Promosi Tanpa Teks) */}
              <PromoBannerSlider 
                banners={promoBanners} 
                onGoToSettings={() => setActiveView('view-akun')} 
                isOwner={activeRole === 'owner'} 
                onSaveBanners={savePromoBanners}
                activeStoreId={activeStoreId}
              />

              <div className="px-1.5 mt-1.5 pb-24 relative z-10">
                <TransactionForm 
                  onSave={handleSimpanTransaksi as any} 
                  isSaving={isSaving} 
                  presets={presets} 
                  activeStoreId={activeRole === 'owner' ? (pantauStoreId !== 'all' ? pantauStoreId : activeStoreId) : activeStoreId} 
                  adminRules={adminRules}
                  isOwner={activeRole === 'owner'}
                  walletMode={walletModeEnabled}
                  walletBalances={todayWalletChannelBalances}
                  onOpenWalletModal={() => {
                    if (walletModeEnabled) {
                      setShowGlobalWalletModal(true)
                    } else {
                      setActiveView('view-isi-saldo')
                    }
                  }}
                  lastTx={todayTransactions.find(t => !t.kategori.startsWith('Isi'))}
                  onOpenVoucherJualCepat={() => {
                    setActiveView('view-paket-data-quick-sale');
                  }}
                  onOpenRiwayatDetail={(tx) => {
                    setActiveView('view-transaksi');
                    setTimeout(() => {
                      window.dispatchEvent(new CustomEvent('openRiwayatDetail', { detail: tx.id }));
                    }, 300);
                  }}
                  onOpenTeksOtomatis={() => {
                    sessionStorage.setItem('alphaPro_otomatis_return_view', activeView || 'view-input-transaksi');
                    sessionStorage.setItem('alphaPro_otomatis_tab', 'teks');
                    window.dispatchEvent(new CustomEvent('open-otomatis-tab', { detail: 'teks' }));
                    setActiveView('view-otomatis');
                  }}
                  onOpenClosingModal={() => {
                    setActiveView('view-laporan');
                    setJurnalModalTrigger(prev => prev + 1);
                  }}
                />
            </div>
          </div>
          )}

          {activeView !== 'view-stok-voucher' && activeView !== 'view-owner-paket-data' && (
            <Navigation activeView={activeView} setActiveView={setActiveView} />
          )}
        </>
      )}

      <SidePanel 
        isOpen={isSidePanelOpen}
        setIsOpen={setIsSidePanelOpen}
        theme={theme}
        setTheme={setTheme}
        screenSize={screenSize}
        setScreenSize={setScreenSize}
        appMode={appMode}
        setAppMode={setAppMode}
        jamAbsen={todayAbsen}
        kasirName={account.name}
        storeName={storeName}
        storeSubtext={storeSubtext}
      />


      {/* Edit Modal */}
      {editingTx && (() => {
        const isSaldoEdit = editingTx.kategori.includes('Isi ');
        
        return (
          <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-end justify-center sm:items-center p-4">
            <div className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl animate-in slide-in-from-bottom duration-300">
              <div className="flex justify-between items-center mb-6">
                <h3 className="font-black text-xs uppercase tracking-widest text-blue-800">
                  <i className="fa-solid fa-pen-to-square mr-2"></i> Edit {isSaldoEdit ? 'Saldo' : 'Transaksi'}
                </h3>
                <button onClick={() => setEditingTx(null)} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-all">
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              <div className="space-y-4 mb-6">
                {/* Tanda Mata (Original Data) */}
                <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 flex items-start gap-3">
                  <i className="fa-solid fa-eye text-slate-400 mt-0.5"></i>
                  <div>
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Data Asli Sebelum Diedit</p>
                    <p className="text-[11px] font-bold text-slate-600 leading-tight">
                      {editingTx.kategori} • {formatRupiah(editingTx.nominal).replace(',00', '')}
                      {!isSaldoEdit && editingTx.adminFee > 0 && ` • Admin: ${formatRupiah(editingTx.adminFee).replace(',00', '')}`}
                    </p>
                    <p className="text-[10px] text-slate-500 italic mt-1">"{editingTx.keterangan || '-'}"</p>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-black text-gray-400 uppercase ml-1 mb-1 block tracking-tighter">Kategori</label>
                  <div className="relative">
                    <select 
                      value={editKategori} 
                      onChange={e => setEditKategori(e.target.value)}
                      onKeyDown={(e) => handleEditKeyDown(e, editNominalRef)}
                      className="form-input-modern w-full appearance-none pr-8"
                    >
                      {isSaldoEdit ? (
                        <>
                          <option value="Isi Saldo Bank">Isi Saldo Bank</option>
                          <option value="Isi Modal Tunai Kasir">Isi Modal Tunai Kasir</option>
                          <option value="Isi Saldo Real Aplikasi">Isi Saldo Real Aplikasi</option>
                        </>
                      ) : (
                        <>
                          <option value="Transfer Bank">Transfer Bank</option>
                          <option value="DANA">DANA</option>
                          <option value="FLIP">FLIP</option>
                          <option value="Order Kuota">Order Kuota</option>
                          <option value="Tarik Tunai">Tarik Tunai</option>
                          <option value="Aksesoris">Aksesoris</option>
                        </>
                      )}
                    </select>
                    <i className="fa-solid fa-chevron-down absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 pointer-events-none"></i>
                  </div>
                </div>

                <div className={cn("grid gap-3", isSaldoEdit ? "grid-cols-1" : "grid-cols-2")}>
                  <div>
                    <label className="text-[10px] font-black text-gray-400 uppercase ml-1 mb-1 block tracking-tighter">
                      {editKategori === 'Order Kuota' ? 'MODAL' : 'Nominal'}
                    </label>
                    <input 
                      ref={editNominalRef}
                      value={editNominal} 
                      onChange={e => setEditNominal(formatInputRupiah(e.target.value))}
                      onKeyDown={(e) => handleEditKeyDown(e, isSaldoEdit ? editKeteranganRef : editAdminRef)}
                      className="form-input-modern w-full"
                    />
                  </div>
                  {!isSaldoEdit && (
                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase ml-1 mb-1 block tracking-tighter">
                        {editKategori === 'Order Kuota' ? 'JUAL' : 'Admin'}
                      </label>
                      <input 
                        ref={editAdminRef}
                        value={editAdmin} 
                        onChange={e => setEditAdmin(formatInputRupiah(e.target.value))}
                        onKeyDown={(e) => handleEditKeyDown(e, editKeteranganRef)}
                        className="form-input-modern w-full text-emerald-600"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-[10px] font-black text-gray-400 uppercase ml-1 mb-1 block tracking-tighter">Keterangan</label>
                  <textarea 
                    ref={editKeteranganRef}
                    value={editKeterangan} 
                    onChange={e => setEditKeterangan(e.target.value)}
                    rows={2}
                    onKeyDown={(e) => handleEditKeyDown(e, undefined, true)}
                    className="form-input-modern w-full resize-none"
                  />
                </div>
              </div>

              <button 
                onClick={handleSaveEdit}
                disabled={isSaving}
                className="w-full bg-blue-700 text-white font-black py-4 rounded-2xl text-xs shadow-lg shadow-blue-600/20 active:scale-95 transition-all flex items-center justify-center gap-2 uppercase tracking-widest disabled:opacity-70 disabled:scale-100"
              >
                {isSaving ? (
                  <i className="fa-solid fa-circle-notch fa-spin text-sm"></i>
                ) : (
                  <i className="fa-solid fa-check-circle"></i>
                )}
                {isSaving ? "SEDANG MENYIMPAN..." : "Simpan Perubahan"}
              </button>
            </div>
          </div>
        );
      })()}


      {/* Floating Success Notification */}
      {toast && (
        <div className="fixed bottom-24 left-0 right-0 z-[200] flex justify-center pointer-events-none animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="bg-emerald-600 text-white px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 border-2 border-white/20 backdrop-blur-md">
            <div className="w-5 h-5 bg-white text-emerald-600 rounded-full flex items-center justify-center shadow-inner">
              <i className="fa-solid fa-check text-[10px] font-black"></i>
            </div>
            <span className="font-black text-[10px] uppercase tracking-widest">{toast.message}</span>
          </div>
        </div>
      )}

      {/* Global Confirm Dialog */}
      {confirmDialog && confirmDialog.show && (() => {
        const isDangerous = confirmDialog.title.toUpperCase().includes('HAPUS') || confirmDialog.title.toUpperCase().includes('RESET');
        const iconClass = isDangerous ? "fa-solid fa-triangle-exclamation text-xl animate-pulse" : "fa-solid fa-circle-question text-xl";
        const accentBg = isDangerous ? "bg-rose-50 text-rose-600" : "bg-purple-50 text-purple-600";
        const primaryBtnBg = isDangerous 
          ? "bg-rose-600 hover:bg-rose-700 shadow-rose-200" 
          : "bg-purple-600 hover:bg-purple-700 shadow-purple-200";

        return (
          <div className="fixed inset-0 z-[300] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-300">
            <div className="bg-white rounded-[2rem] p-6 w-full max-w-[280px] shadow-2xl flex flex-col items-center text-center animate-in zoom-in-95 duration-300 border border-gray-100">
              <div className={cn("w-14 h-14 rounded-full flex items-center justify-center mb-3 shadow-inner", accentBg)}>
                <i className={iconClass}></i>
              </div>
              <h3 className="font-black text-[11px] uppercase tracking-widest text-gray-900 mb-1.5">{confirmDialog.title}</h3>
              <p className="text-[10px] font-bold text-gray-500 mb-5 leading-relaxed px-1">{confirmDialog.message}</p>
              <div className="flex gap-2 w-full">
                <button 
                  onClick={() => setConfirmDialog(null)}
                  className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest active:scale-95 transition-all border border-gray-200/50"
                >
                  Batal
                </button>
                <button 
                  onClick={() => { confirmDialog.onConfirm(); setConfirmDialog(null); }}
                  className={cn("flex-1 text-white py-3 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-md active:scale-95 transition-all", primaryBtnBg)}
                  style={{ color: '#ffffff' }}
                >
                  Ya, Lanjut
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Logout Confirmation Notif */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-[300] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-300">
          <div className="bg-white rounded-[2.5rem] p-6 w-full max-w-xs shadow-2xl flex flex-col items-center text-center animate-in zoom-in-95 duration-300">
            <div className="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center mb-4 shadow-inner">
              <i className="fa-solid fa-power-off text-2xl animate-pulse"></i>
            </div>
            <h3 className="font-black text-xs uppercase tracking-widest text-red-600 mb-2">KELUAR & SYNC</h3>
            {offlineQueueCount > 0 ? (
              <div className="mb-5 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-left">
                <div className="flex items-center gap-1.5 text-amber-800 font-black text-[11px] mb-1">
                  <i className="fa-solid fa-triangle-exclamation text-amber-600"></i>
                  <span>Ada {offlineQueueCount} Transaksi Offline!</span>
                </div>
                <p className="text-[10px] text-amber-700 font-medium leading-relaxed">
                  Data belum terkirim ke server online. Mohon sambungkan internet dan sinkronkan terlebih dahulu sebelum logout agar transaksi shift Anda tidak tertinggal.
                </p>
              </div>
            ) : (
              <p className="text-[11px] font-bold text-gray-500 mb-6 leading-relaxed px-2">Yakin ingin keluar? Pengaturan (kasir & preset) lokal Anda akan otomatis di-upload sebagai backup online di Cloud.</p>
            )}
            <div className="flex gap-2 w-full">
              <button 
                onClick={() => setShowLogoutConfirm(false)}
                disabled={isSaving}
                className="flex-1 bg-gray-100 text-gray-500 py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest active:scale-95 transition-all disabled:opacity-50"
              >
                Batal
              </button>
              {offlineQueueCount > 0 ? (
                <button 
                  onClick={async () => {
                    setIsSaving(true)
                    const res = await syncOfflineTransactions((syncedTx) => {
                      setTransactions(prev => {
                        const exists = prev.some(t => t.id === syncedTx.id)
                        return exists
                          ? prev.map(t => t.id === syncedTx.id
                              ? { ...t, trx_seq_lifetime: syncedTx.trx_seq_lifetime, trx_seq_daily: syncedTx.trx_seq_daily }
                              : t)
                          : [syncedTx, ...prev]
                      })
                    })
                    setIsSaving(false)
                    if (res.success > 0) {
                      showToast(`✅ Berhasil sinkron ${res.success} transaksi!`)
                    } else {
                      showToast('❌ Gagal sinkron, periksa koneksi internet!')
                    }
                  }}
                  disabled={isSaving}
                  className="flex-1 bg-amber-600 text-white py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-lg shadow-amber-200 active:scale-95 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {isSaving ? (
                    <i className="fa-solid fa-circle-notch fa-spin"></i>
                  ) : (
                    <i className="fa-solid fa-rotate"></i>
                  )}
                  Sinkron Dulu
                </button>
              ) : (
                <button 
                  onClick={async () => {
                    setIsSaving(true)
                    await handleUploadToCloud()
                    setIsSaving(false)
                    setShowLogoutConfirm(false)
                    onLogout()
                  }}
                  disabled={isSaving}
                  className="flex-1 bg-red-600 text-white py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-lg shadow-red-200 active:scale-95 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {isSaving ? (
                    <i className="fa-solid fa-circle-notch fa-spin"></i>
                  ) : (
                    <i className="fa-solid fa-cloud-arrow-up"></i>
                  )}
                  {isSaving ? "Sync & Keluar..." : "Keluar & Sync"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PWA Update Toast */}
      {needRefresh && (
        <div className="fixed bottom-28 left-4 right-4 z-[400] md:left-auto md:right-4 md:w-96 bg-gray-900/95 backdrop-blur-md text-white p-4 rounded-3xl shadow-2xl border border-white/10 flex flex-col gap-3 animate-in slide-in-from-bottom duration-300 pointer-events-auto">
          <div className="flex gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0 border border-blue-500/30">
              <i className="fa-solid fa-cloud-arrow-down text-lg"></i>
            </div>
            <div>
              <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest mb-0.5">Versi Baru Tersedia</p>
              <p className="text-[9px] font-bold text-gray-300 uppercase leading-relaxed">Pembaruan sistem terdeteksi. Perbarui sekarang untuk menggunakan versi terbaru.</p>
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <button 
              onClick={() => setNeedRefresh(false)}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white font-black text-[9px] uppercase tracking-widest active:scale-95 transition-all border border-white/5"
            >
              Nanti saja
            </button>
            <button 
              onClick={() => updateServiceWorker(true)}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-[9px] uppercase tracking-widest active:scale-95 transition-all shadow-lg shadow-blue-600/20 flex items-center gap-1.5"
            >
              <i className="fa-solid fa-rotate-right"></i> PERBARUI SEKARANG
            </button>
          </div>
        </div>
      )}

      {/* ===== MODAL PILIH TOKO MANDATORY BAGI OWNER ===== */}
      {activeRole === 'owner' && (pantauStoreId === 'all' || !pantauStoreId) && stores.length > 0 && (
        <div className="fixed inset-0 z-[999] bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-8 w-full max-w-xl shadow-2xl border border-slate-100 dark:border-slate-800 text-center animate-in zoom-in-95 duration-300 max-h-[85vh] overflow-y-auto">
            <div className="w-16 h-16 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 rounded-2xl flex items-center justify-center mx-auto mb-5 border border-indigo-100 dark:border-indigo-900/50 shadow-inner">
              <i className="fa-solid fa-shop text-2xl"></i>
            </div>
            
            <h3 className="text-lg font-black uppercase tracking-wider text-slate-900 dark:text-white mb-2">
              Pilih Toko Pemantauan
            </h3>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-8 leading-relaxed max-w-md mx-auto">
              Silakan pilih salah satu toko Anda untuk melihat laporan, performa kasir, absensi, dan transaksi.
            </p>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
              {stores.map((store) => (
                <button
                  key={store.id}
                  onClick={() => setPantauStoreId(store.id)}
                  className="group bg-slate-50 hover:bg-indigo-50/50 dark:bg-slate-800/50 dark:hover:bg-indigo-950/30 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-900 p-5 rounded-3xl text-left transition-all duration-300 transform hover:-translate-y-1 shadow-sm flex flex-col justify-between min-h-[110px]"
                >
                  <div className="w-10 h-10 bg-white dark:bg-slate-800 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-400 border border-slate-100 dark:border-slate-750 group-hover:text-indigo-600 group-hover:border-indigo-200 transition-colors shadow-inner mb-3">
                    <i className="fa-solid fa-store text-lg"></i>
                  </div>
                  <div>
                    <h4 className="font-black text-xs uppercase tracking-wider text-slate-800 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors leading-none mb-1">
                      {store.name}
                    </h4>
                    <p className="text-[8px] text-slate-500 font-bold uppercase tracking-tighter line-clamp-1">
                      {store.subtext || 'Pembukuan Toko'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
            
            <div className="border-t border-slate-100 dark:border-slate-800 pt-6">
              <button
                onClick={onLogout}
                className="text-[9px] font-black uppercase tracking-widest text-rose-600 hover:text-rose-700 transition-colors flex items-center justify-center gap-1.5 mx-auto hover:underline"
              >
                <i className="fa-solid fa-arrow-left-long"></i> Kembali ke Menu Awal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Asisten Bot Floating ── */}
      <AssistantBot
        activeView={activeView}
        setActiveView={setActiveView}
        setBotSearchQuery={setBotSearchQuery}
        setBotActiveTab={setBotActiveTab}
        activeStoreId={targetStoreId !== 'all' ? targetStoreId : activeStoreId}
        currentUsername={username}
        kasirRole={activeRole}
        kasirName={account.name}
        googleUid={googleUid}
        geminiApiKey={geminiApiKey}
        onSaveGeminiKey={handleSaveGeminiKey}
        onClearGeminiKey={handleSaveGeminiKeyClear}
        kasirList={kasirList}
        transactions={transactions}
        absensiList={absensi}
        voucherTransactions={(() => {
          const sid = targetStoreId !== 'all' ? targetStoreId : activeStoreId
          let all: any[] = []
          try {
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i) || ''
              if (k.startsWith(`v_${sid}`) && k.endsWith('_transactions')) {
                const raw = localStorage.getItem(k)
                if (raw) { const p = JSON.parse(raw); if (Array.isArray(p)) all = [...all, ...p] }
              }
            }
          } catch {}
          return all
        })()}
        voucherProducts={(() => {
          const sid = targetStoreId !== 'all' ? targetStoreId : activeStoreId
          let all: any[] = []
          try {
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i) || ''
              if (k.startsWith(`v_${sid}`) && k.endsWith('_products')) {
                const raw = localStorage.getItem(k)
                if (raw) { const p = JSON.parse(raw); if (Array.isArray(p) && p.length) all = [...all, ...p] }
              }
            }
            const seen = new Set()
            all = all.filter(p => { if (seen.has(p.id)) return false; seen.add(p.id); return true })
          } catch {}
          return all
        })()}
        onActionKasbon={(nama, nominal, keterangan) => {
          try {
            const sid = targetStoreId !== 'all' ? targetStoreId : activeStoreId
            if (!sid || sid === 'all') return
            const key = `alphaPro_${sid}_kasbon_list`
            const existing = JSON.parse(localStorage.getItem(key) || '[]')
            const newKasbon = { id: `kb-${Date.now()}`, nama, nominal, keterangan, tanggal: new Date().toLocaleDateString('id-ID'), lunas: false, kasir: account.name || username }
            const updated = [newKasbon, ...existing]
            localStorage.setItem(key, JSON.stringify(updated))
            window.dispatchEvent(new Event('alphaSyncUpdate'))
            supabase.from('cash_advances').upsert([{
              id: newKasbon.id,
              store_id: sid,
              tanggal: newKasbon.tanggal,
              nama: newKasbon.nama,
              nominal: newKasbon.nominal,
              keterangan: newKasbon.keterangan || '',
              lunas: newKasbon.lunas || false,
              tanggal_lunas: null,
              kasir: newKasbon.kasir || '',
              updated_at: new Date().toISOString()
            }]).then()
          } catch {}
        }}
        onActionKontak={(nama, nomor, keterangan) => {
          try {
            const sid = targetStoreId !== 'all' ? targetStoreId : activeStoreId
            if (!sid || sid === 'all') return
            const key = `alphaPro_${sid}_kontak_list`
            const existing = JSON.parse(localStorage.getItem(key) || '[]')
            const newKontak = { id: `kontak-${Date.now()}`, nama, nomor, keterangan, tanggal: new Date().toLocaleDateString('id-ID') }
            const updated = [newKontak, ...existing]
            localStorage.setItem(key, JSON.stringify(updated))
            window.dispatchEvent(new Event('alphaSyncUpdate'))
            supabase.from('contacts').upsert([{
              id: newKontak.id,
              store_id: sid,
              nama: newKontak.nama,
              nomor: newKontak.nomor || '',
              keterangan: newKontak.keterangan || '',
              photo_url: '',
              kasir: '',
              updated_at: new Date().toISOString()
            }]).then()
          } catch {}
        }}
        onActionIzin={(username, tanggal, alasan) => {
          try {
            const sid = targetStoreId !== 'all' ? targetStoreId : activeStoreId
            if (!sid || sid === 'all') return
            const key = `alphaPro_${sid}_catatanIzin`
            const existing = JSON.parse(localStorage.getItem(key) || '[]')
            const newIzin = { nama: username, tanggal, alasan, dicatatPada: new Date().toISOString() }
            const updated = [newIzin, ...existing]
            localStorage.setItem(key, JSON.stringify(updated))
            window.dispatchEvent(new Event('alphaSyncUpdate'))
          } catch {}
        }}
        onActionCatatan={(judul, isi) => {
          try {
            const sid = targetStoreId !== 'all' ? targetStoreId : activeStoreId
            const globalKey = 'alphaPro_global_catatanOwner'
            
            // Deduplikasi dan akumulasi semua catatan lama
            const map = new Map<string, any>()
            const addNoteToMap = (item: any) => {
              if (!item || typeof item !== 'object' || !item.judul) return
              const uId = item.id || `${item.judul}-${item.tanggal}`
              if (!map.has(uId)) map.set(uId, item)
            }

            try {
              const rawGlobal = localStorage.getItem(globalKey)
              if (rawGlobal) {
                const parsed = JSON.parse(rawGlobal)
                if (Array.isArray(parsed)) parsed.forEach(addNoteToMap)
              }
            } catch(e) {}

            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i) || ''
              if (k.includes('catatan_owner') || k.includes('catatanOwner')) {
                try {
                  const raw = localStorage.getItem(k)
                  if (raw) {
                    const parsed = JSON.parse(raw)
                    if (Array.isArray(parsed)) parsed.forEach(addNoteToMap)
                  }
                } catch(e) {}
              }
            }

            const newCatatan = { 
              id: `catatan-${Date.now()}`, 
              tanggal: new Date().toISOString(), 
              judul, 
              isi, 
              kategori: 'Penting',
              selesai: false 
            }

            const updated = [newCatatan, ...Array.from(map.values())]

            localStorage.setItem(globalKey, JSON.stringify(updated))
            if (sid && sid !== 'all') {
              localStorage.setItem(`alphaPro_${sid}_catatan_owner`, JSON.stringify(updated))
              const mapped = updated.map(c => ({
                id: c.id,
                store_id: sid,
                judul: c.judul,
                isi: c.isi,
                kategori: c.kategori || 'Penting',
                tanggal: c.tanggal,
                selesai: !!c.selesai,
                favorit: !!c.favorit,
                foto: c.foto || null,
                updated_at: new Date().toISOString()
              }));
              supabase.from('owner_notes').upsert(mapped).then()
            }
            window.dispatchEvent(new Event('alphaSyncUpdate'))
          } catch(e) {}
        }}
        onActionCustomFAQ={(tanya, jawab) => {
          try {
            const sid = targetStoreId !== 'all' ? targetStoreId : activeStoreId
            if (!sid || sid === 'all') return
            const key = `alphaPro_${sid}_custom_faq`
            const existing = JSON.parse(localStorage.getItem(key) || '[]')
            const newFAQ = { id: `faq-${Date.now()}`, question: tanya, answer: jawab, createdAt: new Date().toISOString() }
            const updated = [newFAQ, ...existing]
            localStorage.setItem(key, JSON.stringify(updated))
            window.dispatchEvent(new Event('alphaSyncUpdate'))
            supabase.from('store_settings').upsert({ store_id: sid, custom_faq: updated, updated_at: new Date().toISOString() }).then()
          } catch {}
        }}
      />
        </>
      )}
      <WalletBreakdownModal
        open={showGlobalWalletModal && walletModeEnabled}
        onClose={() => setShowGlobalWalletModal(false)}
        walletBalances={todayWalletBalances}
        isSaving={isSaving}
        kasirRole={activeRole}
        filterKasir={filterKasir}
        kasirList={kasirList}
        effectiveStoreId={targetStoreId}
        showToast={showToast}
        onManageAssetClick={() => setActiveView('view-isi-saldo')}
        handleSimpanIsiSaldo={handleSimpanIsiSaldo}
        onSimpanPindahSaldo={handleSimpanPindahSaldo}
      />
      <PrinterReconnectModal showToast={showToast} />
    </div>
  )
}

export default App
