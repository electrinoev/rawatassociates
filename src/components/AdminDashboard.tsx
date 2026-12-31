import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  Bike,
  Database,
  ImagePlus,
  LogOut,
  MapPin,
  Plus,
  Save,
  Settings,
  Shield,
  ShieldOff,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdminRole,
  AdminUserRecord,
  AnalyticsVisit,
  BlockedReviewer,
  Campaign,
  ChargingStation,
  SiteConfig,
  StationReview,
  TestRideBooking,
  Vehicle,
} from '../types';
import { db } from '../lib/firebase';
import { uploadImageFromDevice } from '../lib/uploadImage';
import { FESTIVALS, getNextUpcomingFestival } from '../data/festivals';
import { formatInr } from '../data/i18n';
import { SEED_CAMPAIGNS, SEED_STATIONS, SEED_VEHICLES } from '../data/seedData';
import { BrandLogo } from './BrandLogo';

interface AdminDashboardProps {
  user: User | null;
  role: AdminRole;
  authError?: string | null;
  vehicles: Vehicle[];
  stations: ChargingStation[];
  campaigns: Campaign[];
  siteConfig: SiteConfig;
  forcedFestivalId: string;
  onChangeForcedFestival: (id: string) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onRefreshData: () => Promise<void>;
  onClose?: () => void;
}

type AdminTab = 'analytics' | 'vehicles' | 'campaigns' | 'festivals' | 'stations' | 'settings';

function formatDuration(sec: number): string {
  if (sec < 60) return `${Math.round(sec)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  if (m < 60) return `${m}m ${s}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

function serializeVehiclePayload(v: Vehicle) {
  return {
    name: v.name.trim().slice(0, 80),
    slug: (
      v.slug
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-|-$/g, '') || `ev-${Date.now()}`
    ).slice(0, 80),
    category: v.category,
    tagline: (v.tagline || '').slice(0, 140),
    priceInr: Number(v.priceInr),
    mrpInr: Number(v.mrpInr || 0),
    rangeKm: Number(v.rangeKm),
    topSpeedKmh: Number(v.topSpeedKmh),
    batterySpec: v.batterySpec.trim().slice(0, 80),
    motorWatt: Number(v.motorWatt || 250),
    chargingHours: (v.chargingHours || '3–4 hrs').slice(0, 30),
    warrantyYears: Number(v.warrantyYears || 3),
    weightKg: Number(v.weightKg || 74),
    runningCostPerKm: Number(v.runningCostPerKm || 0.15),
    imageUrl: v.imageUrl.trim().slice(0, 500),
    galleryUrls: (v.galleryUrls || []).filter(Boolean).slice(0, 6),
    colors: (v.colors || ['#0F172A', '#F8FAFC']).slice(0, 8),
    highlights: (v.highlights || []).filter(Boolean).slice(0, 12),
    licenseRequired: Boolean(v.licenseRequired),
    inStock: Boolean(v.inStock),
    featured: Boolean(v.featured),
    updatedAt: serverTimestamp(),
  };
}

