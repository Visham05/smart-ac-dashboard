
"use client";

import {
  BarChart3,
  Zap,
  IndianRupee,
  Activity,
  CalendarDays,
  RefreshCw,
} from "lucide-react";

import { useEffect, useMemo, useState, useCallback } from "react";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/$/, "");

const DEFAULT_TARIFF = 8;

function getLocalDateKey(value: any) {
  const raw = String(value);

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

function formatNumber(value: number, digits = 2) {
  return Number.isFinite(value) ? value.toFixed(digits) : "—";
}

function formatDate(dateKey: string) {
  return new Date(`${dateKey}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function AnalyticsSection() {
  const [period, setPeriod] = useState("Day");

  const [predictions, setPredictions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [predictionMessage, setPredictionMessage] = useState("");

  const [livePower, setLivePower] = useState<number | null>(null);
  const [liveEnergy, setLiveEnergy] = useState<number | null>(null);
  const [liveSource, setLiveSource] = useState("");
  const [liveError, setLiveError] = useState("");

  const [tariff, setTariff] = useState(DEFAULT_TARIFF);

  const periods = ["Day", "Week", "Month", "Year"];

  // Fetch all saved date-wise predictions
  const fetchPredictions = useCallback(async () => {
    try {
      setError("");

      const response = await fetch(
        `${API_URL}/api/predictions/daily`,
        {
          credentials: "include",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not load predictions");
      }

      setPredictions(data.predictions || []);
    } catch (err: any) {
      setError(err.message || "Unable to load predictions");
    }
  }, []);

  // Generate missing date-wise estimates and save them
  const generateTimeline = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      setPredictionMessage("Generating date-wise AI estimates...");

      const response = await fetch(
        `${API_URL}/api/predictions/timeline`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Could not generate date-wise estimates"
        );
      }

      setPredictionMessage(
        `${data.generatedCount || 0} new records generated. ${
          data.alreadySavedCount || 0
        } existing records preserved.`
      );

      await fetchPredictions();
    } catch (err: any) {
      setError(err.message || "Timeline generation failed");
      setPredictionMessage("");
      await fetchPredictions();
    } finally {
      setLoading(false);
    }
  }, [fetchPredictions]);

  // Fetch live Virtual ESP32 readings
  const fetchLiveReading = useCallback(async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/simulation/live`,
        {
          credentials: "include",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not load live readings");
      }

      const powerKw = Number(data.ac?.power_kw);
      const energyKwh = Number(data.ac?.energy_kwh);

      setLivePower(
        Number.isFinite(powerKw) ? powerKw * 1000 : null
      );

      setLiveEnergy(
        Number.isFinite(energyKwh) ? energyKwh : null
      );

      setLiveSource(data.source || "SIMULATOR");
      setLiveError("");
    } catch (err: any) {
      setLiveError(err.message || "Unable to load live readings");
      setLivePower(null);
      setLiveEnergy(null);
    }
  }, []);

  // Generate timeline when Analytics first loads
  useEffect(() => {
    generateTimeline();
  }, [generateTimeline]);

  // Refresh live simulator readings every 5 seconds
  useEffect(() => {
    fetchLiveReading();

    const interval = setInterval(fetchLiveReading, 5000);

    return () => clearInterval(interval);
  }, [fetchLiveReading]);

  // Keep latest saved record for each date
  const dailyPredictions = useMemo(() => {
    const byDate = new Map();

    predictions.forEach((item) => {
      const date = getLocalDateKey(item.prediction_date);

      if (!date) return;

      const existing = byDate.get(date);

      if (
        !existing ||
        new Date(item.created_at || 0).getTime() >
          new Date(existing.created_at || 0).getTime()
      ) {
        byDate.set(date, {
          ...item,
          localDate: date,
        });
      }
    });

    return Array.from(byDate.values()).sort(
      (a: any, b: any) =>
        a.localDate.localeCompare(b.localDate)
    );
  }, [predictions]);

  // Calculate totals for selected period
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

    const selected = dailyPredictions.filter((item: any) =>
      item.localDate >= startKey &&
      item.localDate <= todayKey
    );

    const total = selected.reduce(
      (sum: number, item: any) =>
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
    ...chartItems.map((item: any) =>
      Number(item.predicted_energy_kwh || 0)
    ),
    1
  );

  const estimatedCost = analytics.total * tariff;

  return (
    <main className="min-h-screen space-y-5 bg-slate-50">

      {/* Heading */}
      <section>
        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-700">
          Energy Insights
        </p>

        <h1 className="mt-1 text-2xl font-bold text-[#061A3A]">
          Energy Consumption
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Date-wise simulated AC energy estimates and live simulator readings.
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

      {/* AI Energy Summary */}
      <section className="rounded-2xl bg-[#061A3A] p-5 text-white shadow-lg">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-300">
              {period}'s AI-Predicted Energy
            </p>

            <h2 className="mt-2 text-3xl font-bold">
              {loading
                ? "Loading..."
                : `${formatNumber(analytics.total)} kWh`}
            </h2>

            <p className="mt-2 text-xs text-slate-300">
              {analytics.count} saved daily estimate(s)
            </p>
          </div>

          <div className="rounded-xl bg-white/10 p-3">
            <Zap size={27} className="text-cyan-300" />
          </div>
        </div>

        <p className="mt-4 text-xs text-cyan-200">
          ML estimates using simulated demo inputs, not actual meter usage.
        </p>

        {predictionMessage && (
          <p className="mt-3 text-xs text-cyan-100">
            {predictionMessage}
          </p>
        )}
      </section>

      {/* Error */}
      {error && (
        <section className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}

          <button
            onClick={generateTimeline}
            className="ml-2 font-semibold underline"
          >
            Retry
          </button>
        </section>
      )}

      {/* Metric Cards */}
      <section className="grid grid-cols-2 gap-3">

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <IndianRupee className="text-emerald-600" size={22} />

          <p className="mt-3 text-xs text-slate-500">
            Estimated Electricity Cost
          </p>

          <p className="mt-1 text-2xl font-bold text-[#061A3A]">
            ₹{formatNumber(estimatedCost)}
          </p>

          <p className="mt-1 text-xs text-slate-400">
            Predicted kWh × tariff assumption
          </p>

          <label className="mt-3 block text-xs text-slate-500">
            Tariff (₹ / kWh)
          </label>

          <input
            type="number"
            min="0"
            step="0.5"
            value={tariff}
            onChange={(e) => {
              const value = Number(e.target.value);

              setTariff(
                Number.isFinite(value) && value >= 0 ? value : 0
              );
            }}
            className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
          />
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <Activity className="text-blue-600" size={22} />

          <p className="mt-3 text-xs text-slate-500">
            Live AC Power
          </p>

          <p className="mt-1 text-2xl font-bold text-[#061A3A]">
            {livePower === null
              ? "—"
              : `${formatNumber(livePower, 0)} W`}
          </p>

          <p className="mt-1 text-xs text-slate-400">
            {liveError ? "Reading unavailable" : "Simulator reading"}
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
              Saved daily estimates will appear here.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-6 flex h-48 items-end gap-3 border-b border-slate-200 px-2">
              {chartItems.map((item: any) => {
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
              Up to 7 available daily estimates · kWh
            </p>
          </>
        )}
      </section>

      {/* Complete Date-wise History */}
      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-[#061A3A]">
              Daily Energy History
            </h2>

            <p className="mt-1 text-xs text-slate-500">
              All saved date-wise estimates
            </p>
          </div>

          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            {dailyPredictions.length} dates
          </span>
        </div>

        {loading ? (
          <p className="mt-5 text-sm text-slate-500">
            Loading daily history...
          </p>
        ) : dailyPredictions.length === 0 ? (
          <div className="mt-5 rounded-xl bg-slate-50 p-5 text-center">
            <CalendarDays
              size={30}
              className="mx-auto text-slate-400"
            />

            <p className="mt-3 font-semibold text-slate-700">
              No daily records available
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {[...dailyPredictions].reverse().map((item: any) => {
              const value = Number(
                item.predicted_energy_kwh || 0
              );

              return (
                <div
                  key={item.localDate}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3"
                >
                  <div>
                    <p className="font-semibold text-slate-800">
                      {formatDate(item.localDate)}
                    </p>

                    <p className="text-xs text-slate-500">
                      Simulated ML estimate
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-bold text-[#061A3A]">
                      {formatNumber(value)} kWh
                    </p>

                    <p className="text-xs text-emerald-600">
                      ₹{formatNumber(value * tariff)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <button
          onClick={generateTimeline}
          disabled={loading}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-50 px-3 py-3 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
        >
          <RefreshCw size={15} />
          {loading ? "Generating..." : "Refresh Date-wise History"}
        </button>
      </section>

      {/* Live Power Monitoring */}
      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-[#061A3A]">
            Live Power Monitoring
          </h2>

          <span className="rounded-full bg-cyan-50 px-3 py-1 text-xs font-semibold text-cyan-700">
            {liveError ? "Unavailable" : "Simulator"}
          </span>
        </div>

        <p className="mt-4 text-3xl font-bold text-[#061A3A]">
          {livePower === null
            ? "—"
            : `${formatNumber(livePower, 0)} W`}
        </p>

        <p className="mt-1 text-xs text-slate-500">
          Current simulated AC power
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs text-slate-500">
              Cumulative Energy
            </p>

            <p className="mt-1 font-bold text-[#061A3A]">
              {liveEnergy === null
                ? "—"
                : `${formatNumber(liveEnergy, 4)} kWh`}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs text-slate-500">
              Data Source
            </p>

            <p className="mt-1 text-sm font-bold text-[#061A3A]">
              {liveSource === "SIMULATED_VIRTUAL_ESP32"
                ? "Virtual ESP32"
                : liveSource || "—"}
            </p>
          </div>
        </div>

        {liveError && (
          <p className="mt-3 text-xs text-red-600">
            Live reading error: {liveError}
          </p>
        )}

        <button
          onClick={fetchLiveReading}
          className="mt-4 flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
        >
          <RefreshCw size={14} />
          Refresh reading
        </button>
      </section>

      <p className="pb-4 text-center text-xs text-slate-400">
        Historical and future estimates use simulated demo inputs.
        Live Virtual ESP32 readings are separate from daily ML estimates.
        No physical AC meter is connected.
      </p>
    </main>
  );
}
