
function normalizeDeviceReading(data) {
    return {
        device_id: data.device_id || "AC_SIM_001",
        source: data.source || "simulation",
        timestamp: data.timestamp || new Date().toISOString(),

        sensors: {
            indoor_temperature_c: Number(data.sensors?.indoor_temperature_c),
            outdoor_temperature_c: data.sensors?.outdoor_temperature_c ?? null,
            humidity_percent: Number(data.sensors?.humidity_percent),
            occupancy: Boolean(data.sensors?.occupancy)
        },

        electrical: {
            voltage_v: Number(data.electrical?.voltage_v),
            current_a: Number(data.electrical?.current_a),
            power_factor: Number(data.electrical?.power_factor),
            power_kw: Number(data.electrical?.power_kw),
            energy_kwh: Number(data.electrical?.energy_kwh)
        },

        ac: {
            status: data.ac?.status || "OFF",
            mode: data.ac?.mode || "AUTO",
            setpoint_c: Number(data.ac?.setpoint_c)
        }
    };
}

module.exports = { normalizeDeviceReading };
