import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, increment, limit, query, updateDoc, where } from 'firebase/firestore';
import { ArrowRight, Bell, Download, Globe, Lock, Menu, MessageCircle, Moon, Phone, Sparkles, Sun, X } from 'lucide-react';
import {
  auth,
  BOOTSTRAPPED_SUPER_ADMIN_EMAIL,
  db,
  googleProvider,
  testConnection,
} from './lib/firebase';
import {
  SEED_CAMPAIGNS,
  SEED_SITE_CONFIG,
  SEED_STATIONS,
  SEED_VEHICLES,
} from './data/seedData';
import {
  AdminRole,
  AppSection,
  Campaign,
  ChargingStation,
  LanguageCode,
  SiteConfig,
  Vehicle,
} from './types';
import { I18N, LANGUAGE_LABELS, formatInr } from './data/i18n';
import { resolveActiveFestival } from './data/festivals';
import { useVisitorAnalytics } from './hooks/useVisitorAnalytics';
import { usePWAInstall } from './hooks/usePWAInstall';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandLogo } from './components/BrandLogo';
import { FestivalCanvas3D } from './components/FestivalCanvas3D';
import { OfflineIndicator } from './components/OfflineIndicator';
import { CatalogSection, VehicleImage } from './components/CatalogSection';
import { CompareSection } from './components/CompareSection';
import { QuizSection } from './components/QuizSection';
import { ChargingStationsSection } from './components/ChargingStationsSection';
import { AppLinkGenerator } from './components/AppLinkGenerator';
import { AdminDashboard } from './components/AdminDashboard';
import { TestRideModal } from './components/TestRideModal';

