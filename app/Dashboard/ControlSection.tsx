
"use client";

import { API_BASE_URL } from "../lib/api";
import { useEffect, useState } from "react";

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
} from "lucide-react";

type ControlMode = "AUTO" | "MANUAL";

export default function ControlSection() {
  const [controlMode, setControlMode] = useState<ControlMode>("AUTO");
  const [temperature, setTemperature] = useState(24);
  const [roomTemperature, setRoomTemperature] = useState(30);
  const [coolingMode, setCoolingMode] = useState("Cool");
  const [fanSpeed, setFanSpeed] = useState("Auto");

  const [applied, setApplied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);

  const recommendedTemp = 25;

  const modes = ["Cool", "Dry", "Fan", "Auto"];
  const speeds = ["Low", "Medium", "High", "Auto"];

  // Fetch current simulator settings
  useEffect(() => {
    let isMounted = true;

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

        if (!response.ok) {
          throw new Error("Unable to fetch AC settings");
        }

        const data = await response.json();

        if (!data.success) {
          throw new Error(data.message || "Simulator error");
        }

        if (isMounted) {
          setConnected(true);

          setTemperature(data.ac.setpoint_c);
          setRoomTemperature(data.sensors.temperature_c);

          setControlMode(
            data.ac.mode === "MANUAL" ? "MANUAL" : "AUTO"
          );
        }
      } catch (err) {
        if (isMounted) {
          setConnected(false);
          setError(
            err instanceof Error
              ? err.message
              : "Unable to connect to simulator"
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchCurrentSettings();

    return () => {
      isMounted = false;
    };
  }, []);

  // Send mode and temperature to backend
  const applyControl = async (
    mode: ControlMode,
    newTemperature: number
  ) => {
    if (newTemperature < 18 || newTemperature > 30) {
      setError("Temperature must be between 18°C and 30°C.");
      return;
    }

    setSaving(true);
    setError("");
    setApplied(false);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/simulation/control`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mode,
            setpoint: newTemperature,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to update AC settings"
        );
      }

      setControlMode(mode);
      setTemperature(data.setpoint_c);
      setConnected(true);
      setApplied(true);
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

  const handleModeChange = (mode: ControlMode) => {
    applyControl(mode, temperature);
  };

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <p className="font-semibold text-[#061A3A]">
          Loading AC control settings...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      {/* Heading */}
      <div>
        <h1 className="text-2xl font-bold text-[#061A3A]">
          AC Control
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Choose how you want to control your air conditioner.
        </p>
      </div>

      {/* Connection status */}
      <div className="flex items-center justify-between rounded-xl border bg-white p-4">
        <div className="flex items-center gap-2">
          <Wind className="h-5 w-5 text-sky-600" />
          <span className="text-sm font-semibold">
            Virtual AC Simulator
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

      {/* Error message */}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Mode selection */}
      <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-100 p-2">

        <button
          onClick={() => handleModeChange("AUTO")}
          disabled={saving || !connected}
          className={`flex items-center justify-center gap-2 rounded-xl p-3 text-sm font-semibold disabled:opacity-50 ${
            controlMode === "AUTO"
              ? "bg-blue-600 text-white shadow"
              : "text-slate-600"
          }`}
        >
          <Brain className="h-5 w-5" />
          AUTO Mode
        </button>

        <button
          onClick={() => handleModeChange("MANUAL")}
          disabled={saving || !connected}
          className={`flex items-center justify-center gap-2 rounded-xl p-3 text-sm font-semibold disabled:opacity-50 ${
            controlMode === "MANUAL"
              ? "bg-blue-600 text-white shadow"
              : "text-slate-600"
          }`}
        >
          <Thermometer className="h-5 w-5" />
          Manual
        </button>
      </div>

      {/* AUTO Mode */}
      {controlMode === "AUTO" && (
        <div className="space-y-5">

          <section className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">

            <div className="flex items-center gap-2 text-blue-600">
              <Brain className="h-5 w-5" />
              <span className="font-semibold">
                AUTO Control
              </span>
            </div>

            <p className="mt-2 text-sm text-slate-500">
              The system can use room conditions and energy
              consumption to determine an efficient temperature.
            </p>

            <div className="mt-5 rounded-xl bg-blue-50 p-5 text-center">

              <p className="text-sm text-slate-600">
                Recommended Temperature
              </p>

              <h2 className="mt-2 text-5xl font-bold text-[#061A3A]">
                {recommendedTemp}°
                <span className="text-2xl">C</span>
              </h2>

              <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
                <Leaf className="h-3 w-3" />
                Reference recommendation
              </span>
            </div>
          </section>

          {/* Room condition */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-bold text-[#061A3A]">
              Current Room Condition
            </h3>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 p-4">
              <div className="flex items-center gap-2 text-slate-600">
                <Thermometer className="h-5 w-5" />
                <span className="text-sm">
                  Room Temperature
                </span>
              </div>

              <span className="text-xl font-bold text-[#061A3A]">
                {roomTemperature.toFixed(1)}°C
              </span>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">

            <h3 className="font-bold text-[#061A3A]">
              Why this temperature?
            </h3>

            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <p>✓ Uses a reference comfort temperature</p>
              <p>✓ Aims to reduce unnecessary cooling</p>
              <p>✓ Can consider room conditions</p>
            </div>

            <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
              Intelligent adaptive temperature adjustment is
              not implemented yet. The current AUTO mode stores
              the selected setpoint in the backend.
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">

            <h3 className="font-bold text-[#061A3A]">
              Temperature Comparison
            </h3>

            <div className="mt-4 space-y-3">

              {[24, 25, 26].map((temp) => (
                <div
                  key={temp}
                  className="flex items-center justify-between rounded-lg bg-slate-50 p-3"
                >
                  <span className="font-semibold text-[#061A3A]">
                    {temp}°C
                  </span>

                  <span className="text-xs text-slate-500">
                    Energy estimate unavailable
                  </span>

                  {temp === recommendedTemp && (
                    <span className="text-xs font-semibold text-emerald-600">
                      Recommended
                    </span>
                  )}
                </div>
              ))}

            </div>
          </section>

          <button
            onClick={() =>
              applyControl("AUTO", recommendedTemp)
            }
            disabled={saving || !connected}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 p-4 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <CheckCircle2 className="h-5 w-5" />
            {saving ? "Applying..." : "Apply AUTO Recommendation"}
          </button>

          {applied && (
            <p className="text-center text-sm text-emerald-600">
              AUTO mode and temperature saved to backend.
            </p>
          )}

        </div>
      )}

      {/* MANUAL Mode */}
      {controlMode === "MANUAL" && (
        <div className="space-y-5">

          <section className="rounded-2xl bg-[#061A3A] p-5 text-white">

            <div>
              <h2 className="font-semibold">
                Manual Control
              </h2>

              <p className="mt-1 text-xs text-slate-300">
                You control the temperature
              </p>
            </div>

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
                <h2 className="text-6xl font-bold">
                  {temperature}°
                </h2>

                <p className="mt-1 text-sm text-slate-300">
                  Celsius
                </p>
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
              onClick={() =>
                applyControl("MANUAL", temperature)
              }
              disabled={saving || !connected}
              className="mt-6 w-full rounded-xl bg-blue-600 p-4 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Apply Temperature"}
            </button>

            {applied && (
              <p className="mt-3 text-center text-sm text-emerald-300">
                Manual temperature saved successfully.
              </p>
            )}

          </section>

          {/* Cooling mode */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5">

            <h3 className="font-bold text-[#061A3A]">
              Cooling Mode
            </h3>

            <div className="mt-4 grid grid-cols-4 gap-2">

              {modes.map((mode) => (
                <button
                  key={mode}
                  onClick={() => {
                    setCoolingMode(mode);
                    setApplied(false);
                  }}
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

            <h3 className="mt-6 font-bold text-[#061A3A]">
              Fan Speed
            </h3>

            <div className="mt-3 grid grid-cols-4 gap-2">

              {speeds.map((speed) => (
                <button
                  key={speed}
                  onClick={() => {
                    setFanSpeed(speed);
                    setApplied(false);
                  }}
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
              Cooling mode and fan speed are currently local
              selections; backend control for these settings
              has not been added yet.
            </p>

          </section>

          <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
            Manual mode saves your selected temperature and
            prevents the future AUTO algorithm from changing
            your setpoint. Physical AC control is not connected.
          </p>

        </div>
      )}

      <p className="text-center text-xs text-slate-400">
        Control source: Virtual ESP32 simulator. No physical
        AC hardware is connected.
      </p>

    </div>
  );
}
