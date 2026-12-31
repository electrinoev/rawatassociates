import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Plus, Search, X, Bike } from 'lucide-react';
import { Vehicle } from '../types';
import { calcMonthlyEmi, formatInr, Translations } from '../data/i18n';

interface CatalogSectionProps {
  vehicles: Vehicle[];
  compareIds: string[];
  onToggleCompare: (id: string) => void;
  onBookTestRide: (vehicleName: string) => void;
  t: Translations;
}

export const VehicleImage: React.FC<{ src: string; alt: string; className?: string }> = ({
  src,
  alt,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-200 to-slate-100 text-slate-500 dark:from-slate-800 dark:to-slate-900 dark:text-slate-400 ${className}`}
      >
        <Bike className="h-10 w-10 opacity-60" />
        <span className="mt-2 px-3 text-center text-xs font-medium">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      draggable={false}
    />
  );
};

interface VehicleCarouselProps {
  images: string[];
  alt: string;
  activeIdx?: number;
  onChangeIdx?: (idx: number) => void;
  onOpen?: () => void;
  className?: string;
}

const VehicleCarousel: React.FC<VehicleCarouselProps> = ({
  images,
  alt,
  activeIdx,
  onChangeIdx,
  onOpen,
  className = '',
}) => {
  const [internalIdx, setInternalIdx] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const didSwipeRef = useRef(false);

  const safeImages = images.length > 0 ? images : [''];
  const currentIdx = Math.min(activeIdx ?? internalIdx, safeImages.length - 1);

  const goTo = (next: number) => {
    const wrapped = (next + safeImages.length) % safeImages.length;
    if (onChangeIdx) onChangeIdx(wrapped);
    else setInternalIdx(wrapped);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (safeImages.length <= 1) return;
    touchStartX.current = e.touches[0].clientX;
    didSwipeRef.current = false;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || safeImages.length <= 1) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) > 35) {
      didSwipeRef.current = true;
      goTo(dx < 0 ? currentIdx + 1 : currentIdx - 1);
    }
  };

  return (
    <div
      className={`relative aspect-[4/3] w-full overflow-hidden bg-slate-100 select-none dark:bg-slate-900 ${onOpen ? 'cursor-pointer' : ''} ${className}`}
      style={{ touchAction: 'pan-y' }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onClick={() => {
        if (didSwipeRef.current) {
          didSwipeRef.current = false;
          return;
        }
        onOpen?.();
      }}
    >
      <div
        className="flex h-full w-full transition-transform duration-300 ease-out"
        style={{ transform: `translateX(-${currentIdx * 100}%)` }}
      >
        {safeImages.map((src, idx) => (
          <div key={`${src}-${idx}`} className="h-full w-full shrink-0">
            <VehicleImage src={src} alt={`${alt} ${idx + 1}`} className="h-full w-full object-cover" />
          </div>
        ))}
      </div>

      {safeImages.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous image"
            onClick={(e) => {
              e.stopPropagation();
              goTo(currentIdx - 1);
            }}
            className="absolute left-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-colors hover:bg-black/70"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next image"
            onClick={(e) => {
              e.stopPropagation();
              goTo(currentIdx + 1);
            }}
            className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-colors hover:bg-black/70"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <div className="absolute inset-x-0 bottom-2.5 flex items-center justify-center gap-1.5">
            {safeImages.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`View image ${idx + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  goTo(idx);
                }}
                className={`h-1.5 rounded-full transition-all ${
                  idx === currentIdx
                    ? 'w-4 bg-white shadow'
                    : 'w-1.5 bg-white/55 hover:bg-white/85'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export const CatalogSection: React.FC<CatalogSectionProps> = ({
  vehicles,
  compareIds,
  onToggleCompare,
  onBookTestRide,
  t,
}) => {
  const [category, setCategory] = useState<'all' | 'low-speed' | 'high-speed'>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'range-desc' | 'speed-desc'>('featured');
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [activeColor, setActiveColor] = useState<number>(0);
  const [activeImageIdx, setActiveImageIdx] = useState<number>(0);

  // EMI calculator state inside detail modal
  const [downPct, setDownPct] = useState(20);
  const [tenureMonths, setTenureMonths] = useState(24);
  const [interestRate, setInterestRate] = useState(11.5);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = vehicles.filter((v) => {
      if (category !== 'all' && v.category !== category) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.batterySpec.toLowerCase().includes(q) ||
        (v.tagline || '').toLowerCase().includes(q) ||
        String(v.rangeKm).includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'price-asc') return a.priceInr - b.priceInr;
      if (sortBy === 'range-desc') return b.rangeKm - a.rangeKm;
      if (sortBy === 'speed-desc') return b.topSpeedKmh - a.topSpeedKmh;
      return Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || a.priceInr - b.priceInr;
    });
  }, [vehicles, category, query, sortBy]);

  const openDetails = (v: Vehicle) => {
    setSelectedVehicle(v);
    setActiveColor(0);
    setActiveImageIdx(0);
    setDownPct(20);
    setTenureMonths(24);
  };

  return (
    <section id="catalog" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {t.sections.catalogTitle}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            {t.sections.catalogSub}
          </p>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {filtered.length} models
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
          {(
            [
              { id: 'all', label: t.actions.all },
              { id: 'low-speed', label: t.actions.lowSpeed },
              { id: 'high-speed', label: t.actions.highSpeed },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setCategory(tab.id)}
              className={`rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === tab.id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.actions.searchPlaceholder}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-[#11161D] dark:text-slate-100 sm:w-64"
            />
          </div>
          <select
            aria-label="Sort models"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-[#11161D] dark:text-slate-100"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="range-desc">Range: Highest First</option>
            <option value="speed-desc">Speed: Highest First</option>
          </select>
        </div>
      </div>

      {/* Vehicle Grid */}
      {filtered.length === 0 ? (
        category === 'high-speed' ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#11161D] sm:p-14">
            <h3 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
              RTO High-Speed Models — Coming Soon
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
              All currently available Electrino EV scooters are Non-RTO models. High-speed RTO models will appear here once launched.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => onBookTestRide('Upcoming RTO Model')}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
              >
                Register Interest
              </button>
              <button
                onClick={() => setCategory('low-speed')}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                View Non-RTO Models
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center dark:border-slate-800 dark:bg-[#11161D]">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No electric scooters matched your search.
            </p>
            <button
              onClick={() => {
                setQuery('');
                setCategory('all');
              }}
              className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
            >
              Reset Filters
            </button>
          </div>
        )
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((vehicle) => {
            const inCompare = compareIds.includes(vehicle.id);
            const emi = calcMonthlyEmi(vehicle.priceInr);
            const gallery = [vehicle.imageUrl, ...(vehicle.galleryUrls || [])].filter(Boolean);
            const hasDiscount = Boolean(vehicle.mrpInr && vehicle.mrpInr > vehicle.priceInr);
            const savings = hasDiscount ? (vehicle.mrpInr as number) - vehicle.priceInr : 0;
            const discountPct = hasDiscount
              ? Math.round((savings / (vehicle.mrpInr as number)) * 100)
              : 0;
            return (
              <article
                key={vehicle.id}
                className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-transform duration-200 hover:-translate-y-0.5 dark:border-slate-800 dark:bg-[#11161D]"
              >
                <div className="relative">
                  <VehicleCarousel
                    images={gallery}
                    alt={vehicle.name}
                    onOpen={() => openDetails(vehicle)}
                  />
                  {hasDiscount && (
                    <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-md bg-emerald-600 px-2 py-0.5 font-mono text-[11px] font-semibold text-white shadow">
                      {discountPct}% OFF
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{vehicle.category === 'low-speed' ? t.labels.noLicense : t.labels.licenseReq}</span>
                    <span aria-hidden="true">·</span>
                    <span>{vehicle.inStock ? t.labels.inStock : t.labels.outOfStock}</span>
                  </div>

                  <h3
                    onClick={() => openDetails(vehicle)}
                    className="mt-1.5 cursor-pointer font-display text-lg font-semibold text-slate-900 hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-400"
                  >
                    {vehicle.name}
                  </h3>

                  <div className="mt-2.5 space-y-1">
                    {hasDiscount ? (
                      <>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            MRP{' '}
                            <span className="font-mono text-slate-500 line-through decoration-rose-500/80 decoration-2 tabular-nums dark:text-slate-400">
                              {formatInr(vehicle.mrpInr as number)}
                            </span>
                          </span>
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                            {discountPct}% OFF
                          </span>
                        </div>
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            Offer Price
                          </span>
                          <span className="font-mono text-xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatInr(vehicle.priceInr)}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            (Save {formatInr(savings)})
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-baseline gap-2">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Offer Price
                        </span>
                        <span className="font-mono text-xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                          {formatInr(vehicle.priceInr)}
                        </span>
                      </div>
                    )}
                    <div className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {t.labels.emiFrom} {formatInr(emi)}/mo
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">{t.labels.range}</div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                        {vehicle.rangeKm} km
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">{t.labels.topSpeed}</div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                        {vehicle.topSpeedKmh} km/h
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">{t.labels.chargingTime}</div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                        {vehicle.chargingHours || '3–4 hrs'}
                      </div>
                    </div>
                  </div>

                  <div className="mt-auto flex items-center gap-2 pt-5">
                    <button
                      onClick={() => openDetails(vehicle)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0 transition-colors"
                    >
                      {t.actions.viewDetails}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onToggleCompare(vehicle.id)}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        inCompare
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {inCompare ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      {inCompare ? t.actions.compareAdded : t.actions.compareAdd}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Vehicle Detail & Live EMI Calculator Modal */}
      {selectedVehicle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setSelectedVehicle(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#11161D]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  {selectedVehicle.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedVehicle.batterySpec} · {selectedVehicle.warrantyYears || 3} yr battery warranty
                </p>
              </div>
              <button
                onClick={() => setSelectedVehicle(null)}
                aria-label={t.actions.close}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-6 p-6 lg:grid-cols-12">
              <div className="lg:col-span-6">
                {(() => {
                  const gallery = [
                    selectedVehicle.imageUrl,
                    ...(selectedVehicle.galleryUrls || []),
                  ].filter(Boolean);
                  return (
                    <>
                      <VehicleCarousel
                        images={gallery}
                        alt={selectedVehicle.name}
                        activeIdx={activeImageIdx}
                        onChangeIdx={setActiveImageIdx}
                        className="rounded-lg"
                      />
                      {gallery.length > 1 && (
                        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                          {gallery.map((url, idx) => (
                            <button
                              key={`${url}-${idx}`}
                              type="button"
                              onClick={() => setActiveImageIdx(idx)}
                              className={`h-14 w-16 shrink-0 overflow-hidden rounded-md border-2 transition-colors ${
                                activeImageIdx === idx
                                  ? 'border-emerald-600'
                                  : 'border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <VehicleImage src={url} alt={`${selectedVehicle.name} ${idx + 1}`} className="h-full w-full object-cover" />
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}

                {selectedVehicle.colors && selectedVehicle.colors.length > 0 && (
                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Available Finishes
                    </span>
                    <div className="flex items-center gap-2">
                      {selectedVehicle.colors.map((hex, idx) => (
                        <button
                          key={hex}
                          onClick={() => setActiveColor(idx)}
                          aria-label={`Finish ${idx + 1}`}
                          style={{ backgroundColor: hex }}
                          className={`h-6 w-6 rounded-full border-2 transition-transform ${
                            activeColor === idx
                              ? 'scale-110 border-emerald-500'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {selectedVehicle.highlights && selectedVehicle.highlights.length > 0 && (
                  <ul className="mt-5 space-y-2 border-t border-slate-200 pt-4 text-sm text-slate-700 dark:border-slate-800 dark:text-slate-300">
                    {selectedVehicle.highlights.map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-col gap-5 lg:col-span-6">
                <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
                  {selectedVehicle.mrpInr && selectedVehicle.mrpInr > selectedVehicle.priceInr ? (
                      <>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            MRP{' '}
                            <span className="font-mono line-through decoration-rose-500/80 decoration-2 tabular-nums">
                              {formatInr(selectedVehicle.mrpInr)}
                            </span>
                          </span>
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                            {Math.round(
                              ((selectedVehicle.mrpInr - selectedVehicle.priceInr) / selectedVehicle.mrpInr) * 100
                            )}
                            % OFF
                          </span>
                        </div>
                        <div className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          Offer Price
                        </div>
                        <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                          {formatInr(selectedVehicle.priceInr)}
                        </div>
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          You Save {formatInr(selectedVehicle.mrpInr - selectedVehicle.priceInr)}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-xs text-slate-500 dark:text-slate-400">Offer Price</div>
                        <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                          {formatInr(selectedVehicle.priceInr)}
                        </div>
                      </>
                    )}
                </div>

                <div className="grid grid-cols-2 gap-y-3 text-sm">
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">Range</span>
                    <div className="font-mono font-medium tabular-nums">{selectedVehicle.rangeKm} km/charge</div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">Top Speed</span>
                    <div className="font-mono font-medium tabular-nums">{selectedVehicle.topSpeedKmh} km/h</div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">Motor</span>
                    <div className="font-mono font-medium tabular-nums">{selectedVehicle.motorWatt || 250}W BLDC</div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">Running Cost</span>
                    <div className="font-mono font-medium tabular-nums">
                      ₹{(selectedVehicle.runningCostPerKm || 0.15).toFixed(2)}/km
                    </div>
                  </div>
                </div>

                {/* Live EMI Calculator */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      EMI Calculator
                    </span>
                    <span className="font-mono text-lg font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {formatInr(calcMonthlyEmi(selectedVehicle.priceInr, downPct, tenureMonths, interestRate))}/mo
                    </span>
                  </div>

                  <div className="mt-3 space-y-3 text-xs">
                    <div>
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>Down Payment ({downPct}%)</span>
                        <span className="font-mono tabular-nums">
                          {formatInr(Math.round((selectedVehicle.priceInr * downPct) / 100))}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={60}
                        step={5}
                        value={downPct}
                        onChange={(e) => setDownPct(Number(e.target.value))}
                        className="mt-1 w-full accent-emerald-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-slate-600 dark:text-slate-400">Tenure</label>
                        <select
                          value={tenureMonths}
                          onChange={(e) => setTenureMonths(Number(e.target.value))}
                          className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                        >
                          <option value={12}>12 months</option>
                          <option value={18}>18 months</option>
                          <option value={24}>24 months</option>
                          <option value={36}>36 months</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-slate-600 dark:text-slate-400">Interest (% p.a.)</label>
                        <input
                          type="number"
                          min={0}
                          max={24}
                          step={0.5}
                          value={interestRate}
                          onChange={(e) => setInterestRate(Number(e.target.value))}
                          className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-auto flex flex-wrap gap-3">
                  <button
                    onClick={() => {
                      const name = selectedVehicle.name;
                      setSelectedVehicle(null);
                      onBookTestRide(name);
                    }}
                    className="flex-1 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                  >
                    {t.actions.bookTestRide}
                  </button>
                  <button
                    onClick={() => onToggleCompare(selectedVehicle.id)}
                    className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    {compareIds.includes(selectedVehicle.id)
                      ? t.actions.compareAdded
                      : t.actions.compareAdd}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