export function AppContent() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('electrino_theme');
      if (saved === 'light') return false;
      if (saved === 'dark') return true;
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });
  const [lang, setLang] = useState<LanguageCode>(() => {
    try {
      const saved = localStorage.getItem('electrino_lang') as LanguageCode | null;
      if (saved && I18N[saved]) return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const [activeSection, setActiveSection] = useState<AppSection>('home');
  const [menuOpen, setMenuOpen] = useState(false);
  const [adminViewOpen, setAdminViewOpen] = useState(false);
  const [vehicles, setVehicles] = useState<Vehicle[]>(SEED_VEHICLES);
  const [stations, setStations] = useState<ChargingStation[]>(SEED_STATIONS);
  const [campaigns, setCampaigns] = useState<Campaign[]>(SEED_CAMPAIGNS);
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(SEED_SITE_CONFIG);
  const [compareIds, setCompareIds] = useState<string[]>([
    'electrino-one',
    'electrino-crown',
    'electrino-core',
  ]);
  const [forcedFestivalId, setForcedFestivalId] = useState<string>('auto');
  const [dismissedCampaignIds, setDismissedCampaignIds] = useState<string[]>([]);
  const [bookingModal, setBookingModal] = useState<{ open: boolean; vehicle: string }>({
    open: false,
    vehicle: 'Electrino Core',
  });

  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<AdminRole>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const { isInstallable, isInstalled, install } = usePWAInstall();
  const trackedImpressionsRef = useRef<Set<string>>(new Set());
  const adminSignInAttemptRef = useRef(false);

  const t = I18N[lang];

  // Track real visits, unique visitor ID & time spent
  useVisitorAnalytics(adminViewOpen ? 'admin' : activeSection, lang);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (dark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('electrino_theme', dark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [dark]);

  useEffect(() => {
    try {
      localStorage.setItem('electrino_lang', lang);
    } catch {
      // ignore
    }
  }, [lang]);

  // Auth listener: strict auto-logout on unauthorized Admin login attempts;
  // allow regular verified Google users to remain signed in strictly for station reviews (role = null).
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        setUser(null);
        setRole(null);
        setAuthReady(true);
        return;
      }
      if (
        nextUser.emailVerified &&
        nextUser.email === BOOTSTRAPPED_SUPER_ADMIN_EMAIL
      ) {
        adminSignInAttemptRef.current = false;
        setUser(nextUser);
        setRole('super_admin');
        setAuthError(null);
        setAuthReady(true);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'admins', nextUser.uid));
        const r = snap.exists() ? (snap.data().role as AdminRole) : null;
        if (r && ['super_admin', 'editor', 'analyst'].includes(r)) {
          adminSignInAttemptRef.current = false;
          setUser(nextUser);
          setRole(r);
          setAuthError(null);
          setAuthReady(true);
          return;
        }
      } catch {
        // Not an admin — handled below
      }
      if (adminSignInAttemptRef.current) {
        adminSignInAttemptRef.current = false;
        setUser(null);
        setRole(null);
        setAuthError('Access denied. Only authorized admins can sign in.');
        setAuthReady(true);
        await signOut(auth).catch(() => {});
        return;
      }
      // Public reviewer session (no Admin privileges)
      setUser(nextUser);
      setRole(null);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load live data from Firestore (falls back seamlessly to bundled seed data)
  const loadData = useCallback(async () => {
    await testConnection();
    try {
      const cfgSnap = await getDoc(doc(db, 'siteConfig', 'main'));
      if (cfgSnap.exists()) {
        const d = cfgSnap.data();
        setSiteConfig({
          ...SEED_SITE_CONFIG,
          ...d,
          logoUrl: typeof d.logoUrl === 'string' && d.logoUrl.trim() ? d.logoUrl : SEED_SITE_CONFIG.logoUrl,
          festivalAutoEnabled:
            typeof d.festivalAutoEnabled === 'boolean' ? d.festivalAutoEnabled : true,
        });
      }
    } catch {
      // keep seed config
    }

    try {
      const isAdminRole = !!(role && ['super_admin', 'editor', 'analyst'].includes(role));
      const vQuery = isAdminRole
        ? query(collection(db, 'vehicles'), limit(50))
        : query(collection(db, 'vehicles'), where('inStock', '==', true), limit(50));
      const vSnap = await getDocs(vQuery);
      if (!vSnap.empty) {
        const legacyMainImages = new Set([
          '/src/assets/images/ev_electrino_one_1798693378873.jpg',
          '/src/assets/images/ev_electrino_core_1798693380744.jpg',
        ]);
        setVehicles(
          vSnap.docs.map((d) => {
            const data = d.data() as Omit<Vehicle, 'id'>;
            const seedMatch = SEED_VEHICLES.find((s) => s.id === d.id);
            const hasGallery = Array.isArray(data.galleryUrls) && data.galleryUrls.length > 0;
            const isLegacyCola =
              d.id === 'electrino-cola' &&
              data.imageUrl === '/src/assets/images/ev_electrino_crown_1798693379134.jpg';
            const shouldUpgradeMain =
              Boolean(seedMatch) &&
              !hasGallery &&
              (legacyMainImages.has(data.imageUrl) || isLegacyCola);
            return {
              id: d.id,
              ...data,
              mrpInr: typeof data.mrpInr === 'number' ? data.mrpInr : seedMatch?.mrpInr,
              imageUrl: shouldUpgradeMain && seedMatch ? seedMatch.imageUrl : data.imageUrl,
              galleryUrls: hasGallery ? data.galleryUrls : seedMatch?.galleryUrls || [],
            };
          })
        );
      }
    } catch {
      // keep seed vehicles
    }

    try {
      const sSnap = await getDocs(
        query(collection(db, 'stations'), where('status', 'in', ['open', 'busy', 'maintenance']), limit(50))
      );
      if (!sSnap.empty) {
        setStations(
          sSnap.docs.map((d) => {
            const data = d.data() as Omit<ChargingStation, 'id'>;
            const isLegacyRawatCoords =
              d.id === 'rawat-associates-hub' &&
              Math.abs(data.lat - 29.7495) < 0.0005 &&
              Math.abs(data.lng - 78.5284) < 0.0005;
            return {
              id: d.id,
              ...data,
              lat: isLegacyRawatCoords ? 29.7437886 : data.lat,
              lng: isLegacyRawatCoords ? 78.5048121 : data.lng,
            };
          })
        );
      }
    } catch {
      try {
        const cached = localStorage.getItem('electrino_offline_stations');
        if (cached) setStations(JSON.parse(cached) as ChargingStation[]);
      } catch {
        // keep seed stations
      }
    }

    try {
      const cQuery =
        role && ['super_admin', 'editor', 'analyst'].includes(role)
          ? query(collection(db, 'campaigns'), limit(40))
          : query(collection(db, 'campaigns'), where('status', '==', 'active'), limit(10));
      const cSnap = await getDocs(cQuery);
      if (!cSnap.empty) {
        setCampaigns(
          cSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Campaign, 'id'>),
          }))
        );
      }
    } catch {
      // keep seed campaigns
    }
  }, [role]);

  useEffect(() => {
    if (authReady) {
      void loadData();
    }
  }, [authReady, loadData]);

  // Active festival calculation (5-day pre-window + exact day unique animation)
  // Controlled strictly from Admin (forcedFestivalId) or automatic lifetime calendar
  const activeFestival = useMemo(
    () =>
      resolveActiveFestival(
        new Date(),
        forcedFestivalId !== 'auto' ? forcedFestivalId : siteConfig.forcedFestivalId,
        siteConfig.festivalAutoEnabled
      ),
    [forcedFestivalId, siteConfig.forcedFestivalId, siteConfig.festivalAutoEnabled]
  );

  // Active push notification campaign banner
  const activeBannerCampaign = useMemo(
    () => campaigns.find((c) => c.status === 'active' && !dismissedCampaignIds.includes(c.id)) || null,
    [campaigns, dismissedCampaignIds]
  );

  useEffect(() => {
    if (!activeBannerCampaign) return;
    if (trackedImpressionsRef.current.has(activeBannerCampaign.id)) return;
    trackedImpressionsRef.current.add(activeBannerCampaign.id);
    updateDoc(doc(db, 'campaigns', activeBannerCampaign.id), {
      impressions: increment(1),
    }).catch(() => {});
  }, [activeBannerCampaign]);

  const handleCampaignClick = (c: Campaign) => {
    updateDoc(doc(db, 'campaigns', c.id), {
      clicks: increment(1),
    }).catch(() => {});
    const target = c.ctaTarget || 'catalog';
    setAdminViewOpen(false);
    window.setTimeout(() => {
      document.getElementById(target)?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const handleToggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleAdminSignIn = async () => {
    setAuthError(null);
    adminSignInAttemptRef.current = true;
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      adminSignInAttemptRef.current = false;
      console.error('Google Sign-in failed:', err);
      setAuthError('Sign-in was cancelled or could not be completed.');
    }
  };

  const handleReviewerSignIn = async () => {
    adminSignInAttemptRef.current = false;
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Reviewer Google Sign-in failed:', err);
    }
  };

  const handleSignOut = async () => {
    adminSignInAttemptRef.current = false;
    setAuthError(null);
    await signOut(auth);
  };

  const whatsappList = useMemo(() => {
    const raw =
      siteConfig.whatsappNumbers && siteConfig.whatsappNumbers.length > 0
        ? siteConfig.whatsappNumbers
        : siteConfig.whatsappNumber
          ? [siteConfig.whatsappNumber]
          : [];
    return Array.from(
      new Set(raw.map((n) => n.replace(/\D/g, '')).filter((n) => n.length >= 7))
    );
  }, [siteConfig.whatsappNumbers, siteConfig.whatsappNumber]);

  const buildWhatsappUrl = (digits: string) =>
    `https://wa.me/${digits}?text=${encodeURIComponent(
      `Hi ${siteConfig.showroomName}, I would like to know more about your electric scooters.`
    )}`;

  const primaryWhatsappUrl = whatsappList[0] ? buildWhatsappUrl(whatsappList[0]) : '';

  const handleMenuInstallPWA = async () => {
    if (isInstallable) {
      const installed = await install();
      if (installed) {
        setMenuOpen(false);
        return;
      }
    }
    scrollTo('app', 'app');
  };

  const scrollTo = (section: AppSection, id: string) => {
    setMenuOpen(false);
    setAdminViewOpen(false);
    setActiveSection(section);
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  };

  const openAdmin = () => {
    setMenuOpen(false);
    setActiveSection('admin');
    setAdminViewOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const lowestVehicle = useMemo(() => {
    if (!vehicles.length) return null;
    return vehicles.reduce((min, v) => (v.priceInr < min.priceInr ? v : min), vehicles[0]);
  }, [vehicles]);
  const lowestPrice = lowestVehicle ? lowestVehicle.priceInr : 52000;
  const lowestHasDiscount = Boolean(lowestVehicle?.mrpInr && lowestVehicle.mrpInr > lowestVehicle.priceInr);
  const lowestDiscountPct = lowestHasDiscount && lowestVehicle?.mrpInr
    ? Math.round(((lowestVehicle.mrpInr - lowestVehicle.priceInr) / lowestVehicle.mrpInr) * 100)
    : 0;
  const highestRange = useMemo(
    () => (vehicles.length ? Math.max(...vehicles.map((v) => v.rangeKm)) : 105),
    [vehicles]
  );

  const festivalGreeting = activeFestival
    ? lang === 'hi'
      ? activeFestival.festival.greetingHi
      : lang === 'es'
        ? activeFestival.festival.greetingEs
        : lang === 'fr'
          ? activeFestival.festival.greetingFr
          : activeFestival.festival.greetingEn
    : '';

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F8FAFC] text-slate-900 transition-colors dark:bg-[#0B0F14] dark:text-slate-100">
      {/* Lifetime 3D Festival Canvas Overlay */}
      <FestivalCanvas3D activeFestival={activeFestival} enabled={true} />

      {/* Clean 3-Zone Top Bar with 3-Line Menu Drawer */}
      <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0B0F14]/95">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* Zone 1: Brand Logo + Single-line Brand wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setAdminViewOpen(false);
              setActiveSection('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex min-w-0 items-center gap-2.5 shrink-0"
          >
            <BrandLogo src={siteConfig.logoUrl} alt={siteConfig.showroomName} className="h-8 w-8" />
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap dark:text-slate-100 sm:text-lg">
                {siteConfig.showroomName}
              </span>
              {siteConfig.brandSubtitle && (
                <span className="truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  {siteConfig.brandSubtitle}
                </span>
              )}
            </div>
          </a>

          {/* Zone 2: Clean desktop nav links (no public Admin clutter) */}
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex dark:text-slate-300">
            <button
              onClick={() => scrollTo('catalog', 'catalog')}
              className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              {t.nav.models}
            </button>
            <button
              onClick={() => scrollTo('compare', 'compare')}
              className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              {t.nav.compare}
            </button>
            <button
              onClick={() => scrollTo('quiz', 'quiz')}
              className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              {t.nav.quiz}
            </button>
            <button
              onClick={() => scrollTo('stations', 'charging')}
              className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              {t.nav.charging}
            </button>
            <button
              onClick={() => scrollTo('app', 'app')}
              className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              App
            </button>
          </nav>

          {/* Zone 3: Book Ride CTA + 3-line Menu button (desktop & mobile) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setBookingModal({ open: true, vehicle: vehicles[0]?.name || 'Electrino Core' })}
              className="hidden rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 sm:inline-flex whitespace-nowrap shrink-0 transition-colors"
            >
              {t.nav.bookRide}
            </button>
            <button
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#11161D] dark:text-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* 3-Line Slide-Over Menu Drawer (Shortcuts, Language, Dark/Light, Admin Login) */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
          onClick={() => setMenuOpen(false)}
        >
          <aside
            className="flex h-full w-full max-w-xs flex-col border-l border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#0F141B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-2.5">
                <BrandLogo src={siteConfig.logoUrl} alt={siteConfig.showroomName} className="h-7 w-7" />
                <div className="flex min-w-0 flex-col leading-tight">
                  <span className="truncate font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {siteConfig.showroomName}
                  </span>
                  {siteConfig.brandSubtitle && (
                    <span className="truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {siteConfig.brandSubtitle}
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="mt-5 flex flex-col gap-1 text-sm font-medium text-slate-700 dark:text-slate-200">
              <button
                onClick={() => scrollTo('catalog', 'catalog')}
                className="rounded-lg px-3 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t.nav.models}
              </button>
              <button
                onClick={() => scrollTo('compare', 'compare')}
                className="rounded-lg px-3 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t.nav.compare}
              </button>
              <button
                onClick={() => scrollTo('quiz', 'quiz')}
                className="rounded-lg px-3 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t.nav.quiz}
              </button>
              <button
                onClick={() => scrollTo('stations', 'charging')}
                className="rounded-lg px-3 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t.nav.charging}
              </button>
              <button
                onClick={() => scrollTo('app', 'app')}
                className="rounded-lg px-3 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                App Download
              </button>
              {primaryWhatsappUrl && (
                <a
                  href={primaryWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-left text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  <span>WhatsApp</span>
                </a>
              )}
              {!isInstalled && (
                <button
                  onClick={handleMenuInstallPWA}
                  className="mt-1 flex items-center justify-center gap-2 rounded-lg border border-emerald-600/30 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>Install PWA App</span>
                </button>
              )}
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setBookingModal({ open: true, vehicle: vehicles[0]?.name || 'Electrino Core' });
                }}
                className="mt-2 rounded-lg bg-emerald-600 px-3 py-2.5 text-center text-sm font-semibold text-white hover:bg-emerald-700"
              >
                {t.nav.bookRide}
              </button>
            </nav>

            <div className="mt-6 space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800">
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <Globe className="h-3.5 w-3.5" />
                  Language
                </label>
                <select
                  aria-label="Language"
                  value={lang}
                  onChange={(e) => setLang(e.target.value as LanguageCode)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => (
                    <option key={code} value={code}>
                      {LANGUAGE_LABELS[code]}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={() => setDark((d) => !d)}
                className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <span>{dark ? t.actions.lightMode : t.actions.darkMode}</span>
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>

            <div className="mt-auto border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                onClick={openAdmin}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>{user && role ? 'Dashboard' : 'Sign In'}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Auto-Updating Festival Wish Bar (display only — theme controls live inside Admin) */}
      {!adminViewOpen && activeFestival && (
        <div
          style={{
            backgroundColor: dark
              ? activeFestival.festival.bannerBgDark
              : activeFestival.festival.bannerBgLight,
          }}
          className="relative z-20 w-full border-b border-slate-200/60 dark:border-slate-800/60"
        >
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-center gap-2 px-4 py-2 text-center text-xs sm:px-6">
            <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: activeFestival.festival.accentHex }} />
            <span className="font-semibold text-slate-900 dark:text-slate-100">{festivalGreeting}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="text-slate-800 dark:text-slate-200">
              {activeFestival.isExactDay
                ? `${t.labels.festivalToday} ${activeFestival.festival.name}`
                : `${activeFestival.daysUntil} ${t.labels.festivalCountdown} ${activeFestival.festival.name}`}
            </span>
          </div>
        </div>
      )}

      {/* Active Push Notification Campaign Strip */}
      {!adminViewOpen && activeBannerCampaign && (
        <div className="relative z-20 w-full border-b border-emerald-500/20 bg-emerald-50/70 dark:bg-emerald-950/35">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-2.5 text-xs sm:px-6">
            <div className="flex min-w-0 items-center gap-2 text-slate-800 dark:text-slate-200">
              <Bell className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              <span className="truncate">
                <strong className="font-semibold">{activeBannerCampaign.title}:</strong>{' '}
                {activeBannerCampaign.message}
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {activeBannerCampaign.ctaLabel && (
                <button
                  onClick={() => handleCampaignClick(activeBannerCampaign)}
                  className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400 whitespace-nowrap shrink-0"
                >
                  {activeBannerCampaign.ctaLabel}
                </button>
              )}
              <button
                onClick={() =>
                  setDismissedCampaignIds((prev) => [...prev, activeBannerCampaign.id])
                }
                aria-label="Dismiss alert"
                className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content: Either Dedicated Admin Console OR Public Website */}
      {adminViewOpen ? (
        <main className="relative z-10 w-full">
          <AdminDashboard
            user={user}
            role={role}
            authError={authError}
            vehicles={vehicles}
            stations={stations}
            campaigns={campaigns}
            siteConfig={siteConfig}
            forcedFestivalId={forcedFestivalId}
            onChangeForcedFestival={setForcedFestivalId}
            onSignIn={handleAdminSignIn}
            onSignOut={handleSignOut}
            onRefreshData={loadData}
            onClose={() => {
              setAuthError(null);
              setAdminViewOpen(false);
            }}
          />
        </main>
      ) : (
        <main id="top" className="relative z-10 w-full">
          {/* Hero Split */}
          <section className="mx-auto w-full max-w-6xl px-4 pb-10 pt-8 sm:px-6 lg:pt-14">
            <div className="grid min-w-0 items-stretch gap-8 lg:grid-cols-12">
              <div className="flex min-w-0 flex-col justify-center lg:col-span-5">
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  {siteConfig.tagline}
                </p>
                <h1 className="mt-2 font-display text-[clamp(2rem,4vw,3.3rem)] font-bold leading-[1.08] tracking-tight text-slate-900 [text-wrap:balance] dark:text-slate-100">
                  {siteConfig.heroTitle}
                </h1>
                <p className="mt-4 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
                  {siteConfig.heroSubtitle}
                </p>

                <div className="mt-7 flex flex-wrap gap-3">
                  <button
                    onClick={() => scrollTo('catalog', 'catalog')}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 transition-colors"
                  >
                    {t.hero.exploreCatalog}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => scrollTo('quiz', 'quiz')}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#11161D] dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors"
                  >
                    {t.hero.takeQuiz}
                  </button>
                </div>
              </div>

              <div className="min-w-0 lg:col-span-7">
                <div className="relative h-full min-h-[240px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900 sm:min-h-[300px]">
                  <VehicleImage
                    src={siteConfig.heroImageUrl || ''}
                    alt="Electrino EV showroom overlooking Himalayan foothills"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-5 text-white">
                    <div className="text-xs opacity-90">{siteConfig.hours}</div>
                    <div className="mt-0.5 font-display text-base font-semibold">
                      Devi Road Showroom · {siteConfig.city || 'Kotdwara'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 4-column KPI strip directly below hero split */}
            <div className="mt-8 grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#11161D] lg:grid-cols-4 lg:gap-6">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <span>{lowestHasDiscount ? 'Offer Price' : t.hero.startingPrice}</span>
                  {lowestHasDiscount && (
                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                      {lowestDiscountPct}% OFF
                    </span>
                  )}
                </div>
                {lowestHasDiscount && lowestVehicle?.mrpInr && (
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    MRP{' '}
                    <span className="font-mono line-through decoration-rose-500/80 decoration-2 tabular-nums">
                      {formatInr(lowestVehicle.mrpInr)}
                    </span>
                  </div>
                )}
                <div className="mt-0.5 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-100 sm:text-2xl">
                  {formatInr(lowestPrice)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.hero.topRange}</div>
                <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-100 sm:text-2xl">
                  {highestRange} km
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.hero.runningCost}</div>
                <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-100 sm:text-2xl">
                  ₹0.15/km
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.hero.warranty}</div>
                <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-100 sm:text-2xl">
                  3 Years
                </div>
              </div>
            </div>
          </section>

          <CatalogSection
            vehicles={vehicles}
            compareIds={compareIds}
            onToggleCompare={handleToggleCompare}
            onBookTestRide={(vehicle) => setBookingModal({ open: true, vehicle })}
            t={t}
          />

          <CompareSection
            vehicles={vehicles}
            compareIds={compareIds}
            onToggleCompare={handleToggleCompare}
            t={t}
          />

          <QuizSection
            vehicles={vehicles}
            onBookTestRide={(vehicle) => setBookingModal({ open: true, vehicle })}
            onCompareVehicle={(id) => {
              if (!compareIds.includes(id)) handleToggleCompare(id);
              scrollTo('compare', 'compare');
            }}
            t={t}
          />

          <ChargingStationsSection
            stations={stations}
            user={user}
            isAdmin={role === 'super_admin' || role === 'editor'}
            onSignIn={handleReviewerSignIn}
            onSignOut={handleSignOut}
            t={t}
          />

          <AppLinkGenerator siteConfig={siteConfig} t={t} />
        </main>
      )}

      {/* Quiet Editorial Footer — no public admin hints */}
      <footer className="w-full border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B0F14]">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2.5">
              <BrandLogo src={siteConfig.logoUrl} alt={siteConfig.showroomName} className="h-8 w-8" />
              <div className="flex min-w-0 flex-col leading-tight">
                <span className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  {siteConfig.showroomName}
                </span>
                {siteConfig.brandSubtitle && (
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {siteConfig.brandSubtitle}
                  </span>
                )}
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {siteConfig.address}
            </p>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Contact Showroom
            </div>
            <div className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
              {(siteConfig.phones || []).map((ph) => (
                <a key={ph} href={`tel:${ph}`} className="flex items-center gap-1.5 hover:text-emerald-700 dark:hover:text-emerald-400">
                  <Phone className="h-3.5 w-3.5" />
                  <span className="font-mono">{ph}</span>
                </a>
              ))}
              {whatsappList.map((num) => (
                <a
                  key={num}
                  href={buildWhatsappUrl(num)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 pt-0.5 font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span className="font-mono">WhatsApp +{num}</span>
                </a>
              ))}
            </div>
          </div>
          <div className="flex flex-col items-start gap-2 text-xs text-slate-600 md:items-end dark:text-slate-400">
            <div className="flex flex-wrap gap-4">
              <button onClick={() => scrollTo('catalog', 'catalog')} className="hover:text-slate-900 dark:hover:text-white">
                {t.nav.models}
              </button>
              <button onClick={() => scrollTo('compare', 'compare')} className="hover:text-slate-900 dark:hover:text-white">
                {t.nav.compare}
              </button>
              <button onClick={() => scrollTo('stations', 'charging')} className="hover:text-slate-900 dark:hover:text-white">
                {t.nav.charging}
              </button>
              <button onClick={() => scrollTo('app', 'app')} className="hover:text-slate-900 dark:hover:text-white">
                App Download
              </button>
            </div>
            <div className="mt-2 text-slate-500">
              {siteConfig.footerCopyright?.trim() ||
                `© ${new Date().getFullYear()} Rawat Associates · Authorized Electrino EV Dealer`}
            </div>
          </div>
        </div>
      </footer>

      <TestRideModal
        open={bookingModal.open}
        defaultVehicle={bookingModal.vehicle}
        vehicles={vehicles}
        onClose={() => setBookingModal({ ...bookingModal, open: false })}
      />

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