function serializeStationPayload(s: ChargingStation) {
  return {
    name: s.name.trim().slice(0, 100),
    address: s.address.trim().slice(0, 200) || 'Kotdwara',
    city: s.city.trim().slice(0, 60) || 'Kotdwara',
    lat: Number(s.lat),
    lng: Number(s.lng),
    chargerType: s.chargerType,
    powerKw: Number(s.powerKw),
    connectors: (s.connectors || [s.chargerType]).slice(0, 6),
    hours: (s.hours || '24 × 7').slice(0, 60),
    pricePerKwh: Number(s.pricePerKwh || 10),
    amenities: (s.amenities || ['Parking']).slice(0, 8),
    status: s.status || 'open',
    updatedAt: serverTimestamp(),
  };
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  role,
  authError,
  vehicles,
  stations,
  campaigns,
  siteConfig,
  forcedFestivalId,
  onChangeForcedFestival,
  onSignIn,
  onSignOut,
  onRefreshData,
  onClose,
}) => {
  const [tab, setTab] = useState<AdminTab>('analytics');
  const [visits, setVisits] = useState<AnalyticsVisit[]>([]);
  const [bookings, setBookings] = useState<TestRideBooking[]>([]);
  const [admins, setAdmins] = useState<AdminUserRecord[]>([]);
  const [allReviews, setAllReviews] = useState<(StationReview & { stationName: string })[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedReviewer[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Vehicle editor form state
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [galleryLinkDraft, setGalleryLinkDraft] = useState('');
  const [featureDraft, setFeatureDraft] = useState('');

  // Station editor form state
  const [editingStation, setEditingStation] = useState<ChargingStation | null>(null);

  // New campaign state
  const [newCampaign, setNewCampaign] = useState({
    title: '',
    message: '',
    festivalId: 'new-year',
    scheduledDate: new Date().toISOString().slice(0, 10),
    status: 'active' as Campaign['status'],
    ctaLabel: 'Explore Models',
    ctaTarget: 'catalog',
  });

  // Site config editor
  const normalizeWaList = (cfg: SiteConfig): string[] => {
    const raw =
      cfg.whatsappNumbers && cfg.whatsappNumbers.length > 0
        ? cfg.whatsappNumbers
        : cfg.whatsappNumber
          ? [cfg.whatsappNumber]
          : [];
    return Array.from(
      new Set(raw.map((n) => n.replace(/\D/g, '')).filter((n) => n.length >= 7))
    ).slice(0, 6);
  };

  const [configDraft, setConfigDraft] = useState<SiteConfig>({
    ...siteConfig,
    whatsappNumbers: normalizeWaList(siteConfig),
  });
  const [phonesText, setPhonesText] = useState((siteConfig.phones || []).join(', '));
  const [newWhatsappInput, setNewWhatsappInput] = useState('');

  // RBAC admin form
  const [adminDraft, setAdminDraft] = useState({
    uid: '',
    email: '',
    displayName: '',
    role: 'editor' as 'super_admin' | 'editor' | 'analyst',
  });

  useEffect(() => {
    setConfigDraft({
      ...siteConfig,
      whatsappNumbers: normalizeWaList(siteConfig),
    });
    setPhonesText((siteConfig.phones || []).join(', '));
  }, [siteConfig]);

  const canEdit = role === 'super_admin' || role === 'editor';
  const canViewAnalytics = role === 'super_admin' || role === 'editor' || role === 'analyst';
  const isSuper = role === 'super_admin';

  useEffect(() => {
    if (!user || !canViewAnalytics) return;
    let active = true;
    const loadAdminCollections = async () => {
      try {
        const vSnap = await getDocs(
          query(collection(db, 'analyticsVisits'), orderBy('createdAt', 'desc'), limit(250))
        );
        if (active) {
          setVisits(
            vSnap.docs.map((d) => ({
              id: d.id,
              visitorId: String(d.data().visitorId || ''),
              dayKey: String(d.data().dayKey || ''),
              deviceType: (d.data().deviceType as AnalyticsVisit['deviceType']) || 'desktop',
              lang: String(d.data().lang || 'en'),
              durationSec: Number(d.data().durationSec || 0),
              pagesViewed: Number(d.data().pagesViewed || 1),
              lastSection: String(d.data().lastSection || 'home'),
            }))
          );
        }
      } catch {
        // ignore
      }

      if (canEdit) {
        try {
          const bSnap = await getDocs(
            query(collection(db, 'bookings'), orderBy('createdAt', 'desc'), limit(100))
          );
          if (active) {
            setBookings(
              bSnap.docs.map((d) => ({
                id: d.id,
                customerName: String(d.data().customerName || ''),
                phone: String(d.data().phone || ''),
                vehicleName: String(d.data().vehicleName || ''),
                preferredDate: String(d.data().preferredDate || ''),
                notes: String(d.data().notes || ''),
                status: (d.data().status as TestRideBooking['status']) || 'pending',
              }))
            );
          }
        } catch {
          // ignore
        }

        // Load all station reviews across stations + blocked reviewers
        try {
          const collected: (StationReview & { stationName: string })[] = [];
          for (const st of stations) {
            const rSnap = await getDocs(
              query(collection(db, `stations/${st.id}/reviews`), orderBy('createdAt', 'desc'), limit(50))
            );
            rSnap.docs.forEach((d) => {
              collected.push({
                id: d.id,
                stationId: st.id,
                stationName: st.name,
                authorId: String(d.data().authorId || ''),
                authorName: String(d.data().authorName || 'Rider'),
                rating: Number(d.data().rating || 5),
                comment: String(d.data().comment || ''),
                createdAt: d.data().createdAt?.toDate?.()?.toISOString?.(),
              });
            });
          }
          if (active) setAllReviews(collected);
        } catch {
          // ignore
        }

        try {
          const blSnap = await getDocs(query(collection(db, 'blockedReviewers'), limit(100)));
          if (active) {
            setBlockedUsers(
              blSnap.docs.map((d) => ({
                uid: d.id,
                displayName: String(d.data().displayName || ''),
                reason: String(d.data().reason || ''),
              }))
            );
          }
        } catch {
          // ignore
        }
      }

      if (isSuper) {
        try {
          const aSnap = await getDocs(query(collection(db, 'admins'), limit(50)));
          if (active) {
            setAdmins(
              aSnap.docs.map((d) => ({
                uid: d.id,
                email: String(d.data().email || ''),
                displayName: String(d.data().displayName || ''),
                role: (d.data().role as AdminUserRecord['role']) || 'analyst',
              }))
            );
          }
        } catch {
          // ignore
        }
      }
    };
    void loadAdminCollections();
    return () => {
      active = false;
    };
  }, [user, canViewAnalytics, canEdit, isSuper, stations]);

  const notify = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 4000);
  };

  // Real-time computed analytics KPIs
  const stats = useMemo(() => {
    const totalVisits = visits.length;
    const uniqueUsers = new Set(visits.map((v) => v.visitorId)).size;
    const totalTimeSec = visits.reduce((sum, v) => sum + (v.durationSec || 0), 0);
    const avgTimeSec = totalVisits > 0 ? totalTimeSec / totalVisits : 0;
    const avgPages =
      totalVisits > 0
        ? (visits.reduce((sum, v) => sum + (v.pagesViewed || 1), 0) / totalVisits).toFixed(1)
        : '0.0';

    const byDayMap: Record<string, { day: string; visits: number; unique: Set<string> }> = {};
    const deviceCounts: Record<string, number> = { mobile: 0, desktop: 0, tablet: 0 };
    const langCounts: Record<string, number> = {};

    visits.forEach((v) => {
      const k = v.dayKey || 'today';
      if (!byDayMap[k]) byDayMap[k] = { day: k.slice(5), visits: 0, unique: new Set() };
      byDayMap[k].visits += 1;
      byDayMap[k].unique.add(v.visitorId);
      deviceCounts[v.deviceType] = (deviceCounts[v.deviceType] || 0) + 1;
      langCounts[v.lang] = (langCounts[v.lang] || 0) + 1;
    });

    const dailyChart = Object.entries(byDayMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([, val]) => ({
        day: val.day,
        visits: val.visits,
        unique: val.unique.size,
      }));

    return {
      totalVisits,
      uniqueUsers,
      totalTimeSec,
      avgTimeSec,
      avgPages,
      dailyChart,
      deviceCounts,
      langCounts,
    };
  }, [visits]);

  // Ensure all currently displayed vehicles exist in Firestore so editing/deleting 1 never hides the rest
  const ensureCatalogBackedInFirestore = async (excludeId?: string) => {
    const existingSnap = await getDocs(query(collection(db, 'vehicles'), limit(50)));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    for (const v of vehicles) {
      if (v.id === excludeId) continue;
      if (!existingIds.has(v.id)) {
        await setDoc(doc(db, 'vehicles', v.id), serializeVehiclePayload(v));
      }
    }
  };

  const ensureStationsBackedInFirestore = async (excludeId?: string) => {
    const existingSnap = await getDocs(query(collection(db, 'stations'), limit(50)));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    for (const s of stations) {
      if (s.id === excludeId) continue;
      if (!existingIds.has(s.id)) {
        await setDoc(doc(db, 'stations', s.id), serializeStationPayload(s));
      }
    }
  };

  const handleSeedDatabase = async () => {
    if (!canEdit) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'siteConfig', 'main'), {
        showroomName: siteConfig.showroomName,
        brandSubtitle: siteConfig.brandSubtitle || '',
        tagline: siteConfig.tagline || '',
        address: siteConfig.address,
        city: siteConfig.city || 'Kotdwara',
        phones: (siteConfig.phones || []).slice(0, 4),
        email: siteConfig.email || '',
        whatsappNumber: normalizeWaList(siteConfig)[0] || '',
        whatsappNumbers: normalizeWaList(siteConfig),
        hours: siteConfig.hours || '',
        logoUrl: siteConfig.logoUrl || '/icon.svg',
        heroImageUrl: siteConfig.heroImageUrl || '',
        heroTitle: siteConfig.heroTitle || '',
        heroSubtitle: siteConfig.heroSubtitle || '',
        festivalAutoEnabled: siteConfig.festivalAutoEnabled,
        forcedFestivalId: siteConfig.forcedFestivalId || 'auto',
        androidApkUrl: siteConfig.androidApkUrl || '',
        iosAppUrl: siteConfig.iosAppUrl || '',
        playStoreUrl: siteConfig.playStoreUrl || '',
        webAppUrl: siteConfig.webAppUrl || '',
        footerCopyright: siteConfig.footerCopyright || '',
        updatedAt: serverTimestamp(),
      });

      for (const v of SEED_VEHICLES) {
        await setDoc(doc(db, 'vehicles', v.id), serializeVehiclePayload(v));
      }
      for (const s of SEED_STATIONS) {
        await setDoc(doc(db, 'stations', s.id), serializeStationPayload(s));
      }
      for (const c of SEED_CAMPAIGNS) {
        await setDoc(doc(db, 'campaigns', c.id), {
          title: c.title,
          message: c.message,
          festivalId: c.festivalId || 'new-year',
          scheduledDate: c.scheduledDate || '',
          status: c.status,
          targetLang: c.targetLang || 'all',
          ctaLabel: c.ctaLabel || 'Explore',
          ctaTarget: c.ctaTarget || 'catalog',
          impressions: c.impressions,
          clicks: c.clicks,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await onRefreshData();
      notify('Default showroom catalog, stations & campaigns synced.');
    } catch {
      notify('Error syncing defaults. Please check connection and permissions.');
    } finally {
      setBusy(false);
    }
  };

  // Upload primary or gallery images from mobile/desktop
  const handleVehicleFilesUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'primary' | 'gallery'
  ) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !editingVehicle) return;
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const file of files.slice(0, 6)) {
        const url = await uploadImageFromDevice(file, 'vehicles');
        urls.push(url);
      }
      if (target === 'primary' && urls[0]) {
        setEditingVehicle((prev) => (prev ? { ...prev, imageUrl: urls[0] } : prev));
        notify('Primary image uploaded.');
      } else {
        setEditingVehicle((prev) =>
          prev
            ? {
                ...prev,
                galleryUrls: [...(prev.galleryUrls || []), ...urls].slice(0, 6),
              }
            : prev
        );
        notify(`${urls.length} gallery image(s) uploaded.`);
      }
    } catch {
      notify('Device upload failed — Firebase Storage may not be enabled yet. Paste an image URL instead.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleBrandFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logoUrl' | 'heroImageUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageFromDevice(file, field === 'logoUrl' ? 'brand' : 'hero');
      setConfigDraft((prev) => ({ ...prev, [field]: url }));
      notify(field === 'logoUrl' ? 'Logo uploaded. Save settings to apply.' : 'Hero image uploaded. Save settings to apply.');
    } catch {
      notify('Upload failed — Firebase Storage may not be enabled yet. You can paste an image URL.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVehicle || !canEdit) return;
    setBusy(true);
    try {
      const slug =
        editingVehicle.slug
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-|-$/g, '') || `ev-${Date.now()}`;
      const id = editingVehicle.id || slug;

      // IMPORTANT: Backfill any unsaved seed scooters first so other scooters never disappear!
      await ensureCatalogBackedInFirestore(id);
      await setDoc(doc(db, 'vehicles', id), serializeVehiclePayload({ ...editingVehicle, slug }));
      setEditingVehicle(null);
      setGalleryLinkDraft('');
      await onRefreshData();
      notify(`Saved ${editingVehicle.name}. All other models kept safely.`);
    } catch {
      notify('Could not save vehicle. Check image URL length (≤500 chars) and required fields.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteVehicle = async (id: string) => {
    if (!canEdit) return;
    setBusy(true);
    try {
      await ensureCatalogBackedInFirestore(id);
      await deleteDoc(doc(db, 'vehicles', id));
      await onRefreshData();
      notify('Vehicle deleted.');
    } catch {
      notify('Failed to delete vehicle.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !newCampaign.title.trim() || !newCampaign.message.trim()) return;
    setBusy(true);
    const id = `cmp_${Date.now()}`;
    try {
      await setDoc(doc(db, 'campaigns', id), {
        title: newCampaign.title.trim().slice(0, 100),
        message: newCampaign.message.trim().slice(0, 300),
        festivalId: newCampaign.festivalId,
        scheduledDate: newCampaign.scheduledDate,
        status: newCampaign.status,
        targetLang: 'all',
        ctaLabel: newCampaign.ctaLabel.slice(0, 40),
        ctaTarget: newCampaign.ctaTarget.slice(0, 120),
        impressions: 0,
        clicks: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewCampaign({
        title: '',
        message: '',
        festivalId: 'new-year',
        scheduledDate: new Date().toISOString().slice(0, 10),
        status: 'active',
        ctaLabel: 'Explore Models',
        ctaTarget: 'catalog',
      });
      await onRefreshData();
      notify('Push notification campaign created.');
    } catch {
      notify('Failed to create campaign.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateCampaignStatus = async (c: Campaign, status: Campaign['status']) => {
    if (!canEdit) return;
    try {
      await updateDoc(doc(db, 'campaigns', c.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      await onRefreshData();
      notify(`Campaign marked ${status}.`);
    } catch {
      notify('Could not update campaign.');
    }
  };

  const handleDeleteCampaign = async (id: string) => {
    if (!canEdit) return;
    try {
      await deleteDoc(doc(db, 'campaigns', id));
      await onRefreshData();
      notify('Campaign deleted.');
    } catch {
      notify('Could not delete campaign.');
    }
  };

  const handleSaveStation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !editingStation || !editingStation.name.trim()) return;
    setBusy(true);
    try {
      const id = editingStation.id || `st_${Date.now()}`;
      await ensureStationsBackedInFirestore(id);
      await setDoc(doc(db, 'stations', id), serializeStationPayload(editingStation));
      setEditingStation(null);
      await onRefreshData();
      notify('Charging station saved.');
    } catch {
      notify('Failed to save charging station.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteStation = async (id: string) => {
    if (!canEdit) return;
    setBusy(true);
    try {
      await ensureStationsBackedInFirestore(id);
      await deleteDoc(doc(db, 'stations', id));
      await onRefreshData();
      notify('Charging station deleted.');
    } catch {
      notify('Failed to delete charging station.');
    } finally {
      setBusy(false);
    }
  };

  const handleKeepOnlyRawatHub = async () => {
    if (!canEdit) return;
    setBusy(true);
    try {
      const rawat = SEED_STATIONS[0];
      await setDoc(doc(db, 'stations', rawat.id), serializeStationPayload(rawat));
      const snap = await getDocs(query(collection(db, 'stations'), limit(50)));
      for (const d of snap.docs) {
        if (d.id !== rawat.id) {
          await deleteDoc(doc(db, 'stations', d.id));
        }
      }
      await onRefreshData();
      notify('Removed other stations. Only Rawat Associates Hub remains.');
    } catch {
      notify('Could not remove other stations.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSingleReview = async (rev: StationReview & { stationName: string }) => {
    if (!canEdit) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, `stations/${rev.stationId}/reviews/${rev.id}`));
      setAllReviews((prev) => prev.filter((r) => !(r.stationId === rev.stationId && r.id === rev.id)));
      notify('Review deleted.');
    } catch {
      notify('Failed to delete review.');
    } finally {
      setBusy(false);
    }
  };

  const handleBlockAndDeleteReviewer = async (rev: StationReview & { stationName: string }) => {
    if (!canEdit || !rev.authorId) return;
    setBusy(true);
    try {
      const authorReviews = allReviews.filter((r) => r.authorId === rev.authorId);
      for (const item of authorReviews) {
        await deleteDoc(doc(db, `stations/${item.stationId}/reviews/${item.id}`));
      }
      await setDoc(doc(db, 'blockedReviewers', rev.authorId), {
        displayName: (rev.authorName || 'Rider').slice(0, 80),
        reason: 'Removed by Admin',
        updatedAt: serverTimestamp(),
      });
      setAllReviews((prev) => prev.filter((r) => r.authorId !== rev.authorId));
      setBlockedUsers((prev) => [
        ...prev.filter((u) => u.uid !== rev.authorId),
        { uid: rev.authorId, displayName: rev.authorName, reason: 'Removed by Admin' },
      ]);
      notify(`Deleted reviews and blocked ${rev.authorName}.`);
    } catch {
      notify('Could not block reviewer.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnblockReviewer = async (uid: string) => {
    if (!canEdit) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'blockedReviewers', uid));
      setBlockedUsers((prev) => prev.filter((u) => u.uid !== uid));
      notify('Reviewer unblocked.');
    } catch {
      notify('Could not unblock reviewer.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddWhatsappNumber = () => {
    const cleaned = newWhatsappInput.replace(/\D/g, '').slice(0, 20);
    if (cleaned.length < 7) {
      notify('Enter a valid WhatsApp number with country code (e.g. 918941875809).');
      return;
    }
    const existing = configDraft.whatsappNumbers || [];
    if (existing.includes(cleaned)) {
      setNewWhatsappInput('');
      return;
    }
    if (existing.length >= 6) {
      notify('Maximum 6 WhatsApp numbers allowed.');
      return;
    }
    const updated = [...existing, cleaned];
    setConfigDraft({ ...configDraft, whatsappNumbers: updated, whatsappNumber: updated[0] || '' });
    setNewWhatsappInput('');
  };

  const handleRemoveWhatsappNumber = (num: string) => {
    const updated = (configDraft.whatsappNumbers || []).filter((n) => n !== num);
    setConfigDraft({ ...configDraft, whatsappNumbers: updated, whatsappNumber: updated[0] || '' });
  };

  const handleSaveFestivalSelection = async (festivalId: string) => {
    onChangeForcedFestival(festivalId);
    if (!canEdit) return;
    try {
      await setDoc(doc(db, 'siteConfig', 'main'), {
        showroomName: siteConfig.showroomName,
        brandSubtitle: siteConfig.brandSubtitle || '',
        tagline: siteConfig.tagline || '',
        address: siteConfig.address,
        city: siteConfig.city || 'Kotdwara',
        phones: (siteConfig.phones || []).slice(0, 4),
        email: siteConfig.email || '',
        whatsappNumber: normalizeWaList(siteConfig)[0] || '',
        whatsappNumbers: normalizeWaList(siteConfig),
        hours: siteConfig.hours || '',
        logoUrl: siteConfig.logoUrl || '/icon.svg',
        heroImageUrl: siteConfig.heroImageUrl || '',
        heroTitle: siteConfig.heroTitle || '',
        heroSubtitle: siteConfig.heroSubtitle || '',
        festivalAutoEnabled: festivalId !== 'none',
        forcedFestivalId: festivalId,
        androidApkUrl: siteConfig.androidApkUrl || '',
        iosAppUrl: siteConfig.iosAppUrl || '',
        playStoreUrl: siteConfig.playStoreUrl || '',
        webAppUrl: siteConfig.webAppUrl || '',
        footerCopyright: siteConfig.footerCopyright || '',
        updatedAt: serverTimestamp(),
      });
      await onRefreshData();
      notify(`Festival theme set to: ${festivalId}`);
    } catch {
      notify('Preview updated locally (could not save to cloud).');
    }
  };

  const handleSaveSiteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setBusy(true);
    const parsedPhones = phonesText
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
      .slice(0, 4);
    try {
      await setDoc(doc(db, 'siteConfig', 'main'), {
        showroomName: configDraft.showroomName.trim().slice(0, 100) || 'Electrino EV',
        brandSubtitle: (configDraft.brandSubtitle || '').slice(0, 80),
        tagline: (configDraft.tagline || '').slice(0, 160),
        address: configDraft.address.trim().slice(0, 220) || 'Kotdwara, Uttarakhand',
        city: (configDraft.city || 'Kotdwara').slice(0, 60),
        phones: parsedPhones,
        email: (configDraft.email || '').slice(0, 120),
        whatsappNumber: (configDraft.whatsappNumbers?.[0] || configDraft.whatsappNumber || '').replace(/\D/g, '').slice(0, 24),
        whatsappNumbers: (configDraft.whatsappNumbers || []).map((n) => n.replace(/\D/g, '')).filter(Boolean).slice(0, 6),
        hours: (configDraft.hours || '').slice(0, 80),
        logoUrl: (configDraft.logoUrl || '/icon.svg').slice(0, 500),
        heroImageUrl: (configDraft.heroImageUrl || '').slice(0, 500),
        heroTitle: (configDraft.heroTitle || '').slice(0, 120),
        heroSubtitle: (configDraft.heroSubtitle || '').slice(0, 280),
        festivalAutoEnabled: Boolean(configDraft.festivalAutoEnabled),
        forcedFestivalId: (configDraft.forcedFestivalId || 'auto').slice(0, 40),
        androidApkUrl: (configDraft.androidApkUrl || '').slice(0, 300),
        iosAppUrl: (configDraft.iosAppUrl || '').slice(0, 300),
        playStoreUrl: (configDraft.playStoreUrl || '').slice(0, 300),
        webAppUrl: (configDraft.webAppUrl || '').slice(0, 300),
        footerCopyright: (configDraft.footerCopyright || '').slice(0, 160),
        updatedAt: serverTimestamp(),
      });
      await onRefreshData();
      notify('All website details saved live.');
    } catch {
      notify('Could not save website settings. Check field limits.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAdminRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuper || !adminDraft.uid.trim() || !adminDraft.email.trim()) return;
    setBusy(true);
    try {
      const uid = adminDraft.uid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
      await setDoc(doc(db, 'admins', uid), {
        email: adminDraft.email.trim().slice(0, 120),
        displayName: adminDraft.displayName.trim().slice(0, 80),
        role: adminDraft.role,
        updatedAt: serverTimestamp(),
      });
      setAdmins((prev) => [
        ...prev.filter((a) => a.uid !== uid),
        { uid, email: adminDraft.email.trim(), displayName: adminDraft.displayName.trim(), role: adminDraft.role },
      ]);
      setAdminDraft({ uid: '', email: '', displayName: '', role: 'editor' });
      notify('Admin role saved.');
    } catch {
      notify('Could not assign role.');
    } finally {
      setBusy(false);
    }
  };

  const handleBookingStatus = async (b: TestRideBooking, status: TestRideBooking['status']) => {
    if (!canEdit) return;
    try {
      await updateDoc(doc(db, 'bookings', b.id), {
        status,
        notes: b.notes || '',
      });
      setBookings((prev) => prev.map((x) => (x.id === b.id ? { ...x, status } : x)));
    } catch {
      notify('Could not update booking.');
    }
  };

  const nextFest = getNextUpcomingFestival();

  // Signed-out / Unauthorized gate — zero public capability hints
  if (!user || !role) {
    return (
      <section id="admin" className="mx-auto w-full max-w-md px-4 py-20 sm:px-6">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#11161D]">
          <Shield className="mx-auto h-9 w-9 text-emerald-600 dark:text-emerald-400" />
          <h2 className="mt-4 font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Account Sign In
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Authorized personnel only.
          </p>
          {authError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-500/40 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
            >
              {authError}
            </div>
          )}
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              onClick={onSignIn}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
            >
              Sign in with Google
            </button>
            {onClose && (
              <button
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Back to Site
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'vehicles', label: 'Vehicles & Photos', icon: <Bike className="h-4 w-4" /> },
    { id: 'campaigns', label: 'Push Campaigns', icon: <Bell className="h-4 w-4" /> },
    { id: 'festivals', label: 'Festival Themes', icon: <Sparkles className="h-4 w-4" /> },
    { id: 'stations', label: 'Stations & Rides', icon: <MapPin className="h-4 w-4" /> },
    { id: 'settings', label: 'Site, Logo & Contact', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <section id="admin" className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
      <div className="mb-6 flex flex-col gap-4 border-b border-slate-200 pb-5 dark:border-slate-800 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <BrandLogo src={siteConfig.logoUrl} alt={siteConfig.showroomName} className="h-10 w-10" />
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
              {siteConfig.showroomName} — Admin
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {user.email} · <span className="font-medium text-emerald-700 dark:text-emerald-400">{role.replace('_', ' ')}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onClose && (
            <button
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#11161D] dark:text-slate-300 whitespace-nowrap shrink-0"
            >
              Back to Site
            </button>
          )}
          {canEdit && (
            <button
              onClick={handleSeedDatabase}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-[#11161D] dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              <Database className="h-3.5 w-3.5" />
              Sync Default Catalog
            </button>
          )}
          <button
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#11161D] dark:text-slate-300 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="mb-5 rounded-lg border border-emerald-500/40 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Workspace Tabs */}
      <div className="mb-6 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === item.id
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: ANALYTICS */}
      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Total Visits', value: stats.totalVisits.toLocaleString(), sub: 'Recorded sessions' },
              { label: 'Unique Visitors', value: stats.uniqueUsers.toLocaleString(), sub: 'Distinct visitor IDs' },
              { label: 'Total Time Spent', value: formatDuration(stats.totalTimeSec), sub: 'Cumulative engagement' },
              { label: 'Avg Session Time', value: formatDuration(stats.avgTimeSec), sub: `${stats.avgPages} sections / visit` },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#11161D]"
              >
                <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
                <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                  {kpi.value}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{kpi.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#11161D] lg:col-span-8">
              <h3 className="font-display text-base font-semibold">Daily Visits &amp; Unique Users</h3>
              <div className="mt-4 h-64 w-full">
                {stats.dailyChart.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-slate-500">
                    Visitor sessions will appear here automatically as users browse.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.dailyChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                      <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="visits" name="Visits" fill="#059669" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="unique" name="Unique" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#11161D] lg:col-span-4">
              <h3 className="font-display text-base font-semibold">Device &amp; Language</h3>
              <div className="mt-4 space-y-3 text-xs">
                {(['mobile', 'desktop', 'tablet'] as const).map((d) => {
                  const count = stats.deviceCounts[d] || 0;
                  const pct = stats.totalVisits ? Math.round((count / stats.totalVisits) * 100) : 0;
                  return (
                    <div key={d}>
                      <div className="flex justify-between capitalize">
                        <span>{d}</span>
                        <span className="font-mono tabular-nums">{count} ({pct}%)</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
                <div className="pt-3 font-medium text-slate-500">Languages</div>
                {Object.entries(stats.langCounts).map(([code, count]) => (
                  <div key={code} className="flex justify-between">
                    <span className="uppercase">{code}</span>
                    <span className="font-mono tabular-nums">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: VEHICLES & MULTI-IMAGE UPLOAD */}
      {tab === 'vehicles' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold">
              Manage Models, Prices &amp; Photos ({vehicles.length})
            </h3>
            {canEdit && (
              <button
                onClick={() => {
                  setGalleryLinkDraft('');
                  setFeatureDraft('');
                  setEditingVehicle({
                    id: '',
                    name: '',
                    slug: '',
                    category: 'low-speed',
                    tagline: '',
                    priceInr: 62000,
                    mrpInr: 68000,
                    rangeKm: 80,
                    topSpeedKmh: 25,
                    batterySpec: '60V Lithium-ion (32Ah)',
                    motorWatt: 250,
                    chargingHours: '3–4 hrs',
                    warrantyYears: 3,
                    weightKg: 74,
                    runningCostPerKm: 0.15,
                    imageUrl: '/src/assets/images/ev_one_front_v2_1798700061896.jpg',
                    galleryUrls: [],
                    colors: ['#0F172A', '#F8FAFC'],
                    highlights: ['Home 5A charging'],
                    licenseRequired: false,
                    inStock: true,
                    featured: false,
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Scooter
              </button>
            )}
          </div>

          {editingVehicle && (
            <form
              onSubmit={handleSaveVehicle}
              className="space-y-4 rounded-xl border border-emerald-500/40 bg-white p-5 dark:bg-[#11161D]"
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="space-y-1 text-[11px] text-slate-500">
                  <span>Model Name</span>
                  <input
                    required
                    placeholder="Model Name"
                    value={editingVehicle.name}
                    onChange={(e) =>
                      setEditingVehicle({
                        ...editingVehicle,
                        name: e.target.value,
                        slug: editingVehicle.id
                          ? editingVehicle.slug
                          : e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="space-y-1 text-[11px] text-slate-500">
                  <span>MRP (₹) — Strikethrough</span>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 58000"
                    value={editingVehicle.mrpInr || ''}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, mrpInr: Number(e.target.value) || 0 })
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="space-y-1 text-[11px] text-slate-500">
                  <span>
                    Offer Price (₹)
                    {editingVehicle.mrpInr && editingVehicle.mrpInr > editingVehicle.priceInr
                      ? ` · ${Math.round(((editingVehicle.mrpInr - editingVehicle.priceInr) / editingVehicle.mrpInr) * 100)}% OFF`
                      : ''}
                  </span>
                  <input
                    required
                    type="number"
                    min={1}
                    placeholder="e.g. 52000"
                    value={editingVehicle.priceInr}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, priceInr: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
                {editingVehicle.priceInr > 0 && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:col-span-2 lg:col-span-3 dark:border-slate-700 dark:bg-slate-900/70">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Home Screen Preview:
                    </span>
                    {editingVehicle.mrpInr && editingVehicle.mrpInr > editingVehicle.priceInr ? (
                      <>
                        <span className="text-slate-500 dark:text-slate-400">
                          MRP{' '}
                          <span className="font-mono line-through decoration-rose-500/80 decoration-2 tabular-nums">
                            {formatInr(editingVehicle.mrpInr)}
                          </span>
                        </span>
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                          {Math.round(((editingVehicle.mrpInr - editingVehicle.priceInr) / editingVehicle.mrpInr) * 100)}% OFF
                        </span>
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          Offer Price{' '}
                          <strong className="font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatInr(editingVehicle.priceInr)}
                          </strong>
                        </span>
                      </>
                    ) : (
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Offer Price{' '}
                        <strong className="font-mono font-bold tabular-nums">
                          {formatInr(editingVehicle.priceInr)}
                        </strong>{' '}
                        <span className="text-[11px] text-slate-400">
                          (MRP higher than Offer Price daalne par strikethrough line dikhegi)
                        </span>
                      </span>
                    )}
                  </div>
                )}
                <input
                  required
                  type="number"
                  placeholder="Range (km)"
                  value={editingVehicle.rangeKm}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, rangeKm: Number(e.target.value) })}
                  className="rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <input
                  required
                  type="number"
                  placeholder="Top Speed (km/h)"
                  value={editingVehicle.topSpeedKmh}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, topSpeedKmh: Number(e.target.value) })}
                  className="rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <input
                  required
                  placeholder="Battery Spec"
                  value={editingVehicle.batterySpec}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, batterySpec: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <select
                  value={editingVehicle.category}
                  onChange={(e) =>
                    setEditingVehicle({
                      ...editingVehicle,
                      category: e.target.value as Vehicle['category'],
                      licenseRequired: e.target.value === 'high-speed',
                    })
                  }
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="low-speed">Non-RTO (Low-Speed)</option>
                  <option value="high-speed">RTO (High-Speed)</option>
                </select>
              </div>

              {/* Primary Image: URL + Mobile Upload */}
              <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Primary Image (Paste Link or Upload from Mobile)
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    required
                    placeholder="Primary Image URL"
                    value={editingVehicle.imageUrl}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, imageUrl: e.target.value })}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-emerald-600/40 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 whitespace-nowrap shrink-0">
                    <ImagePlus className="h-3.5 w-3.5" />
                    {uploading ? 'Uploading...' : 'Upload from Mobile'}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploading}
                      onChange={(e) => handleVehicleFilesUpload(e, 'primary')}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Extra Gallery Images (up to 6) */}
                <div className="pt-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Gallery Photos (up to 6 additional images)
                  </div>
                  <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                    <input
                      placeholder="Add extra image URL and press Add"
                      value={galleryLinkDraft}
                      onChange={(e) => setGalleryLinkDraft(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = galleryLinkDraft.trim();
                        if (!clean) return;
                        setEditingVehicle((prev) =>
                          prev
                            ? {
                                ...prev,
                                galleryUrls: [...(prev.galleryUrls || []), clean].slice(0, 6),
                              }
                            : prev
                        );
                        setGalleryLinkDraft('');
                      }}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      Add Link
                    </button>
                    <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 whitespace-nowrap shrink-0">
                      <ImagePlus className="h-3.5 w-3.5" />
                      Upload Multiple
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={uploading}
                        onChange={(e) => handleVehicleFilesUpload(e, 'gallery')}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {(editingVehicle.galleryUrls || []).length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {(editingVehicle.galleryUrls || []).map((url, idx) => (
                        <div key={`${url}-${idx}`} className="relative h-16 w-20 overflow-hidden rounded-md border border-slate-200 dark:border-slate-700">
                          <img src={url} alt={`Gallery ${idx + 1}`} className="h-full w-full object-cover" />
                          <button
                            type="button"
                            aria-label="Remove image"
                            onClick={() =>
                              setEditingVehicle((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      galleryUrls: (prev.galleryUrls || []).filter((_, i) => i !== idx),
                                    }
                                  : prev
                              )
                            }
                            className="absolute right-0.5 top-0.5 rounded-full bg-black/70 p-0.5 text-white"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Scooter Features / Highlights Editor */}
              <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Scooter Features / Highlights ({(editingVehicle.highlights || []).length}/12)
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    placeholder="e.g. Reverse gear, USB charger, Anti-theft lock..."
                    value={featureDraft}
                    onChange={(e) => setFeatureDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const clean = featureDraft.trim();
                        if (!clean) return;
                        setEditingVehicle((prev) =>
                          prev
                            ? { ...prev, highlights: [...(prev.highlights || []), clean].slice(0, 12) }
                            : prev
                        );
                        setFeatureDraft('');
                      }
                    }}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = featureDraft.trim();
                      if (!clean) return;
                      setEditingVehicle((prev) =>
                        prev
                          ? { ...prev, highlights: [...(prev.highlights || []), clean].slice(0, 12) }
                          : prev
                      );
                      setFeatureDraft('');
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Feature
                  </button>
                </div>
                {(editingVehicle.highlights || []).length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(editingVehicle.highlights || []).map((feat, idx) => (
                      <span
                        key={`${feat}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        {feat}
                        <button
                          type="button"
                          aria-label="Remove feature"
                          onClick={() =>
                            setEditingVehicle((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    highlights: (prev.highlights || []).filter((_, i) => i !== idx),
                                  }
                                : prev
                            )
                          }
                          className="text-rose-500 hover:text-rose-700"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-xs">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={editingVehicle.inStock}
                      onChange={(e) => setEditingVehicle({ ...editingVehicle, inStock: e.target.checked })}
                    />
                    In Stock
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={Boolean(editingVehicle.featured)}
                      onChange={(e) => setEditingVehicle({ ...editingVehicle, featured: e.target.checked })}
                    />
                    Featured
                  </label>
                </div>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={busy || uploading}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Model
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingVehicle(null)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-xs dark:border-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#11161D]">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="p-3">Model</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Price</th>
                  <th className="p-3">Range</th>
                  <th className="p-3">Photos</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {vehicles.map((v) => (
                  <tr key={v.id} className="border-t border-slate-100 dark:border-slate-800/60">
                    <td className="p-3 font-medium text-slate-900 dark:text-slate-100">{v.name}</td>
                    <td className="p-3 text-slate-500">{v.category === 'high-speed' ? 'RTO' : 'Non-RTO'}</td>
                    <td className="p-3 font-mono tabular-nums">
                      <div>{formatInr(v.priceInr)}</div>
                      {v.mrpInr && v.mrpInr > v.priceInr && (
                        <div className="text-[10px] text-slate-400 line-through">{formatInr(v.mrpInr)}</div>
                      )}
                    </td>
                    <td className="p-3 font-mono tabular-nums">{v.rangeKm} km</td>
                    <td className="p-3 font-mono tabular-nums">{1 + (v.galleryUrls?.length || 0)}</td>
                    <td className="p-3 text-right">
                      {canEdit && (
                        <div className="inline-flex gap-3">
                          <button
                            onClick={() => {
                              setGalleryLinkDraft('');
                              setFeatureDraft('');
                              setEditingVehicle(v);
                            }}
                            className="text-emerald-700 hover:underline dark:text-emerald-400"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDeleteVehicle(v.id)}
                            className="text-rose-600 hover:underline dark:text-rose-400"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: PUSH CAMPAIGNS */}
      {tab === 'campaigns' && (
        <div className="space-y-6">
          {canEdit && (
            <form
              onSubmit={handleCreateCampaign}
              className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#11161D] sm:grid-cols-2"
            >
              <input
                required
                placeholder="Campaign Title"
                value={newCampaign.title}
                onChange={(e) => setNewCampaign({ ...newCampaign, title: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={newCampaign.scheduledDate}
                  onChange={(e) => setNewCampaign({ ...newCampaign, scheduledDate: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <select
                  value={newCampaign.status}
                  onChange={(e) => setNewCampaign({ ...newCampaign, status: e.target.value as Campaign['status'] })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="active">Active (Live Now)</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
              <input
                required
                placeholder="Push notification message"
                value={newCampaign.message}
                onChange={(e) => setNewCampaign({ ...newCampaign, message: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 sm:col-span-2"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
              >
                <Bell className="h-3.5 w-3.5" />
                Launch / Schedule Campaign
              </button>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#11161D]">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="p-3">Campaign</th>
                  <th className="p-3">Schedule</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Impressions</th>
                  <th className="p-3">Clicks</th>
                  <th className="p-3">CTR</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => {
                  const ctr = c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(1) : '0.0';
                  return (
                    <tr key={c.id} className="border-t border-slate-100 dark:border-slate-800/60">
                      <td className="p-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">{c.title}</div>
                        <div className="line-clamp-1 text-slate-500">{c.message}</div>
                      </td>
                      <td className="p-3 font-mono tabular-nums">{c.scheduledDate || '—'}</td>
                      <td className="p-3 capitalize">{c.status}</td>
                      <td className="p-3 font-mono tabular-nums">{c.impressions.toLocaleString()}</td>
                      <td className="p-3 font-mono tabular-nums">{c.clicks.toLocaleString()}</td>
                      <td className="p-3 font-mono tabular-nums">{ctr}%</td>
                      <td className="p-3 text-right">
                        {canEdit && (
                          <div className="inline-flex gap-2">
                            {c.status !== 'active' ? (
                              <button
                                onClick={() => handleUpdateCampaignStatus(c, 'active')}
                                className="text-emerald-700 hover:underline dark:text-emerald-400"
                              >
                                Activate
                              </button>
                            ) : (
                              <button
                                onClick={() => handleUpdateCampaignStatus(c, 'sent')}
                                className="text-amber-700 hover:underline dark:text-amber-400"
                              >
                                Complete
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteCampaign(c.id)}
                              className="text-rose-600 hover:underline dark:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: FESTIVALS (ADMIN ONLY) */}
      {tab === 'festivals' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#11161D]">
          <h3 className="font-display text-base font-semibold">
            Lifetime Auto-Updating Festival Theme Engine (2025–2040)
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Activates automatically <strong>5 days before</strong> each festival with calm 3D effects and switches to a <strong>unique celebration animation</strong> on festival day. Next upcoming: <strong>{nextFest.festival.name}</strong> ({nextFest.daysUntil} days away).
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={() => handleSaveFestivalSelection('auto')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                forcedFestivalId === 'auto'
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              Auto (Date-Based)
            </button>
            <button
              onClick={() => handleSaveFestivalSelection('none')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                forcedFestivalId === 'none'
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              Off
            </button>
            {FESTIVALS.map((f) => (
              <button
                key={f.id}
                onClick={() => handleSaveFestivalSelection(f.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  forcedFestivalId === f.id
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {f.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: STATIONS (ADD, EDIT & DELETE) + BOOKINGS */}
      {tab === 'stations' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold">
              Charging Stations ({stations.length})
            </h3>
            {canEdit && (
              <div className="flex flex-wrap gap-2">
                {stations.length > 1 && (
                  <button
                    onClick={handleKeepOnlyRawatHub}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Keep Only Rawat Associates
                  </button>
                )}
                <button
                  onClick={() =>
                    setEditingStation({
                      id: '',
                      name: '',
                      address: '',
                      city: 'Kotdwara',
                      lat: 29.7437886,
                      lng: 78.5048121,
                      chargerType: 'AC Type 2',
                      powerKw: 7.4,
                      pricePerKwh: 10,
                      hours: '9:00 AM – 9:00 PM',
                      status: 'open',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Station
                </button>
              </div>
            )}
          </div>

          {editingStation && (
            <form
              onSubmit={handleSaveStation}
              className="grid gap-3 rounded-xl border border-emerald-500/40 bg-white p-5 text-xs dark:bg-[#11161D] sm:grid-cols-2 lg:grid-cols-3"
            >
              <input
                required
                placeholder="Station Name"
                value={editingStation.name}
                onChange={(e) => setEditingStation({ ...editingStation, name: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                required
                placeholder="Address"
                value={editingStation.address}
                onChange={(e) => setEditingStation({ ...editingStation, address: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                placeholder="City"
                value={editingStation.city}
                onChange={(e) => setEditingStation({ ...editingStation, city: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="number"
                step="0.0001"
                placeholder="Lat"
                value={editingStation.lat}
                onChange={(e) => setEditingStation({ ...editingStation, lat: Number(e.target.value) })}
                className="rounded-lg border border-slate-200 px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="number"
                step="0.0001"
                placeholder="Lng"
                value={editingStation.lng}
                onChange={(e) => setEditingStation({ ...editingStation, lng: Number(e.target.value) })}
                className="rounded-lg border border-slate-200 px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-900"
              />
              <select
                value={editingStation.chargerType}
                onChange={(e) =>
                  setEditingStation({
                    ...editingStation,
                    chargerType: e.target.value as ChargingStation['chargerType'],
                  })
                }
                className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="Fast DC">Fast DC</option>
                <option value="AC Type 2">AC Type 2</option>
                <option value="15A Socket">15A Socket</option>
                <option value="Swappable">Swappable</option>
              </select>
              <input
                type="number"
                step="0.1"
                placeholder="Power (kW)"
                value={editingStation.powerKw}
                onChange={(e) => setEditingStation({ ...editingStation, powerKw: Number(e.target.value) })}
                className="rounded-lg border border-slate-200 px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="number"
                placeholder="₹/kWh"
                value={editingStation.pricePerKwh || 10}
                onChange={(e) => setEditingStation({ ...editingStation, pricePerKwh: Number(e.target.value) })}
                className="rounded-lg border border-slate-200 px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-900"
              />
              <select
                value={editingStation.status}
                onChange={(e) =>
                  setEditingStation({
                    ...editingStation,
                    status: e.target.value as ChargingStation['status'],
                  })
                }
                className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="open">Open</option>
                <option value="busy">Busy</option>
                <option value="maintenance">Maintenance</option>
              </select>
              <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700"
                >
                  Save Station
                </button>
                <button
                  type="button"
                  onClick={() => setEditingStation(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 dark:border-slate-700"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#11161D]">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="p-3">Station</th>
                  <th className="p-3">City</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Power</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {stations.map((s) => (
                  <tr key={s.id} className="border-t border-slate-100 dark:border-slate-800/60">
                    <td className="p-3 font-medium text-slate-900 dark:text-slate-100">{s.name}</td>
                    <td className="p-3">{s.city}</td>
                    <td className="p-3">{s.chargerType}</td>
                    <td className="p-3 font-mono tabular-nums">{s.powerKw} kW</td>
                    <td className="p-3 capitalize">{s.status}</td>
                    <td className="p-3 text-right">
                      {canEdit && (
                        <div className="inline-flex gap-3">
                          <button
                            onClick={() => setEditingStation(s)}
                            className="text-emerald-700 hover:underline dark:text-emerald-400"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDeleteStation(s.id)}
                            className="inline-flex items-center gap-1 text-rose-600 hover:underline dark:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#11161D]">
            <h3 className="font-display text-base font-semibold">Test Ride Bookings ({bookings.length})</h3>
            <div className="mt-3 max-h-80 space-y-2 overflow-y-auto text-xs">
              {bookings.length === 0 ? (
                <p className="text-slate-500">No bookings yet.</p>
              ) : (
                bookings.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3 dark:border-slate-800"
                  >
                    <div>
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {b.customerName} · {b.vehicleName}
                      </div>
                      <div className="font-mono text-slate-500">
                        {b.phone} · {b.preferredDate}
                      </div>
                    </div>
                    <select
                      value={b.status}
                      onChange={(e) => handleBookingStatus(b, e.target.value as TestRideBooking['status'])}
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="pending">Pending</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                ))
              )}
            </div>
          </div>
          {/* Rider Reviews & Blocked Users Moderation */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#11161D]">
              <h3 className="font-display text-base font-semibold">
                Rider Reviews ({allReviews.length})
              </h3>
              <div className="mt-3 max-h-80 space-y-2 overflow-y-auto text-xs">
                {allReviews.length === 0 ? (
                  <p className="text-slate-500">No rider reviews submitted yet.</p>
                ) : (
                  allReviews.map((rev) => (
                    <div
                      key={`${rev.stationId}-${rev.id}`}
                      className="rounded-lg border border-slate-100 p-3 dark:border-slate-800"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {rev.authorName}
                          </span>
                          <span className="ml-2 font-mono text-amber-600 dark:text-amber-400">
                            {rev.rating}/5
                          </span>
                          <span className="ml-2 text-[11px] text-slate-500">
                            {rev.stationName}
                          </span>
                        </div>
                        {canEdit && (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleDeleteSingleReview(rev)}
                              disabled={busy}
                              className="inline-flex items-center gap-1 text-rose-600 hover:underline dark:text-rose-400"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                            <button
                              onClick={() => handleBlockAndDeleteReviewer(rev)}
                              disabled={busy}
                              className="inline-flex items-center gap-1 rounded border border-rose-500/40 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/15"
                            >
                              <ShieldOff className="h-3 w-3" />
                              Remove User
                            </button>
                          </div>
                        )}
                      </div>
                      <p className="mt-1.5 text-slate-600 dark:text-slate-400">{rev.comment}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#11161D]">
              <h3 className="font-display text-base font-semibold">
                Blocked Review Users ({blockedUsers.length})
              </h3>
              <div className="mt-3 max-h-80 space-y-2 overflow-y-auto text-xs">
                {blockedUsers.length === 0 ? (
                  <p className="text-slate-500">No blocked users.</p>
                ) : (
                  blockedUsers.map((u) => (
                    <div
                      key={u.uid}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3 dark:border-slate-800"
                    >
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {u.displayName || 'Blocked Rider'}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">{u.uid}</div>
                      </div>
                      {canEdit && (
                        <button
                          onClick={() => handleUnblockReviewer(u.uid)}
                          disabled={busy}
                          className="rounded border border-emerald-500/40 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
                        >
                          Unblock
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: FULL SITE, LOGO, PHONES, ADDRESS, APP LINKS & RBAC */}
      {tab === 'settings' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleSaveSiteConfig}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-xs dark:border-slate-800 dark:bg-[#11161D]"
          >
            <h3 className="font-display text-base font-semibold">Edit Website, Logo &amp; Contact</h3>

            <div className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <BrandLogo src={configDraft.logoUrl} alt={configDraft.showroomName} className="h-12 w-12" />
              <div className="flex-1 space-y-1.5">
                <input
                  placeholder="Logo Image URL (/icon.svg or https://...)"
                  value={configDraft.logoUrl || ''}
                  onChange={(e) => setConfigDraft({ ...configDraft, logoUrl: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                />
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-emerald-700 hover:underline dark:text-emerald-400">
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Upload logo from mobile / device</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploading}
                    onChange={(e) => handleBrandFileUpload(e, 'logoUrl')}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <input
                placeholder="Brand / Showroom Name"
                value={configDraft.showroomName}
                onChange={(e) => setConfigDraft({ ...configDraft, showroomName: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                placeholder="Subtitle below Logo Name (optional)"
                value={configDraft.brandSubtitle || ''}
                onChange={(e) => setConfigDraft({ ...configDraft, brandSubtitle: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <input
                placeholder="City"
                value={configDraft.city || ''}
                onChange={(e) => setConfigDraft({ ...configDraft, city: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                placeholder="Tagline"
                value={configDraft.tagline || ''}
                onChange={(e) => setConfigDraft({ ...configDraft, tagline: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <input
              placeholder="Footer Copyright Text (e.g. © 2026 Rawat Associates · Authorized Electrino EV Dealer)"
              value={configDraft.footerCopyright || ''}
              onChange={(e) => setConfigDraft({ ...configDraft, footerCopyright: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
            <textarea
              rows={2}
              placeholder="Full Showroom Address"
              value={configDraft.address}
              onChange={(e) => setConfigDraft({ ...configDraft, address: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                placeholder="Opening Hours"
                value={configDraft.hours || ''}
                onChange={(e) => setConfigDraft({ ...configDraft, hours: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                placeholder="Email"
                value={configDraft.email || ''}
                onChange={(e) => setConfigDraft({ ...configDraft, email: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <input
              placeholder="Phone numbers (comma separated, e.g. +91-8941875809, +91-7906109154)"
              value={phonesText}
              onChange={(e) => setPhonesText(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-900"
            />
            <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="font-semibold text-slate-700 dark:text-slate-300">
                WhatsApp Numbers ({(configDraft.whatsappNumbers || []).length}/6)
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  placeholder="Add number with country code (e.g. 918941875809)"
                  value={newWhatsappInput}
                  onChange={(e) => setNewWhatsappInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddWhatsappNumber();
                    }
                  }}
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={handleAddWhatsappNumber}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 font-medium text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {(configDraft.whatsappNumbers || []).length === 0 ? (
                  <span className="text-[11px] text-slate-500">No WhatsApp numbers added.</span>
                ) : (
                  (configDraft.whatsappNumbers || []).map((num) => (
                    <span
                      key={num}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      +{num}
                      <button
                        type="button"
                        onClick={() => handleRemoveWhatsappNumber(num)}
                        aria-label={`Remove WhatsApp ${num}`}
                        className="text-rose-500 hover:text-rose-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="font-semibold text-slate-700 dark:text-slate-300">Hero Content</div>
              <input
                placeholder="Hero Headline"
                value={configDraft.heroTitle || ''}
                onChange={(e) => setConfigDraft({ ...configDraft, heroTitle: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
              <textarea
                rows={2}
                placeholder="Hero Subtitle"
                value={configDraft.heroSubtitle || ''}
                onChange={(e) => setConfigDraft({ ...configDraft, heroSubtitle: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  placeholder="Hero Image URL"
                  value={configDraft.heroImageUrl || ''}
                  onChange={(e) => setConfigDraft({ ...configDraft, heroImageUrl: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
                <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 whitespace-nowrap shrink-0">
                  <ImagePlus className="h-3.5 w-3.5" />
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploading}
                    onChange={(e) => handleBrandFileUpload(e, 'heroImageUrl')}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="font-semibold text-slate-700 dark:text-slate-300">
                Optional App Links (leave blank to show PWA only)
              </div>
              <input
                placeholder="Web App / PWA URL"
                value={configDraft.webAppUrl || ''}
                onChange={(e) => setConfigDraft({ ...configDraft, webAppUrl: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                placeholder="Android APK URL (optional)"
                value={configDraft.androidApkUrl || ''}
                onChange={(e) => setConfigDraft({ ...configDraft, androidApkUrl: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                placeholder="Play Store URL (optional)"
                value={configDraft.playStoreUrl || ''}
                onChange={(e) => setConfigDraft({ ...configDraft, playStoreUrl: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                placeholder="iOS App Store URL (optional)"
                value={configDraft.iosAppUrl || ''}
                onChange={(e) => setConfigDraft({ ...configDraft, iosAppUrl: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            {canEdit && (
              <button
                type="submit"
                disabled={busy || uploading}
                className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Save All Website Settings
              </button>
            )}
          </form>

          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 text-xs dark:border-slate-800 dark:bg-[#11161D]">
            <h3 className="font-display text-base font-semibold">Team Roles (RBAC)</h3>
            <p className="text-slate-500">
              Super Admins can grant <code className="font-mono">editor</code> or <code className="font-mono">analyst</code> access to team UIDs.
            </p>
            {isSuper && (
              <form onSubmit={handleSaveAdminRole} className="space-y-2">
                <input
                  required
                  placeholder="User Firebase UID"
                  value={adminDraft.uid}
                  onChange={(e) => setAdminDraft({ ...adminDraft, uid: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-900"
                />
                <input
                  required
                  type="email"
                  placeholder="User Email"
                  value={adminDraft.email}
                  onChange={(e) => setAdminDraft({ ...adminDraft, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
                <select
                  value={adminDraft.role}
                  onChange={(e) => setAdminDraft({ ...adminDraft, role: e.target.value as AdminUserRecord['role'] })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="editor">Editor (Full Content Control)</option>
                  <option value="analyst">Analyst (Analytics Read-only)</option>
                  <option value="super_admin">Super Admin (Full RBAC)</option>
                </select>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-slate-900 px-4 py-2 font-medium text-white dark:bg-emerald-600"
                >
                  Assign Role
                </button>
              </form>
            )}
            <div className="space-y-1.5 pt-2">
              {admins.map((a) => (
                <div key={a.uid} className="flex items-center justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
                  <span>{a.email}</span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-400">{a.role}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
