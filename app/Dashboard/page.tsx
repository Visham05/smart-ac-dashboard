
"use client";

import { API_BASE_URL } from "../lib/api";
import AnalyticsSection from "./AnalyticsSection";
import Link from "next/link";
import { useEffect, useState } from "react";
import ControlSection from "./ControlSection";
import SavingsSection from "./SavingsSection";
import SettingsSection from "./SettingsSection";
import { useEnergyRecommendations } from "./useEnergyRecommendations";

import {
  Leaf,
  House,
  ChartNoAxesColumn,
  SlidersHorizontal,
  Settings,
  Power,
  Wind,
  Sun,
  Droplets,
  Zap,
  Thermometer,
  PlugZap,
  Bell,
  CircleUserRound,
  TrendingDown,
  ChevronRight,
} from "lucide-react";

type SensorData = {
  roomTemp: number;
  outdoorTemp: number;
  humidity: number;
  occupancy: boolean;
  compressor: boolean;
  power: number;
  energy: number;
  mode: string;
};

type DeviceReading = {
  device_id: string;
  source: string;
  timestamp: string;
  sensors: {
    indoor_temperature_c: number;
    outdoor_temperature_c: number | null;
    humidity_percent: number;
    occupancy: boolean;
  };
  electrical: {
    voltage_v: number;
    current_a: number;
    power_factor: number;
    power_kw: number;
    energy_kwh: number;
  };
  ac: {
    status: string;
    mode: string;
    setpoint_c: number;
  };
};

type VirtualSensorData = {
  source: string;
  timestamp: number;
  ac_status: string;
  voltage_v: number;
  current_a: number;
  power_factor: number;
  power_kw: number;
  energy_kwh: number;
  indoor_temp: number;
  outdoor_temp: number;
  humidity: number;
  setpoint: number;
};

type WeatherData = {
  current: {
    temperature_2m: number;
    relative_humidity_2m: number;
  };
};

const DEVICE_ID = "ESP32_AC_001";

