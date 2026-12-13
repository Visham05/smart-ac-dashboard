
const { normalizeDeviceReading } = require("./services/deviceAdapter");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
require("dotenv").config();

const pool = require("./db");
const authRoutes = require("./routes/auth");
const authenticateToken = require("./middleware/auth");
const deviceRoutes = require("./routes/device");

const app = express();

app.use(helmet());

const allowedOrigins = [
  process.env.FRONTEND_URL,
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://smart-ac-energy-veer.vercel.app",
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`CORS blocked origin: ${origin}`));
  },
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());

// ========================================
// AUTHENTICATION ROUTES
// ========================================

app.use("/api/auth", authRoutes);
app.use("/api/device", deviceRoutes);

// ========================================
// VIRTUAL ESP32 SENSOR SIMULATOR
// ========================================

const virtualAC = new Map();

// ========================================
// LIVE DELHI OUTDOOR WEATHER
// ========================================

let weatherCache = {
    temperature: 35,
    humidity: 45,
    updatedAt: 0
};

async function getOutdoorWeather() {
    const now = Date.now();

    // Reuse cached weather for 5 minutes
    if (now - weatherCache.updatedAt < 5 * 60 * 1000) {
        return weatherCache;
    }

    try {
        const url =
            "https://api.open-meteo.com/v1/forecast?latitude=28.6139&longitude=77.2090&current=temperature_2m,relative_humidity_2m&timezone=Asia%2FKolkata";

        const response = await fetch(url, {
            signal: AbortSignal.timeout(5000)
        });

        if (!response.ok) {
            throw new Error(`Weather API returned ${response.status}`);
        }

        const data = await response.json();

        const temperature = Number(data.current?.temperature_2m);
        const humidity = Number(data.current?.relative_humidity_2m);

        if (Number.isFinite(temperature)) {
            weatherCache.temperature = temperature;
        }

        if (Number.isFinite(humidity)) {
            weatherCache.humidity = humidity;
        }

        weatherCache.updatedAt = now;

    } catch (error) {
        console.error("Outdoor weather error:", error.message);
        // Continue using the last cached reading if weather is unavailable.
    }

    return weatherCache;
}
function createVirtualAC() {
    return {
        roomTemp: 30,
        humidity: 65,
        preferredSetpoint: 24,
        setpoint: 24,
        mode: "AUTO",
        occupancy: true,
        compressor: false,
        energyKwh: 0,
        lastUpdate: Date.now(),
        autoAdjustmentReason:
            "Room is occupied. Maintaining your preferred comfort temperature."
    };
}

// ========================================
// AUTO / MANUAL / BASELINE CONTROL
// ========================================

function applyAutoControl(state) {

    // BASELINE: fixed 24°C temperature
    if (state.mode === "BASELINE") {
        state.setpoint = 24;

        state.autoAdjustmentReason =
            "Baseline mode is active. Maintaining a fixed 24°C temperature.";

        return;
    }

    // MANUAL: user-selected temperature
    if (state.mode === "MANUAL") {
        state.setpoint = state.preferredSetpoint;

        state.autoAdjustmentReason =
            "Manual mode is active. Your selected temperature is maintained.";

        return;
    }

    // AUTO: occupancy-based adaptive control
    if (state.occupancy) {
        state.setpoint = state.preferredSetpoint;

        state.autoAdjustmentReason =
            "Room is occupied. Maintaining your preferred comfort temperature.";

    } else {
        state.setpoint = Math.min(
            state.preferredSetpoint + 2,
            28
        );

        state.autoAdjustmentReason =
            "Room is unoccupied. Temperature increased by up to 2°C to save energy.";
    }
}

// ========================================
// GET LIVE SIMULATED SENSOR DATA
// SAVE MODE-WISE DAILY ENERGY IN NEON
// ========================================

// ========================================
// GET LIVE SIMULATED SENSOR DATA
// REALISTIC TEMPERATURE + DAILY ENERGY SAVE
// ========================================

