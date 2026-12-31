import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { Vehicle } from '../types';
import { calcMonthlyEmi, formatInr, Translations } from '../data/i18n';
import { VehicleImage } from './CatalogSection';

interface CompareSectionProps {
  vehicles: Vehicle[];
  compareIds: string[];
  onToggleCompare: (id: string) => void;
  t: Translations;
}

export const CompareSection: React.FC<CompareSectionProps> = ({
  vehicles,
  compareIds,
  onToggleCompare,
  t,
}) => {
  const [dailyKm, setDailyKm] = useState(30);
  const [petrolPrice, setPetrolPrice] = useState(96);

  const selected = useMemo(() => {
    const picked = compareIds
      .map((id) => vehicles.find((v) => v.id === id))
      .filter((v): v is Vehicle => Boolean(v));
    if (picked.length > 0) return picked.slice(0, 3);
    return vehicles.slice(0, 3);
  }, [vehicles, compareIds]);

  const fiveYearSavings = (ev: Vehicle) => {
    const totalKm = dailyKm * 365 * 5;
    const petrolCost = (totalKm / 45) * petrolPrice; // 45 km/l petrol scooter
    const evCost = totalKm * (ev.runningCostPerKm || 0.15);
    return Math.round(petrolCost - evCost);
  };

  const rows: { label: string; render: (v: Vehicle) => React.ReactNode }[] = [
    {
      label: 'MRP / Offer Price',
      render: (v) => {
        const hasDiscount = Boolean(v.mrpInr && v.mrpInr > v.priceInr);
        const discountPct = hasDiscount && v.mrpInr ? Math.round(((v.mrpInr - v.priceInr) / v.mrpInr) * 100) : 0;
        return hasDiscount && v.mrpInr ? (
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span>MRP</span>
              <span className="line-through decoration-rose-500/80 decoration-2">
                {formatInr(v.mrpInr)}
              </span>
              <span className="rounded bg-emerald-100 px-1 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                {discountPct}% OFF
              </span>
            </div>
            <div className="font-semibold text-emerald-700 dark:text-emerald-400">
              Offer Price {formatInr(v.priceInr)}
            </div>
          </div>
        ) : (
          <span>Offer Price {formatInr(v.priceInr)}</span>
        );
      },
    },
    { label: 'Monthly EMI (24m)', render: (v) => `${formatInr(calcMonthlyEmi(v.priceInr))}/mo` },
    { label: 'Range per Charge', render: (v) => `${v.rangeKm} km` },
    { label: 'Top Speed', render: (v) => `${v.topSpeedKmh} km/h` },
    { label: 'Battery Pack', render: (v) => v.batterySpec },
    { label: 'Motor Power', render: (v) => `${v.motorWatt || 250}W BLDC` },
    { label: 'Charging Time', render: (v) => v.chargingHours || '3–4 hrs' },
    { label: 'License / RTO', render: (v) => (v.licenseRequired ? 'Required' : 'Not Required') },
    { label: 'Battery Warranty', render: (v) => `${v.warrantyYears || 3} years` },
    { label: 'Running Cost', render: (v) => `₹${(v.runningCostPerKm || 0.15).toFixed(2)}/km` },
    { label: '5-Yr Petrol Savings', render: (v) => formatInr(fiveYearSavings(v)) },
  ];

  return (
    <section id="compare" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {t.sections.compareTitle}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            {t.sections.compareSub}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
          <label className="flex items-center gap-2">
            <span>Daily km:</span>
            <input
              type="number"
              min={5}
              max={150}
              value={dailyKm}
              onChange={(e) => setDailyKm(Math.max(5, Number(e.target.value) || 5))}
              className="w-16 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-slate-900 tabular-nums dark:border-slate-700 dark:bg-[#11161D] dark:text-slate-100"
            />
          </label>
          <label className="flex items-center gap-2">
            <span>Petrol ₹/L:</span>
            <input
              type="number"
              min={60}
              max={160}
              value={petrolPrice}
              onChange={(e) => setPetrolPrice(Math.max(60, Number(e.target.value) || 96))}
              className="w-16 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-slate-900 tabular-nums dark:border-slate-700 dark:bg-[#11161D] dark:text-slate-100"
            />
          </label>
        </div>
      </div>

      {/* Selector Strip */}
      <div className="mb-5 flex flex-wrap gap-2">
        {vehicles.map((v) => {
          const active = selected.some((s) => s.id === v.id);
          return (
            <button
              key={v.id}
              onClick={() => onToggleCompare(v.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#11161D] dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {v.name}
            </button>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#11161D]">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800">
              <th className="w-48 p-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Specification
              </th>
              {selected.map((v) => (
                <th key={v.id} className="p-4 align-top">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                        {v.name}
                      </div>
                      <div className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        {v.category === 'low-speed' ? 'Low-Speed' : 'High-Speed'}
                      </div>
                    </div>
                    {compareIds.includes(v.id) && (
                      <button
                        onClick={() => onToggleCompare(v.id)}
                        aria-label={`Remove ${v.name}`}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="mt-3 aspect-[4/3] w-full max-w-[200px] overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-900">
                    <VehicleImage src={v.imageUrl} alt={v.name} className="h-full w-full object-cover" />
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr
                key={row.label}
                className={
                  idx % 2 === 0
                    ? 'bg-slate-50/60 dark:bg-slate-900/30'
                    : 'bg-white dark:bg-[#11161D]'
                }
              >
                <td className="px-4 py-3 text-xs font-medium text-slate-600 dark:text-slate-400">
                  {row.label}
                </td>
                {selected.map((v) => (
                  <td
                    key={`${row.label}-${v.id}`}
                    className={`px-4 py-3 font-mono text-xs tabular-nums ${
                      row.label === '5-Yr Petrol Savings'
                        ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {row.render(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
