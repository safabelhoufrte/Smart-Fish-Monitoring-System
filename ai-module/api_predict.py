from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import predictor  # On utilise ton script existant
import uvicorn

app = FastAPI()

# Autorise ton fichier HTML à communiquer avec ce serveur
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def home():
    return {"status": "L'API de prédiction est en ligne !"}

@app.post("/predict")
async def get_prediction(data: dict):
    # Appelle ta fonction de prédiction Random Forest
    prediction_text = predictor.predict_quality(data)
    return {"prediction": prediction_text}

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)