app.get(
    "/api/simulation/live",
    authenticateToken,
    async (req, res) => {
        try {
            const userId = String(req.user.userId);
            const now = Date.now();

            let state = virtualAC.get(userId);

            if (!state) {
                state = createVirtualAC();
            }

            // Get live outdoor weather
            const outdoorWeather = await getOutdoorWeather();
            const outdoorTemp = outdoorWeather.temperature;
            const outdoorHumidity = outdoorWeather.humidity;

            // Calculate elapsed simulation time
            const elapsedSeconds = Math.min(
                Math.max((now - state.lastUpdate) / 1000, 0),
                10
            );

            // Apply AUTO / MANUAL / BASELINE settings
            applyAutoControl(state);

            // ========================================
            // COMPRESSOR HYSTERESIS
            // ========================================

            if (state.compressor) {
                if (state.roomTemp <= state.setpoint) {
                    state.compressor = false;
                }
            } else {
                if (state.roomTemp >= state.setpoint + 0.5) {
                    state.compressor = true;
                }
            }

            // ========================================
            // REALISTIC ROOM TEMPERATURE SIMULATION
            // ========================================

            if (state.compressor) {

                // AC cools the room toward the setpoint
                const coolingRate = 0.018;

                state.roomTemp = Math.max(
                    state.setpoint - 0.2,
                    state.roomTemp - coolingRate * elapsedSeconds
                );

            } else {

                // Without cooling, room gradually moves
                // toward the outdoor temperature
                const heatTransferRate = 0.0015;

                state.roomTemp +=
                    (outdoorTemp - state.roomTemp) *
                    heatTransferRate *
                    elapsedSeconds;
            }

            // Keep simulation within sensible limits
            state.roomTemp = Math.max(
                16,
                Math.min(45, state.roomTemp)
            );

            // ========================================
            // SIMULATED AC POWER
            // ========================================

            const powerKw = state.compressor ? 0.9 : 0.05;

            const deltaKwh =
                powerKw * elapsedSeconds / 3600;

            state.energyKwh += deltaKwh;
            state.lastUpdate = now;

            virtualAC.set(userId, state);

            // ========================================
            // INDIAN DATE
            // ========================================

            const readingDate = new Intl.DateTimeFormat("en-CA", {
                timeZone: "Asia/Kolkata",
                year: "numeric",
                month: "2-digit",
                day: "2-digit"
            }).format(new Date());

            // ========================================
            // SAVE MODE-WISE DAILY ENERGY IN NEON
            // ========================================

            let dailyEnergySaved = false;

            try {
                await pool.query(
                    `INSERT INTO daily_simulated_energy
                        (
                            user_id,
                            reading_date,
                            energy_kwh,
                            operating_mode
                        )
                     VALUES ($1, $2, $3, $4)
                     ON CONFLICT (
                        user_id,
                        reading_date,
                        operating_mode
                     )
                     DO UPDATE SET
                        energy_kwh =
                            daily_simulated_energy.energy_kwh
                            + EXCLUDED.energy_kwh,
                        updated_at = NOW()`,
                    [
                        userId,
                        readingDate,
                        deltaKwh,
                        state.mode
                    ]
                );

                dailyEnergySaved = true;

            } catch (dbError) {
                console.error(
                    "Daily simulated energy save error:",
                    dbError
                );
            }

            // ========================================
            // NORMALIZE DEVICE READING
            // ========================================

            const device = normalizeDeviceReading({
                device_id: "AC_SIM_001",
                source: "simulation",
                timestamp: new Date().toISOString(),

                sensors: {
                    indoor_temperature_c: Number(
                        state.roomTemp.toFixed(2)
                    ),

                    outdoor_temperature_c: Number(
                        outdoorTemp.toFixed(2)
                    ),

                    humidity_percent: Number(
                        outdoorHumidity.toFixed(2)
                    ),

                    occupancy: state.occupancy
                },

                electrical: {
                    voltage_v: 230,

                    current_a: Number(
                        ((powerKw * 1000) / (230 * 0.95)).toFixed(2)
                    ),

                    power_factor: 0.95,
                    power_kw: powerKw,

                    energy_kwh: Number(
                        state.energyKwh.toFixed(4)
                    )
                },

                ac: {
                    status: state.compressor ? "ON" : "OFF",
                    mode: state.mode,
                    setpoint_c: state.setpoint
                }
            });

            // ========================================
            // API RESPONSE
            // ========================================

            return res.json({
                success: true,
                source: "SIMULATED_VIRTUAL_ESP32",
                daily_energy_saved: dailyEnergySaved,

                device,

                sensors: {
                    temperature_c: Number(
                        state.roomTemp.toFixed(2)
                    ),

                    indoor_temperature_c: Number(
                        state.roomTemp.toFixed(2)
                    ),

                    outdoor_temperature_c: Number(
                        outdoorTemp.toFixed(2)
                    ),

                    humidity_percent: state.humidity,

                    outdoor_humidity_percent: Number(
                        outdoorHumidity.toFixed(2)
                    ),

                    occupancy: state.occupancy
                },

                ac: {
                    mode: state.mode,
                    setpoint_c: state.setpoint,
                    preferred_setpoint_c: state.preferredSetpoint,

                    auto_adjustment_reason:
                        state.autoAdjustmentReason,

                    compressor_on: state.compressor,
                    power_kw: powerKw,

                    energy_kwh: Number(
                        state.energyKwh.toFixed(4)
                    )
                },

                weather: {
                    source: "Open-Meteo",
                    outdoor_temperature_c: Number(
                        outdoorTemp.toFixed(2)
                    ),
                    outdoor_humidity_percent: Number(
                        outdoorHumidity.toFixed(2)
                    ),
                    updated_at: new Date(
                        weatherCache.updatedAt
                    ).toISOString()
                },

                timestamp: new Date().toISOString()
            });

        } catch (error) {
            console.error("Live simulation error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not fetch live simulation data"
            });
        }
    }
);

