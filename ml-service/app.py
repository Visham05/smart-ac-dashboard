
import time
import math
import pickle
from pathlib import Path
from typing import Any, Dict

import pandas as pd
import sklearn

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel


# ---------------- APP CONFIGURATION ----------------

app = FastAPI(title="Smart AC Energy Optimization API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = Path(__file__).parent


# ---------------- LOAD ENERGY MODEL ----------------

ENERGY_PATH = BASE_DIR / "daily_energy_model.pkl"

with open(ENERGY_PATH, "rb") as file:
    energy_bundle = pickle.load(file)

energy_model = energy_bundle["model"]
energy_features = energy_bundle["features"]


# ---------------- LOAD TEMPERATURE MODEL ----------------

TEMP_PATH = BASE_DIR / "temperature_model.pkl"

with open(TEMP_PATH, "rb") as file:
    temp_bundle = pickle.load(file)

temp_models = temp_bundle["models"]
temp_features = temp_bundle["features"]


# ---------------- REQUEST MODELS ----------------

class PredictionRequest(BaseModel):
    features: Dict[str, Any]


class AllPredictionRequest(BaseModel):
    energy_features: Dict[str, Any]
    temperature_features: Dict[str, Any]


# ---------------- VALIDATION FUNCTIONS ----------------

def validate_features(input_data, required_features):
    missing = [
        feature for feature in required_features
        if feature not in input_data
    ]

    if missing:
        raise HTTPException(
            status_code=400,
            detail={"missing_features": missing}
        )


def make_input_dataframe(input_data, required_features):
    return pd.DataFrame(
        [[input_data[feature] for feature in required_features]],
        columns=required_features
    )


# ---------------- TEMPERATURE PREDICTION HELPER ----------------

def get_temperature_predictions(input_data, input_df):
    """
    Temperature model predicts temperature change (delta).
    Add current indoor temperature to get future temperature.
    """

    current_temp = float(input_data["indoor_temp"])

    predictions = {}

    for name, model in temp_models.items():
        temperature_change = float(model.predict(input_df)[0])

        future_temp = current_temp + temperature_change

        predictions[name] = round(future_temp, 2)

    return predictions


# ---------------- HOME / HEALTH CHECK ----------------

@app.get("/")
def home():
    return {
        "message": "Smart AC ML API is running",
        "energy_model": energy_bundle["model_name"],
        "temperature_models": list(temp_models.keys()),
        "sklearn_runtime_version": sklearn.__version__
    }


# ---------------- ENERGY FEATURES ----------------

@app.get("/features")
def get_energy_features():
    return {
        "model": "Energy Prediction",
        "required_features": energy_features,
        "total_features": len(energy_features)
    }


# ---------------- TEMPERATURE FEATURES ----------------

@app.get("/temperature/features")
def get_temperature_features():
    return {
        "model": "Temperature Prediction",
        "required_features": temp_features,
        "total_features": len(temp_features)
    }


# ---------------- ENERGY PREDICTION ----------------

@app.post("/predict")
def predict_energy(request: PredictionRequest):
    try:
        input_data = request.features

        validate_features(input_data, energy_features)

        input_df = make_input_dataframe(
            input_data,
            energy_features
        )

        prediction = float(
            energy_model.predict(input_df)[0]
        )

        return {
            "predicted_energy_kwh": round(prediction, 2),
            "unit": "kWh/day",
            "model": energy_bundle["model_name"],
            "target": energy_bundle["target"]
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=str(error)
        )


# ---------------- TEMPERATURE PREDICTION ----------------

@app.post("/predict/temperature")
def predict_temperature(request: PredictionRequest):
    try:
        input_data = request.features

        validate_features(input_data, temp_features)

        input_df = make_input_dataframe(
            input_data,
            temp_features
        )

        predictions = get_temperature_predictions(
            input_data,
            input_df
        )

        return {
            "current_temperature": round(
                float(input_data["indoor_temp"]), 2
            ),
            "predictions": predictions,
            "unit": "degree Celsius",
            "model": "HistGradientBoostingRegressor"
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=str(error)
        )


# ---------------- COMBINED PREDICTION ----------------

@app.post("/predict/all")
def predict_all(request: AllPredictionRequest):
    try:
        # Validate energy features
        validate_features(
            request.energy_features,
            energy_features
        )

        # Validate temperature features
        validate_features(
            request.temperature_features,
            temp_features
        )

        # Prepare energy input
        energy_df = make_input_dataframe(
            request.energy_features,
            energy_features
        )

        # Prepare temperature input
        temp_df = make_input_dataframe(
            request.temperature_features,
            temp_features
        )

        # Energy prediction
        energy_prediction = float(
            energy_model.predict(energy_df)[0]
        )

        # Temperature prediction
        temperature_predictions = get_temperature_predictions(
            request.temperature_features,
            temp_df
        )

        return {
            "energy": {
                "predicted_energy_kwh": round(
                    energy_prediction, 2
                ),
                "unit": "kWh/day"
            },
            "temperature": {
                "current_temperature": round(
                    float(request.temperature_features["indoor_temp"]), 2
                ),
                "predictions": temperature_predictions,
                "unit": "degree Celsius"
            }
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=str(error)
        )


# ---------------- VIRTUAL SENSOR ----------------

SIM_START = time.time()
SIM_LAST = SIM_START
SIM_ENERGY = 0.0
SIM_TEMP = 29.0
SIM_SETPOINT = 24.0
SIM_AC_ON = True


@app.get("/sensor/live")
def virtual_sensor():
    global SIM_LAST, SIM_ENERGY, SIM_TEMP

    now = time.time()

    elapsed = max(0, now - SIM_LAST)
    SIM_LAST = now

    # Simulated environmental conditions
    outdoor_temp = 35 + 2 * math.sin(now / 300)
    humidity = 55 + 5 * math.sin(now / 200)

    # Simulated electrical readings
    voltage = 230.0
    power_factor = 0.95

    if SIM_AC_ON:
        current = 5.0 + max(
            0,
            SIM_TEMP - SIM_SETPOINT
        ) * 0.12
    else:
        current = 0.3

    power_kw = voltage * current * power_factor / 1000

    # Accumulate energy in kWh
    SIM_ENERGY += power_kw * elapsed / 3600

    # Simulate room temperature
    if SIM_AC_ON:
        SIM_TEMP += (
            (SIM_SETPOINT - SIM_TEMP) * 0.015
            + (outdoor_temp - SIM_TEMP) * 0.0005
        ) * elapsed
    else:
        SIM_TEMP += (
            (outdoor_temp - SIM_TEMP) * 0.001
        ) * elapsed

    return {
        "source": "simulator",
        "timestamp": now,
        "ac_status": "ON" if SIM_AC_ON else "OFF",
        "voltage_v": round(voltage, 2),
        "current_a": round(current, 2),
        "power_factor": round(power_factor, 2),
        "power_kw": round(power_kw, 3),
        "energy_kwh": round(SIM_ENERGY, 5),
        "indoor_temp": round(SIM_TEMP, 2),
        "outdoor_temp": round(outdoor_temp, 2),
        "humidity": round(humidity, 2),
        "setpoint": SIM_SETPOINT
    }
