'use client';

import React, { useMemo, useState } from 'react';

function formatINR(n: number): string {
  if (!Number.isFinite(n)) return '—';
  return `₹ ${Math.round(n).toLocaleString('en-IN')}`;
}

function calcEmi(principal: number, annualRate: number, years: number) {
  const monthlyRate = annualRate / 12 / 100;
  const n = years * 12;
  if (principal <= 0 || n <= 0) return { emi: 0, total: 0, interest: 0 };
  if (monthlyRate === 0) {
    const emi = principal / n;
    return { emi, total: emi * n, interest: 0 };
  }
  const f = Math.pow(1 + monthlyRate, n);
  const emi = (principal * monthlyRate * f) / (f - 1);
  const total = emi * n;
  return { emi, total, interest: total - principal };
}

export default function EmiCalculator({ price }: { price: number }) {
  const safePrice = price && price > 0 ? price : 5000000;
  const initialDown = Math.round(safePrice * 0.2);
  const [downPayment, setDownPayment] = useState<number>(initialDown);
  const [rate, setRate] = useState<number>(8.5);
  const [years, setYears] = useState<number>(20);

  const loan = Math.max(0, safePrice - downPayment);
  const { emi, total, interest } = useMemo(
    () => calcEmi(loan, rate, years),
    [loan, rate, years],
  );

  const downPct = safePrice > 0 ? Math.round((downPayment / safePrice) * 100) : 0;

  return (
    <section
      id="pricing"
      className="border border-gray-200 rounded-xl bg-white overflow-hidden scroll-mt-28"
    >
      <header className="px-4 py-2.5 border-b border-gray-100 bg-gray-50 flex items-center gap-2">
        <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h18M3 7h18M3 11h18M3 15h12M3 19h8" />
        </svg>
        <h3 className="text-sm font-semibold text-gray-800">EMI Calculator</h3>
        <span className="text-[11px] text-gray-500 ml-auto">Indicative only</span>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 p-4">
        <div className="space-y-4">
          <div>
            <div className="flex items-baseline justify-between">
              <label htmlFor="emi-property-price" className="text-xs font-semibold text-gray-600">Property Price</label>
              <span className="text-sm font-semibold text-gray-900">{formatINR(safePrice)}</span>
            </div>
            <input
              id="emi-property-price"
              type="text"
              readOnly
              value={formatINR(safePrice)}
              className="mt-1 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700"
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between">
              <label htmlFor="emi-down" className="text-xs font-semibold text-gray-600">Down Payment</label>
              <span className="text-sm font-semibold text-gray-900">
                {formatINR(downPayment)} <span className="text-[11px] text-gray-500">({downPct}%)</span>
              </span>
            </div>
            <input
              id="emi-down"
              type="range"
              min={0}
              max={safePrice}
              step={Math.max(1000, Math.round(safePrice / 100))}
              value={downPayment}
              onChange={(e) => setDownPayment(Number(e.target.value))}
              className="mt-2 w-full accent-blue-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="emi-rate" className="text-xs font-semibold text-gray-600">Interest %</label>
                <span className="text-sm font-semibold text-gray-900">{rate.toFixed(2)}%</span>
              </div>
              <input
                id="emi-rate"
                type="range"
                min={4}
                max={15}
                step={0.05}
                value={rate}
                onChange={(e) => setRate(Number(e.target.value))}
                className="mt-2 w-full accent-blue-600"
              />
            </div>
            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="emi-years" className="text-xs font-semibold text-gray-600">Tenure</label>
                <span className="text-sm font-semibold text-gray-900">{years} yrs</span>
              </div>
              <input
                id="emi-years"
                type="range"
                min={1}
                max={30}
                step={1}
                value={years}
                onChange={(e) => setYears(Number(e.target.value))}
                className="mt-2 w-full accent-blue-600"
              />
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl border border-blue-100 p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide">Monthly EMI</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{formatINR(emi)}<span className="text-sm text-gray-500 font-medium"> /mo</span></p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="bg-white/70 backdrop-blur rounded-lg p-3 border border-white">
              <p className="text-gray-500">Principal</p>
              <p className="font-semibold text-gray-900 mt-0.5">{formatINR(loan)}</p>
            </div>
            <div className="bg-white/70 backdrop-blur rounded-lg p-3 border border-white">
              <p className="text-gray-500">Total Interest</p>
              <p className="font-semibold text-gray-900 mt-0.5">{formatINR(interest)}</p>
            </div>
            <div className="bg-white/70 backdrop-blur rounded-lg p-3 border border-white col-span-2">
              <p className="text-gray-500">Total Payment ({years} years)</p>
              <p className="font-semibold text-gray-900 mt-0.5">{formatINR(total)}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
