
"use client";

import { useEffect, useState } from "react";
import { API_BASE_URL } from "../lib/api";

type EnergyRecord = {
  reading_date: string;
  operating_mode: "AUTO" | "BASELINE";
  energy_kwh: number | string;
};

type Preferences = {
  monthlyLimit: number;
  minTemp: number;
  maxTemp: number;
};

const DEFAULT_PREFERENCES: Preferences = {
  monthlyLimit: 100,
  minTemp: 24,
  maxTemp: 26,
};

export function useEnergyRecommendations(currentTemperature: number) {
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [records, setRecords] = useState<EnergyRecord[]>([]);
  const [usageError, setUsageError] = useState("");

  useEffect(() => {
    let active = true;

    const loadPreferences = () => {
      try {
        const stored = localStorage.getItem("smart-ac-settings");
        const parsed = stored ? JSON.parse(stored) : {};

        const budget = Number(parsed.monthlyLimit);
        const min = Number(parsed.minTemp);
        const max = Number(parsed.maxTemp);

        const validMin =
          Number.isFinite(min) && min >= 16 && min <= 30
            ? min
            : DEFAULT_PREFERENCES.minTemp;

        const validMax =
          Number.isFinite(max) && max >= validMin && max <= 30
            ? max
            : Math.max(validMin, DEFAULT_PREFERENCES.maxTemp);

        if (active) {
          setPreferences({
            monthlyLimit:
              Number.isFinite(budget) && budget > 0
                ? budget
                : DEFAULT_PREFERENCES.monthlyLimit,
            minTemp: validMin,
            maxTemp: validMax,
          });
        }
      } catch {
        if (active) setPreferences(DEFAULT_PREFERENCES);
      }
    };

    const loadEnergyRecords = async () => {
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
          throw new Error(data.message || "Energy data unavailable");
        }

        if (active) {
          setRecords(Array.isArray(data.records) ? data.records : []);
          setUsageError("");
        }
      } catch (err) {
        if (active) {
          setRecords([]);
          setUsageError(
            err instanceof Error ? err.message : "Energy data unavailable"
          );
        }
      }
    };

    loadPreferences();
    void loadEnergyRecords();

    window.addEventListener("smart-ac-settings-updated", loadPreferences);

    const interval = window.setInterval(loadEnergyRecords, 15000);

    return () => {
      active = false;
      window.removeEventListener(
        "smart-ac-settings-updated",
        loadPreferences
      );
      window.clearInterval(interval);
    };
  }, []);

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(
    now.getMonth() + 1
  ).padStart(2, "0")}`;

  const monthlyRecords = records.filter(
    (record) =>
      String(record.reading_date).slice(0, 7) === currentMonth &&
      record.operating_mode === "AUTO" &&
      Number.isFinite(Number(record.energy_kwh))
  );

  const monthlyUsedKwh =
    monthlyRecords.length > 0
      ? monthlyRecords.reduce(
          (total, record) => total + Number(record.energy_kwh),
          0
        )
      : null;

  const daysInMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0
  ).getDate();

  const projectedMonthlyKwh =
    monthlyUsedKwh !== null
      ? (monthlyUsedKwh / now.getDate()) * daysInMonth
      : null;

  const budget = preferences.monthlyLimit;

  const budgetAtRisk =
    projectedMonthlyKwh !== null && projectedMonthlyKwh > budget;

  const minAllowed = Math.max(18, preferences.minTemp);
  const maxAllowed = Math.max(
    minAllowed,
    Math.min(30, preferences.maxTemp)
  );

  const clamp = (value: number) =>
    Math.max(minAllowed, Math.min(maxAllowed, value));

  const safeCurrent = Number.isFinite(currentTemperature)
    ? clamp(currentTemperature)
    : clamp(preferences.minTemp);

  const comfortableTemperature = clamp(
    Math.max(safeCurrent, preferences.minTemp)
  );

  const recommendedTemperature = budgetAtRisk
    ? clamp(comfortableTemperature + 1)
    : comfortableTemperature;

  let reason: string;

  if (monthlyUsedKwh === null) {
    reason =
      "No current-month AUTO energy records are available. Recommendation follows your saved comfort range.";
  } else if (budgetAtRisk && recommendedTemperature > comfortableTemperature) {
    reason =
      `Projected monthly usage is ${projectedMonthlyKwh!.toFixed(1)} kWh, above your ${budget} kWh budget. A 1°C warmer setting is suggested within your comfort range.`;
  } else if (budgetAtRisk) {
    reason =
      `Projected monthly usage is ${projectedMonthlyKwh!.toFixed(1)} kWh, above your ${budget} kWh budget. The recommended temperature is already at the upper end of your comfort range.`;
  } else {
    reason =
      `Projected monthly usage is ${projectedMonthlyKwh!.toFixed(1)} kWh, within your ${budget} kWh budget.`;
  }

  const budgetProgressPercent =
    monthlyUsedKwh !== null && budget > 0
      ? Math.min(100, (monthlyUsedKwh / budget) * 100)
      : 0;

  return {
    preferences,
    monthlyBudgetKwh: budget,
    monthlyUsedKwh,
    projectedMonthlyKwh,
    budgetProgressPercent,
    budgetAtRisk,
    recommendedTemperature,
    reason,
    usageError,
    hasMonthlyData: monthlyUsedKwh !== null,
  };
}
