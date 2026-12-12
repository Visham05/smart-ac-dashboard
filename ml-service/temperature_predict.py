-import pickle
import pandas as pd

with open("model.pkl", "rb") as f:
    bundle = pickle.load(f)
models, FEATURES = bundle["models"], bundle["features"]


def predict(row: dict) -> dict:
    """row me FEATURES ke saare 20 keys hone chahiye (README dekho)."""
    missing = [c for c in FEATURES if c not in row]
    if missing:
        raise ValueError(f"Missing inputs: {missing}")
    X = pd.DataFrame([row])[FEATURES]
    cur = row["indoor_temp"]
    return {
        "temperature_after_15_min": round(float(models["temp_after_15_min"].predict(X)[0] + cur), 1),
        "temperature_after_30_min": round(float(models["temp_after_30_min"].predict(X)[0] + cur), 1),
        "temperature_after_60_min": round(float(models["temp_after_60_min"].predict(X)[0] + cur), 1),
    }


if __name__ == "__main__":
    import json
    sample = pd.read_csv("sample_input.csv").iloc[0][FEATURES].to_dict()
    print("INPUT :", json.dumps(sample, indent=2, default=float))
    print("OUTPUT:", json.dumps(predict(sample), indent=2))
