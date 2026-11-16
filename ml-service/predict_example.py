"""Load the pickle and predict one day's AC energy (kWh) for a home. Needs: scikit-learn, pandas."""
import pickle, pandas as pd

bundle = pickle.load(open("daily_energy_model.pkl", "rb"))
model, feats = bundle["model"], bundle["features"]
print("model:", bundle["model_name"], "| trained with sklearn", bundle["sklearn_version"])

# one row = one home, one day. Weather = forecast for that day, lags = the home's own past days.
row = {
    # weather forecast
    "out_tmin_c": 31.0, "out_tmax_c": 41.0, "out_tmean_c": 36.0, "out_rhmin": 17.0, "out_rhmax": 45.0,
    "CDD24": 12.0, "temp_range": 10.0, "tmax_change": 0.5,
    # calendar
    "dayofweek": 5, "is_weekend": 1,
    # house info
    "n_ac": 1, "setpoint_c": 25, "ac_tonnage": 1.5, "ac_star": 3, "rooms": 7, "area_sqm": 93, "occupants": 5,
    "annual_kwh_survey": 1654, "has_cooler": 0, "has_inverter_backup": 0,
    "area_per_ton": 93 / 1.5, "occ_per_100sqm": 5 / 93 * 100,
    "ac_type": "Non-Inverter", "ac_system": "split", "ac_age_band": "1 to 5",
    "dwelling_type": "stand-alone home", "building_age_band": "over 15", "income_group": "LIG",
    # this home's recent history (kWh of AC energy)
    "lag1_kwh": 4.4, "lag2_kwh": 5.5, "roll3_kwh": 4.9, "hist_mean_kwh": 4.0, "lag1_ac_hours": 6.5,
}
X = pd.DataFrame([row])[feats]
print("Predicted AC energy for the day: %.2f kWh" % model.predict(X)[0])