// ========================================
// GET DATE-WISE SIMULATED ENERGY HISTORY
// ========================================

app.get(
    "/api/simulation/daily-energy",
    authenticateToken,
    async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT
                    reading_date,
                    ROUND(energy_kwh::numeric, 4) AS energy_kwh,
                    source,
                    operating_mode,
                    updated_at
                 FROM daily_simulated_energy
                 WHERE user_id = $1
                 ORDER BY reading_date ASC`,
                [String(req.user.userId)]
            );

            return res.json({
                success: true,
                records: result.rows
            });

        } catch (error) {
            console.error("Daily energy history error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not fetch daily energy history"
            });
        }
    }
);

// ========================================
// GET AUTO VS BASELINE ENERGY COMPARISON
// ========================================

app.get(
    "/api/simulation/daily-energy/comparison",
    authenticateToken,
    async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT
                    reading_date,
                    operating_mode,
                    ROUND(SUM(energy_kwh)::numeric, 4) AS energy_kwh
                 FROM daily_simulated_energy
                 WHERE user_id = $1
                   AND operating_mode IN ('AUTO', 'BASELINE')
                 GROUP BY reading_date, operating_mode
                 ORDER BY reading_date ASC`,
                [String(req.user.userId)]
            );

            return res.json({
                success: true,
                records: result.rows
            });

        } catch (error) {
            console.error(
                "Energy comparison history error:",
                error
            );

            return res.status(500).json({
                success: false,
                message: "Could not fetch energy comparison"
            });
        }
    }
);

// ========================================
// VIRTUAL AC TEMPERATURE AND MODE CONTROL
// AUTO / MANUAL / BASELINE
// ========================================

app.post(
    "/api/simulation/control",
    authenticateToken,
    (req, res) => {
        const userId = String(req.user.userId);
        const { mode, setpoint } = req.body;

        const allowedModes = [
            "AUTO",
            "MANUAL",
            "BASELINE"
        ];

        if (!allowedModes.includes(mode)) {
            return res.status(400).json({
                success: false,
                message: "Mode must be AUTO, MANUAL or BASELINE"
            });
        }

        let temperature = 24;

        // BASELINE always uses fixed 24°C.
        // AUTO and MANUAL accept the supplied temperature.
        if (mode !== "BASELINE") {
            temperature = Number(setpoint);

            if (
                !Number.isFinite(temperature) ||
                temperature < 18 ||
                temperature > 30
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Temperature must be between 18 and 30°C"
                });
            }
        }

        let state = virtualAC.get(userId);

        if (!state) {
            state = createVirtualAC();
        }

        state.mode = mode;

        if (mode !== "BASELINE") {
            state.preferredSetpoint = temperature;
        }

        applyAutoControl(state);

        virtualAC.set(userId, state);

        return res.json({
            success: true,
            message: "Virtual AC settings updated",
            mode: state.mode,
            setpoint_c: state.setpoint,
            preferred_setpoint_c: state.preferredSetpoint,
            auto_adjustment_reason: state.autoAdjustmentReason
        });
    }
);

