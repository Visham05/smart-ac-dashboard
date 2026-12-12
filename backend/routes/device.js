

const authenticateToken = require("../middleware/auth");
const express = require("express");
const router = express.Router();

const { normalizeDeviceReading } = require("../services/deviceAdapter");

// Temporary storage for the latest reading from each device.
// Later, we can move this to PostgreSQL.
const deviceReadings = new Map();

// ========================================
// RECEIVE ESP32 SENSOR DATA
// ========================================

router.post("/reading", (req, res) => {
    try {
        // Verify device API key
        const deviceKey = req.headers["x-device-key"];

        if (!process.env.DEVICE_API_KEY ||
            deviceKey !== process.env.DEVICE_API_KEY) {
            return res.status(401).json({
                success: false,
                message: "Invalid device API key"
            });
        }

        const data = req.body;

        // Validate required fields
        if (
            !data ||
            !data.device_id ||
            !data.sensors ||
            !data.electrical ||
            !data.ac
        ) {
            return res.status(400).json({
                success: false,
                message: "Incomplete device data"
            });
        }

        const requiredNumbers = [
            data.sensors.indoor_temperature_c,
            data.sensors.humidity_percent,
            data.electrical.voltage_v,
            data.electrical.current_a,
            data.electrical.power_factor,
            data.electrical.power_kw,
            data.electrical.energy_kwh,
            data.ac.setpoint_c
        ];

        if (!requiredNumbers.every(
            value => Number.isFinite(Number(value))
        )) {
            return res.status(400).json({
                success: false,
                message: "Invalid numeric sensor values"
            });
        }

        if (
            typeof data.sensors.occupancy !== "boolean" ||
            !["ON", "OFF"].includes(data.ac.status) ||
            !["AUTO", "MANUAL"].includes(data.ac.mode)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid sensor or AC status"
            });
        }

        // Convert incoming data into our common format
        const normalizedData = normalizeDeviceReading({
            ...data,
            source: "hardware"
        });

        // Save latest reading for this device
        deviceReadings.set(data.device_id, normalizedData);

        return res.status(200).json({
            success: true,
            message: "Device reading received successfully",
            device: normalizedData
        });

    } catch (error) {
        console.error("Device reading error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not process device reading"
        });
    }
});

// ========================================
// GET LATEST DEVICE READING
// ========================================

router.get("/reading/:deviceId", (req, res, next) => {
    console.log("COOKIE RECEIVED:", !!req.cookies?.token);
    next();
}, authenticateToken, (req, res) => {
    const device = deviceReadings.get(req.params.deviceId);

    if (!device) {
        return res.status(404).json({
            success: false,
            message: "No reading found for this device"
        });
    }

    return res.json({
        success: true,
        device
    });
});

module.exports = router;

