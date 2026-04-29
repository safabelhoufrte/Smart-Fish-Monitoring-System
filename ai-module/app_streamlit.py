import pandas as pd
import plotly.express as px
import requests
import streamlit as st
import predictor  # Importation du module de prédiction

FIREBASE_BASE_URL = "https://smart-fish-monitoring-default-rtdb.firebaseio.com"
READINGS_URL = f"{FIREBASE_BASE_URL}/readings.json"
GAS_THRESHOLD = 2800

def load_firebase_readings() -> pd.DataFrame:
    response = requests.get(READINGS_URL, timeout=20)
    response.raise_for_status()
    payload = response.json() or {}

    records = []
    for key, reading in payload.items():
        row = {"_key": key, **reading}
        records.append(row)

    if not records:
        return pd.DataFrame()

    df = pd.DataFrame(records)
    numeric_columns = [
        "Temperature_C",
        "Humidity_Percent",
        "Gas_ADC_Value",
        "Gas_Voltage_V",
        "Latitude",
        "Longitude",
        "Quality_Code",
    ]

    for column in numeric_columns:
        if column in df.columns:
            df[column] = pd.to_numeric(df[column], errors="coerce")

    if "Timestamp" in df.columns:
        df["Timestamp"] = pd.to_datetime(df["Timestamp"], errors="coerce")

    df = df.sort_values(by=["Timestamp", "_key"], ascending=[False, False]).reset_index(drop=True)
    return df

def render_alerts(df: pd.DataFrame) -> None:
    if df.empty:
        st.info("No readings available from Firebase.")
        return

    latest = df.iloc[0]
    
    # --- INTÉGRATION DU MODÈLE IA ---
    # On passe la ligne la plus récente au prédicteur
    ai_prediction = predictor.predict_quality(latest)
    
    quality_label = latest.get("Quality_Label", "Unknown")
    temperature = latest.get("Temperature_C")
    gas_adc = latest.get("Gas_ADC_Value")
    cold_chain_alert = str(latest.get("Cold_Chain_Alert", "")).upper()

    # Affichage du résultat de l'IA en priorité
    st.subheader(f"Statut IA (Prédiction) : {ai_prediction}")

    if quality_label == "Rejected - Spoiled":
        st.error(f"Fish batch rejected - quality unacceptable (Actual: {quality_label})")
    elif cold_chain_alert == "YES":
        st.warning("Cold chain alert detected")
    else:
        st.success("All systems normal")

    kpi_cols = st.columns(4)
    kpi_cols[0].metric("Temperature (C)", f"{temperature:.1f}" if pd.notna(temperature) else "--")
    kpi_cols[1].metric("Gas ADC", int(gas_adc) if pd.notna(gas_adc) else "--")
    kpi_cols[2].metric("Grade Actuel", quality_label)
    kpi_cols[3].metric("Batch ID", latest.get("Batch_ID", "--"))


def render_charts(df: pd.DataFrame) -> None:
    if df.empty:
        return

    chart_df = df.copy().sort_values(by=["Timestamp", "_key"], ascending=[True, True]).tail(20)

    temperature_fig = px.line(
        chart_df,
        x="Timestamp",
        y="Temperature_C",
        title="Temperature Over Time",
        markers=True,
    )
    gas_fig = px.line(
        chart_df,
        x="Timestamp",
        y="Gas_ADC_Value",
        title="Gas ADC Over Time",
        markers=True,
    )
    gas_fig.add_hline(y=GAS_THRESHOLD, line_dash="dash", line_color="red")

    left, right = st.columns(2)
    left.plotly_chart(temperature_fig, use_container_width=True)
    right.plotly_chart(gas_fig, use_container_width=True)


def main() -> None:
    st.set_page_config(page_title="Smart Fish AI Monitoring", layout="wide")
    st.title("Smart Fish Monitoring System - AI Module")
    st.caption("Firebase analytics and Real-time AI prediction")

    try:
        df = load_firebase_readings()
    except requests.RequestException as exc:
        st.error(f"Failed to load Firebase data: {exc}")
        return

    render_alerts(df)
    render_charts(df)

    st.subheader("Recent Readings")
    st.dataframe(df.head(20), use_container_width=True)


if __name__ == "__main__":
    main()