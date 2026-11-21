"""The 12 clinical features the risk model uses, with fixed reference scaling.

Scaling constants are public reference values (not computed from member data), so no site has to share statistics.
"""
import numpy as np

FEATURES = ["age", "male", "bmi", "systolic", "hba1c", "glucose", "ldl", "hdl", "tg", "smoker", "family_history", "steps_k"]
MEAN = np.array([45, 0.5, 26, 122, 5.7, 100, 110, 50, 130, 0.15, 0.27, 6.5], dtype=float)
SCALE = np.array([14, 0.5, 4.5, 15, 0.7, 17, 32, 12, 60, 0.36, 0.44, 2.5], dtype=float)

BANDS = ((0.15, "Low"), (0.45, "Moderate"), (1.01, "High"))  # probability of a cardiometabolic event in 12 months


def level_of(p: float) -> str:
    return next(name for cut, name in BANDS if p < cut)


def z(raw: np.ndarray) -> np.ndarray:
    return (raw - MEAN) / SCALE


def describe(i: int, v: float) -> str:
    n = FEATURES[i]
    return {
        "age": f"Age {v:.0f}", "male": "Male sex" if v >= 0.5 else "Female sex", "bmi": f"BMI {v:.1f}", "systolic": f"Blood pressure {v:.0f} (top number)",
        "hba1c": f"HbA1c {v:.1f}%", "glucose": f"Fasting glucose {v:.0f}", "ldl": f"LDL cholesterol {v:.0f}", "hdl": f"HDL cholesterol {v:.0f}",
        "tg": f"Triglycerides {v:.0f}", "smoker": "Smoker" if v >= 0.5 else "Non-smoker", "family_history": "Family history" if v >= 0.5 else "No family history",
        "steps_k": f"Daily steps {v * 1000:,.0f}",
    }[n]
