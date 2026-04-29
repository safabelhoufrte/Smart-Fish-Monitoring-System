
const firebaseConfig = {
  databaseURL: "https://smart-fish-monitoring-default-rtdb.firebaseio.com"
};

const DATA_PATH = "readings";
const REST_READINGS_URL = `${firebaseConfig.databaseURL}/${DATA_PATH}.json`;
const POLL_INTERVAL_MS = 2000;
const INITIAL_MAP_CENTER = [30.4278, -9.5981];
const GAS_THRESHOLD = 2800;

const GRADE_LABELS = [
  "Grade A - Fresh",
  "Grade B - Good",
  "Grade C - Degraded",
  "Rejected - Spoiled"
];

const GRADE_SHORT_LABELS = ["Grade A", "Grade B", "Grade C", "Rejected"];

/* ========== LIGHT OCEAN THEME COLORS ========== */
const COLORS = {
  gradeA: "#059669",
  gradeB: "#ca8a04",
  gradeC: "#ea580c",
  rejected: "#dc2626",
  accent: "#0ea5e9",
  accentLight: "#7dd3fc",
  text: "#0f172a",
  textSecondary: "#475569",
  muted: "#94a3b8",
  grid: "rgba(148, 163, 184, 0.2)",
  surface: "#ffffff",
  ocean: "#0ea5e9",
  sea: "#14b8a6",
  coral: "#f97316"
};

const state = {
  latestKnownKey: "",
  allReadings: [],
  pollTimer: null,
  charts: {},
  map: null,
  currentMarker: null
};

const elements = {
  banner: document.getElementById("alertBanner"),
  bannerText: document.getElementById("bannerText"),
  liveStatus: document.getElementById("liveStatus"),
  liveStatusText: document.getElementById("liveStatusText"),
  lastUpdate: document.getElementById("lastUpdate"),
  temperatureCard: document.getElementById("temperatureCard"),
  temperatureValue: document.getElementById("temperatureValue"),
  temperatureStatus: document.getElementById("temperatureStatus"),
  humidityCard: document.getElementById("humidityCard"),
  humidityValue: document.getElementById("humidityValue"),
  gasCard: document.getElementById("gasCard"),
  gasValue: document.getElementById("gasValue"),
  gasStatus: document.getElementById("gasStatus"),
  gradeCard: document.getElementById("gradeCard"),
  gradeValue: document.getElementById("gradeValue"),
  gradeStatus: document.getElementById("gradeStatus"),
  alertCard: document.getElementById("alertCard"),
  alertValue: document.getElementById("alertValue"),
  alertStatus: document.getElementById("alertStatus"),
  batchCard: document.getElementById("batchCard"),
  batchValue: document.getElementById("batchValue"),
  logTableBody: document.getElementById("logTableBody")
};

/* ========== IA PREDICTION (ami) ========== */
async function getAIPrediction(data) {
    try {
        const response = await fetch("http://127.0.0.1:8000/predict", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data)
        });
        const result = await response.json();
        return result.prediction;
    } catch (error) {
        console.error("L'API IA n'est pas lancée :", error);
        return null;
    }
}

function getGradeColor(code) {
  if (code === 0) return COLORS.gradeA;
  if (code === 1) return COLORS.gradeB;
  if (code === 2) return COLORS.gradeC;
  return COLORS.rejected;
}

