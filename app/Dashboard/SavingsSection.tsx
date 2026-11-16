
"use client";

import {
  Leaf,
  Thermometer,
  Clock,
  Snowflake,
  TrendingDown,
  IndianRupee,
  Zap,
} from "lucide-react";

const savingsMethods = [
  {
    title: "Optimized Temperature",
    description: "Energy saved through efficient temperature settings",
    icon: Thermometer,
  },
  {
    title: "Better Scheduling",
    description: "Energy saved through smarter AC operating schedules",
    icon: Clock,
  },
  {
    title: "Adaptive Cooling",
    description: "Energy saved through automatic cooling adjustments",
    icon: Snowflake,
  },
];

export default function SavingsSection() {
  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div>
        <h1 className="text-2xl font-bold text-[#061A3A]">
          Energy Savings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Track your energy savings and understand how your AC
          optimization helps reduce electricity consumption.
        </p>
      </div>

      {/* Main savings card */}
      <section className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5 sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-emerald-100 p-3">
              <Leaf className="h-7 w-7 text-emerald-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-emerald-800">
                We Saved
              </p>
              <h2 className="mt-1 text-3xl font-bold text-[#061A3A]">
                — <span className="text-lg">kWh</span>
              </h2>
              <p className="text-xs text-slate-500">
                This month
              </p>
            </div>
          </div>

          <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-emerald-700">
            Monthly
          </span>
        </div>

        <div className="mt-5 flex items-center gap-2 border-t border-emerald-100 pt-4">
          <IndianRupee className="h-5 w-5 text-emerald-600" />
          <span className="text-xl font-bold text-[#061A3A]">—</span>
          <span className="text-sm text-slate-500">
            Estimated electricity cost saved
          </span>
        </div>
      </section>

      {/* Savings breakdown */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center gap-2">
          <TrendingDown className="h-5 w-5 text-emerald-600" />
          <h2 className="text-lg font-bold text-[#061A3A]">
            Savings Breakdown
          </h2>
        </div>

        <div className="space-y-6">
          {savingsMethods.map((item) => {
            const Icon = item.icon;

            return (
              <div key={item.title}>
                <div className="flex items-start gap-3">
                  <div className="rounded-xl bg-blue-50 p-3">
                    <Icon className="h-5 w-5 text-blue-600" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#061A3A]">
                        {item.title}
                      </h3>
                      <span className="text-sm font-bold text-[#061A3A]">
                        — kWh
                      </span>
                    </div>

                    <p className="mt-1 text-xs text-slate-500">
                      {item.description}
                    </p>

                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full w-0 rounded-full bg-emerald-500" />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Environmental impact */}
      <section className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
        <div className="flex items-center gap-3">
          <div className="rounded-full bg-emerald-100 p-3">
            <Leaf className="h-6 w-6 text-emerald-600" />
          </div>
          <div>
            <h2 className="font-bold text-[#061A3A]">
              Your Energy Impact
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Optimized cooling can help reduce electricity
              consumption and environmental impact.
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 text-xs text-emerald-700">
          <Zap className="h-4 w-4" />
          <span>Waiting for actual energy readings</span>
        </div>
      </section>

      <p className="text-center text-xs text-slate-400">
        Savings calculations will appear after connecting actual
        energy readings and the optimization data.
      </p>
    </div>
  );
}
