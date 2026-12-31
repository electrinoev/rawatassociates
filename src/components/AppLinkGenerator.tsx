import React, { useState } from 'react';
import { Download, ExternalLink, Smartphone } from 'lucide-react';
import { SiteConfig } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Translations } from '../data/i18n';
import { BrandLogo } from './BrandLogo';

interface AppLinkGeneratorProps {
  siteConfig: SiteConfig;
  t: Translations;
}

export const AppLinkGenerator: React.FC<AppLinkGeneratorProps> = ({ siteConfig, t }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showInstallGuide, setShowInstallGuide] = useState(false);

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowInstallGuide(true);
  };

  const optionalLinks = [
    siteConfig.androidApkUrl?.trim()
      ? { label: 'Download Android APK', href: siteConfig.androidApkUrl.trim() }
      : null,
    siteConfig.playStoreUrl?.trim()
      ? { label: 'Get it on Play Store', href: siteConfig.playStoreUrl.trim() }
      : null,
    siteConfig.iosAppUrl?.trim()
      ? { label: 'Download on App Store', href: siteConfig.iosAppUrl.trim() }
      : null,
  ].filter(Boolean) as { label: string; href: string }[];

  // Hide the install card entirely once installed if no extra store links exist
  if (isInstalled && optionalLinks.length === 0) {
    return null;
  }

  return (
    <section id="app" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
      <div className="flex flex-col gap-6 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#11161D] md:flex-row md:items-center md:justify-between md:p-8">
        <div className="flex items-start gap-4">
          <BrandLogo
            src={siteConfig.logoUrl}
            alt={siteConfig.showroomName}
            className="h-14 w-14 shrink-0"
          />
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
              {t.sections.appTitle}
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-slate-600 dark:text-slate-400">
              {t.sections.appSub}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!isInstalled && (
            <button
              onClick={handleInstallClick}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 transition-colors"
            >
              <Download className="h-4 w-4" />
              Install PWA App
            </button>
          )}

          {optionalLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 transition-colors"
            >
              <ExternalLink className="h-4 w-4" />
              {link.label}
            </a>
          ))}
        </div>
      </div>

      {showInstallGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowInstallGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#11161D]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Install {siteConfig.showroomName}
              </h3>
            </div>
            {isIOS ? (
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                1. Tap the <strong>Share</strong> icon in Safari.
                <br />
                2. Scroll down and select <strong>Add to Home Screen</strong>.
                <br />
                3. Tap <strong>Add</strong> to launch it like a native app.
              </p>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                1. Open this site in <strong>Chrome / Edge</strong>.
                <br />
                2. Tap the browser menu (<strong>⋮</strong>) or install icon in the address bar.
                <br />
                3. Tap <strong>Install app</strong> / <strong>Add to Home screen</strong>.
              </p>
            )}
            <button
              onClick={() => setShowInstallGuide(false)}
              className="mt-5 w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
            >
              {t.actions.close}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
