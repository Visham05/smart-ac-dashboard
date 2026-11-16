
import pickle
from pathlib import Path

import pandas as pd
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI(title="Smart AC ML Service")

# Load the trained model
MODEL_PATH = Path(__file__).parent / "daily_energy_model.pkl"

with open(MODEL_PATH, "rb") as file:
    bundle = pickle.load(file)

model = bundle["model"]
features = bundle["features"]


class PredictionRequest(BaseModel):
    features: dict


@app.get("/")
def home():
    return {
        "message": "Smart AC ML Service is running",
        "model": bundle["model_name"]
    }


@app.get("/features")
def get_features():
    return {
        "required_features": features,
        "total_features": len(features)
    }


@app.post("/predict")
def predict_energy(request: PredictionRequest):
    try:
        input_data = request.features

        # Check whether required features are present
        missing = [f for f in features if f not in input_data]

        if missing:
            raise HTTPException(
                status_code=400,
                detail={"missing_features": missing}
            )

        # Arrange inputs in the model's expected order
        input_df = pd.DataFrame(
            [[input_data[f] for f in features]],
            columns=features
        )

        prediction = float(model.predict(input_df)[0])

        return {
            "predicted_energy_kwh": round(prediction, 2),
            "unit": "kWh/day",
            "model": bundle["model_name"]
        }

    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=500, detail=str(error))
