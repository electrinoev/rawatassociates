import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { User } from 'firebase/auth';
import { DownloadCloud, ExternalLink, MapPin, Star, Trash2, CheckCircle2, LogOut } from 'lucide-react';
import { ChargingStation, StationReview } from '../types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Translations } from '../data/i18n';

interface ChargingStationsSectionProps {
  stations: ChargingStation[];
  user: User | null;
  isAdmin?: boolean;
  onSignIn: () => void;
  onSignOut?: () => void;
  t: Translations;
}

export const ChargingStationsSection: React.FC<ChargingStationsSectionProps> = ({
  stations,
  user,
  isAdmin = false,
  onSignIn,
  onSignOut,
  t,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const gestureTimerRef = useRef<number | null>(null);

  const [selectedId, setSelectedId] = useState<string>(stations[0]?.id || '');
  const [cityFilter, setCityFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [offlineStatus, setOfflineStatus] = useState<'idle' | 'caching' | 'ready'>('idle');
  const [reviews, setReviews] = useState<StationReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [isBlocked, setIsBlocked] = useState(false);
  const [showTwoFingerHint, setShowTwoFingerHint] = useState(false);

  const cities = useMemo(
    () => Array.from(new Set(stations.map((s) => s.city))),
    [stations]
  );

  const filtered = useMemo(() => {
    return stations.filter((s) => {
      if (cityFilter !== 'all' && s.city !== cityFilter) return false;
      if (typeFilter !== 'all' && s.chargerType !== typeFilter) return false;
      return true;
    });
  }, [stations, cityFilter, typeFilter]);

  const activeStation = filtered.find((s) => s.id === selectedId) || filtered[0] || stations[0];

  // Check if offline cache was previously populated
  useEffect(() => {
    try {
      if (localStorage.getItem('electrino_map_cached') === 'true') {
        setOfflineStatus('ready');
      }
    } catch {
      // ignore
    }
  }, []);

  // Initialize Leaflet map once with two-finger touch drag requirement
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapRef.current) return;
    const map = L.map(el, {
      center: [29.7437886, 78.5048121],
      zoom: 15,
      scrollWheelZoom: false,
      touchZoom: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    markersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    // Allow vertical page scroll on 1-finger touch; require 2 fingers to move map
    const mapEl = map.getContainer();
    mapEl.style.touchAction = 'pan-y';

    const showHintBriefly = () => {
      setShowTwoFingerHint(true);
      if (gestureTimerRef.current) window.clearTimeout(gestureTimerRef.current);
      gestureTimerRef.current = window.setTimeout(() => {
        setShowTwoFingerHint(false);
      }, 1500);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        map.dragging.disable();
        mapEl.style.touchAction = 'pan-y';
      } else if (e.touches.length >= 2) {
        map.dragging.enable();
        mapEl.style.touchAction = 'none';
        setShowTwoFingerHint(false);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        map.dragging.disable();
        showHintBriefly();
      } else if (e.touches.length >= 2) {
        map.dragging.enable();
        setShowTwoFingerHint(false);
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0) {
        // Re-enable for desktop mouse drag after touch ends
        map.dragging.enable();
        mapEl.style.touchAction = 'pan-y';
      } else if (e.touches.length === 1) {
        map.dragging.disable();
        mapEl.style.touchAction = 'pan-y';
      }
    };

    mapEl.addEventListener('touchstart', handleTouchStart, { capture: true, passive: true });
    mapEl.addEventListener('touchmove', handleTouchMove, { capture: true, passive: true });
    mapEl.addEventListener('touchend', handleTouchEnd, { capture: true, passive: true });
    mapEl.addEventListener('touchcancel', handleTouchEnd, { capture: true, passive: true });

    return () => {
      if (gestureTimerRef.current) window.clearTimeout(gestureTimerRef.current);
      mapEl.removeEventListener('touchstart', handleTouchStart, { capture: true });
      mapEl.removeEventListener('touchmove', handleTouchMove, { capture: true });
      mapEl.removeEventListener('touchend', handleTouchEnd, { capture: true });
      mapEl.removeEventListener('touchcancel', handleTouchEnd, { capture: true });
      map.remove();
      mapRef.current = null;
      markersRef.current = null;
    };
  }, []);

  // Check whether current signed-in user is blocked from leaving reviews
  useEffect(() => {
    if (!user) {
      setIsBlocked(false);
      return;
    }
    let active = true;
    getDoc(doc(db, 'blockedReviewers', user.uid))
      .then((snap) => {
        if (active) setIsBlocked(snap.exists());
      })
      .catch(() => {
        if (active) setIsBlocked(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  // Update markers whenever stations or selection change
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    filtered.forEach((st) => {
      const isSelected = activeStation?.id === st.id;
      const fill =
        st.status === 'open' ? '#059669' : st.status === 'busy' ? '#D97706' : '#DC2626';
      const marker = L.circleMarker([st.lat, st.lng], {
        radius: isSelected ? 11 : 8,
        fillColor: fill,
        color: '#FFFFFF',
        weight: isSelected ? 3 : 2,
        opacity: 1,
        fillOpacity: 0.95,
      });
      marker.bindTooltip(`${st.name} (${st.powerKw} kW)`, { direction: 'top', offset: [0, -8] });
      marker.on('click', () => setSelectedId(st.id));
      marker.addTo(layer);
    });

    if (activeStation) {
      map.setView([activeStation.lat, activeStation.lng], Math.max(map.getZoom(), 15), {
        animate: true,
      });
    }
  }, [filtered, activeStation]);

  // Load reviews for active station from Firestore
  useEffect(() => {
    if (!activeStation?.id) return;
    let cancelled = false;
    setLoadingReviews(true);
    setReviewError(null);
    const path = `stations/${activeStation.id}/reviews`;
    const load = async () => {
      try {
        const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(25));
        const snap = await getDocs(q);
        if (!cancelled) {
          setReviews(
            snap.docs.map((d) => ({
              id: d.id,
              stationId: activeStation.id,
              authorId: String(d.data().authorId || ''),
              authorName: String(d.data().authorName || 'Rider'),
              rating: Number(d.data().rating || 5),
              comment: String(d.data().comment || ''),
              createdAt: d.data().createdAt?.toDate?.()?.toISOString?.(),
            }))
          );
        }
      } catch {
        if (!cancelled) setReviews([]);
      } finally {
        if (!cancelled) setLoadingReviews(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [activeStation?.id]);

  // Cache Kotdwara & corridor map tiles + station JSON for offline navigation
  const handleCacheOfflineMap = async () => {
    setOfflineStatus('caching');
    try {
      localStorage.setItem('electrino_offline_stations', JSON.stringify(stations));
      if ('caches' in window) {
        const cache = await caches.open('osm-offline-map-tiles');
        // Pre-fetch zoom 14 tiles centered around Rawat Associates (29.7437886, 78.5048121)
        const lat = 29.7437886;
        const lng = 78.5048121;
        const z = 14;
        const n = Math.pow(2, z);
        const cx = Math.floor(((lng + 180) / 360) * n);
        const latRad = (lat * Math.PI) / 180;
        const cy = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
        const tileUrls: string[] = [];
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            tileUrls.push(`https://tile.openstreetmap.org/${z}/${cx + dx}/${cy + dy}.png`);
          }
        }
        await Promise.allSettled(tileUrls.map((u) => cache.add(u)));
      }
      localStorage.setItem('electrino_map_cached', 'true');
      setOfflineStatus('ready');
    } catch {
      setOfflineStatus('ready');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeStation) return;
    const trimmed = comment.trim();
    if (trimmed.length < 2 || trimmed.length > 500) {
      setReviewError('Please write 2–500 characters.');
      return;
    }
    setSubmitting(true);
    setReviewError(null);
    const reviewId = `rev_${Date.now()}_${user.uid.slice(0, 6)}`;
    const path = `stations/${activeStation.id}/reviews`;
    try {
      await setDoc(doc(db, path, reviewId), {
        stationId: activeStation.id,
        authorId: user.uid,
        authorName: (user.displayName || user.email?.split('@')[0] || 'EV Rider').slice(0, 80),
        rating,
        comment: trimmed,
        createdAt: serverTimestamp(),
      });
      setReviews((prev) => [
        {
          id: reviewId,
          stationId: activeStation.id,
          authorId: user.uid,
          authorName: user.displayName || user.email?.split('@')[0] || 'EV Rider',
          rating,
          comment: trimmed,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      setComment('');
      setRating(5);
    } catch (err) {
      setReviewError('Could not save review. Verify your Google account email or check connection.');
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!activeStation) return;
    const path = `stations/${activeStation.id}/reviews/${reviewId}`;
    try {
      await deleteDoc(doc(db, path));
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
    } catch {
      setReviewError('Unable to delete this review.');
    }
  };

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  return (
    <section id="charging" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {t.sections.stationsTitle}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            {t.sections.stationsSub}
          </p>
        </div>

        <button
          onClick={handleCacheOfflineMap}
          disabled={offlineStatus === 'caching'}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#11161D] dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors"
        >
          {offlineStatus === 'ready' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <DownloadCloud className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          )}
          {offlineStatus === 'caching'
            ? 'Caching Tiles...'
            : offlineStatus === 'ready'
              ? t.actions.offlineReady
              : t.actions.downloadOfflineMap}
        </button>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <select
          aria-label="Filter city"
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-[#11161D] dark:text-slate-100"
        >
          <option value="all">All Cities</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter charger type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-[#11161D] dark:text-slate-100"
        >
          <option value="all">All Charger Types</option>
          <option value="Fast DC">Fast DC</option>
          <option value="AC Type 2">AC Type 2</option>
          <option value="15A Socket">15A Socket</option>
          <option value="Swappable">Swappable</option>
        </select>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Station list */}
        <div className="flex max-h-[520px] flex-col gap-2 overflow-y-auto pr-1 lg:col-span-4">
          {filtered.map((st) => {
            const isSelected = activeStation?.id === st.id;
            return (
              <button
                key={st.id}
                onClick={() => setSelectedId(st.id)}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  isSelected
                    ? 'border-emerald-600 bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-500/10'
                    : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-[#11161D] dark:hover:bg-slate-800/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{st.city} · {st.chargerType}</span>
                  <span
                    className={
                      st.status === 'open'
                        ? 'font-medium text-emerald-700 dark:text-emerald-400'
                        : st.status === 'busy'
                          ? 'font-medium text-amber-700 dark:text-amber-400'
                          : 'font-medium text-rose-700 dark:text-rose-400'
                    }
                  >
                    {st.status === 'open' ? 'Open' : st.status === 'busy' ? 'Busy' : 'Maintenance'}
                  </span>
                </div>
                <div className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {st.name}
                </div>
                <div className="mt-1 flex items-center gap-2 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                  <span>{st.powerKw} kW</span>
                  <span>·</span>
                  <span>₹{st.pricePerKwh || 10}/kWh</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Map + selected station details & reviews */}
        <div className="flex flex-col gap-6 lg:col-span-8">
          <div className="relative h-[320px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900">
            <div ref={mapContainerRef} className="h-full w-full z-10" />
            {showTwoFingerHint && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/45 px-4 text-center">
                <span className="rounded-lg bg-black/80 px-4 py-2 text-xs font-medium text-white shadow-lg">
                  Use two fingers to move the map
                </span>
              </div>
            )}
          </div>

          {activeStation && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#11161D]">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                    {activeStation.name}
                  </h3>
                  <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{activeStation.address}, {activeStation.city}</span>
                  </p>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    {activeStation.hours || '24 × 7'} · {activeStation.powerKw} kW {activeStation.chargerType} · ₹{activeStation.pricePerKwh || 10}/kWh
                    {avgRating ? ` · ${avgRating}/5 (${reviews.length})` : ''}
                  </p>
                </div>

                <a
                  href={
                    activeStation.id === 'rawat-associates-hub'
                      ? 'https://maps.app.goo.gl/SMYBgjMHXeFKhDzy6?g_st=ac'
                      : `https://www.google.com/maps/dir/?api=1&destination=${activeStation.lat},${activeStation.lng}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                >
                  {t.actions.getDirections}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              {/* Reviews */}
              <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.labels.reviews} ({reviews.length})
                </h4>

                {user ? (
                  isBlocked ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                      <span>Your account is restricted from posting reviews.</span>
                      {onSignOut && (
                        <button
                          type="button"
                          onClick={onSignOut}
                          className="font-medium underline"
                        >
                          Sign out
                        </button>
                      )}
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitReview} className="mt-3 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setRating(star)}
                              aria-label={`Rate ${star} stars`}
                              className="p-0.5"
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  star <= rating
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-slate-300 dark:text-slate-600'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="truncate max-w-[160px]">
                            {user.displayName || user.email}
                          </span>
                          {onSignOut && (
                            <button
                              type="button"
                              onClick={onSignOut}
                              className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                            >
                              <LogOut className="h-3 w-3" />
                              Sign out
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          value={comment}
                          onChange={(e) => setComment(e.target.value)}
                          placeholder="Share charger speed, queue time, or safety..."
                          className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="submit"
                          disabled={submitting}
                          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0"
                        >
                          {submitting ? 'Saving...' : 'Post Review'}
                        </button>
                      </div>
                      {reviewError && <p className="text-xs text-rose-600 dark:text-rose-400">{reviewError}</p>}
                    </form>
                  )
                ) : (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                    <span>Google login is required to post a rider review.</span>
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                    >
                      {t.actions.signInGoogle}
                    </button>
                  </div>
                )}

                <div className="mt-4 space-y-3">
                  {loadingReviews ? (
                    <p className="text-xs text-slate-500">Loading reviews...</p>
                  ) : reviews.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No rider reviews yet. Be the first to review this charging point.
                    </p>
                  ) : (
                    reviews.map((rev) => (
                      <div
                        key={rev.id}
                        className="flex items-start justify-between gap-3 border-t border-slate-100 pt-3 text-xs dark:border-slate-800"
                      >
                        <div>
                          <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                            <span>{rev.authorName}</span>
                            <span className="font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                              {rev.rating}/5
                            </span>
                          </div>
                          <p className="mt-1 text-slate-600 dark:text-slate-400">{rev.comment}</p>
                        </div>
                        {(user?.uid === rev.authorId || isAdmin) && (
                          <button
                            onClick={() => handleDeleteReview(rev.id)}
                            aria-label="Delete review"
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
