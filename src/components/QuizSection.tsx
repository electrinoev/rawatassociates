import React, { useMemo, useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { Vehicle } from '../types';
import { formatInr, Translations } from '../data/i18n';
import { VehicleImage } from './CatalogSection';

interface QuizSectionProps {
  vehicles: Vehicle[];
  onBookTestRide: (vehicleName: string) => void;
  onCompareVehicle: (id: string) => void;
  t: Translations;
}

export const QuizSection: React.FC<QuizSectionProps> = ({
  vehicles,
  onBookTestRide,
  onCompareVehicle,
  t,
}) => {
  const [step, setStep] = useState(0);
  const [dailyKm, setDailyKm] = useState<'short' | 'medium' | 'long'>('medium');
  const [license, setLicense] = useState<'no' | 'yes'>('no');
  const [budget, setBudget] = useState<'under60' | '60to70' | '70plus'>('60to70');
  const [priority, setPriority] = useState<'range' | 'price' | 'comfort' | 'speed'>('range');

  const done = step >= 4;

  const ranked = useMemo(() => {
    return [...vehicles]
      .map((v) => {
        let score = 0;
        if (license === 'no' && !v.licenseRequired) score += 30;
        if (license === 'yes' && v.category === 'high-speed') score += 28;
        if (license === 'yes' && v.rangeKm >= 80) score += 10;

        if (dailyKm === 'short' && v.rangeKm >= 55) score += 18;
        if (dailyKm === 'medium' && v.rangeKm >= 75) score += 22;
        if (dailyKm === 'long' && v.rangeKm >= 95) score += 28;

        if (budget === 'under60' && v.priceInr <= 60000) score += 25;
        if (budget === '60to70' && v.priceInr >= 58000 && v.priceInr <= 70000) score += 22;
        if (budget === '70plus' && v.priceInr >= 66000) score += 20;

        if (priority === 'range') score += v.rangeKm * 0.2;
        if (priority === 'price') score += (100000 - v.priceInr) / 2500;
        if (priority === 'speed') score += v.topSpeedKmh * 0.4;
        if (priority === 'comfort') score += (v.weightKg || 72) * 0.18 + (v.id === 'electrino-dual' || v.id === 'electrino-core' ? 12 : 0);

        return { vehicle: v, score: Math.round(score) };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  }, [vehicles, dailyKm, license, budget, priority]);

  const reset = () => setStep(0);

  return (
    <section id="quiz" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
      <div className="mb-8">
        <h2 className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {t.sections.quizTitle}
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
          {t.sections.quizSub}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#11161D] lg:p-8">
        {!done ? (
          <div>
            <div className="mb-6 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Question {step + 1} of 4</span>
              <span className="font-mono tabular-nums">{Math.round(((step + 1) / 4) * 100)}%</span>
            </div>
            <div className="mb-8 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full bg-emerald-600 transition-transform duration-300 origin-left"
                style={{ transform: `scaleX(${(step + 1) / 4})` }}
              />
            </div>

            {step === 0 && (
              <div>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  How far do you ride on an average day?
                </h3>
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  {[
                    { id: 'short', title: 'Under 25 km', sub: 'Market, school & town errands' },
                    { id: 'medium', title: '25 – 50 km', sub: 'Daily office & college rides' },
                    { id: 'long', title: '50+ km', sub: 'Long highway or hill commutes' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => {
                        setDailyKm(opt.id as typeof dailyKm);
                        setStep(1);
                      }}
                      className={`rounded-lg border p-4 text-left transition-colors ${
                        dailyKm === opt.id
                          ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-500/10'
                          : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{opt.title}</div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{opt.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 1 && (
              <div>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  Do you prefer no-license simplicity or higher highway speed?
                </h3>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {[
                    { id: 'no', title: 'Non-RTO (No License)', sub: 'Up to 25 km/h — available now for city & family rides' },
                    { id: 'yes', title: 'RTO High-Speed', sub: 'Coming soon — we will still match your closest available model' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => {
                        setLicense(opt.id as typeof license);
                        setStep(2);
                      }}
                      className={`rounded-lg border p-4 text-left transition-colors ${
                        license === opt.id
                          ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-500/10'
                          : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{opt.title}</div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{opt.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 2 && (
              <div>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  What is your target budget?
                </h3>
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  {[
                    { id: 'under60', title: 'Under ₹60,000', sub: 'Best value city models' },
                    { id: '60to70', title: '₹60,000 – ₹70,000', sub: '80–110 km lithium range' },
                    { id: '70plus', title: '₹70,000+', sub: 'High-speed & dual-battery trims' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => {
                        setBudget(opt.id as typeof budget);
                        setStep(3);
                      }}
                      className={`rounded-lg border p-4 text-left transition-colors ${
                        budget === opt.id
                          ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-500/10'
                          : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{opt.title}</div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{opt.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 3 && (
              <div>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  What matters most to you?
                </h3>
                <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { id: 'range', title: 'Maximum Range', sub: 'Fewer charges per week' },
                    { id: 'price', title: 'Lowest Price', sub: 'Fastest payback' },
                    { id: 'comfort', title: 'Dual Seat Comfort', sub: 'Family & pillion rides' },
                    { id: 'speed', title: 'Quick Pickup', sub: 'Hills & open roads' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => {
                        setPriority(opt.id as typeof priority);
                        setStep(4);
                      }}
                      className={`rounded-lg border p-4 text-left transition-colors ${
                        priority === opt.id
                          ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-500/10'
                          : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{opt.title}</div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{opt.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step > 0 && (
              <div className="mt-6">
                <button
                  onClick={() => setStep(step - 1)}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  Back
                </button>
              </div>
            )}
          </div>
        ) : (
          <div>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  Top Electrino Matches For You
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Ranked for {dailyKm} daily trips · {license === 'no' ? 'No license' : 'Licensed high-speed'} · Priority: {priority}
                </p>
              </div>
              <button
                onClick={reset}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retake Quiz
              </button>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {ranked.map(({ vehicle }, idx) => (
                <div
                  key={vehicle.id}
                  className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                    <VehicleImage src={vehicle.imageUrl} alt={vehicle.name} className="h-full w-full object-cover" />
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="text-xs text-emerald-700 dark:text-emerald-400">
                      0{idx + 1}. Recommended Match
                    </div>
                    <div className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {vehicle.name}
                    </div>
                    <div className="mt-1.5 space-y-0.5">
                      {vehicle.mrpInr && vehicle.mrpInr > vehicle.priceInr ? (
                        <>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>
                              MRP{' '}
                              <span className="font-mono line-through decoration-rose-500/80 decoration-2 tabular-nums">
                                {formatInr(vehicle.mrpInr)}
                              </span>
                            </span>
                            <span className="rounded bg-emerald-100 px-1 py-0.5 font-mono text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                              {Math.round(((vehicle.mrpInr - vehicle.priceInr) / vehicle.mrpInr) * 100)}% OFF
                            </span>
                          </div>
                          <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            <span className="mr-1 font-sans text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              Offer Price
                            </span>
                            {formatInr(vehicle.priceInr)} · {vehicle.rangeKm} km
                          </div>
                        </>
                      ) : (
                        <div className="font-mono text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                          Offer Price {formatInr(vehicle.priceInr)} · {vehicle.rangeKm} km
                        </div>
                      )}
                    </div>
                    <div className="mt-auto flex gap-2 pt-4">
                      <button
                        onClick={() => onBookTestRide(vehicle.name)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                      >
                        {t.actions.bookTestRide}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => onCompareVehicle(vehicle.id)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0"
                      >
                        {t.actions.compareAdd}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
