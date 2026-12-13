
"use client";

import { API_BASE_URL } from "../lib/api";
import { useEnergyRecommendations } from "./useEnergyRecommendations";
import { useCallback, useEffect, useState } from "react";

import {
  Brain,
  Snowflake,
  Thermometer,
  Zap,
  CheckCircle2,
  Minus,
  Plus,
  Leaf,
  Wind,
  RefreshCw,
} from "lucide-react";

type ControlMode = "AUTO" | "MANUAL" | "BASELINE";

type TemperatureForecast = {
  temp_after_15_min: number;
  temp_after_30_min: number;
  temp_after_60_min: number;
};

type EnergyRecord = {
  reading_date: string;
  operating_mode: "AUTO" | "BASELINE";
  energy_kwh: number | string;
};

type ComparisonDay = {
  date: string;
  auto: number;
  baseline: number;
  saving: number;
};

const DEVICE_ID = "ESP32_AC_001";

export default function ControlSection() {
  const [controlMode, setControlMode] = useState<ControlMode>("AUTO");
  const [temperature, setTemperature] = useState(24);
  const [roomTemperature, setRoomTemperature] = useState(30);
  const [coolingMode, setCoolingMode] = useState("Cool");
  const [fanSpeed, setFanSpeed] = useState("Auto");

  // Reads saved comfort range and monthly budget.
  const energy = useEnergyRecommendations(temperature);
  const recommendedTemp = energy.recommendedTemperature;

  const [forecast, setForecast] = useState<TemperatureForecast | null>(null);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState("");

  const [comparison, setComparison] = useState<ComparisonDay[]>([]);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [comparisonError, setComparisonError] = useState("");

  const [applied, setApplied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);

  const modes = ["Cool", "Dry", "Fan", "Auto"];
  const speeds = ["Low", "Medium", "High", "Auto"];

  // ========================================
  // ML TEMPERATURE PREDICTION
  // ========================================

  const fetchTemperaturePrediction = async (
    indoorTemp: number,
    setpoint: number
  ) => {
    setForecastLoading(true);
    setForecastError("");

    const features = {
      indoor_temp: indoorTemp,
      outdoor_temp: 35,
      indoor_humidity: 65,
      outdoor_humidity: 55,
      ac_setpoint: setpoint,
      compressor_status: 1,
      ac_on_duration_min: 30,
      occupancy_proxy: 1,
      room_area_m2: 20,
      room_height_m: 3,
      hour: new Date().getHours(),
      ac_tonnage: 1.5,
      is_inverter: 1,
      occupants: 2,
      temp_change_last_15min: 0,
      temp_lag_5min: indoorTemp,
      temp_lag_10min: indoorTemp,
      temp_lag_15min: indoorTemp,
      temp_lag_30min: indoorTemp,
      temp_lag_60min: indoorTemp,
    };

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/predictions/temperature`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ features }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || data.detail || "Temperature prediction failed"
        );
      }

      const result = data.data ?? data;
      const predictions =
        result.predictions ?? result.temperature?.predictions;

      if (
        !predictions ||
        !Number.isFinite(Number(predictions.temp_after_15_min)) ||
        !Number.isFinite(Number(predictions.temp_after_30_min)) ||
        !Number.isFinite(Number(predictions.temp_after_60_min))
      ) {
        throw new Error("Invalid prediction response");
      }

      setForecast({
        temp_after_15_min: Number(predictions.temp_after_15_min),
        temp_after_30_min: Number(predictions.temp_after_30_min),
        temp_after_60_min: Number(predictions.temp_after_60_min),
      });
    } catch (err) {
      setForecastError(
        err instanceof Error ? err.message : "Prediction unavailable"
      );
    } finally {
      setForecastLoading(false);
    }
  };

  // ========================================
  // FETCH AUTO VS BASELINE COMPARISON
  // ========================================

  const fetchComparison = useCallback(async () => {
    setComparisonLoading(true);
    setComparisonError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/simulation/daily-energy/comparison`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to fetch energy comparison"
        );
      }

      const records: EnergyRecord[] = Array.isArray(data.records)
        ? data.records
        : [];

      const dateMap = new Map<string, ComparisonDay>();

      records.forEach((record) => {
        const date = String(record.reading_date).slice(0, 10);
        const value = Number(record.energy_kwh);

        if (!Number.isFinite(value)) return;

        const current = dateMap.get(date) || {
          date,
          auto: 0,
          baseline: 0,
          saving: 0,
        };

        if (record.operating_mode === "AUTO") {
          current.auto = value;
        }

        if (record.operating_mode === "BASELINE") {
          current.baseline = value;
        }

        current.saving = current.baseline - current.auto;
        dateMap.set(date, current);
      });

      setComparison(
        Array.from(dateMap.values()).sort((a, b) =>
          a.date.localeCompare(b.date)
        )
      );
    } catch (err) {
      setComparisonError(
        err instanceof Error
          ? err.message
          : "Energy comparison unavailable"
      );
    } finally {
      setComparisonLoading(false);
    }
  }, []);

  // ========================================
  // FETCH DEVICE READINGS
  // ========================================

  useEffect(() => {
    let isMounted = true;
    let predictionInProgress = false;
    let lastPredictionTime = 0;

    const fetchCurrentSettings = async () => {
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/simulation/live`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Unable to fetch device readings");
        }

        const currentDevice = data.device;

        if (!currentDevice?.sensors || !currentDevice?.ac) {
          throw new Error("Invalid device response");
        }

        const indoorTemp = Number(
          currentDevice.sensors.indoor_temperature_c
        );
        const currentSetpoint = Number(currentDevice.ac.setpoint_c);

        if (!Number.isFinite(indoorTemp)) {
          throw new Error("Invalid indoor temperature reading");
        }

        if (isMounted) {
          setConnected(true);

          setTemperature(
            currentDevice.ac.mode === "BASELINE"
              ? 24
              : Number.isFinite(currentSetpoint)
              ? currentSetpoint
              : 24
          );

          setRoomTemperature(indoorTemp);

          setControlMode(
            currentDevice.ac.mode === "BASELINE"
              ? "BASELINE"
              : currentDevice.ac.mode === "MANUAL"
              ? "MANUAL"
              : "AUTO"
          );

          setError("");
        }

        const now = Date.now();

        if (
          isMounted &&
          !predictionInProgress &&
          now - lastPredictionTime >= 30000
        ) {
          predictionInProgress = true;
          lastPredictionTime = now;

          void fetchTemperaturePrediction(
            indoorTemp,
            Number.isFinite(currentSetpoint) ? currentSetpoint : 24
          ).finally(() => {
            predictionInProgress = false;
          });
        }
      } catch (err) {
        if (isMounted) {
          setConnected(false);
          setError(
            err instanceof Error
              ? err.message
              : "Unable to connect to device"
          );
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    void fetchCurrentSettings();

    const interval = window.setInterval(fetchCurrentSettings, 5000);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
    };
  }, []);

  // ========================================
  // FETCH COMPARISON WHEN COMPONENT LOADS
  // ========================================

  useEffect(() => {
    void fetchComparison();

    const interval = window.setInterval(fetchComparison, 15000);

    return () => window.clearInterval(interval);
  }, [fetchComparison]);

  // ========================================
  // APPLY AC CONTROL
  // ========================================

  const applyControl = async (
    mode: ControlMode,
    newTemperature: number
  ) => {
    if (
      mode !== "BASELINE" &&
      (newTemperature < 18 || newTemperature > 30)
    ) {
      setError("Temperature must be between 18°C and 30°C.");
      return;
    }

    setSaving(true);
    setError("");
    setApplied(false);

    const finalTemperature =
      mode === "BASELINE" ? 24 : newTemperature;

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/simulation/control`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode,
            setpoint: finalTemperature,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update AC settings");
      }

      setControlMode(mode);
      setTemperature(Number(data.setpoint_c));
      setApplied(true);

      if (mode !== "BASELINE") {
        void fetchTemperaturePrediction(
          roomTemperature,
          Number(data.setpoint_c)
        );
      }

      await fetchComparison();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update AC settings"
      );
    } finally {
      setSaving(false);
    }
  };

  // ========================================
  // COMPARISON SUMMARY
  // ========================================

  const totalAuto = comparison.reduce(
    (sum, item) => sum + item.auto,
    0
  );

  const totalBaseline = comparison.reduce(
    (sum, item) => sum + item.baseline,
    0
  );

  const totalSaving = totalBaseline - totalAuto;

  const savingPercentage =
    totalBaseline > 0
      ? (totalSaving / totalBaseline) * 100
      : 0;

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <p className="font-semibold text-[#061A3A]">
          Loading device settings...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}
      <div>
        <h1 className="text-2xl font-bold text-[#061A3A]">
          AC Control
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Monitor device readings and manage AC settings.
        </p>
      </div>

      {/* DEVICE CONNECTION */}
      <div className="flex items-center justify-between rounded-xl border bg-white p-4">
        <div className="flex items-center gap-2">
          <Wind className="h-5 w-5 text-sky-600" />
          <span className="text-sm font-semibold">
            Device: {DEVICE_ID}
          </span>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-bold ${
            connected
              ? "bg-emerald-100 text-emerald-700"
              : "bg-rose-100 text-rose-700"
          }`}
        >
          {connected ? "CONNECTED" : "OFFLINE"}
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* THREE CONTROL MODES */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-2">
        <button
          onClick={() => applyControl("AUTO", recommendedTemp)}
          disabled={saving || !connected}
          className={`rounded-xl p-3 text-sm font-semibold disabled:opacity-50 ${
            controlMode === "AUTO"
              ? "bg-blue-600 text-white shadow"
              : "text-slate-600"
          }`}
        >
          <Brain className="mx-auto mb-1 h-5 w-5" />
          AUTO
        </button>

        <button
          onClick={() => applyControl("MANUAL", temperature)}
          disabled={saving || !connected}
          className={`rounded-xl p-3 text-sm font-semibold disabled:opacity-50 ${
            controlMode === "MANUAL"
              ? "bg-blue-600 text-white shadow"
              : "text-slate-600"
          }`}
        >
          <Thermometer className="mx-auto mb-1 h-5 w-5" />
          MANUAL
        </button>

        <button
          onClick={() => applyControl("BASELINE", 24)}
          disabled={saving || !connected}
          className={`rounded-xl p-3 text-sm font-semibold disabled:opacity-50 ${
            controlMode === "BASELINE"
              ? "bg-amber-600 text-white shadow"
              : "text-slate-600"
          }`}
        >
          <Leaf className="mx-auto mb-1 h-5 w-5" />
          BASELINE
        </button>
      </div>

      {/* CURRENT ROOM CONDITION */}
      <section className="rounded-2xl border bg-white p-5">
        <h3 className="font-bold text-[#061A3A]">
          Current Room Condition
        </h3>

        <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-slate-600">
            <Thermometer className="h-5 w-5" />
            <span className="text-sm">Room Temperature</span>
          </div>

          <span className="text-xl font-bold text-[#061A3A]">
            {roomTemperature.toFixed(1)}°C
          </span>
        </div>
      </section>

      {/* BASELINE MODE */}
      {controlMode === "BASELINE" && (
        <section className="space-y-4 rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-amber-700">
            <Thermometer className="h-5 w-5" />
            <h2 className="font-bold">Baseline Mode</h2>
          </div>

          <p className="text-sm text-slate-600">
            Adaptive control is disabled. The simulator maintains
            a fixed temperature of 24°C for baseline comparison.
          </p>

          <div className="rounded-xl bg-amber-50 p-5 text-center">
            <p className="text-sm text-slate-600">Fixed Setpoint</p>
            <h2 className="mt-2 text-5xl font-bold text-[#061A3A]">
              24°C
            </h2>
          </div>

          <button
            onClick={() => applyControl("BASELINE", 24)}
            disabled={saving || !connected}
            className="w-full rounded-xl bg-amber-600 p-4 font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            {saving ? "Applying..." : "Apply Baseline Mode"}
          </button>

          {applied && (
            <p className="text-center text-sm text-emerald-600">
              Baseline mode applied successfully.
            </p>
          )}
        </section>
      )}

      {/* AUTO MODE */}
      {controlMode === "AUTO" && (
        <div className="space-y-5">
          {/* Budget-aware recommendation */}
          <section className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-blue-600">
              <Brain className="h-5 w-5" />
              <span className="font-semibold">AUTO Control</span>
            </div>

            <p className="mt-2 text-sm text-slate-500">
              Recommended temperature uses your saved comfort range and
              projected monthly energy consumption.
            </p>

            <div className="mt-5 rounded-xl bg-blue-50 p-5 text-center">
              <p className="text-sm text-slate-600">
                Recommended AC Setpoint
              </p>

              <h2 className="mt-2 text-5xl font-bold text-[#061A3A]">
                {recommendedTemp}°
                <span className="text-2xl">C</span>
              </h2>

              <span
                className={`mt-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                  energy.budgetAtRisk
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-700"
                }`}
              >
                <Leaf className="h-3 w-3" />
                {energy.budgetAtRisk ? "Budget-aware suggestion" : "Comfort preference"}
              </span>

              <p className="mt-4 text-sm leading-6 text-slate-700">
                {energy.reason}
              </p>

              <div className="mt-4 grid grid-cols-2 gap-3 text-left">
                <div className="rounded-lg bg-white p-3">
                  <p className="text-xs text-slate-500">Preferred range</p>
                  <p className="mt-1 font-bold text-[#061A3A]">
                    {energy.preferences.minTemp}°C – {energy.preferences.maxTemp}°C
                  </p>
                </div>

                <div className="rounded-lg bg-white p-3">
                  <p className="text-xs text-slate-500">Monthly budget</p>
                  <p className="mt-1 font-bold text-[#061A3A]">
                    {energy.monthlyBudgetKwh} kWh
                  </p>
                </div>

                <div className="rounded-lg bg-white p-3">
                  <p className="text-xs text-slate-500">Current month use</p>
                  <p className="mt-1 font-bold text-[#061A3A]">
                    {energy.monthlyUsedKwh !== null
                      ? `${energy.monthlyUsedKwh.toFixed(2)} kWh`
                      : "--"}
                  </p>
                </div>

                <div className="rounded-lg bg-white p-3">
                  <p className="text-xs text-slate-500">Projected use</p>
                  <p className="mt-1 font-bold text-[#061A3A]">
                    {energy.projectedMonthlyKwh !== null
                      ? `${energy.projectedMonthlyKwh.toFixed(2)} kWh`
                      : "--"}
                  </p>
                </div>
              </div>

              {energy.usageError && (
                <p className="mt-3 text-xs text-amber-700">
                  {energy.usageError}
                </p>
              )}
            </div>

            <button
              onClick={() => applyControl("AUTO", recommendedTemp)}
              disabled={
                saving ||
                !connected ||
                recommendedTemp === temperature
              }
              className="mt-4 w-full rounded-xl bg-blue-600 p-4 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving
                ? "Applying..."
                : `Apply Recommended ${recommendedTemp}°C`}
            </button>

            {applied && (
              <p className="mt-3 text-center text-sm text-emerald-600">
                Recommended temperature applied successfully.
              </p>
            )}
          </section>

          {/* ML FORECAST */}
          <section className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Brain className="h-5 w-5 text-blue-600" />
              <h3 className="font-bold text-[#061A3A]">
                ML Temperature Forecast
              </h3>
            </div>

            <p className="mt-1 text-xs text-slate-500">
              Predicted future room temperature using the trained ML model.
            </p>

            {forecastLoading && (
              <p className="mt-4 text-sm text-blue-600">
                Calculating predictions...
              </p>
            )}

            {forecastError && (
              <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
                {forecastError}
              </div>
            )}

            {forecast && (
              <div className="mt-4 grid grid-cols-3 gap-2">
                {[
                  {
                    label: "15 Minutes",
                    value: forecast.temp_after_15_min,
                  },
                  {
                    label: "30 Minutes",
                    value: forecast.temp_after_30_min,
                  },
                  {
                    label: "60 Minutes",
                    value: forecast.temp_after_60_min,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl bg-blue-50 p-3 text-center"
                  >
                    <p className="text-xs text-slate-500">{item.label}</p>
                    <p className="mt-2 text-xl font-bold text-[#061A3A]">
                      {item.value.toFixed(2)}°C
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* EXPLANATION */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-bold text-[#061A3A]">
              Why this temperature?
            </h3>

            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <p>
                ✓ Respects your saved minimum and maximum temperature.
              </p>
              <p>
                ✓ Checks projected monthly AUTO energy use against your budget.
              </p>
              <p>
                ✓ Shows separate 15, 30 and 60-minute ML room-temperature forecasts.
              </p>
            </div>

            <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
              Budget-aware setpoint selection currently uses a transparent
              rule-based recommendation. The trained ML model predicts future
              room temperature; it does not independently optimize the setpoint.
            </p>
          </section>
        </div>
      )}

      {/* MANUAL MODE */}
      {controlMode === "MANUAL" && (
        <div className="space-y-5">
          <section className="rounded-2xl bg-[#061A3A] p-5 text-white">
            <h2 className="font-semibold">Manual Control</h2>

            <p className="mt-1 text-xs text-slate-300">
              You control the temperature.
            </p>

            <div className="mt-8 flex items-center justify-center gap-7">
              <button
                onClick={() => {
                  setTemperature(Math.max(18, temperature - 1));
                  setApplied(false);
                }}
                disabled={temperature <= 18 || saving}
                className="rounded-full bg-slate-700 p-3 disabled:opacity-40"
              >
                <Minus />
              </button>

              <div className="text-center">
                <h2 className="text-6xl font-bold">{temperature}°</h2>
                <p className="mt-1 text-sm text-slate-300">Celsius</p>
              </div>

              <button
                onClick={() => {
                  setTemperature(Math.min(30, temperature + 1));
                  setApplied(false);
                }}
                disabled={temperature >= 30 || saving}
                className="rounded-full bg-slate-700 p-3 disabled:opacity-40"
              >
                <Plus />
              </button>
            </div>

            <input
              type="range"
              min="18"
              max="30"
              value={temperature}
              onChange={(e) => {
                setTemperature(Number(e.target.value));
                setApplied(false);
              }}
              className="mt-7 w-full accent-blue-400"
            />

            <div className="flex justify-between text-xs text-slate-300">
              <span>18°C</span>
              <span>30°C</span>
            </div>

            <button
              onClick={() => applyControl("MANUAL", temperature)}
              disabled={saving || !connected}
              className="mt-6 w-full rounded-xl bg-blue-600 p-4 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Apply Temperature"}
            </button>

            {applied && (
              <p className="mt-3 text-center text-sm text-emerald-300">
                Manual temperature saved.
              </p>
            )}
          </section>

          {/* COOLING MODE */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-bold text-[#061A3A]">Cooling Mode</h3>

            <div className="mt-4 grid grid-cols-4 gap-2">
              {modes.map((mode) => (
                <button
                  key={mode}
                  onClick={() => setCoolingMode(mode)}
                  className={`rounded-xl border p-3 text-xs font-semibold ${
                    coolingMode === mode
                      ? "border-blue-600 bg-blue-50 text-blue-600"
                      : "border-slate-200 text-slate-600"
                  }`}
                >
                  {mode === "Cool" && (
                    <Snowflake className="mx-auto mb-2 h-5 w-5" />
                  )}
                  {mode === "Dry" && (
                    <Thermometer className="mx-auto mb-2 h-5 w-5" />
                  )}
                  {mode === "Fan" && (
                    <Zap className="mx-auto mb-2 h-5 w-5" />
                  )}
                  {mode === "Auto" && (
                    <Brain className="mx-auto mb-2 h-5 w-5" />
                  )}
                  {mode}
                </button>
              ))}
            </div>

            <h3 className="mt-6 font-bold text-[#061A3A]">Fan Speed</h3>

            <div className="mt-3 grid grid-cols-4 gap-2">
              {speeds.map((speed) => (
                <button
                  key={speed}
                  onClick={() => setFanSpeed(speed)}
                  className={`rounded-lg border p-2 text-xs font-semibold ${
                    fanSpeed === speed
                      ? "border-blue-600 bg-blue-50 text-blue-600"
                      : "border-slate-200 text-slate-600"
                  }`}
                >
                  {speed}
                </button>
              ))}
            </div>

            <p className="mt-4 text-xs text-slate-400">
              Cooling mode and fan speed are local selections only; they are
              not sent to the simulator backend yet.
            </p>
          </section>
        </div>
      )}

      {/* AUTO VS BASELINE COMPARISON */}
      <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#061A3A]">
              Energy Comparison
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              AUTO adaptive vs fixed 24°C BASELINE
            </p>
          </div>

          <button
            onClick={fetchComparison}
            disabled={comparisonLoading}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            title="Refresh comparison"
          >
            <RefreshCw
              className={`h-4 w-4 ${
                comparisonLoading ? "animate-spin" : ""
              }`}
            />
          </button>
        </div>

        {comparisonError && (
          <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
            {comparisonError}
          </p>
        )}

        {comparisonLoading && comparison.length === 0 && (
          <p className="text-sm text-slate-500">
            Loading energy comparison...
          </p>
        )}

        {!comparisonLoading && comparison.length === 0 && (
          <div className="rounded-xl bg-slate-50 p-5 text-center">
            <Zap className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-2 font-semibold text-slate-700">
              No comparison data yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Run AUTO and BASELINE modes to start collecting date-wise
              simulated energy readings.
            </p>
          </div>
        )}

        {comparison.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-blue-50 p-4">
                <p className="text-xs font-semibold text-blue-700">
                  AUTO Energy
                </p>
                <p className="mt-2 text-2xl font-bold text-[#061A3A]">
                  {totalAuto.toFixed(4)}
                </p>
                <p className="text-xs text-slate-500">kWh</p>
              </div>

              <div className="rounded-xl bg-amber-50 p-4">
                <p className="text-xs font-semibold text-amber-700">
                  BASELINE Energy
                </p>
                <p className="mt-2 text-2xl font-bold text-[#061A3A]">
                  {totalBaseline.toFixed(4)}
                </p>
                <p className="text-xs text-slate-500">kWh</p>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-center gap-2 text-emerald-700">
                <Leaf className="h-5 w-5" />
                <p className="font-bold">Estimated Energy Difference</p>
              </div>

              <p className="mt-3 text-3xl font-bold text-emerald-800">
                {Math.abs(totalSaving).toFixed(4)} kWh
              </p>

              <p className="mt-1 text-sm text-emerald-700">
                {totalSaving > 0
                  ? `${savingPercentage.toFixed(2)}% lower energy in AUTO compared with BASELINE.`
                  : totalSaving < 0
                  ? `${Math.abs(savingPercentage).toFixed(2)}% higher energy in AUTO compared with BASELINE.`
                  : "No energy difference recorded between the two modes."}
              </p>
            </div>

            <div>
              <h3 className="mb-3 font-semibold text-[#061A3A]">
                Date-wise Energy Records
              </h3>

              <div className="space-y-3">
                {comparison.map((item) => {
                  const maximum = Math.max(item.auto, item.baseline);

                  return (
                    <div
                      key={item.date}
                      className="rounded-xl border border-slate-100 p-3"
                    >
                      <p className="mb-3 text-sm font-semibold text-slate-700">
                        {item.date}
                      </p>

                      <div className="space-y-2">
                        <div className="flex justify-between text-xs">
                          <span className="text-blue-700">AUTO</span>
                          <span className="font-semibold text-slate-700">
                            {item.auto.toFixed(4)} kWh
                          </span>
                        </div>

                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-blue-500"
                            style={{
                              width: `${
                                maximum > 0 ? (item.auto / maximum) * 100 : 0
                              }%`,
                            }}
                          />
                        </div>

                        <div className="flex justify-between text-xs">
                          <span className="text-amber-700">BASELINE</span>
                          <span className="font-semibold text-slate-700">
                            {item.baseline.toFixed(4)} kWh
                          </span>
                        </div>

                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-amber-500"
                            style={{
                              width: `${
                                maximum > 0
                                  ? (item.baseline / maximum) * 100
                                  : 0
                              }%`,
                            }}
                          />
                        </div>

                        <p
                          className={`pt-1 text-xs font-semibold ${
                            item.saving > 0
                              ? "text-emerald-700"
                              : item.saving < 0
                              ? "text-rose-600"
                              : "text-slate-500"
                          }`}
                        >
                          {item.saving > 0
                            ? `AUTO used ${item.saving.toFixed(4)} kWh less`
                            : item.saving < 0
                            ? `AUTO used ${Math.abs(item.saving).toFixed(4)} kWh more`
                            : "Equal energy recorded"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
          This comparison uses virtual simulator readings, not physical
          electricity-meter measurements. AUTO and BASELINE readings should
          be collected under similar room conditions and for equal durations
          for a meaningful comparison.
        </p>
      </section>

      <p className="text-center text-xs text-slate-400">
        Monitoring source: Virtual AC simulator. Temperature forecasts use
        the trained ML service. Budget-aware setpoint suggestions use saved
        preferences and available monthly AUTO records. Physical AC hardware
        is not connected yet.
      </p>
    </div>
  );
}
