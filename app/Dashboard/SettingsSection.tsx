
"use client";

import { useState } from "react";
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
} from "lucide-react";

export default function SettingsSection() {
  const [monthlyLimit, setMonthlyLimit] = useState("100");
  const [minTemp, setMinTemp] = useState("24");
  const [maxTemp, setMaxTemp] = useState("26");
  const [aiEnabled, setAiEnabled] = useState(true);
  const [notifications, setNotifications] = useState(true);

  const toggleClass = (enabled: boolean) =>
    `relative h-6 w-11 rounded-full transition ${
      enabled ? "bg-blue-600" : "bg-slate-300"
    }`;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#061A3A]">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Customize your limits, comfort preferences and device settings.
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
            <p className="text-xs text-slate-500">Smart AC System</p>
          </div>
          <ChevronRight className="h-5 w-5 text-slate-400" />
        </div>
      </section>

      {/* Monthly limit */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Zap className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="font-semibold text-[#061A3A]">Monthly Energy Limit</h2>
            <p className="text-xs text-slate-500">
              Set your monthly electricity budget
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <input
            type="number"
            min="1"
            value={monthlyLimit}
            onChange={(e) => setMonthlyLimit(e.target.value)}
            className="w-28 rounded-lg border border-slate-200 px-3 py-2 text-lg font-semibold text-[#061A3A] outline-none focus:border-blue-500"
          />
          <span className="text-sm text-slate-500">kWh / month</span>
        </div>
      </section>

      {/* Comfort range */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Thermometer className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="font-semibold text-[#061A3A]">
              Comfort Temperature Range
            </h2>
            <p className="text-xs text-slate-500">
              Preferred temperature for AI optimization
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
              value={minTemp}
              onChange={(e) => setMinTemp(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-base font-semibold text-[#061A3A]"
            />
          </label>
          <label className="text-xs text-slate-500">
            Maximum (°C)
            <input
              type="number"
              min="16"
              max="30"
              value={maxTemp}
              onChange={(e) => setMaxTemp(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-base font-semibold text-[#061A3A]"
            />
          </label>
        </div>
      </section>

      {/* AI Mode */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Brain className="h-5 w-5 text-blue-600" />
          <div className="flex-1">
            <h2 className="font-semibold text-[#061A3A]">AI Mode</h2>
            <p className="text-xs text-slate-500">
              Allow AI to optimize AC settings
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={aiEnabled}
            onClick={() => setAiEnabled(!aiEnabled)}
            className={toggleClass(aiEnabled)}
          >
            <span
              className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
                aiEnabled ? "left-6" : "left-1"
              }`}
            />
          </button>
        </div>
      </section>

      {/* Notifications */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Bell className="h-5 w-5 text-blue-600" />
          <div className="flex-1">
            <h2 className="font-semibold text-[#061A3A]">Notifications</h2>
            <p className="text-xs text-slate-500">
              Alerts and energy recommendations
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={notifications}
            onClick={() => setNotifications(!notifications)}
            className={toggleClass(notifications)}
          >
            <span
              className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
                notifications ? "left-6" : "left-1"
              }`}
            />
          </button>
        </div>
      </section>

      {/* Other settings */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {[
          { title: "Device Settings", subtitle: "Manage connected AC devices", icon: Smartphone },
          { title: "Help & Support", subtitle: "Get help with your system", icon: CircleHelp },
          { title: "About", subtitle: "Smart AC Energy Optimization", icon: Info },
        ].map((item, index) => {
          const Icon = item.icon;
          return (
            <button
              type="button"
              key={item.title}
              onClick={() => alert(`${item.title} will be available soon.`)}
              className={`flex w-full items-center gap-3 p-4 text-left ${
                index !== 2 ? "border-b border-slate-100" : ""
              }`}
            >
              <Icon className="h-5 w-5 text-blue-600" />
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-[#061A3A]">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-500">{item.subtitle}</p>
              </div>
              <ChevronRight className="h-5 w-5 text-slate-400" />
            </button>
          );
        })}
      </section>

      <p className="text-center text-xs text-slate-400">
        Settings currently apply within this dashboard session.
      </p>
    </div>
  );
}
