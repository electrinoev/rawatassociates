import { useEffect, useRef } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { AppSection, LanguageCode } from '../types';

function makeSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.slice(0, 64);
}

function getDeviceType(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

function getDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function useVisitorAnalytics(activeSection: AppSection, lang: LanguageCode) {
  const sessionIdRef = useRef<string | null>(null);
  const visitorIdRef = useRef<string | null>(null);
  const createdRef = useRef(false);
  const startTimeRef = useRef<number>(Date.now());
  const pagesViewedRef = useRef<number>(1);
  const lastSavedSecRef = useRef<number>(0);
  const seenSectionsRef = useRef<Set<string>>(new Set([activeSection]));
  const lastSectionRef = useRef<AppSection>(activeSection);

  // Initialize visitor & session once per load
  useEffect(() => {
    try {
      let vid = localStorage.getItem('electrino_visitor_id');
      if (!vid || !/^[a-zA-Z0-9_-]{4,80}$/.test(vid)) {
        vid = makeSafeId('v');
        localStorage.setItem('electrino_visitor_id', vid);
      }
      visitorIdRef.current = vid;

      const sid = makeSafeId('s');
      sessionIdRef.current = sid;
      startTimeRef.current = Date.now();

      const createSession = async () => {
        if (createdRef.current) return;
        createdRef.current = true;
        try {
          await setDoc(doc(db, 'analyticsVisits', sid), {
            visitorId: vid,
            dayKey: getDayKey(new Date()),
            deviceType: getDeviceType(),
            lang: lang.slice(0, 8),
            durationSec: 1,
            pagesViewed: 1,
            lastSection: activeSection,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          lastSavedSecRef.current = 1;
        } catch {
          // Silently ignore if offline or blocked by rules; local telemetry still works
        }
      };

      const timer = window.setTimeout(createSession, 1200);
      return () => window.clearTimeout(timer);
    } catch {
      return;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Track section navigation without spamming Firestore
  useEffect(() => {
    lastSectionRef.current = activeSection;
    if (!seenSectionsRef.current.has(activeSection)) {
      seenSectionsRef.current.add(activeSection);
      pagesViewedRef.current = Math.min(200, seenSectionsRef.current.size);
    }
  }, [activeSection]);

  // Periodically sync time spent (every 25s) and on tab hide
  useEffect(() => {
    const syncDuration = async () => {
      const sid = sessionIdRef.current;
      const vid = visitorIdRef.current;
      if (!sid || !vid || !createdRef.current) return;
      const elapsed = Math.min(86400, Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000)));
      if (elapsed <= lastSavedSecRef.current) return;

      lastSavedSecRef.current = elapsed;
      try {
        await updateDoc(doc(db, 'analyticsVisits', sid), {
          durationSec: elapsed,
          pagesViewed: Math.min(200, pagesViewedRef.current),
          lastSection: lastSectionRef.current.slice(0, 60),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore offline updates
      }
    };

    const interval = window.setInterval(syncDuration, 25000);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void syncDuration();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
}
