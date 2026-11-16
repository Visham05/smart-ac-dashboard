
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
require("dotenv").config();

const pool = require("./db");
const authRoutes = require("./routes/auth");
const authenticateToken = require("./middleware/auth");

const app = express();

app.use(helmet());

app.use(cors({
    origin: process.env.FRONTEND_URL,
    credentials: true
}));

app.use(express.json());
app.use(cookieParser());

// Authentication routes
app.use("/api/auth", authRoutes);


// ========================================
// VIRTUAL ESP32 SENSOR SIMULATOR
// ========================================

const virtualAC = new Map();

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
// ADAPTIVE AUTO CONTROL
// ========================================

function applyAutoControl(state) {

    // MANUAL MODE
    // Never override the user's selected temperature.
    if (state.mode === "MANUAL") {
        state.setpoint = state.preferredSetpoint;

        state.autoAdjustmentReason =
            "Manual mode is active. Your selected temperature is maintained.";

        return;
    }

    // AUTO MODE: ROOM OCCUPIED
    if (state.occupancy) {
        state.setpoint = state.preferredSetpoint;

        state.autoAdjustmentReason =
            "Room is occupied. Maintaining your preferred comfort temperature.";
    }

    // AUTO MODE: ROOM UNOCCUPIED
    else {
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
// ========================================

app.get(
    "/api/simulation/live",
    authenticateToken,
    (req, res) => {
        const userId = req.user.userId;
        const now = Date.now();

        let state = virtualAC.get(userId);

        if (!state) {
            state = createVirtualAC();
        }

        const elapsedSeconds = Math.min(
            (now - state.lastUpdate) / 1000,
            10
        );

        // Apply AUTO or MANUAL control rules
        applyAutoControl(state);

        // Compressor hysteresis
        // Helps prevent rapid ON/OFF switching.
        if (state.compressor) {
            if (state.roomTemp <= state.setpoint - 0.5) {
                state.compressor = false;
            }
        } else {
            if (state.roomTemp >= state.setpoint + 0.5) {
                state.compressor = true;
            }
        }

        // Simulated room temperature
        if (state.compressor) {
            state.roomTemp -= 0.025 * elapsedSeconds;
        } else {
            state.roomTemp += 0.008 * elapsedSeconds;
        }

        state.roomTemp = Math.max(
            20,
            Math.min(38, state.roomTemp)
        );

        // Simulated AC power
        const powerKw = state.compressor ? 0.9 : 0.05;

        // Calculate energy consumption
        state.energyKwh +=
            powerKw * elapsedSeconds / 3600;

        state.lastUpdate = now;

        virtualAC.set(userId, state);

        res.json({
            success: true,
            source: "SIMULATED_VIRTUAL_ESP32",

            sensors: {
                temperature_c: Number(
                    state.roomTemp.toFixed(2)
                ),
                humidity_percent: state.humidity,
                occupancy: state.occupancy
            },

            ac: {
                mode: state.mode,
                setpoint_c: state.setpoint,
                preferred_setpoint_c: state.preferredSetpoint,
                auto_adjustment_reason: state.autoAdjustmentReason,
                compressor_on: state.compressor,
                power_kw: powerKw,
                energy_kwh: Number(
                    state.energyKwh.toFixed(4)
                )
            },

            timestamp: new Date().toISOString()
        });
    }
);


// ========================================
// VIRTUAL AC TEMPERATURE AND MODE CONTROL
// ========================================

app.post(
    "/api/simulation/control",
    authenticateToken,
    (req, res) => {
        const userId = req.user.userId;
        const { mode, setpoint } = req.body;

        if (!["AUTO", "MANUAL"].includes(mode)) {
            return res.status(400).json({
                success: false,
                message: "Mode must be AUTO or MANUAL"
            });
        }

        const temperature = Number(setpoint);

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

        let state = virtualAC.get(userId);

        if (!state) {
            state = createVirtualAC();
        }

        // Save the user's preferred temperature
        state.mode = mode;
        state.preferredSetpoint = temperature;

        // Apply the selected mode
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
        const userId = req.user.userId;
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
                    created_at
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
        console.error(error);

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
