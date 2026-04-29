import joblib
import pandas as pd
import os

# Remplace 'ton_modele.pkl' par le nom de ton fichier
MODEL_PATH = os.path.join(os.path.dirname(__file__), 'fish_quality_model.pkl')

def load_model():
    try:
        model = joblib.load(MODEL_PATH)
        return model
    except Exception as e:
        print(f"Erreur lors du chargement du modèle: {e}")
        return None

model = load_model()
def predict_quality(data):
    """
    Prend une ligne de données et retourne la prédiction (0, 1, 2 ou 3).
    """
    if model is None:
        return "Modèle non chargé"
    
    # Créer un DataFrame avec les 4 colonnes utilisées lors du fit()
    features = pd.DataFrame([{
        "Temperature_C": data.get("Temperature_C", 0),
        "Humidity_Percent": data.get("Humidity_Percent", 0),
        "Gas_ADC_Value": data.get("Gas_ADC_Value", 0),
        "Gas_Voltage_V": data.get("Gas_Voltage_V", 0)  # AJOUT DE CETTE LIGNE
    }])
    
    # Prédire le code de qualité
    prediction_code = model.predict(features)[0]

    # Optionnel : Transformer le code (0,1,2,3) en texte lisible
    grades = {
        0: "Grade A - Fresh",
        1: "Grade B - Good",
        2: "Grade C - Degraded",
        3: "Rejected - Spoiled"
    }
    
    return grades.get(prediction_code, f"Code {prediction_code}")