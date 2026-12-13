
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Leaf,
  TrendingDown,
  IndianRupee,
  Zap,
  RefreshCw,
  CalendarDays,
  AlertCircle,
} from "lucide-react";
import { API_BASE_URL } from "../lib/api";

type EnergyRecord = {
  reading_date: string;
  operating_mode: "AUTO" | "BASELINE";
  energy_kwh: number | string;
};

type DailyComparison = {
  date: string;
  auto: number;
  baseline: number;
  saved: number;
};

const DEFAULT_TARIFF = 8;
const TARIFF_KEY = "smart_ac_electricity_tariff";

function formatNumber(value: number, digits = 2) {
  return Number.isFinite(value) ? value.toFixed(digits) : "0.00";
}

function getLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export default function SavingsSection() {
  const [records, setRecords] = useState<EnergyRecord[]>([]);
  const [tariff, setTariff] = useState(DEFAULT_TARIFF);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  useEffect(() => {
    try {
      const savedTariff = localStorage.getItem(TARIFF_KEY);
      if (savedTariff !== null) {
        const parsed = Number(savedTariff);
        if (Number.isFinite(parsed) && parsed >= 0) {
          setTariff(parsed);
        }
      }
    } catch {
      // Keep the default tariff if browser storage is unavailable.
    }
  }, []);

  const fetchComparison = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `${API_BASE_URL}/api/simulation/daily-energy/comparison`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      if (response.status === 401) {
        window.location.replace("/Login");
        return;
      }

      const result = await response.json();

      if (!response.ok || result.success === false) {
        throw new Error(
          result.message || `Unable to load comparison (${response.status})`
        );
      }

      const rows = Array.isArray(result)
        ? result
        : Array.isArray(result.records)
          ? result.records
          : Array.isArray(result.data)
            ? result.data
            : Array.isArray(result.rows)
              ? result.rows
              : Array.isArray(result.readings)
                ? result.readings
                : [];

      setRecords(rows);
      setLastUpdated(new Date());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load savings data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchComparison();
    const interval = setInterval(fetchComparison, 30000);
    return () => clearInterval(interval);
  }, [fetchComparison]);

  const dailyData = useMemo<DailyComparison[]>(() => {
    const grouped = new Map<string, DailyComparison>();

    records.forEach((record) => {
      if (!record.reading_date) return;

      const date = String(record.reading_date).slice(0, 10);
      const energy = Number(record.energy_kwh);

      if (!Number.isFinite(energy) || energy < 0) return;
      if (record.operating_mode !== "AUTO" &&
          record.operating_mode !== "BASELINE") return;

      if (!grouped.has(date)) {
        grouped.set(date, {
          date,
          auto: 0,
          baseline: 0,
          saved: 0,
        });
      }

      const item = grouped.get(date)!;

      if (record.operating_mode === "AUTO") {
        item.auto += energy;
      } else {
        item.baseline += energy;
      }
    });

    return Array.from(grouped.values())
      .map((item) => ({
        ...item,
        saved: item.baseline - item.auto,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [records]);

  const totals = useMemo(() => {
    const now = new Date();
    const currentMonth = getLocalDateKey(now);
    const currentYear = String(now.getFullYear());

    const monthly = dailyData.filter((item) =>
      item.date.startsWith(currentMonth)
    );

    const yearly = dailyData.filter((item) =>
      item.date.startsWith(currentYear)
    );

    const sum = (
      items: DailyComparison[],
      key: "auto" | "baseline" | "saved"
    ) => items.reduce((total, item) => total + item[key], 0);

    const monthAuto = sum(monthly, "auto");
    const monthBaseline = sum(monthly, "baseline");
    const monthSaved = monthBaseline - monthAuto;

    const yearAuto = sum(yearly, "auto");
    const yearBaseline = sum(yearly, "baseline");
    const yearSaved = yearBaseline - yearAuto;

    return {
      monthAuto,
      monthBaseline,
      monthSaved,
      monthMoney: monthSaved * tariff,
      yearAuto,
      yearBaseline,
      yearSaved,
      yearMoney: yearSaved * tariff,
      percentage:
        monthBaseline > 0
          ? (monthSaved / monthBaseline) * 100
          : 0,
      matchingDays: monthly.filter(
        (item) => item.auto > 0 && item.baseline > 0
      ).length,
    };
  }, [dailyData, tariff]);

  const hasComparison = dailyData.some(
    (item) => item.auto > 0 && item.baseline > 0
  );

  const maxEnergy = Math.max(
    ...dailyData.map((item) => Math.max(item.auto, item.baseline)),
    0.001
  );

  const updateTariff = (value: number) => {
    if (!Number.isFinite(value) || value < 0 || value > 1000) return;

    setTariff(value);

    try {
      localStorage.setItem(TARIFF_KEY, String(value));
    } catch {
      setError("Tariff could not be saved in this browser.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#061A3A]">
            Energy Savings
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Compare automatic cooling with fixed baseline cooling.
          </p>
          {lastUpdated && (
            <p className="mt-1 text-xs text-slate-400">
              Updated: {lastUpdated.toLocaleTimeString()}
            </p>
          )}
        </div>

        <button
          onClick={fetchComparison}
          disabled={loading}
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#061A3A] hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle className="h-5 w-5 shrink-0" />
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5 sm:p-7">
        <div className="flex items-center gap-3">
          <div className="rounded-full bg-emerald-100 p-3">
            <Leaf className="h-7 w-7 text-emerald-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-emerald-800">
              Net energy saved this month
            </p>
            <h2 className="mt-1 text-3xl font-bold text-[#061A3A]">
              {loading ? "..." : formatNumber(totals.monthSaved, 3)}
              <span className="text-lg"> kWh</span>
            </h2>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-emerald-100 pt-4 sm:grid-cols-2">
          <div>
            <p className="text-xs text-slate-500">Estimated cost difference</p>
            <p className="mt-1 flex items-center text-xl font-bold text-[#061A3A]">
              <IndianRupee className="h-5 w-5" />
              {formatNumber(totals.monthMoney)}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">Energy reduction</p>
            <p className={`mt-1 text-xl font-bold ${
              totals.percentage >= 0 ? "text-emerald-700" : "text-red-600"
            }`}>
              {formatNumber(totals.percentage, 1)}%
            </p>
          </div>
        </div>

        {!loading && totals.monthSaved < 0 && (
          <p className="mt-3 text-xs text-amber-800">
            AUTO consumed more energy than BASELINE during the recorded
            comparison period.
          </p>
        )}
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">AUTO consumption this month</p>
          <p className="mt-2 text-2xl font-bold text-[#061A3A]">
            {formatNumber(totals.monthAuto, 3)} kWh
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">BASELINE consumption this month</p>
          <p className="mt-2 text-2xl font-bold text-[#061A3A]">
            {formatNumber(totals.monthBaseline, 3)} kWh
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center gap-2">
          <TrendingDown className="h-5 w-5 text-emerald-600" />
          <h2 className="text-lg font-bold text-[#061A3A]">
            AUTO vs BASELINE Comparison
          </h2>
        </div>

        {!loading && !hasComparison ? (
          <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">
            No matching AUTO and BASELINE readings yet. Run both modes under
            comparable conditions to see the comparison.
          </p>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-4 text-xs text-slate-500">
              <span className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-blue-500" />
                AUTO
              </span>
              <span className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-slate-400" />
                BASELINE
              </span>
            </div>

            {dailyData.slice(-7).map((item) => (
              <div key={item.date}>
                <p className="mb-2 text-xs font-medium text-slate-500">
                  {item.date}
                </p>

                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <span className="w-16 text-xs text-slate-500">AUTO</span>
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-blue-500"
                        style={{
                          width: `${(item.auto / maxEnergy) * 100}%`,
                        }}
                      />
                    </div>
                    <span className="w-20 text-right text-xs font-semibold">
                      {formatNumber(item.auto, 3)} kWh
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="w-16 text-xs text-slate-500">
                      BASELINE
                    </span>
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-slate-400"
                        style={{
                          width: `${(item.baseline / maxEnergy) * 100}%`,
                        }}
                      />
                    </div>
                    <span className="w-20 text-right text-xs font-semibold">
                      {formatNumber(item.baseline, 3)} kWh
                    </span>
                  </div>
                </div>

                <p className={`mt-2 text-xs ${
                  item.saved >= 0 ? "text-emerald-700" : "text-red-600"
                }`}>
                  Difference: {formatNumber(item.saved, 3)} kWh
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-bold text-[#061A3A]">
            Monthly & Yearly Overview
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <p className="text-sm text-slate-500">This month's difference</p>
            <p className="mt-1 text-xl font-bold text-[#061A3A]">
              {formatNumber(totals.monthSaved, 3)} kWh
            </p>
            <p className="text-xs text-slate-500">
              Estimated ₹{formatNumber(totals.monthMoney)}
            </p>
          </div>

          <div>
            <p className="text-sm text-slate-500">Year-to-date difference</p>
            <p className="mt-1 text-xl font-bold text-[#061A3A]">
              {formatNumber(totals.yearSaved, 3)} kWh
            </p>
            <p className="text-xs text-slate-500">
              Estimated ₹{formatNumber(totals.yearMoney)}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2">
          <Zap className="h-5 w-5 text-amber-500" />
          <h2 className="font-bold text-[#061A3A]">Electricity Tariff</h2>
        </div>

        <p className="mt-1 text-xs text-slate-500">
          Enter your estimated electricity cost per unit.
        </p>

        <div className="mt-3 flex max-w-xs items-center gap-2">
          <IndianRupee className="h-5 w-5 text-slate-500" />
          <input
            type="number"
            min="0"
            max="1000"
            step="0.1"
            value={tariff}
            onChange={(e) => updateTariff(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
          />
          <span className="whitespace-nowrap text-sm text-slate-500">
            / kWh
          </span>
        </div>
      </section>

      <p className="text-center text-xs text-slate-400">
        Savings are calculated from recorded simulated energy readings, not
        verified physical AC meter measurements. Negative values indicate
        higher AUTO consumption. Year-to-date values are recorded differences,
        not future projections.
      </p>
    </div>
  );
}