function parseTimestamp(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDateTime(value) {
  const date = typeof value === "string" ? parseTimestamp(value) : value;
  if (!date) return "Invalid timestamp";

  return new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(date);
}

function formatChartLabel(value) {
  const date = typeof value === "string" ? parseTimestamp(value) : value;
  if (!date) return "--";

  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(date);
}

function getChartLabels(readings) {
  const baseLabels = readings.map((item) => formatChartLabel(item.Timestamp));
  const counts = new Map();

  baseLabels.forEach((label) => {
    counts.set(label, (counts.get(label) || 0) + 1);
  });

  return readings.map((item, index) => {
    const label = baseLabels[index];
    if ((counts.get(label) || 0) <= 1) return label;
    return `${label} | ${item._key.slice(-4)}`;
  });
}

function formatNumber(value, digits = 1) {
  return Number.isFinite(value) ? value.toFixed(digits) : "--";
}

function hexToRgba(hex, alpha) {
  const value = hex.replace("#", "");
  const normalized = value.length === 3
    ? value.split("").map((char) => char + char).join("")
    : value;
  const bigint = parseInt(normalized, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getTemperatureTone(temp) {
  if (!Number.isFinite(temp)) return COLORS.accent;
  if (temp < 4) return COLORS.gradeA;
  if (temp <= 15) return COLORS.gradeC;
  return COLORS.rejected;
}

function getGasTone(gas) {
  return gas > GAS_THRESHOLD ? COLORS.rejected : COLORS.accent;
}

function statusTextForTemperature(temp) {
  if (!Number.isFinite(temp)) return "No reading yet";
  if (temp < 4) return "Cold chain stable";
  if (temp <= 15) return "Elevated temperature";
  return "Critical temperature";
}

function statusTextForGas(gas) {
  if (!Number.isFinite(gas)) return "Sensor baseline pending";
  if (gas > GAS_THRESHOLD) return "Danger threshold exceeded";
  if (gas > 2400) return "Approaching threshold";
  return "Normal gas profile";
}

/* ========== LIGHT THEME CARD GLOW ========== */
function setCardGlow(card, color) {
  card.classList.add("glow");
  card.style.borderColor = hexToRgba(color, 0.35);
  card.style.boxShadow = `0 0 0 3px ${hexToRgba(color, 0.06)}, 0 10px 15px -3px rgba(0,0,0,0.08)`;
}

function getBannerState(reading) {
  if (!reading) {
    return {
      className: "",
      text: "Connected to Firebase - waiting for incoming readings"
    };
  }

  if (reading.Quality_Code === 3) {
    return {
      className: "rejected",
      text: "ALERT: FISH BATCH REJECTED - Quality unacceptable"
    };
  }

  if (String(reading.Cold_Chain_Alert).toUpperCase() === "YES") {
    return {
      className: "alert",
      text: "ALERT: COLD CHAIN ALERT DETECTED!"
    };
  }

  if (reading.Quality_Code === 0 || reading.Quality_Code === 1) {
    return {
      className: "normal",
      text: "All systems normal — Fresh catch quality maintained"
    };
  }

  return {
    className: "",
    text: "Monitoring quality and cold chain conditions"
  };
}

function updateBanner(reading) {
  const bannerState = getBannerState(reading);
  elements.banner.className = `top-banner ${bannerState.className}`.trim();
  elements.bannerText.textContent = bannerState.text;
}

function updateConnectionStatus(isLive) {
  elements.liveStatus.classList.toggle("live", isLive);
  elements.liveStatusText.textContent = isLive ? "LIVE" : "DISCONNECTED";
}

/* ========== ASYNC KPIs WITH IA (ami) ========== */
async function updateKpis(reading, syncedAt) {
    if (!reading) return;

    try {
        const aiGrade = await getAIPrediction(reading);
        if (aiGrade && elements.gradeStatus) {
            elements.gradeStatus.innerHTML = `IA Prediction: <strong>${aiGrade}</strong>`;
            elements.gradeStatus.style.color = COLORS.accent;
        }
    } catch (e) {
        console.warn("IA non disponible, passage à l'affichage classique");
    }

    const temperatureColor = reading.Quality_Code === 3
      ? COLORS.rejected
      : getTemperatureTone(reading.Temperature_C);
    const gasColor = reading.Quality_Code === 3
      ? COLORS.rejected
      : getGasTone(reading.Gas_ADC_Value);
    const gradeColor = getGradeColor(reading.Quality_Code);
    const alertIsYes = String(reading.Cold_Chain_Alert).toUpperCase() === "YES";
    const alertColor = alertIsYes ? COLORS.rejected : COLORS.gradeA;

    elements.temperatureValue.textContent = `${formatNumber(reading.Temperature_C, 1)} °C`;
    elements.temperatureValue.style.color = temperatureColor;
    elements.temperatureStatus.textContent = statusTextForTemperature(reading.Temperature_C);
    setCardGlow(elements.temperatureCard, temperatureColor);

    elements.humidityValue.textContent = `${formatNumber(reading.Humidity_Percent, 1)} %`;
    elements.humidityValue.style.color = COLORS.accent;
    setCardGlow(elements.humidityCard, COLORS.accent);

    elements.gasValue.textContent = Number.isFinite(reading.Gas_ADC_Value) ? String(reading.Gas_ADC_Value) : "--";
    elements.gasValue.style.color = gasColor;
    elements.gasStatus.textContent = statusTextForGas(reading.Gas_ADC_Value);
    setCardGlow(elements.gasCard, gasColor);

    elements.gradeValue.textContent = GRADE_SHORT_LABELS[reading.Quality_Code] || reading.Quality_Label || "--";
    elements.gradeValue.style.color = gradeColor;
    if (!elements.gradeStatus.innerHTML.includes("IA Prediction")) {
        elements.gradeStatus.textContent = reading.Quality_Label || "Quality classification unavailable";
    }
    setCardGlow(elements.gradeCard, gradeColor);

    elements.alertValue.textContent = alertIsYes ? "YES" : "NO";
    elements.alertValue.style.color = alertColor;
    elements.alertStatus.textContent = alertIsYes ? "Immediate intervention required" : "Within safe limits";
    setCardGlow(elements.alertCard, alertColor);

    elements.batchValue.textContent = reading.Batch_ID || "--";
    elements.batchValue.style.color = COLORS.text;
    setCardGlow(elements.batchCard, alertIsYes ? COLORS.gradeC : COLORS.accent);

    elements.lastUpdate.textContent = formatDateTime(syncedAt || new Date());
}

/* ========== CHART OPTIONS — LIGHT THEME ========== */
function buildSharedChartOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: 650,
      easing: "easeOutQuart"
    },
    interaction: {
      mode: "index",
      intersect: false
    },
    plugins: {
      legend: {
        labels: {
          color: COLORS.textSecondary,
          usePointStyle: true,
          font: { family: "Inter", size: 12, weight: "600" }
        }
      },
      tooltip: {
        backgroundColor: "rgba(255, 255, 255, 0.98)",
        borderColor: "rgba(226, 232, 240, 1)",
        borderWidth: 1,
        titleColor: COLORS.text,
        bodyColor: COLORS.textSecondary,
        titleFont: { family: "Outfit", size: 13, weight: "700" },
        bodyFont: { family: "Inter", size: 12 },
        padding: 14,
        cornerRadius: 12,
        displayColors: true,
        boxShadow: "0 10px 25px rgba(0,0,0,0.1)"
      }
    },
    scales: {
      x: {
        ticks: {
          color: COLORS.muted,
          font: { family: "Inter", size: 11 }
        },
        grid: { color: COLORS.grid }
      },
      y: {
        ticks: {
          color: COLORS.muted,
          font: { family: "Inter", size: 11 }
        },
        grid: { color: COLORS.grid }
      }
    }
  };
}