// ========================================
// SIMULATE ROOM OCCUPANCY
// ========================================

app.post(
    "/api/simulation/occupancy",
    authenticateToken,
    (req, res) => {
        const userId = String(req.user.userId);
        const { occupancy } = req.body;

        if (typeof occupancy !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "Occupancy must be true or false"
            });
        }

        let state = virtualAC.get(userId);

        if (!state) {
            state = createVirtualAC();
        }

        state.occupancy = occupancy;

        applyAutoControl(state);
        virtualAC.set(userId, state);

        return res.json({
            success: true,
            occupancy: state.occupancy,
            mode: state.mode,
            setpoint_c: state.setpoint,
            auto_adjustment_reason: state.autoAdjustmentReason
        });
    }
);

// ========================================
// DAILY ENERGY PREDICTION + DATABASE SAVE
// ========================================

app.post(
    "/api/predictions/daily",
    authenticateToken,
    async (req, res) => {
        try {
            if (!req.body || !req.body.features) {
                return res.status(400).json({
                    success: false,
                    message: "Missing prediction features"
                });
            }

            const mlResponse = await fetch(
                `${process.env.ML_SERVICE_URL || "http://127.0.0.1:8000"}/predict`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(req.body),
                    signal: AbortSignal.timeout(15000)
                }
            );

            const prediction = await mlResponse.json();

            if (!mlResponse.ok) {
                return res.status(mlResponse.status).json({
                    success: false,
                    message: "ML prediction failed",
                    details: prediction
                });
            }

            const saved = await pool.query(
                `INSERT INTO daily_energy_predictions
                (
                    user_id,
                    prediction_date,
                    predicted_energy_kwh,
                    model_name,
                    model_version,
                    input_features
                )
                VALUES ($1, CURRENT_DATE, $2, $3, $4, $5)
                RETURNING prediction_date, predicted_energy_kwh`,
                [
                    req.user.userId,
                    prediction.predicted_energy_kwh,
                    prediction.model,
                    "v1",
                    JSON.stringify(req.body.features)
                ]
            );

            return res.status(200).json({
                success: true,
                message: "Prediction generated and saved successfully",
                prediction: saved.rows[0],
                model: prediction.model
            });

        } catch (error) {
            console.error("Prediction error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not generate or save prediction"
            });
        }
    }
);

// ========================================
// AUTOMATIC DAILY ENERGY PREDICTION
// ========================================

app.post(
    "/api/predictions/daily/auto",
    authenticateToken,
    async (req, res) => {
        try {
            const userId = req.user.userId;

            const existing = await pool.query(
                `SELECT prediction_date, predicted_energy_kwh, model_name
                 FROM daily_energy_predictions
                 WHERE user_id = $1
                   AND prediction_date = CURRENT_DATE
                 ORDER BY created_at DESC
                 LIMIT 1`,
                [userId]
            );

            if (existing.rows.length > 0) {
                return res.json({
                    success: true,
                    message: "Today's prediction already exists",
                    alreadyExists: true,
                    prediction: existing.rows[0]
                });
            }

            const state = virtualAC.get(userId) || createVirtualAC();

            const setpoint = Number(state.setpoint || 24);
            const area = 20;
            const occupants = 2;
            const tonnage = 1.5;

            const today = new Date();
            const dayOfWeek = (today.getDay() + 6) % 7;

            const features = {
                out_tmin_c: 31,
                out_tmax_c: 41,
                out_tmean_c: 36,
                out_rhmin: 17,
                out_rhmax: 45,
                CDD24: 12,
                temp_range: 10,
                tmax_change: 0.5,

                dayofweek: dayOfWeek,
                is_weekend: dayOfWeek >= 5 ? 1 : 0,

                n_ac: 1,
                setpoint_c: setpoint,
                ac_tonnage: tonnage,
                ac_star: 3,
                rooms: 1,
                area_sqm: area,
                occupants,
                annual_kwh_survey: 1654,
                has_cooler: 0,
                has_inverter_backup: 0,

                area_per_ton: area / tonnage,
                occ_per_100sqm: occupants / area * 100,

                ac_type: "Inverter",
                ac_system: "split",
                ac_age_band: "1 to 5",
                dwelling_type: "stand-alone home",
                building_age_band: "over 15",
                income_group: "LIG",

                lag1_kwh: 4.4,
                lag2_kwh: 5.5,
                roll3_kwh: 4.9,
                hist_mean_kwh: 4.0,
                lag1_ac_hours: 6.5
            };

            const mlResponse = await fetch(
                `${process.env.ML_SERVICE_URL || "http://127.0.0.1:8000"}/predict`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ features }),
                    signal: AbortSignal.timeout(15000)
                }
            );

            const prediction = await mlResponse.json();

            if (!mlResponse.ok) {
                return res.status(mlResponse.status).json({
                    success: false,
                    message: "ML prediction failed",
                    details: prediction
                });
            }

            const saved = await pool.query(
                `INSERT INTO daily_energy_predictions
                (
                    user_id,
                    prediction_date,
                    predicted_energy_kwh,
                    model_name,
                    model_version,
                    input_features
                )
                VALUES ($1, CURRENT_DATE, $2, $3, $4, $5)
                RETURNING prediction_date, predicted_energy_kwh, model_name`,
                [
                    userId,
                    prediction.predicted_energy_kwh,
                    prediction.model,
                    "v1",
                    JSON.stringify({
                        ...features,
                        data_source: "SIMULATED_DEMO_INPUTS"
                    })
                ]
            );

            return res.json({
                success: true,
                message: "Automatic daily prediction saved",
                alreadyExists: false,
                prediction: saved.rows[0],
                model: prediction.model,
                demoInputs: true
            });

        } catch (error) {
            console.error("Automatic daily prediction error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not generate automatic daily prediction",
                details: error.message
            });
        }
    }
);

