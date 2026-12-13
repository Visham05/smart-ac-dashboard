
"use client";

import { useEffect, useState } from "react";
import {
  Home, Zap, Thermometer, Brain, Bell, Smartphone,
  ChevronRight, CircleHelp, Info, Save, CheckCircle2,
  IndianRupee, Wifi, Cpu, RefreshCw, Activity,
} from "lucide-react";
import { API_BASE_URL } from "@/app/lib/api";

type Settings = {
  monthlyLimit: string;
  minTemp: string;
  maxTemp: string;
  tariff: string;
  aiEnabled: boolean;
  notifications: boolean;
};

type DeviceConfig = {
  method: "ESP32" | "WIFI";
  deviceId: string;
  brand: string;
  model: string;
};

const SETTINGS_KEY = "smart-ac-settings";
const TARIFF_KEY = "smart_ac_electricity_tariff";
const DEVICE_KEY = "smart-ac-device";

const DEFAULT_SETTINGS: Settings = {
  monthlyLimit: "100",
  minTemp: "24",
  maxTemp: "26",
  tariff: "8",
  aiEnabled: true,
  notifications: true,
};

const DEFAULT_DEVICE: DeviceConfig = {
  method: "ESP32",
  deviceId: "",
  brand: "",
  model: "",
};

export default function SettingsSection() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [device, setDevice] = useState<DeviceConfig>(DEFAULT_DEVICE);
  const [saved, setSaved] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [deviceMessage, setDeviceMessage] = useState("");
  const [deviceError, setDeviceError] = useState(false);
  const [checking, setChecking] = useState(false);
  const [deviceStatus, setDeviceStatus] = useState<
    "UNKNOWN" | "CONNECTED" | "OFFLINE"
  >("UNKNOWN");
  const [lastReading, setLastReading] = useState<any>(null);
  const [showDeviceForm, setShowDeviceForm] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(SETTINGS_KEY);
      const savedTariff = localStorage.getItem(TARIFF_KEY);
      const storedDevice = localStorage.getItem(DEVICE_KEY);

      const parsed: Partial<Settings> = stored ? JSON.parse(stored) : {};

      setSettings({
        ...DEFAULT_SETTINGS,
        ...parsed,
        tariff: savedTariff ?? parsed.tariff ?? DEFAULT_SETTINGS.tariff,
      });

      if (storedDevice) {
        setDevice({ ...DEFAULT_DEVICE, ...JSON.parse(storedDevice) });
      }
    } catch {
      setMessage("Could not load saved settings. Default settings are being used.");
      setError(true);
    } finally {
      setLoaded(true);
    }
  }, []);

  const updateSetting = <K extends keyof Settings>(
    key: K,
    value: Settings[K]
  ) => {
    setSettings((previous) => ({ ...previous, [key]: value }));
    setSaved(false);
    setMessage("");
    setError(false);
  };

  const saveSettings = () => {
    const min = Number(settings.minTemp);
    const max = Number(settings.maxTemp);
    const limit = Number(settings.monthlyLimit);
    const rate = Number(settings.tariff);

    if (!settings.monthlyLimit.trim() || !Number.isFinite(limit) || limit <= 0) {
      setMessage("Monthly energy limit must be greater than zero.");
      setError(true);
      setSaved(false);
      return;
    }

    if (
      !settings.minTemp.trim() ||
      !settings.maxTemp.trim() ||
      !Number.isFinite(min) ||
      !Number.isFinite(max) ||
      min < 16 ||
      max > 30 ||
      min > max
    ) {
      setMessage("Enter a valid temperature range between 16°C and 30°C.");
      setError(true);
      setSaved(false);
      return;
    }

    if (!settings.tariff.trim() || !Number.isFinite(rate) || rate < 0) {
      setMessage("Enter a valid electricity tariff (zero or greater).");
      setError(true);
      setSaved(false);
      return;
    }

    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      localStorage.setItem(TARIFF_KEY, settings.tariff);
      setSaved(true);
      setError(false);
      setMessage("Settings saved successfully in this browser.");
    } catch {
      setSaved(false);
      setError(true);
      setMessage("Unable to save settings. Check your browser storage.");
    }
  };

  const updateDevice = (key: keyof DeviceConfig, value: string) => {
    setDevice((previous) => ({ ...previous, [key]: value }));
    setDeviceStatus("UNKNOWN");
    setLastReading(null);
    setDeviceMessage("");
  };

  const saveDevice = () => {
    if (!device.deviceId.trim()) {
      setDeviceMessage("Enter your device ID.");
      setDeviceError(true);
      return;
    }

    try {
      localStorage.setItem(DEVICE_KEY, JSON.stringify(device));
      setDeviceMessage("Device configuration saved in this browser.");
      setDeviceError(false);
      setDeviceStatus("UNKNOWN");
      setShowDeviceForm(false);
    } catch {
      setDeviceMessage("Could not save device configuration.");
      setDeviceError(true);
    }
  };

  const checkConnection = async () => {
    if (!device.deviceId.trim()) {
      setDeviceMessage("Please enter and save your device ID first.");
      setDeviceError(true);
      return;
    }

    setChecking(true);
    setDeviceMessage("");

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(
        `${API_BASE_URL}/api/device/reading/${encodeURIComponent(device.deviceId)}`,
        {
          method: "GET",
          credentials: "include",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success || !result.device) {
        setDeviceStatus("OFFLINE");
        setLastReading(null);
        setDeviceMessage(
          response.status === 404
            ? "No reading received yet. Check your ESP32 connection."
            : result.message || "Device connection check failed."
        );
        setDeviceError(true);
        return;
      }

      setDeviceStatus("CONNECTED");
      setLastReading(result.device);
      setDeviceMessage("Live device reading received successfully.");
      setDeviceError(false);
    } catch {
      setDeviceStatus("OFFLINE");
      setLastReading(null);
      setDeviceMessage("Cannot reach backend. Check your internet or server.");
      setDeviceError(true);
    } finally {
      setChecking(false);
    }
  };

  const Toggle = ({
    enabled,
    onChange,
  }: {
    enabled: boolean;
    onChange: (value: boolean) => void;
  }) => (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      onClick={() => onChange(!enabled)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${
        enabled ? "bg-blue-600" : "bg-slate-300"
      }`}
    >
      <span
        className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
          enabled ? "left-6" : "left-1"
        }`}
      />
    </button>
  );

  if (!loaded) {
    return (
      <div className="rounded-2xl border bg-white p-6 text-sm text-slate-500">
        Loading settings...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#061A3A]">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Customize your energy budget, comfort preferences and AC settings.
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-50 p-3">
            <Home className="h-5 w-5 text-blue-600" />
          </div>
          <div className="flex-1">
            <h2 className="font-semibold text-[#061A3A]">Home</h2>
            <p className="text-xs text-slate-500">Smart AC Energy Optimization</p>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs text-blue-700">
            Dashboard
          </span>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Zap className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="font-semibold text-[#061A3A]">Monthly Energy Budget</h2>
            <p className="text-xs text-slate-500">Set your monthly electricity consumption limit.</p>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <input
            type="number"
            min="1"
            step="1"
            value={settings.monthlyLimit}
            onChange={(e) => updateSetting("monthlyLimit", e.target.value)}
            className="w-32 rounded-lg border border-slate-200 px-3 py-2 text-lg font-semibold text-[#061A3A] outline-none focus:border-blue-500"
          />
          <span className="text-sm text-slate-500">kWh / month</span>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <IndianRupee className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="font-semibold text-[#061A3A]">Electricity Tariff</h2>
            <p className="text-xs text-slate-500">Estimated electricity cost per unit.</p>
          </div>
        </div>
        <div className="mt-4 flex max-w-xs items-center gap-2">
          <span className="text-lg font-semibold">₹</span>
          <input
            type="number"
            min="0"
            step="0.1"
            value={settings.tariff}
            onChange={(e) => updateSetting("tariff", e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-base font-semibold outline-none focus:border-blue-500"
          />
          <span className="whitespace-nowrap text-sm text-slate-500">/ kWh</span>
        </div>
        <p className="mt-2 text-xs text-slate-400">
          This tariff is also used by the Savings section for estimated cost calculations.
        </p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Thermometer className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="font-semibold text-[#061A3A]">Comfort Temperature Range</h2>
            <p className="text-xs text-slate-500">Your preferred indoor temperature range.</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="text-xs text-slate-500">
            Minimum (°C)
            <input
              type="number"
              min="16"
              max="30"
              value={settings.minTemp}
              onChange={(e) => updateSetting("minTemp", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-base font-semibold text-[#061A3A] outline-none focus:border-blue-500"
            />
          </label>
          <label className="text-xs text-slate-500">
            Maximum (°C)
            <input
              type="number"
              min="16"
              max="30"
              value={settings.maxTemp}
              onChange={(e) => updateSetting("maxTemp", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-base font-semibold text-[#061A3A] outline-none focus:border-blue-500"
            />
          </label>
        </div>
        <p className="mt-2 text-xs text-slate-400">Allowed range: 16°C to 30°C.</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Brain className="h-5 w-5 text-blue-600" />
          <div className="flex-1">
            <h2 className="font-semibold text-[#061A3A]">AI Adaptive Mode</h2>
            <p className="text-xs text-slate-500">Save your preference for automatic adaptive operation.</p>
          </div>
          <Toggle enabled={settings.aiEnabled} onChange={(value) => updateSetting("aiEnabled", value)} />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Bell className="h-5 w-5 text-blue-600" />
          <div className="flex-1">
            <h2 className="font-semibold text-[#061A3A]">Notifications</h2>
            <p className="text-xs text-slate-500">Save your preference for energy alerts and recommendations.</p>
          </div>
          <Toggle enabled={settings.notifications} onChange={(value) => updateSetting("notifications", value)} />
        </div>
      </section>

      {/* DEVICE MANAGEMENT */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Smartphone className="h-5 w-5 text-blue-600" />
          <div className="flex-1">
            <h2 className="font-semibold text-[#061A3A]">Device Management</h2>
            <p className="text-xs text-slate-500">
              Configure Wi-Fi AC or ESP32-based AC integration.
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs ${
            deviceStatus === "CONNECTED"
              ? "bg-emerald-50 text-emerald-700"
              : deviceStatus === "OFFLINE"
              ? "bg-red-50 text-red-700"
              : "bg-slate-100 text-slate-600"
          }`}>
            {deviceStatus === "CONNECTED" ? "Connected" : deviceStatus === "OFFLINE" ? "Offline" : "Not checked"}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              updateDevice("method", "WIFI");
              setShowDeviceForm(true);
            }}
            className={`rounded-xl border p-4 text-left ${
              device.method === "WIFI" ? "border-blue-500 bg-blue-50" : "border-slate-200"
            }`}
          >
            <Wifi className="mb-2 h-5 w-5 text-blue-600" />
            <p className="text-sm font-semibold text-[#061A3A]">Wi-Fi AC</p>
            <p className="mt-1 text-xs text-slate-500">Manufacturer integration</p>
          </button>

          <button
            type="button"
            onClick={() => {
              updateDevice("method", "ESP32");
              setShowDeviceForm(true);
            }}
            className={`rounded-xl border p-4 text-left ${
              device.method === "ESP32" ? "border-blue-500 bg-blue-50" : "border-slate-200"
            }`}
          >
            <Cpu className="mb-2 h-5 w-5 text-blue-600" />
            <p className="text-sm font-semibold text-[#061A3A]">ESP32 Bridge</p>
            <p className="mt-1 text-xs text-slate-500">For non-Wi-Fi AC</p>
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-slate-50 p-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-600" />
            <p className="text-sm font-semibold text-[#061A3A]">
              Selected method: {device.method === "ESP32" ? "ESP32 Bridge" : "Wi-Fi AC"}
            </p>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {device.method === "ESP32"
              ? "ESP32 sends sensor readings to your backend. IR control and energy meter setup require compatible hardware and firmware."
              : "Wi-Fi connectivity alone does not guarantee API access. A supported manufacturer integration is required."}
          </p>
        </div>

        {showDeviceForm && (
          <div className="mt-4 space-y-3 rounded-xl border border-slate-200 p-3">
            <h3 className="font-semibold text-[#061A3A]">Device Configuration</h3>

            <label className="block text-xs text-slate-500">
              Device ID
              <input
                value={device.deviceId}
                onChange={(e) => updateDevice("deviceId", e.target.value)}
                placeholder="Example: AC_ESP32_001"
                className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm text-slate-800 outline-none focus:border-blue-500"
              />
            </label>

            <label className="block text-xs text-slate-500">
              AC Brand
              <input
                value={device.brand}
                onChange={(e) => updateDevice("brand", e.target.value)}
                placeholder="Example: Godrej, LG, Daikin"
                className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm text-slate-800 outline-none focus:border-blue-500"
              />
            </label>

            <label className="block text-xs text-slate-500">
              AC Model
              <input
                value={device.model}
                onChange={(e) => updateDevice("model", e.target.value)}
                placeholder="Enter AC model"
                className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm text-slate-800 outline-none focus:border-blue-500"
              />
            </label>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={saveDevice}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#061A3A] px-4 py-2 text-sm font-semibold text-white"
              >
                <Save className="h-4 w-4" /> Save Device
              </button>
              <button
                type="button"
                onClick={() => setShowDeviceForm(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {!showDeviceForm && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowDeviceForm(true)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-[#061A3A]"
            >
              Edit Configuration
            </button>
            <button
              type="button"
              onClick={checkConnection}
              disabled={checking || !device.deviceId}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />
              {checking ? "Checking..." : "Test Connection"}
            </button>
          </div>
        )}

        {deviceMessage && (
          <p className={`mt-3 rounded-lg p-3 text-xs ${
            deviceError ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"
          }`}>
            {deviceMessage}
          </p>
        )}

        {lastReading && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
            <h3 className="mb-3 text-sm font-semibold text-emerald-800">
              Latest Received Device Reading
            </h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-slate-500">Indoor temperature</p>
                <p className="font-semibold text-[#061A3A]">
                  {lastReading.sensors?.indoor_temperature_c ?? "--"} °C
                </p>
              </div>
              <div>
                <p className="text-slate-500">Humidity</p>
                <p className="font-semibold text-[#061A3A]">
                  {lastReading.sensors?.humidity_percent ?? "--"} %
                </p>
              </div>
              <div>
                <p className="text-slate-500">Voltage</p>
                <p className="font-semibold text-[#061A3A]">
                  {lastReading.electrical?.voltage_v ?? "--"} V
                </p>
              </div>
              <div>
                <p className="text-slate-500">Current</p>
                <p className="font-semibold text-[#061A3A]">
                  {lastReading.electrical?.current_a ?? "--"} A
                </p>
              </div>
              <div>
                <p className="text-slate-500">Power</p>
                <p className="font-semibold text-[#061A3A]">
                  {lastReading.electrical?.power_kw ?? "--"} kW
                </p>
              </div>
              <div>
                <p className="text-slate-500">Energy</p>
                <p className="font-semibold text-[#061A3A]">
                  {lastReading.electrical?.energy_kwh ?? "--"} kWh
                </p>
              </div>
              <div>
                <p className="text-slate-500">AC status</p>
                <p className="font-semibold text-[#061A3A]">
                  {lastReading.ac?.status ?? "--"}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Set temperature</p>
                <p className="font-semibold text-[#061A3A]">
                  {lastReading.ac?.setpoint_c ?? "--"} °C
                </p>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-slate-500">
              Reading timestamp: {lastReading.timestamp
                ? new Date(lastReading.timestamp).toLocaleString()
                : "Not provided"}
            </p>
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {[
          { title: "Help & Support", subtitle: "Smart AC dashboard support information.", icon: CircleHelp },
          { title: "About", subtitle: "Smart AC Energy Optimization", icon: Info },
        ].map((item, index) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className={`flex items-center gap-3 p-4 ${
                index === 0 ? "border-b border-slate-100" : ""
              }`}
            >
              <Icon className="h-5 w-5 shrink-0 text-blue-600" />
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-[#061A3A]">{item.title}</h3>
                <p className="text-xs text-slate-500">{item.subtitle}</p>
              </div>
              <ChevronRight className="h-5 w-5 text-slate-400" />
            </div>
          );
        })}
      </section>

      <button
        type="button"
        onClick={saveSettings}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#061A3A] px-5 py-3 font-semibold text-white transition hover:bg-blue-900"
      >
        {saved ? <CheckCircle2 className="h-5 w-5" /> : <Save className="h-5 w-5" />}
        {saved ? "Settings Saved" : "Save Settings"}
      </button>

      {message && (
        <p
          role="status"
          className={`rounded-lg p-3 text-center text-sm ${
            error ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"
          }`}
        >
          {message}
        </p>
      )}

      <p className="text-center text-xs text-slate-400">
        Preferences and device configuration are stored in this browser.
        Device readings are fetched from your backend.
      </p>
    </div>
  );
}