const ML_API_BASE_URL = (
  process.env.NEXT_PUBLIC_ML_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState("Overview");

  const [connected, setConnected] = useState(false);
  const [device, setDevice] = useState<DeviceReading | null>(null);

  const [mlSensor, setMlSensor] = useState<VirtualSensorData | null>(null);
  const [mlConnected, setMlConnected] = useState(false);
  const [mlSensorError, setMlSensorError] = useState("");

  const [temperature, setTemperature] = useState(24);

  // Shared preferences and budget-aware recommendation.
  const energy = useEnergyRecommendations(temperature);

  // Live Delhi outdoor weather.
  const [liveOutdoorTemp, setLiveOutdoorTemp] = useState<number | null>(null);
  const [liveOutdoorHumidity, setLiveOutdoorHumidity] = useState<number | null>(null);
  const [weatherStatus, setWeatherStatus] = useState("Loading live weather...");
  const [weatherUpdatedAt, setWeatherUpdatedAt] = useState("");

  const [sensorData, setSensorData] = useState<SensorData>({
    roomTemp: 30,
    outdoorTemp: 34,
    humidity: 65,
    occupancy: true,
    compressor: false,
    power: 0,
    energy: 0,
    mode: "AUTO",
  });

  const [simulatorError, setSimulatorError] = useState("");
  const [occupancyLoading, setOccupancyLoading] = useState(false);

  const [user, setUser] = useState<{
    name: string;
    email: string;
  } | null>(null);

  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");

  // Verify logged-in user.
  useEffect(() => {
    let isMounted = true;

    const verifyUser = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });

        if (response.status === 401) {
          window.location.replace("/Login");
          return;
        }

        const data = await response.json();

        if (!response.ok || !data.success || !data.user) {
          throw new Error(data.message || "Unable to verify user");
        }

        if (isMounted) setUser(data.user);
      } catch (error) {
        if (isMounted) {
          setAuthError(
            error instanceof Error
              ? error.message
              : "Unable to connect to authentication server"
          );
        }
      } finally {
        if (isMounted) setAuthLoading(false);
      }
    };

    void verifyUser();

    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch virtual AC readings from Node.js backend.
  useEffect(() => {
    let isMounted = true;

    const fetchDeviceData = async () => {
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/simulation/live`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );

        if (response.status === 401) {
          window.location.replace("/Login");
          return;
        }

        const data = await response.json();

        if (!response.ok || !data.success || !data.device) {
          throw new Error(data.message || "Unable to fetch device readings");
        }

        const reading: DeviceReading = data.device;

        if (!isMounted) return;

        setDevice(reading);
        setConnected(true);
        setSimulatorError("");

        setSensorData({
          roomTemp: Number(reading.sensors.indoor_temperature_c),
          outdoorTemp: Number(reading.sensors.outdoor_temperature_c ?? 34),
          humidity: Number(reading.sensors.humidity_percent),
          occupancy: Boolean(reading.sensors.occupancy),
          compressor: reading.ac.status === "ON",
          power: Number(reading.electrical.power_kw),
          energy: Number(reading.electrical.energy_kwh),
          mode: reading.ac.mode,
        });

        setTemperature(Number(reading.ac.setpoint_c));
      } catch (error) {
        console.error("Device connection error:", error);

        if (isMounted) {
          setConnected(false);
          setDevice(null);
          setSimulatorError(
            error instanceof Error
              ? error.message
              : "Device connection failed"
          );
        }
      }
    };

    void fetchDeviceData();

    const interval = window.setInterval(fetchDeviceData, 3000);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
    };
  }, []);

  // Fetch live outdoor temperature and humidity for Delhi.
  useEffect(() => {
    let isMounted = true;

    const fetchOutdoorWeather = async () => {
      try {
        const url =
          "https://api.open-meteo.com/v1/forecast?latitude=28.6139&longitude=77.2090&current=temperature_2m,relative_humidity_2m&timezone=Asia%2FKolkata";

        const response = await fetch(url, { cache: "no-store" });

        if (!response.ok) {
          throw new Error("Weather service unavailable");
        }

        const data: WeatherData = await response.json();

        const temp = Number(data.current?.temperature_2m);
        const humidity = Number(data.current?.relative_humidity_2m);

        if (!Number.isFinite(temp) || !Number.isFinite(humidity)) {
          throw new Error("Invalid weather readings");
        }

        if (isMounted) {
          setLiveOutdoorTemp(temp);
          setLiveOutdoorHumidity(humidity);
          setWeatherStatus("Live weather · Delhi");
          setWeatherUpdatedAt(new Date().toLocaleTimeString());
        }
      } catch (error) {
        console.error("Outdoor weather error:", error);

        if (isMounted) setWeatherStatus("Weather unavailable");
      }
    };

    void fetchOutdoorWeather();

    const interval = window.setInterval(fetchOutdoorWeather, 5 * 60 * 1000);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
    };
  }, []);

  // Fetch readings from separate FastAPI virtual sensor.
  useEffect(() => {
    let isMounted = true;

    const fetchMLSensor = async () => {
      try {
        const response = await fetch(`${ML_API_BASE_URL}/sensor/live`, {
          method: "GET",
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(`FastAPI sensor returned HTTP ${response.status}`);
        }

        const data: VirtualSensorData = await response.json();

        if (isMounted) {
          setMlSensor(data);
          setMlConnected(true);
          setMlSensorError("");
        }
      } catch (error) {
        console.error("FastAPI virtual sensor connection error:", error);

        if (isMounted) {
          setMlConnected(false);
          setMlSensorError(
            error instanceof Error
              ? error.message
              : "Unable to connect to FastAPI virtual sensor"
          );
        }
      }
    };

    void fetchMLSensor();

    const interval = window.setInterval(fetchMLSensor, 3000);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
    };
  }, []);

  // Apply a recommended or manually selected temperature.
  const updateTemperature = async (newTemperature: number) => {
    if (
      newTemperature < 18 ||
      newTemperature > 30 ||
      !Number.isFinite(newTemperature)
    ) {
      return;
    }

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/simulation/control`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: sensorData.mode,
            setpoint: newTemperature,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Temperature update failed");
      }

      setTemperature(Number(data.setpoint_c));
    } catch (error) {
      console.error("AC temperature update error:", error);
      alert("Could not update AC temperature. Please try again.");
    }
  };

  // Update simulated room occupancy.
  const updateOccupancy = async (occupied: boolean) => {
    if (!connected || occupancyLoading) return;

    setOccupancyLoading(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/simulation/occupancy`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ occupancy: occupied }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not update room occupancy");
      }

      setSensorData((previous) => ({
        ...previous,
        occupancy: data.occupancy,
        mode: data.mode,
      }));

      setTemperature(Number(data.setpoint_c));
    } catch (error) {
      console.error("Occupancy update error:", error);
      alert("Could not update room occupancy. Please try again.");
    } finally {
      setOccupancyLoading(false);
    }
  };

  const tabs = [
    { name: "Overview", icon: House },
    { name: "Analytics", icon: ChartNoAxesColumn },
    { name: "Control", icon: SlidersHorizontal },
    { name: "Savings", icon: TrendingDown },
    { name: "Settings", icon: Settings },
  ];

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="font-semibold text-[#061A3A]">
          Verifying your login session...
        </p>
      </main>
    );
  }

  if (authError || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <section className="rounded-2xl bg-white p-8 text-center shadow-lg">
          <h1 className="text-xl font-bold text-[#061A3A]">
            Unable to load Dashboard
          </h1>

          <p className="mt-3 text-sm text-slate-500">
            {authError || "Please sign in to continue."}
          </p>

          <Link
            href="/Login"
            className="mt-5 inline-block rounded-xl bg-cyan-600 px-5 py-3 text-sm font-semibold text-white"
          >
            Go to Sign In
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-3 bg-[#061A3A] px-4 py-4 text-white shadow-lg sm:px-7">
        <Link href="/" className="flex items-center gap-2">
          <span className="rounded-full bg-emerald-100 p-2 text-emerald-700">
            <Leaf size={23} />
          </span>

          <span>
            <span className="block text-lg font-bold">Smart AC</span>
            <span className="hidden text-xs text-slate-300 sm:block">
              Energy-aware comfort
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {tabs.map(({ name, icon: Icon }) => (
            <button
              key={name}
              onClick={() => setActiveTab(name)}
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                activeTab === name
                  ? "bg-white/15 font-bold text-cyan-300"
                  : "text-slate-200 hover:bg-white/10"
              }`}
            >
              <Icon size={17} />
              {name}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <Bell size={20} />
          <CircleUserRound size={25} />

          <Link
            href="/Login"
            className="text-sm text-cyan-200 hover:underline"
          >
            Sign out
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-6 p-4 pb-28 sm:p-7">
        {activeTab === "Overview" && (
          <div className="space-y-6">
            {/* Welcome */}
            <section className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm text-slate-500">
                  Your personal energy dashboard
                </p>

                <h1 className="mt-1 text-2xl font-bold text-[#061A3A] sm:text-3xl">
                  Welcome back, {user.name}!
                </h1>

                <p className="mt-2 text-sm text-slate-500">
                  Monitor your comfort, AC performance and energy consumption.
                </p>
              </div>

              <span className="rounded-full bg-amber-100 px-4 py-2 text-xs font-semibold text-amber-700">
                Device: {DEVICE_ID}
              </span>
            </section>

            {/* Device Connection */}
            <section className="rounded-3xl bg-[#061A3A] p-5 text-white shadow-sm sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-2xl bg-white/10 p-3">
                    <PlugZap size={28} className="text-cyan-300" />
                  </div>

                  <div>
                    <h2 className="font-bold">AC Device Connection</h2>
                    <p className="mt-1 text-sm text-slate-300">
                      {connected
                        ? `Device ${DEVICE_ID} connected successfully`
                        : "Waiting for device readings"}
                    </p>
                  </div>
                </div>

                <span
                  className={`rounded-full px-4 py-2 text-xs font-bold ${
                    connected
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-rose-500/20 text-rose-300"
                  }`}
                >
                  {connected ? "CONNECTED" : "OFFLINE"}
                </span>
              </div>

              <p className="mt-5 text-xs text-slate-300">
                {connected
                  ? `Receiving device readings. Source: ${device?.source || "unknown"}.`
                  : simulatorError ||
                    "Waiting for device data. Ensure the backend is running and a reading has been sent."}
              </p>

              {device && (
                <p className="mt-2 text-xs text-slate-400">
                  Last reading: {new Date(device.timestamp).toLocaleString()}
                </p>
              )}
            </section>

            {/* AC Status */}
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div
                    className={`rounded-full p-4 ${
                      sensorData.compressor
                        ? "bg-emerald-100 text-emerald-600"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Power size={27} />
                  </div>

                  <div>
                    <h2 className="font-bold">
                      AC is {sensorData.compressor ? "ON" : "OFF"}
                    </h2>
                    <p className="text-sm text-slate-500">
                      Operating mode: {sensorData.mode}
                    </p>
                  </div>
                </div>

                <span
                  className={`rounded-xl px-4 py-2 text-sm font-semibold ${
                    sensorData.compressor
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {sensorData.compressor ? "Cooling" : "Standby"}
                </span>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl bg-sky-50 p-5">
                  <div className="flex items-center gap-2 text-sky-700">
                    <Thermometer size={20} />
                    <p className="text-sm font-medium">AC Set Temperature</p>
                  </div>

                  <p className="mt-3 text-4xl font-bold">
                    {temperature}°C
                  </p>

                  <div className="mt-4 flex gap-3">
                    <button
                      onClick={() => updateTemperature(temperature - 1)}
                      disabled={temperature <= 18 || !connected}
                      className="rounded-lg border border-sky-200 px-4 py-2 font-bold disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      −
                    </button>

                    <button
                      onClick={() => updateTemperature(temperature + 1)}
                      disabled={temperature >= 30 || !connected}
                      className="rounded-lg border border-sky-200 px-4 py-2 font-bold disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>

                  <p className="mt-3 text-xs text-slate-500">
                    Adjustable between 18°C and 30°C
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-50 p-5">
                  <div className="flex items-center gap-2 text-slate-600">
                    <Wind size={20} />
                    <p className="text-sm font-medium">Indoor Temperature</p>
                  </div>

                  <p className="mt-3 text-4xl font-bold">
                    {sensorData.roomTemp.toFixed(1)}°C
                  </p>

                  <p className="mt-3 text-xs text-slate-500">
                    Current simulator/device reading
                  </p>
                </div>
              </div>
            </section>

            {/* Room Occupancy */}
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#061A3A]">
                    Room Occupancy
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Current occupancy reported by the device.
                  </p>
                </div>

                <span
                  className={`rounded-full px-4 py-2 text-xs font-bold ${
                    sensorData.occupancy
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {sensorData.occupancy ? "ROOM OCCUPIED" : "ROOM EMPTY"}
                </span>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <button
                  onClick={() => updateOccupancy(true)}
                  disabled={
                    !connected || occupancyLoading || sensorData.occupancy
                  }
                  className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {occupancyLoading ? "Updating..." : "Room Occupied"}
                </button>

                <button
                  onClick={() => updateOccupancy(false)}
                  disabled={
                    !connected || occupancyLoading || !sensorData.occupancy
                  }
                  className="rounded-xl bg-amber-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {occupancyLoading ? "Updating..." : "Room Empty"}
                </button>
              </div>

              <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                {sensorData.mode === "AUTO"
                  ? sensorData.occupancy
                    ? "AUTO: The room is occupied. Your preferred temperature is maintained."
                    : "AUTO: The room is empty. The setpoint is increased by up to 2°C to save energy."
                  : "MANUAL: Occupancy is recorded, but your selected temperature is not automatically changed."}
              </p>
            </section>

            {/* Environment */}
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border bg-white p-4 shadow-sm">
                <Sun className="text-amber-500" size={23} />
                <p className="mt-3 text-sm text-slate-500">
                  Outdoor Temperature
                </p>
                <p className="mt-1 text-2xl font-bold">
                  {(liveOutdoorTemp ?? sensorData.outdoorTemp).toFixed(1)}°C
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  {liveOutdoorTemp !== null
                    ? `${weatherStatus} · Updated ${weatherUpdatedAt}`
                    : "Simulator fallback · Live weather unavailable"}
                </p>
              </div>

              <div className="rounded-2xl border bg-white p-4 shadow-sm">
                <Droplets className="text-sky-500" size={23} />
                <p className="mt-3 text-sm text-slate-500">
                  Outdoor Humidity
                </p>
                <p className="mt-1 text-2xl font-bold">
                  {(liveOutdoorHumidity ?? sensorData.humidity).toFixed(1)}%
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  {liveOutdoorHumidity !== null
                    ? `${weatherStatus} · Updated ${weatherUpdatedAt}`
                    : "Simulator fallback · Live weather unavailable"}
                </p>
              </div>

              <div className="col-span-2 rounded-2xl border bg-white p-4 shadow-sm sm:col-span-1">
                <Wind className="text-emerald-600" size={23} />
                <p className="mt-3 text-sm text-slate-500">Occupancy</p>
                <p className="mt-1 text-2xl font-bold">
                  {sensorData.occupancy ? "Occupied" : "Empty"}
                </p>
                <p className="mt-2 text-xs text-slate-400">Device reading</p>
              </div>
            </section>

            {/* FastAPI Virtual Electrical Sensor */}
            <section className="rounded-3xl border border-cyan-100 bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#061A3A]">
                    Virtual Electrical Sensor
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Live readings from the FastAPI simulator
                  </p>
                </div>

                <span
                  className={`rounded-full px-3 py-2 text-xs font-bold ${
                    mlConnected
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {mlConnected ? "FASTAPI CONNECTED" : "FASTAPI OFFLINE"}
                </span>
              </div>

              {mlSensor ? (
                <>
                  <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: "Voltage", value: `${mlSensor.voltage_v.toFixed(1)} V` },
                      { label: "Current", value: `${mlSensor.current_a.toFixed(2)} A` },
                      { label: "Power", value: `${mlSensor.power_kw.toFixed(3)} kW` },
                      { label: "Energy", value: `${mlSensor.energy_kwh.toFixed(4)} kWh` },
                    ].map((item) => (
                      <div key={item.label} className="rounded-2xl bg-slate-50 p-4">
                        <p className="text-xs text-slate-500">{item.label}</p>
                        <p className="mt-2 text-2xl font-bold">{item.value}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: "Indoor temperature", value: `${mlSensor.indoor_temp.toFixed(1)}°C` },
                      { label: "Outdoor temperature", value: `${mlSensor.outdoor_temp.toFixed(1)}°C` },
                      { label: "Humidity", value: `${mlSensor.humidity.toFixed(1)}%` },
                      { label: "AC status", value: mlSensor.ac_status },
                    ].map((item) => (
                      <div key={item.label} className="rounded-xl bg-sky-50 p-3">
                        <p className="text-xs text-sky-700">{item.label}</p>
                        <p className="mt-1 text-lg font-bold text-sky-900">
                          {item.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  <p className="mt-4 text-xs text-slate-400">
                    Power factor: {mlSensor.power_factor.toFixed(2)} ·
                    Setpoint: {mlSensor.setpoint.toFixed(1)}°C · Updates every 3 seconds
                  </p>
                </>
              ) : (
                <p className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">
                  {mlSensorError ||
                    "Waiting for FastAPI sensor readings. Ensure the ML service is running on port 8000."}
                </p>
              )}

              <p className="mt-3 text-xs text-slate-400">
                Demonstration data generated by a software simulator; not measured from physical AC hardware.
              </p>
            </section>

            {/* Device Energy Usage */}
            <section className="grid gap-4 md:grid-cols-2">
              <div className="rounded-3xl border bg-white p-5 shadow-sm sm:p-6">
                <div className="flex items-center gap-2">
                  <Zap size={22} className="text-sky-600" />
                  <h2 className="font-bold">Device Energy Usage</h2>
                </div>

                <p className="mt-5 text-4xl font-bold">
                  {sensorData.energy.toFixed(4)} kWh
                </p>

                <p className="mt-2 text-lg text-slate-500">
                  ≈ ₹{(sensorData.energy * 8).toFixed(2)}
                </p>

                <span className="mt-4 inline-flex rounded-full bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700">
                  Power: {sensorData.power.toFixed(2)} kW
                </span>

                <p className="mt-3 text-xs text-slate-400">
                  Device-reported energy. Estimated cost assumes ₹8 per unit.
                </p>
              </div>

              {/* Dynamic Monthly Budget */}
              <div className="rounded-3xl bg-white p-5 shadow-sm sm:p-6">
                <h2 className="font-bold">Monthly Energy Budget</h2>

                <div className="mt-5 flex items-end justify-between gap-2">
                  <p className="text-3xl font-bold">
                    {energy.monthlyUsedKwh !== null
                      ? energy.monthlyUsedKwh.toFixed(2)
                      : "--"}{" "}
                    / {energy.monthlyBudgetKwh}
                  </p>

                  <p
                    className={`text-sm font-semibold ${
                      energy.budgetAtRisk
                        ? "text-amber-600"
                        : "text-emerald-600"
                    }`}
                  >
                    {energy.budgetAtRisk ? "Budget at risk" : "Budget status"}
                  </p>
                </div>

                <p className="text-sm text-slate-500">kWh consumed this month</p>

                <div className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      energy.budgetAtRisk ? "bg-amber-500" : "bg-emerald-500"
                    }`}
                    style={{ width: `${energy.budgetProgressPercent}%` }}
                  />
                </div>

                <p className="mt-3 text-xs text-slate-500">
                  Projected monthly use:{" "}
                  {energy.projectedMonthlyKwh !== null
                    ? `${energy.projectedMonthlyKwh.toFixed(2)} kWh`
                    : "Waiting for current-month AUTO records"}
                </p>

                <p className="mt-2 text-xs text-slate-400">
                  {energy.usageError ||
                    "Calculated from the current-month AUTO simulator records."}
                </p>
              </div>
            </section>

            {/* Dynamic Recommendation */}
            <section className="rounded-3xl border border-cyan-100 bg-cyan-50 p-5 sm:p-6">
              <div className="flex items-center gap-2">
                <Leaf size={22} className="text-emerald-600" />
                <h2 className="font-bold text-[#061A3A]">
                  Adaptive Temperature Recommendation
                </h2>
              </div>

              <p className="mt-4 text-sm text-slate-600">
                Suggested AC setpoint
              </p>

              <p className="mt-1 text-4xl font-bold text-[#061A3A]">
                {energy.recommendedTemperature}°C
              </p>

              <p className="mt-3 text-sm leading-6 text-slate-700">
                {energy.reason}
              </p>

              <p className="mt-2 text-xs text-slate-500">
                Your saved comfort range: {energy.preferences.minTemp}°C–
                {energy.preferences.maxTemp}°C
              </p>

              <button
                onClick={() => updateTemperature(energy.recommendedTemperature)}
                disabled={
                  !connected ||
                  energy.recommendedTemperature === temperature
                }
                className="mt-4 rounded-xl bg-cyan-700 px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Apply Recommendation
              </button>

              <p className="mt-3 text-xs text-slate-500">
                This is a budget-aware rule-based suggestion using saved
                preferences and available energy records. The trained ML
                temperature forecast is shown separately in Control.
              </p>

              <button
                onClick={() => setActiveTab("Control")}
                className="mt-3 flex items-center gap-2 text-sm font-bold text-cyan-700"
              >
                Explore Control
                <ChevronRight size={17} />
              </button>
            </section>
          </div>
        )}

        {activeTab === "Analytics" && <AnalyticsSection />}
        {activeTab === "Control" && <ControlSection />}
        {activeTab === "Savings" && <SavingsSection />}
        {activeTab === "Settings" && <SettingsSection />}
      </div>

      {/* Mobile Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t border-slate-200 bg-white/95 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-lg backdrop-blur lg:hidden">
        {tabs.map(({ name, icon: Icon }) => (
          <button
            key={name}
            onClick={() => setActiveTab(name)}
            className={`flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10px] ${
              activeTab === name
                ? "bg-sky-50 font-bold text-sky-700"
                : "text-slate-500"
            }`}
          >
            <Icon size={20} />
            {name}
          </button>
        ))}
      </nav>
    </main>
  );
}