// ========================================
// DATE-WISE ENERGY TIMELINE
// PAST 7 DAYS + TODAY + NEXT 7 DAYS
// ========================================

app.post(
    "/api/predictions/timeline",
    authenticateToken,
    async (req, res) => {
        try {
            const userId = req.user.userId;
            const state = virtualAC.get(userId) || createVirtualAC();

            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const generated = [];
            const alreadySaved = [];

            const area = 20;
            const occupants = 2;
            const tonnage = 1.5;

            for (let offset = -7; offset <= 7; offset++) {
                const date = new Date(today);
                date.setDate(today.getDate() + offset);

                const dateKey = [
                    date.getFullYear(),
                    String(date.getMonth() + 1).padStart(2, "0"),
                    String(date.getDate()).padStart(2, "0")
                ].join("-");

                const existing = await pool.query(
                    `SELECT prediction_date, predicted_energy_kwh
                     FROM daily_energy_predictions
                     WHERE user_id = $1
                       AND prediction_date = $2
                     LIMIT 1`,
                    [userId, dateKey]
                );

                if (existing.rows.length > 0) {
                    alreadySaved.push(existing.rows[0]);
                    continue;
                }

                const dayOfWeek = (date.getDay() + 6) % 7;

                const variation = Math.sin(
                    (date.getDate() + date.getMonth() * 3) * 0.7
                );

                const outdoorMean = 36 + variation * 2;
                const outdoorMin = outdoorMean - 5;
                const outdoorMax = outdoorMean + 5;

                const features = {
                    out_tmin_c: outdoorMin,
                    out_tmax_c: outdoorMax,
                    out_tmean_c: outdoorMean,
                    out_rhmin: 17 + Math.abs(variation) * 3,
                    out_rhmax: 45 + Math.abs(variation) * 5,
                    CDD24: Math.max(0, outdoorMean - 24),
                    temp_range: outdoorMax - outdoorMin,
                    tmax_change: variation,

                    dayofweek: dayOfWeek,
                    is_weekend: dayOfWeek >= 5 ? 1 : 0,

                    n_ac: 1,
                    setpoint_c: Number(state.setpoint || 24),
                    ac_tonnage: tonnage,
                    ac_star: 3,
                    rooms: 1,
                    area_sqm: area,
                    occupants,
                    annual_kwh_survey: 1654,
                    has_cooler: 0,
                    has_inverter_backup: 0,

                    area_per_ton: area / tonnage,
                    occ_per_100sqm: occupants / area * 100,

                    ac_type: "Inverter",
                    ac_system: "split",
                    ac_age_band: "1 to 5",
                    dwelling_type: "stand-alone home",
                    building_age_band: "over 15",
                    income_group: "LIG",

                    lag1_kwh: 4.4 + variation * 0.3,
                    lag2_kwh: 5.5 + variation * 0.2,
                    roll3_kwh: 4.9 + variation * 0.2,
                    hist_mean_kwh: 4.0 + variation * 0.2,
                    lag1_ac_hours: 6.5 + Math.abs(variation) * 0.5
                };

                const mlResponse = await fetch(
                    `${process.env.ML_SERVICE_URL || "http://127.0.0.1:8000"}/predict`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({ features }),
                        signal: AbortSignal.timeout(15000)
                    }
                );

                const prediction = await mlResponse.json();

                if (!mlResponse.ok) {
                    throw new Error(
                        `ML failed for ${dateKey}: ${JSON.stringify(prediction)}`
                    );
                }

                const saved = await pool.query(
                    `INSERT INTO daily_energy_predictions
                    (
                        user_id,
                        prediction_date,
                        predicted_energy_kwh,
                        model_name,
                        model_version,
                        input_features
                    )
                    VALUES ($1, $2, $3, $4, $5, $6)
                    RETURNING prediction_date, predicted_energy_kwh, model_name`,
                    [
                        userId,
                        dateKey,
                        prediction.predicted_energy_kwh,
                        prediction.model,
                        "v1",
                        JSON.stringify({
                            ...features,
                            data_source: "SIMULATED_DEMO_INPUTS",
                            timeline_type:
                                offset < 0
                                    ? "historical_estimate"
                                    : offset === 0
                                    ? "today_prediction"
                                    : "future_estimate"
                        })
                    ]
                );

                generated.push(saved.rows[0]);
            }

            return res.json({
                success: true,
                message: "Date-wise timeline processed",
                generatedCount: generated.length,
                alreadySavedCount: alreadySaved.length,
                generated,
                alreadySaved,
                note: "Past and future values use simulated demo inputs, not actual meter readings or live weather."
            });

        } catch (error) {
            console.error("Timeline prediction error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not generate date-wise timeline",
                details: error.message
            });
        }
    }
);

