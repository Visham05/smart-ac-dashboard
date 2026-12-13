
"use client";

import { useEffect, useState } from "react";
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
} from "lucide-react";

type Settings = {
  monthlyLimit: string;
  minTemp: string;
  maxTemp: string;
  tariff: string;
  aiEnabled: boolean;
  notifications: boolean;
};

const SETTINGS_KEY = "smart-ac-settings";
const TARIFF_KEY = "smart_ac_electricity_tariff";

const DEFAULT_SETTINGS: Settings = {
  monthlyLimit: "100",
  minTemp: "24",
  maxTemp: "26",
  tariff: "8",
  aiEnabled: true,
  notifications: true,
};

export default function SettingsSection() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  // Load previously saved settings
  useEffect(() => {
    try {
      const stored = localStorage.getItem(SETTINGS_KEY);
      const savedTariff = localStorage.getItem(TARIFF_KEY);

      let parsed: Partial<Settings> = {};

      if (stored) {
        parsed = JSON.parse(stored);
      }

      const loadedSettings: Settings = {
        ...DEFAULT_SETTINGS,
        ...parsed,
        tariff: savedTariff ?? parsed.tariff ?? DEFAULT_SETTINGS.tariff,
      };

      setSettings(loadedSettings);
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
    setSettings((previous) => ({
      ...previous,
      [key]: value,
    }));

    setSaved(false);
    setMessage("");
    setError(false);
  };

  // Validate and save all settings
  const saveSettings = () => {
    const min = Number(settings.minTemp);
    const max = Number(settings.maxTemp);
    const limit = Number(settings.monthlyLimit);
    const rate = Number(settings.tariff);

    if (
      settings.monthlyLimit.trim() === "" ||
      !Number.isFinite(limit) ||
      limit <= 0
    ) {
      setMessage("Monthly energy limit must be greater than zero.");
      setError(true);
      setSaved(false);
      return;
    }

    if (
      settings.minTemp.trim() === "" ||
      settings.maxTemp.trim() === "" ||
      !Number.isFinite(min) ||
      !Number.isFinite(max) ||
      min < 16 ||
      max > 30 ||
      min > max
    ) {
      setMessage("Enter a valid temperature range between 16°C and 30°C. Minimum cannot exceed maximum.");
      setError(true);
      setSaved(false);
      return;
    }

    if (
      settings.tariff.trim() === "" ||
      !Number.isFinite(rate) ||
      rate < 0
    ) {
      setMessage("Enter a valid electricity tariff (zero or greater).");
      setError(true);
      setSaved(false);
      return;
    }

    try {
      // Save complete settings
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));

      // Share tariff with SavingsSection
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

  const toggleClass = (enabled: boolean) =>
    `relative h-6 w-11 shrink-0 rounded-full transition ${
      enabled ? "bg-blue-600" : "bg-slate-300"
    }`;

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
      className={toggleClass(enabled)}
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

      {/* Home */}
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

      {/* Monthly energy budget */}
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

      {/* Electricity tariff */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <IndianRupee className="h-5 w-5 text-blue-600" />

          <div>
            <h2 className="font-semibold text-[#061A3A]">
              Electricity Tariff
            </h2>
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
          This tariff is also used by the Savings section for estimated cost calculations.
        </p>
      </section>

      {/* Temperature range */}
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

      {/* AI adaptive preference */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Brain className="h-5 w-5 text-blue-600" />

          <div className="flex-1">
            <h2 className="font-semibold text-[#061A3A]">
              AI Adaptive Mode
            </h2>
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

      {/* Notification preference */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Bell className="h-5 w-5 text-blue-600" />

          <div className="flex-1">
            <h2 className="font-semibold text-[#061A3A]">
              Notifications
            </h2>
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

      {/* Other settings */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {[
          {
            title: "Device Settings",
            subtitle: "Device integration can be configured here in a future update.",
            icon: Smartphone,
          },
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
                index !== 2 ? "border-b border-slate-100" : ""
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

      {/* Save button */}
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

      {/* Save status */}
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
        Preferences are stored in this browser. They are not yet synced across
        devices or connected directly to the backend control API.
      </p>
    </div>
  );
}