function initializeCharts() {
  const sharedChartOptions = buildSharedChartOptions();

  state.charts.temperature = new Chart(document.getElementById("temperatureChart"), {
    type: "line",
    data: {
      labels: [],
      datasets: [{
        label: "Temperature (°C)",
        data: [],
        borderWidth: 3,
        pointRadius: 4,
        pointHoverRadius: 7,
        pointBackgroundColor: COLORS.surface,
        pointBorderWidth: 2,
        pointBorderColor: COLORS.accent,
        fill: true,
        backgroundColor: "rgba(14, 165, 233, 0.08)",
        tension: 0.4,
        segment: {
          borderColor: (ctx) => {
            const avg = ((ctx.p0.parsed.y || 0) + (ctx.p1.parsed.y || 0)) / 2;
            return getTemperatureTone(avg);
          }
        }
      }]
    },
    options: {
      ...sharedChartOptions,
      plugins: {
        ...sharedChartOptions.plugins,
        legend: { display: false }
      },
      scales: {
        ...sharedChartOptions.scales,
        y: {
          ...sharedChartOptions.scales.y,
          title: {
            display: true,
            text: "Temperature (°C)",
            color: COLORS.muted,
            font: { family: "Inter", size: 12, weight: "600" }
          }
        }
      }
    }
  });

  state.charts.gas = new Chart(document.getElementById("gasChart"), {
    type: "line",
    data: {
      labels: [],
      datasets: [
        {
          label: "Gas ADC",
          data: [],
          borderColor: COLORS.accent,
          borderWidth: 3,
          pointRadius: 4,
          pointHoverRadius: 7,
          pointBackgroundColor: COLORS.surface,
          pointBorderWidth: 2,
          pointBorderColor: COLORS.accent,
          fill: true,
          backgroundColor: "rgba(14, 165, 233, 0.08)",
          tension: 0.4
        },
        {
          label: "Danger Threshold",
          data: [],
          borderColor: "rgba(220, 38, 38, 0.8)",
          borderDash: [8, 6],
          borderWidth: 2,
          pointRadius: 0,
          fill: false,
          tension: 0
        }
      ]
    },
    options: {
      ...sharedChartOptions,
      scales: {
        ...sharedChartOptions.scales,
        y: {
          ...sharedChartOptions.scales.y,
          min: 0,
          max: 4095,
          title: {
            display: true,
            text: "Gas ADC Value",
            color: COLORS.muted,
            font: { family: "Inter", size: 12, weight: "600" }
          }
        }
      }
    }
  });

  /* ========== DOUGHNUT (light theme) ========== */
  state.charts.grade = new Chart(document.getElementById("gradeChart"), {
    type: "doughnut",
    data: {
      labels: GRADE_SHORT_LABELS,
      datasets: [{
        data: [0, 0, 0, 0],
        backgroundColor: [COLORS.gradeA, COLORS.gradeB, COLORS.gradeC, COLORS.rejected],
        borderColor: COLORS.surface,
        borderWidth: 4,
        hoverOffset: 12
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "62%",
      animation: {
        duration: 650,
        easing: "easeOutQuart"
      },
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            color: COLORS.textSecondary,
            padding: 20,
            usePointStyle: true,
            pointStyle: "circle",
            font: { family: "Inter", size: 12, weight: "600" }
          }
        },
        tooltip: {
          backgroundColor: "rgba(255, 255, 255, 0.98)",
          borderColor: "rgba(226, 232, 240, 1)",
          borderWidth: 1,
          titleColor: COLORS.text,
          bodyColor: COLORS.textSecondary,
          padding: 14,
          cornerRadius: 12
        }
      }
    }
  });
}