// ========================================
// GET SAVED DAILY PREDICTIONS
// ========================================

app.get(
    "/api/predictions/daily",
    authenticateToken,
    async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT
                    prediction_date,
                    predicted_energy_kwh,
                    model_name,
                    model_version,
                    created_at,
                    input_features
                 FROM daily_energy_predictions
                 WHERE user_id = $1
                 ORDER BY prediction_date DESC, created_at DESC
                 LIMIT 400`,
                [req.user.userId]
            );

            return res.status(200).json({
                success: true,
                predictions: result.rows
            });

        } catch (error) {
            console.error("Fetch predictions error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not fetch predictions"
            });
        }
    }
);

// ========================================
// AI TEMPERATURE PREDICTION
// ========================================

app.post(
    "/api/predictions/temperature",
    authenticateToken,
    async (req, res) => {
        try {
            if (!req.body || !req.body.features) {
                return res.status(400).json({
                    success: false,
                    message: "Missing temperature features"
                });
            }

            const mlResponse = await fetch(
                `${process.env.ML_SERVICE_URL || "http://127.0.0.1:8000"}/predict/temperature`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(req.body),
                    signal: AbortSignal.timeout(15000)
                }
            );

            const prediction = await mlResponse.json();

            if (!mlResponse.ok) {
                return res.status(mlResponse.status).json({
                    success: false,
                    message: "Temperature prediction failed",
                    details: prediction
                });
            }

            return res.status(200).json({
                success: true,
                message: "Temperature prediction generated",
                predictions: prediction.predictions,
                unit: prediction.unit,
                model: prediction.model
            });

        } catch (error) {
            console.error("Temperature prediction error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not generate temperature prediction"
            });
        }
    }
);

// ========================================
// BACKEND HEALTH CHECK
// ========================================

app.get("/", (req, res) => {
    res.send("Smart AC Backend is running!");
});

// ========================================
// DATABASE CONNECTION TEST
// ========================================

app.get("/api/db-test", async (req, res) => {
    try {
        const result = await pool.query("SELECT NOW()");

        res.json({
            success: true,
            message: "Neon database connected!",
            time: result.rows[0].now
        });

    } catch (error) {
        console.error("DATABASE ERROR:", error.message, error.code);

        res.status(500).json({
            success: false,
            message: "Database connection failed"
        });
    }
});

// ========================================
// START SERVER
// ========================================

const PORT = process.env.PORT || 5000;

app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
});
