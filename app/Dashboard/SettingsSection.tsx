
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Home,
  Zap,
  Thermometer,
  Brain,
  Bell,
  Smartphone,
  ChevronRight,
  CircleHelp,
  Info,
  Save,
  CheckCircle2,
  IndianRupee,
  Wifi,
  Cpu,
  RefreshCw,
  Activity,
  Copy,
  Link2,
  Clock,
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

type DeviceReading = {
  device_id?: string;
  source?: string;
  timestamp?: string;
  sensors?: {
    indoor_temperature_c?: number | null;
    outdoor_temperature_c?: number | null;
    humidity_percent?: number | null;
    occupancy?: boolean;
  };
  electrical?: {
    voltage_v?: number | null;
    current_a?: number | null;
    power_factor?: number | null;
    power_kw?: number | null;
    energy_kwh?: number | null;
  };
  ac?: {
    status?: string;
    mode?: string;
    setpoint_c?: number | null;
  };
};

type RegisteredDevice = {
  device_id: string;
  device_name?: string | null;
  last_seen?: string | null;
  created_at?: string | null;
  is_online: boolean;
  reading?: DeviceReading | null;
  received_at?: string | null;
};

type ApiResult = {
  success?: boolean;
  message?: string;
  pairing_code?: string;
  expires_in_seconds?: number;
  devices?: RegisteredDevice[];
  device?: DeviceReading;
  received_at?: string;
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

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function formatDate(value?: string | null) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return date.toLocaleString();
}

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
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [generatingCode, setGeneratingCode] = useState(false);

  const [deviceStatus, setDeviceStatus] = useState<
    "UNKNOWN" | "CONNECTED" | "OFFLINE"
  >("UNKNOWN");

  const [lastReading, setLastReading] = useState<DeviceReading | null>(null);
  const [registeredDevices, setRegisteredDevices] = useState<
    RegisteredDevice[]
  >([]);

  const [showDeviceForm, setShowDeviceForm] = useState(false);

  const [pairingCode, setPairingCode] = useState("");
  const [pairingExpiresAt, setPairingExpiresAt] = useState<number | null>(
    null
  );
  const [pairingSecondsLeft, setPairingSecondsLeft] = useState(0);
  const [copyMessage, setCopyMessage] = useState("");

  // Load local settings and device configuration.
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
      setMessage(
        "Could not load saved settings. Default settings are being used."
      );
      setError(true);
    } finally {
      setLoaded(true);
    }
  }, []);

  // Load registered devices from the authenticated backend.
  // Your backend authentication uses an HTTP-only cookie.
  const fetchRegisteredDevices = useCallback(
    async (showError = true): Promise<RegisteredDevice[] | null> => {
      setLoadingDevices(true);

      try {
        const response = await fetch(`${API_BASE_URL}/api/device/devices`, {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });

        const result = (await response.json()) as ApiResult;

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || `Could not load devices (${response.status})`
          );
        }

        const devices = Array.isArray(result.devices) ? result.devices : [];

        setRegisteredDevices(devices);

        return devices;
      } catch (err) {
        if (showError) {
          setDeviceMessage(
            errorMessage(err, "Could not load registered devices.")
          );
          setDeviceError(true);
        }

        return null;
      } finally {
        setLoadingDevices(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!loaded) return;

    void fetchRegisteredDevices(false);
  }, [loaded, fetchRegisteredDevices]);

  // Update the selected device status when the registered-device list changes.
  useEffect(() => {
    if (!device.deviceId) return;

    const selected = registeredDevices.find(
      (item) => item.device_id === device.deviceId
    );

    if (!selected) return;

    setDeviceStatus(selected.is_online ? "CONNECTED" : "OFFLINE");
    setLastReading(selected.reading ?? null);
  }, [registeredDevices, device.deviceId]);

  // Pairing-code countdown.
  useEffect(() => {
    if (!pairingExpiresAt) return;

    const updateCountdown = () => {
      const remaining = Math.max(
        0,
        Math.ceil((pairingExpiresAt - Date.now()) / 1000)
      );

      setPairingSecondsLeft(remaining);

      if (remaining === 0) {
        setPairingCode("");
        setPairingExpiresAt(null);
        setCopyMessage("");
      }
    };

    updateCountdown();

    const interval = window.setInterval(updateCountdown, 1000);

    return () => window.clearInterval(interval);
  }, [pairingExpiresAt]);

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

    if (
      !settings.monthlyLimit.trim() ||
      !Number.isFinite(limit) ||
      limit <= 0
    ) {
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
      window.dispatchEvent(new Event("smart-ac-settings-updated"));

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
    setDeviceError(false);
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

  // Generate a pairing code using the logged-in user's cookie session.
  const generatePairingCode = async () => {
    setGeneratingCode(true);
    setDeviceMessage("");
    setDeviceError(false);
    setCopyMessage("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/device/pairing-code`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      const result = (await response.json()) as ApiResult;

      if (
        !response.ok ||
        !result.success ||
        typeof result.pairing_code !== "string"
      ) {
        throw new Error(
          result.message ||
            `Could not generate pairing code (${response.status})`
        );
      }

      const duration =
        typeof result.expires_in_seconds === "number"
          ? result.expires_in_seconds
          : 600;

      setPairingCode(result.pairing_code);
      setPairingSecondsLeft(duration);
      setPairingExpiresAt(Date.now() + duration * 1000);

      setDeviceMessage(
        "Pairing code generated. Enter this code when setting up your ESP32."
      );
      setDeviceError(false);
    } catch (err) {
      setPairingCode("");
      setPairingExpiresAt(null);
      setDeviceMessage(
        errorMessage(err, "Unable to generate pairing code.")
      );
      setDeviceError(true);
    } finally {
      setGeneratingCode(false);
    }
  };

  const copyPairingCode = async () => {
    if (!pairingCode) return;

    try {
      await navigator.clipboard.writeText(pairingCode);
      setCopyMessage("Pairing code copied.");
    } catch {
      setCopyMessage("Copy was unavailable. Select and copy the code manually.");
    }
  };

  const refreshDevices = async () => {
    setDeviceMessage("");

    const devices = await fetchRegisteredDevices(true);

    if (devices) {
      setDeviceMessage(
        devices.length > 0
          ? `${devices.length} registered device(s) loaded successfully.`
          : "No registered devices found for this account."
      );
      setDeviceError(false);
    }
  };

  const selectRegisteredDevice = (item: RegisteredDevice) => {
    const nextDevice: DeviceConfig = {
      ...device,
      deviceId: item.device_id,
      method: "ESP32",
    };

    setDevice(nextDevice);
    setDeviceStatus(item.is_online ? "CONNECTED" : "OFFLINE");
    setLastReading(item.reading ?? null);
    setDeviceMessage(`${item.device_name || item.device_id} selected.`);
    setDeviceError(false);

    try {
      localStorage.setItem(DEVICE_KEY, JSON.stringify(nextDevice));
    } catch {
      setDeviceMessage(
        "Device selected, but browser configuration could not be saved."
      );
      setDeviceError(true);
    }
  };

  // Fetch the latest reading for the selected device.
  const checkConnection = async () => {
    if (!device.deviceId.trim()) {
      setDeviceMessage("Select or enter a registered device ID first.");
      setDeviceError(true);
      return;
    }

    setChecking(true);
    setDeviceMessage("");
    setDeviceError(false);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/device/reading/${encodeURIComponent(
          device.deviceId
        )}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result = (await response.json()) as ApiResult;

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

      setLastReading(result.device);

      // Check whether the device has sent a reading in the last two minutes.
      const devices = await fetchRegisteredDevices(false);

      const selected = devices?.find(
        (item) => item.device_id === device.deviceId
      );

      if (selected && !selected.is_online) {
        setDeviceStatus("OFFLINE");
        setDeviceMessage(
          "A previous reading exists, but the device has not sent data in the last two minutes."
        );
      } else {
        setDeviceStatus("CONNECTED");
        setDeviceMessage("Latest device reading received successfully.");
      }

      setDeviceError(false);
    } catch (err) {
      setDeviceStatus("OFFLINE");
      setLastReading(null);

      setDeviceMessage(
        errorMessage(err, "Cannot reach backend. Check your internet or server.")
      );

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

  const selectedRegisteredDevice = registeredDevices.find(
    (item) => item.device_id === device.deviceId
  );

  const countdownText = `${Math.floor(pairingSecondsLeft / 60)
    .toString()
    .padStart(2, "0")}:${(pairingSecondsLeft % 60)
    .toString()
    .padStart(2, "0")}`;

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

      {/* HOME */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-50 p-3">
            <Home className="h-5 w-5 text-blue-600" />
          </div>
          <div className="flex-1">
            <h2 className="font-semibold text-[#061A3A]">Home</h2>
            <p className="text-xs text-slate-500">
              Smart AC Energy Optimization
            </p>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs text-blue-700">
            Dashboard
          </span>
        </div>
      </section>

      {/* MONTHLY ENERGY BUDGET */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Zap className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="font-semibold text-[#061A3A]">
              Monthly Energy Budget
            </h2>
            <p className="text-xs text-slate-500">
              Set your monthly electricity consumption limit.
            </p>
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

      {/* ELECTRICITY TARIFF */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <IndianRupee className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="font-semibold text-[#061A3A]">Electricity Tariff</h2>
            <p className="text-xs text-slate-500">
              Estimated electricity cost per unit.
            </p>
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
          <span className="whitespace-nowrap text-sm text-slate-500">
            / kWh
          </span>
        </div>

        <p className="mt-2 text-xs text-slate-400">
          This tariff is also used by the Savings section for estimated cost
          calculations.
        </p>
      </section>

      {/* COMFORT TEMPERATURE */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Thermometer className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="font-semibold text-[#061A3A]">
              Comfort Temperature Range
            </h2>
            <p className="text-xs text-slate-500">
              Your preferred indoor temperature range.
            </p>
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

        <p className="mt-2 text-xs text-slate-400">
          Allowed range: 16°C to 30°C.
        </p>
      </section>

      {/* AI ADAPTIVE MODE */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Brain className="h-5 w-5 text-blue-600" />
          <div className="flex-1">
            <h2 className="font-semibold text-[#061A3A]">AI Adaptive Mode</h2>
            <p className="text-xs text-slate-500">
              Save your preference for automatic adaptive operation.
            </p>
          </div>
          <Toggle
            enabled={settings.aiEnabled}
            onChange={(value) => updateSetting("aiEnabled", value)}
          />
        </div>
      </section>

      {/* NOTIFICATIONS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Bell className="h-5 w-5 text-blue-600" />
          <div className="flex-1">
            <h2 className="font-semibold text-[#061A3A]">Notifications</h2>
            <p className="text-xs text-slate-500">
              Save your preference for energy alerts and recommendations.
            </p>
          </div>
          <Toggle
            enabled={settings.notifications}
            onChange={(value) => updateSetting("notifications", value)}
          />
        </div>
      </section>

      {/* DEVICE MANAGEMENT */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Smartphone className="h-5 w-5 text-blue-600" />

          <div className="flex-1">
            <h2 className="font-semibold text-[#061A3A]">Device Management</h2>
            <p className="text-xs text-slate-500">
              Pair and monitor your ESP32 bridge or Wi-Fi AC integration.
            </p>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs ${
              deviceStatus === "CONNECTED"
                ? "bg-emerald-50 text-emerald-700"
                : deviceStatus === "OFFLINE"
                ? "bg-red-50 text-red-700"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {deviceStatus === "CONNECTED"
              ? "Online"
              : deviceStatus === "OFFLINE"
              ? "Offline"
              : "Not checked"}
          </span>
        </div>

        {/* CONNECTION METHOD */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              updateDevice("method", "WIFI");
              setShowDeviceForm(true);
            }}
            className={`rounded-xl border p-4 text-left ${
              device.method === "WIFI"
                ? "border-blue-500 bg-blue-50"
                : "border-slate-200"
            }`}
          >
            <Wifi className="mb-2 h-5 w-5 text-blue-600" />
            <p className="text-sm font-semibold text-[#061A3A]">Wi-Fi AC</p>
            <p className="mt-1 text-xs text-slate-500">
              Manufacturer integration
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              updateDevice("method", "ESP32");
              setShowDeviceForm(true);
            }}
            className={`rounded-xl border p-4 text-left ${
              device.method === "ESP32"
                ? "border-blue-500 bg-blue-50"
                : "border-slate-200"
            }`}
          >
            <Cpu className="mb-2 h-5 w-5 text-blue-600" />
            <p className="text-sm font-semibold text-[#061A3A]">
              ESP32 Bridge
            </p>
            <p className="mt-1 text-xs text-slate-500">For non-Wi-Fi AC</p>
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-slate-50 p-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-600" />
            <p className="text-sm font-semibold text-[#061A3A]">
              Selected method:{" "}
              {device.method === "ESP32" ? "ESP32 Bridge" : "Wi-Fi AC"}
            </p>
          </div>

          <p className="mt-1 text-xs text-slate-500">
            {device.method === "ESP32"
              ? "ESP32 sends sensor readings to your backend. IR control and energy meter setup require compatible hardware and firmware."
              : "Wi-Fi connectivity alone does not guarantee API access. A supported manufacturer integration is required."}
          </p>
        </div>

        {/* PAIRING CODE GENERATOR */}
        {device.method === "ESP32" && (
          <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
            <div className="flex items-center gap-2">
              <Link2 className="h-5 w-5 text-blue-600" />
              <div>
                <h3 className="text-sm font-semibold text-[#061A3A]">
                  Pair New ESP32 Device
                </h3>
                <p className="text-xs text-slate-500">
                  Generate a one-time code to register your ESP32.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={generatePairingCode}
              disabled={generatingCode}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Link2 className="h-4 w-4" />
              {generatingCode ? "Generating..." : "Generate Pairing Code"}
            </button>

            {pairingCode && (
              <div className="mt-4 rounded-xl border border-blue-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">
                  Your ESP32 pairing code
                </p>

                <div className="mt-2 flex items-center justify-between gap-3">
                  <p className="text-3xl font-bold tracking-[0.3em] text-[#061A3A]">
                    {pairingCode}
                  </p>

                  <button
                    type="button"
                    onClick={copyPairingCode}
                    className="flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#061A3A] hover:bg-slate-50"
                  >
                    <Copy className="h-4 w-4" />
                    Copy
                  </button>
                </div>

                <div className="mt-3 flex items-center gap-2 text-xs text-amber-700">
                  <Clock className="h-4 w-4" />
                  Code expires in {countdownText}
                </div>

                {copyMessage && (
                  <p className="mt-2 text-xs text-emerald-700">
                    {copyMessage}
                  </p>
                )}

                <p className="mt-3 text-xs leading-5 text-slate-500">
                  Enter this code during ESP32 setup. It can be used only once
                  and expires after 10 minutes.
                </p>
              </div>
            )}
          </div>
        )}

        {/* REGISTERED DEVICES */}
        <div className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#061A3A]">
                Registered Devices
              </h3>
              <p className="text-xs text-slate-500">
                Devices registered to your account.
              </p>
            </div>

            <button
              type="button"
              onClick={refreshDevices}
              disabled={loadingDevices}
              className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#061A3A] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  loadingDevices ? "animate-spin" : ""
                }`}
              />
              {loadingDevices ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {loadingDevices && registeredDevices.length === 0 && (
            <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
              Loading registered devices...
            </p>
          )}

          {!loadingDevices && registeredDevices.length === 0 && (
            <div className="mt-3 rounded-xl border border-dashed border-slate-300 p-4 text-center">
              <Smartphone className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-600">
                No registered devices found
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Generate a pairing code and register your ESP32 to see it here.
              </p>
            </div>
          )}

          {registeredDevices.length > 0 && (
            <div className="mt-3 space-y-3">
              {registeredDevices.map((item) => {
                const selected = device.deviceId === item.device_id;

                return (
                  <div
                    key={item.device_id}
                    className={`rounded-xl border p-3 ${
                      selected
                        ? "border-blue-400 bg-blue-50/50"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-all text-sm font-semibold text-[#061A3A]">
                          {item.device_name || item.device_id}
                        </p>
                        <p className="mt-1 break-all text-xs text-slate-500">
                          ID: {item.device_id}
                        </p>
                      </div>

                      <span
                        className={`rounded-full px-2.5 py-1 text-xs ${
                          item.is_online
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {item.is_online ? "Online" : "Offline"}
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-slate-500">
                      Last seen: {formatDate(item.last_seen)}
                    </p>

                    <button
                      type="button"
                      onClick={() => selectRegisteredDevice(item)}
                      className={`mt-3 w-full rounded-lg px-3 py-2 text-xs font-semibold ${
                        selected
                          ? "border border-blue-200 bg-white text-blue-700"
                          : "bg-[#061A3A] text-white hover:bg-blue-900"
                      }`}
                    >
                      {selected ? "Selected Device" : "Use This Device"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* MANUAL DEVICE CONFIGURATION */}
        {showDeviceForm && (
          <div className="mt-4 space-y-3 rounded-xl border border-slate-200 p-3">
            <h3 className="font-semibold text-[#061A3A]">
              Device Configuration
            </h3>

            <label className="block text-xs text-slate-500">
              Device ID
              <input
                value={device.deviceId}
                onChange={(e) => updateDevice("deviceId", e.target.value)}
                placeholder="Example: TEST_ESP32_001"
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
                <Save className="h-4 w-4" />
                Save Device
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

        {/* DEVICE ACTIONS */}
        <div className="mt-4 flex flex-wrap gap-2">
          {!showDeviceForm && (
            <button
              type="button"
              onClick={() => setShowDeviceForm(true)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-[#061A3A]"
            >
              Edit Configuration
            </button>
          )}

          <button
            type="button"
            onClick={checkConnection}
            disabled={checking || !device.deviceId.trim()}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${checking ? "animate-spin" : ""}`}
            />
            {checking ? "Checking..." : "Test Connection"}
          </button>
        </div>

        {/* DEVICE MESSAGE */}
        {deviceMessage && (
          <p
            role="status"
            className={`mt-3 rounded-lg p-3 text-xs ${
              deviceError
                ? "bg-amber-50 text-amber-700"
                : "bg-emerald-50 text-emerald-700"
            }`}
          >
            {deviceMessage}
          </p>
        )}

        {/* LATEST DEVICE READING */}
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
              Reading timestamp:{" "}
              {formatDate(
                lastReading.timestamp || selectedRegisteredDevice?.received_at
              )}
            </p>

            <p className="mt-2 text-[11px] leading-5 text-slate-500">
              This reading was received by your device API. Postman test
              readings validate the backend flow but are not proof of physical
              ESP32 sensor data.
            </p>
          </div>
        )}
      </section>

      {/* HELP & ABOUT */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {[
          {
            title: "Help & Support",
            subtitle: "Smart AC dashboard support information.",
            icon: CircleHelp,
          },
          {
            title: "About",
            subtitle: "Smart AC Energy Optimization",
            icon: Info,
          },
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
                <h3 className="text-sm font-semibold text-[#061A3A]">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-500">{item.subtitle}</p>
              </div>

              <ChevronRight className="h-5 w-5 text-slate-400" />
            </div>
          );
        })}
      </section>

      {/* SAVE SETTINGS */}
      <button
        type="button"
        onClick={saveSettings}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#061A3A] px-5 py-3 font-semibold text-white transition hover:bg-blue-900"
      >
        {saved ? (
          <CheckCircle2 className="h-5 w-5" />
        ) : (
          <Save className="h-5 w-5" />
        )}
        {saved ? "Settings Saved" : "Save Settings"}
      </button>

      {message && (
        <p
          role="status"
          className={`rounded-lg p-3 text-center text-sm ${
            error
              ? "bg-amber-50 text-amber-700"
              : "bg-emerald-50 text-emerald-700"
          }`}
        >
          {message}
        </p>
      )}

      <p className="text-center text-xs text-slate-400">
        Preferences and device configuration are stored in this browser.
        Registered devices and readings are fetched from your backend.
      </p>
    </div>
  );
}
