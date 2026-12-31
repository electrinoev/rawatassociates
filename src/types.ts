export type LanguageCode = 'en' | 'hi' | 'hn' | 'es' | 'fr';

export type AdminRole = 'super_admin' | 'editor' | 'analyst' | null;

export interface Vehicle {
  id: string;
  name: string;
  slug: string;
  category: 'low-speed' | 'high-speed';
  tagline?: string;
  priceInr: number;
  mrpInr?: number;
  rangeKm: number;
  topSpeedKmh: number;
  batterySpec: string;
  motorWatt?: number;
  chargingHours?: string;
  warrantyYears?: number;
  weightKg?: number;
  runningCostPerKm?: number;
  imageUrl: string;
  galleryUrls?: string[];
  colors?: string[];
  highlights?: string[];
  licenseRequired?: boolean;
  inStock: boolean;
  featured?: boolean;
  updatedAt?: string;
}

export interface ChargingStation {
  id: string;
  name: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  chargerType: 'Fast DC' | 'AC Type 2' | '15A Socket' | 'Swappable';
  powerKw: number;
  connectors?: string[];
  hours?: string;
  pricePerKwh?: number;
  amenities?: string[];
  status: 'open' | 'maintenance' | 'busy';
  updatedAt?: string;
}

export interface StationReview {
  id: string;
  stationId: string;
  authorId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt?: string;
}

export interface SiteConfig {
  showroomName: string;
  brandSubtitle?: string;
  tagline?: string;
  address: string;
  city?: string;
  phones?: string[];
  email?: string;
  whatsappNumber?: string;
  whatsappNumbers?: string[];
  hours?: string;
  logoUrl?: string;
  heroImageUrl?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  festivalAutoEnabled: boolean;
  forcedFestivalId?: string;
  androidApkUrl?: string;
  iosAppUrl?: string;
  playStoreUrl?: string;
  webAppUrl?: string;
  footerCopyright?: string;
  updatedAt?: string;
}

export interface Campaign {
  id: string;
  title: string;
  message: string;
  festivalId?: string;
  scheduledDate?: string;
  status: 'draft' | 'scheduled' | 'active' | 'sent';
  targetLang?: 'all' | 'en' | 'hi' | 'es' | 'fr';
  ctaLabel?: string;
  ctaTarget?: string;
  impressions: number;
  clicks: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AnalyticsVisit {
  id: string;
  visitorId: string;
  dayKey: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  lang: string;
  durationSec: number;
  pagesViewed: number;
  lastSection?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName?: string;
  role: 'super_admin' | 'editor' | 'analyst';
  updatedAt?: string;
}

export interface TestRideBooking {
  id: string;
  customerName: string;
  phone: string;
  vehicleName: string;
  preferredDate: string;
  notes?: string;
  status: 'pending' | 'confirmed' | 'completed';
  createdAt?: string;
}

export interface BlockedReviewer {
  uid: string;
  displayName?: string;
  reason?: string;
  updatedAt?: string;
}

export type AppSection =
  | 'home'
  | 'catalog'
  | 'compare'
  | 'quiz'
  | 'stations'
  | 'app'
  | 'admin';
