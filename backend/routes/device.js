
const express = require("express");
const crypto = require("crypto");
const pool = require("../db");
const authenticateToken = require("../middleware/auth");
const { normalizeDeviceReading } = require("../services/deviceAdapter");

const router = express.Router();

const hash = (value) =>
    crypto.createHash("sha256").update(value).digest("hex");

const generateCode = () =>
    String(crypto.randomInt(100000, 1000000));

const generateDeviceToken = () =>
    crypto.randomBytes(32).toString("hex");

// ========================================
// 1. GENERATE PAIRING CODE
// ========================================

router.post("/pairing-code", authenticateToken, async (req, res) => {
    try {
        const userId = String(req.user.userId);
        const code = generateCode();

        await pool.query(
            `UPDATE device_pairing_codes
             SET used = TRUE
             WHERE user_id = $1 AND used = FALSE`,
            [userId]
        );

        await pool.query(
            `INSERT INTO device_pairing_codes
             (user_id, code_hash, expires_at)
             VALUES ($1, $2, NOW() + INTERVAL '10 minutes')`,
            [userId, hash(code)]
        );

        return res.json({
            success: true,
            pairing_code: code,
            expires_in_seconds: 600
        });

    } catch (error) {
        console.error("Pairing code error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not generate pairing code"
        });
    }
});

// ========================================
// 2. PAIR ESP32 DEVICE
// ========================================

router.post("/pair", async (req, res) => {
    const client = await pool.connect();

    try {
        const { pairing_code, device_id, device_name } = req.body;

        if (
            typeof pairing_code !== "string" ||
            !/^\d{6}$/.test(pairing_code) ||
            typeof device_id !== "string" ||
            !/^[A-Za-z0-9_-]{3,64}$/.test(device_id)
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid six-digit code and device ID are required"
            });
        }

        await client.query("BEGIN");

        const pairing = await client.query(
            `SELECT id, user_id
             FROM device_pairing_codes
             WHERE code_hash = $1
               AND used = FALSE
               AND expires_at > NOW()
             FOR UPDATE`,
            [hash(pairing_code)]
        );

        if (pairing.rows.length === 0) {
            await client.query("ROLLBACK");

            return res.status(400).json({
                success: false,
                message: "Pairing code is invalid or expired"
            });
        }

        const userId = pairing.rows[0].user_id;
        const token = generateDeviceToken();

        const existing = await client.query(
            `SELECT device_id
             FROM registered_devices
             WHERE device_id = $1`,
            [device_id]
        );

        if (existing.rows.length > 0) {
            await client.query("ROLLBACK");

            return res.status(409).json({
                success: false,
                message: "This device ID is already registered"
            });
        }

        await client.query(
            `INSERT INTO registered_devices
             (device_id, user_id, device_name, device_token_hash)
             VALUES ($1, $2, $3, $4)`,
            [
                device_id,
                userId,
                device_name || "ESP32 AC Bridge",
                hash(token)
            ]
        );

        await client.query(
            `UPDATE device_pairing_codes
             SET used = TRUE
             WHERE id = $1`,
            [pairing.rows[0].id]
        );

        await client.query("COMMIT");

        return res.json({
            success: true,
            message: "Device paired successfully",
            device_id,
            device_token: token
        });

    } catch (error) {
        await client.query("ROLLBACK");

        console.error("Device pairing error:", error);

        return res.status(500).json({
            success: false,
            message: "Device pairing failed"
        });

    } finally {
        client.release();
    }
});

// ========================================
// 3. RECEIVE ESP32 SENSOR READINGS
// ========================================

router.post("/reading", async (req, res) => {
    try {
        const authHeader = req.headers.authorization || "";

        const token = authHeader.startsWith("Bearer ")
            ? authHeader.slice(7)
            : "";

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Device token required"
            });
        }

        const {
            device_id,
            sensors,
            electrical,
            ac
        } = req.body || {};

        if (!device_id || !sensors || !electrical || !ac) {
            return res.status(400).json({
                success: false,
                message: "Incomplete device reading"
            });
        }

        const numbers = [
            sensors.indoor_temperature_c,
            sensors.humidity_percent,
            electrical.voltage_v,
            electrical.current_a,
            electrical.power_factor,
            electrical.power_kw,
            electrical.energy_kwh,
            ac.setpoint_c
        ];

        if (!numbers.every(v => Number.isFinite(Number(v)))) {
            return res.status(400).json({
                success: false,
                message: "Invalid numeric sensor values"
            });
        }

        if (
            typeof sensors.occupancy !== "boolean" ||
            !["ON", "OFF"].includes(ac.status) ||
            !["AUTO", "MANUAL"].includes(ac.mode)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid sensor or AC status"
            });
        }

        const deviceResult = await pool.query(
            `SELECT device_id
             FROM registered_devices
             WHERE device_id = $1
               AND device_token_hash = $2
               AND is_active = TRUE`,
            [device_id, hash(token)]
        );

        if (deviceResult.rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid device credentials"
            });
        }

        const reading = normalizeDeviceReading({
            ...req.body,
            source: "hardware"
        });

        await pool.query(
            `INSERT INTO device_readings (device_id, reading)
             VALUES ($1, $2::jsonb)`,
            [device_id, JSON.stringify(reading)]
        );

        await pool.query(
            `UPDATE registered_devices
             SET last_seen = NOW()
             WHERE device_id = $1`,
            [device_id]
        );

        return res.json({
            success: true,
            message: "Reading received",
            device: reading
        });

    } catch (error) {
        console.error("Device reading error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not save device reading"
        });
    }
});

// ========================================
// 4. GET ALL USER DEVICES
// ========================================

router.get("/devices", authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                d.device_id,
                d.device_name,
                d.last_seen,
                d.created_at,
                CASE
                    WHEN d.last_seen > NOW() - INTERVAL '2 minutes'
                    THEN TRUE ELSE FALSE
                END AS is_online,
                r.reading,
                r.received_at
             FROM registered_devices d
             LEFT JOIN LATERAL (
                SELECT reading, received_at
                FROM device_readings
                WHERE device_id = d.device_id
                ORDER BY received_at DESC
                LIMIT 1
             ) r ON TRUE
             WHERE d.user_id = $1
               AND d.is_active = TRUE
             ORDER BY d.created_at DESC`,
            [String(req.user.userId)]
        );

        return res.json({
            success: true,
            devices: result.rows
        });

    } catch (error) {
        console.error("Device list error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not fetch devices"
        });
    }
});

// ========================================
// 5. GET LATEST DEVICE READING
// ========================================

router.get(
    "/reading/:deviceId",
    authenticateToken,
    async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT r.reading, r.received_at
                 FROM registered_devices d
                 JOIN device_readings r
                   ON r.device_id = d.device_id
                 WHERE d.device_id = $1
                   AND d.user_id = $2
                   AND d.is_active = TRUE
                 ORDER BY r.received_at DESC
                 LIMIT 1`,
                [
                    req.params.deviceId,
                    String(req.user.userId)
                ]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: "No reading found for this device"
                });
            }

            return res.json({
                success: true,
                device: result.rows[0].reading,
                received_at: result.rows[0].received_at
            });

        } catch (error) {
            console.error("Latest reading error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not fetch device reading"
            });
        }
    }
);

module.exports = router;
