
"use client";

import {
  BarChart3,
  Zap,
  IndianRupee,
  Activity,
  CalendarDays,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

// Convert database dates into the user's local calendar date.
// PostgreSQL DATE values may arrive as UTC timestamps.
function getLocalDateKey(value) {
  const raw = String(value);

  // Preserve date-only values without timezone conversion.
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export default function AnalyticsSection() {
  const [period, setPeriod] = useState("Day");
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const periods = ["Day", "Week", "Month", "Year"];

  // Fetch saved predictions from Express + Neon
  useEffect(() => {
    async function fetchPredictions() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `${API_URL}/api/predictions/daily`,
          { credentials: "include" }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || "Could not load predictions"
          );
        }

        setPredictions(data.predictions || []);
      } catch (err) {
        setError(err.message || "Unable to load predictions");
      } finally {
        setLoading(false);
      }
    }

    fetchPredictions();
  }, []);

  // Keep only the latest prediction for each local calendar date
  const dailyPredictions = useMemo(() => {
    const byDate = new Map();

    predictions.forEach((item) => {
      const date = getLocalDateKey(item.prediction_date);

      if (!date) return;

      const existing = byDate.get(date);

      if (
        !existing ||
        new Date(item.created_at) > new Date(existing.created_at)
      ) {
        byDate.set(date, {
          ...item,
          localDate: date,
        });
      }
    });

    return Array.from(byDate.values()).sort(
      (a, b) => a.localDate.localeCompare(b.localDate)
    );
  }, [predictions]);

  // Calculate energy for selected period
  const analytics = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const start = new Date(today);

    if (period === "Week") {
      start.setDate(today.getDate() - 6);
    } else if (period === "Month") {
      start.setDate(1);
    } else if (period === "Year") {
      start.setMonth(0, 1);
    }

    const startKey = getLocalDateKey(start);
    const todayKey = getLocalDateKey(today);

    const selected = dailyPredictions.filter((item) => {
      return (
        item.localDate >= startKey &&
        item.localDate <= todayKey
      );
    });

    const total = selected.reduce(
      (sum, item) =>
        sum + Number(item.predicted_energy_kwh || 0),
      0
    );

    return {
      total,
      count: selected.length,
      selected,
    };
  }, [dailyPredictions, period]);

  const chartItems = analytics.selected.slice(-7);

  const maxValue = Math.max(
    ...chartItems.map((item) =>
      Number(item.predicted_energy_kwh || 0)
    ),
    1
  );

  return (
    <main className="min-h-screen space-y-5 bg-slate-50">

      {/* Page Heading */}
      <section>
        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-700">
          Energy Insights
        </p>

        <h1 className="mt-1 text-2xl font-bold text-[#061A3A]">
          Energy Consumption
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Track your AC energy predictions and actual performance.
        </p>
      </section>

      {/* Period Selector */}
      <section className="flex gap-2 rounded-xl bg-white p-2 shadow-sm">
        {periods.map((item) => (
          <button
            key={item}
            onClick={() => setPeriod(item)}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
              period === item
                ? "bg-blue-600 text-white"
                : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            {item}
          </button>
        ))}
      </section>

      {/* Predicted Energy Card */}
      <section className="rounded-2xl bg-[#061A3A] p-5 text-white shadow-lg">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-300">
              {period}'s AI-Predicted Energy
            </p>

            <h2 className="mt-2 text-3xl font-bold">
              {loading
                ? "Loading..."
                : `${analytics.total.toFixed(2)} kWh`}
            </h2>

            <p className="mt-2 text-xs text-slate-300">
              {loading
                ? "Fetching saved predictions..."
                : `${analytics.count} daily prediction(s) available`}
            </p>
          </div>

          <div className="rounded-xl bg-white/10 p-3">
            <Zap size={27} className="text-cyan-300" />
          </div>
        </div>

        <p className="mt-4 text-xs text-cyan-200">
          AI model estimate — not actual meter consumption
        </p>
      </section>

      {/* Error Message */}
      {error && (
        <section className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </section>
      )}

      {/* Metric Cards */}
      <section className="grid grid-cols-2 gap-3">

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <IndianRupee className="text-emerald-600" size={22} />

          <p className="mt-3 text-xs text-slate-500">
            Electricity Cost
          </p>

          <p className="mt-1 text-2xl font-bold text-[#061A3A]">
            —
          </p>

          <p className="mt-1 text-xs text-slate-400">
            Requires actual usage and tariff
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <Activity className="text-blue-600" size={22} />

          <p className="mt-3 text-xs text-slate-500">
            Average Power
          </p>

          <p className="mt-1 text-2xl font-bold text-[#061A3A]">
            — W
          </p>

          <p className="mt-1 text-xs text-slate-400">
            Requires actual meter data
          </p>
        </div>

      </section>

      {/* Prediction Chart */}
      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <BarChart3 className="text-blue-600" size={22} />

          <h2 className="font-bold text-[#061A3A]">
            AI-Predicted Energy Trend
          </h2>
        </div>

        {loading ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading predictions...
          </p>
        ) : chartItems.length === 0 ? (
          <div className="mt-5 flex min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
            <CalendarDays size={32} className="text-slate-400" />

            <p className="mt-3 font-semibold text-slate-700">
              No predictions for this period
            </p>

            <p className="mt-2 text-xs text-slate-500">
              Generate daily predictions to see your trend here.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-6 flex h-48 items-end gap-3 border-b border-slate-200 px-2">
              {chartItems.map((item) => {
                const value = Number(
                  item.predicted_energy_kwh || 0
                );

                const height = Math.max(
                  (value / maxValue) * 100,
                  4
                );

                return (
                  <div
                    key={item.localDate}
                    className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                  >
                    <span className="text-[10px] font-semibold text-slate-600">
                      {value.toFixed(1)}
                    </span>

                    <div
                      className="w-full rounded-t-md bg-blue-500"
                      style={{ height: `${height}%` }}
                      title={`${value.toFixed(2)} kWh`}
                    />

                    <span className="text-[10px] text-slate-500">
                      {new Date(
                        `${item.localDate}T00:00:00`
                      ).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}
                    </span>
                  </div>
                );
              })}
            </div>

            <p className="mt-4 text-center text-xs text-slate-500">
              Showing up to 7 available daily predictions · kWh
            </p>
          </>
        )}
      </section>

      {/* Live Power Monitoring */}
      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-[#061A3A]">
            Live Power Monitoring
          </h2>

          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            Awaiting meter
          </span>
        </div>

        <p className="mt-4 text-3xl font-bold text-[#061A3A]">
          — W
        </p>

        <p className="mt-1 text-xs text-slate-500">
          Actual AC power reading
        </p>
      </section>

    </main>
  );
}