function updateTemperatureChart(readings) {
  const ordered = readings.slice(0, 20).reverse();
  state.charts.temperature.data.labels = getChartLabels(ordered);
  state.charts.temperature.data.datasets[0].data = ordered.map((item) => item.Temperature_C);
  state.charts.temperature.update();
}

function updateGasChart(readings) {
  const ordered = readings.slice(0, 20).reverse();
  state.charts.gas.data.labels = getChartLabels(ordered);
  state.charts.gas.data.datasets[0].data = ordered.map((item) => item.Gas_ADC_Value);
  const hasDanger = ordered.some((item) => item.Gas_ADC_Value > GAS_THRESHOLD);
  state.charts.gas.data.datasets[0].borderColor = hasDanger ? COLORS.gradeC : COLORS.accent;
  state.charts.gas.data.datasets[0].backgroundColor = hasDanger
    ? "rgba(234, 88, 12, 0.08)"
    : "rgba(14, 165, 233, 0.08)";
  state.charts.gas.data.datasets[0].pointBorderColor = hasDanger ? COLORS.gradeC : COLORS.accent;
  state.charts.gas.data.datasets[1].data = ordered.map(() => GAS_THRESHOLD);
  state.charts.gas.update();
}

function updateGradeDistribution(readings) {
  const counts = [0, 0, 0, 0];

  readings.forEach((reading) => {
    const code = Number(reading.Quality_Code);
    if (code >= 0 && code <= 3) {
      counts[code] += 1;
    }
  });

  state.charts.grade.data.datasets[0].data = counts;
  state.charts.grade.update();
}

function createMarkerIcon(color) {
  return L.divIcon({
    className: "",
    html: `<div class="custom-marker" style="background:${color};"></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -11]
  });
}

function initializeMap() {
  state.map = L.map("map", {
    zoomControl: true
  }).setView(INITIAL_MAP_CENTER, 13);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors"
  }).addTo(state.map);

  state.currentMarker = L.marker(INITIAL_MAP_CENTER, {
    icon: createMarkerIcon(COLORS.accent)
  }).addTo(state.map);

  state.currentMarker.bindPopup("Waiting for latest fish batch...");
}

/* ========== LIGHT THEME POPUP ========== */
function updateMap(reading) {
  if (!reading || !state.currentMarker || !state.map) return;

  const lat = Number(reading.Latitude);
  const lng = Number(reading.Longitude);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

  const gradeColor = getGradeColor(reading.Quality_Code);
  state.currentMarker.setLatLng([lat, lng]);
  state.currentMarker.setIcon(createMarkerIcon(gradeColor));
  state.currentMarker.setPopupContent(
    `<strong style="color:${COLORS.text};font-family:Outfit;font-size:1.05rem;">${reading.Batch_ID || "--"}</strong><br>` +
    `<span style="color:${COLORS.textSecondary};font-family:Inter;font-size:0.9rem;">` +
    `Temperature: ${formatNumber(reading.Temperature_C, 1)} °C<br>` +
    `Grade: ${reading.Quality_Label || "--"}` +
    `</span>`
  );
  state.map.setView([lat, lng], state.map.getZoom(), { animate: true });
}

/* ========== LIGHT THEME EMPTY STATE ========== */
function renderTable(readings) {
  const latestTen = readings.slice(0, 10);

  if (!latestTen.length) {
    elements.logTableBody.innerHTML = `
      <tr>
        <td colspan="6" class="empty-state">
          <div class="empty-illustration"><i class="fas fa-fish"></i></div>
          <p>Waiting for realtime readings from Firebase...</p>
        </td>
      </tr>`;
    return;
  }

  elements.logTableBody.innerHTML = latestTen.map((reading) => {
    const alertYes = String(reading.Cold_Chain_Alert).toUpperCase() === "YES";
    const safeGrade = reading.Quality_Code === 0 || reading.Quality_Code === 1;
    const rowClass = alertYes ? "alert-row" : (safeGrade ? "safe-row" : "");
    const gradeColor = getGradeColor(reading.Quality_Code);

    return (
      `<tr class="${rowClass}">` +
      `<td>${formatDateTime(reading.Timestamp)}</td>` +
      `<td>${reading.Batch_ID || "--"}</td>` +
      `<td>${formatNumber(reading.Temperature_C, 1)} °C</td>` +
      `<td>${Number.isFinite(reading.Gas_ADC_Value) ? String(reading.Gas_ADC_Value) : "--"}</td>` +
      `<td><span class="grade-chip" style="background:${gradeColor};">${GRADE_SHORT_LABELS[reading.Quality_Code] || "Unknown"}</span></td>` +
      `<td><span class="alert-chip ${alertYes ? "yes" : "no"}">${alertYes ? "YES" : "NO"}</span></td>` +
      "</tr>"
    );
  }).join("");
}

function compareReadingsDesc(a, b) {
  const timeDiff = parseTimestamp(b.Timestamp) - parseTimestamp(a.Timestamp);
  if (timeDiff !== 0) return timeDiff;
  if (a._key === b._key) return 0;
  return a._key < b._key ? 1 : -1;
}

/* ========== normalizeReadings (ami) ========== */
function normalizeReadings(snapshotValue) {
  console.log("Données reçues de Firebase :", snapshotValue);
  if (!snapshotValue) return [];

  return Object.entries(snapshotValue)
    .map(([key, item]) => {
      const reading = item.data ? item.data : item;
      if (!reading || !reading.Timestamp) return null;

      return {
        _key: key,
        ...reading,
        Quality_Code: Number(reading.Quality_Code ?? 0),
        Temperature_C: Number(reading.Temperature_C ?? 0),
        Humidity_Percent: Number(reading.Humidity_Percent ?? 0),
        Gas_ADC_Value: Number(reading.Gas_ADC_Value ?? 0),
        Latitude: Number(reading.Latitude ?? 0),
        Longitude: Number(reading.Longitude ?? 0)
      };
    })
    .filter((r) => r !== null)
    .sort(compareReadingsDesc);
}

function rememberLatest(readings) {
  if (readings.length && readings[0]._key) {
    state.latestKnownKey = readings[0]._key;
  }
}

function setAllReadings(readings) {
  state.allReadings = readings.slice();
  rememberLatest(state.allReadings);
}

function upsertReading(reading) {
  if (!reading || !reading._key) return false;

  const existingIndex = state.allReadings.findIndex((item) => item._key === reading._key);

  if (existingIndex >= 0) {
    state.allReadings.splice(existingIndex, 1);
  }

  state.allReadings.push(reading);
  state.allReadings.sort(compareReadingsDesc);

  const previousLatestKey = state.latestKnownKey;
  rememberLatest(state.allReadings);
  return previousLatestKey !== state.latestKnownKey || existingIndex >= 0;
}

/* ========== ASYNC refresh (ami) ========== */
async function refreshDashboard(readings, syncedAt) {
    const latest = readings[0];
    updateBanner(latest);
    await updateKpis(latest, syncedAt);
    updateTemperatureChart(readings);
    updateGasChart(readings);
    updateGradeDistribution(readings);
    updateMap(latest);
    renderTable(readings);
}

async function applySnapshotValue(snapshotValue, syncedAt) {
    const readings = normalizeReadings(snapshotValue);
    setAllReadings(readings);
    await refreshDashboard(state.allReadings, syncedAt);
}

async function applyLatestSnapshotValue(snapshotValue, syncedAt) {
  const latestReadings = normalizeReadings(snapshotValue);
  if (!latestReadings.length) return;

  const didUpdate = upsertReading(latestReadings[0]);
  if (didUpdate) {
    await refreshDashboard(state.allReadings, syncedAt);
  }
}

async function pollReadings() {
  try {
    const response = await fetch(REST_READINGS_URL, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Polling failed with status ${response.status}`);
    }

    const snapshotValue = await response.json();
    const readings = normalizeReadings(snapshotValue);
    const latestKey = readings[0]?._key || "";

    if (!state.allReadings.length || (latestKey && latestKey !== state.latestKnownKey)) {
      setAllReadings(readings);
      refreshDashboard(state.allReadings, new Date());
    }
  } catch (error) {
    console.error("REST polling error:", error);
  }
}

function initializeRealtimeSync() {
  firebase.initializeApp(firebaseConfig);
  const database = firebase.database();
  const readingsRef = database.ref(DATA_PATH);
  const latestReadingRef = readingsRef.orderByKey().limitToLast(1);

  readingsRef.once("value")
    .then((snapshot) => {
      updateConnectionStatus(true);
      applySnapshotValue(snapshot.val(), new Date());
    })
    .catch((error) => {
      console.error("Firebase initial snapshot error:", error);
      pollReadings();
    });

  latestReadingRef.on("child_added", (snapshot) => {
    updateConnectionStatus(true);
    applyLatestSnapshotValue({ [snapshot.key]: snapshot.val() }, new Date());
  }, (error) => {
    console.error("Firebase latest reading child_added error:", error);
  });

  latestReadingRef.on("child_changed", (snapshot) => {
    updateConnectionStatus(true);
    applyLatestSnapshotValue({ [snapshot.key]: snapshot.val() }, new Date());
  }, (error) => {
    console.error("Firebase latest reading child_changed error:", error);
    updateConnectionStatus(false);
    elements.banner.className = "top-banner rejected";
    elements.bannerText.textContent = "Connection error - unable to read Firebase stream";
  });

  pollReadings();
  state.pollTimer = window.setInterval(pollReadings, POLL_INTERVAL_MS);
}

/* ========== EXPORT CSV (nouveau) ========== */
function exportTableToCSV() {
  const rows = state.allReadings.slice(0, 50);
  if (!rows.length) {
    alert("No data to export yet.");
    return;
  }

  const headers = ["Timestamp", "Batch ID", "Temperature (C)", "Humidity (%)", "Gas ADC", "Gas Voltage (V)", "Grade", "Alert", "Latitude", "Longitude"];
  const csvRows = [headers.join(",")];

  rows.forEach((r) => {
    const alertYes = String(r.Cold_Chain_Alert).toUpperCase() === "YES";
    csvRows.push([
      r.Timestamp,
      r.Batch_ID || "",
      r.Temperature_C,
      r.Humidity_Percent,
      r.Gas_ADC_Value,
      r.Gas_Voltage_V,
      GRADE_SHORT_LABELS[r.Quality_Code] || "",
      alertYes ? "YES" : "NO",
      r.Latitude,
      r.Longitude
    ].join(","));
  });

  const blob = new Blob([csvRows.join("\\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `fish-monitoring-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function initializeApp() {
  initializeCharts();
  initializeMap();

  try {
    initializeRealtimeSync();
  } catch (error) {
    console.error("Firebase initialization error:", error);
    updateConnectionStatus(false);
    elements.banner.className = "top-banner rejected";
    elements.bannerText.textContent = "Firebase initialization failed";
  }
}

initializeApp();

