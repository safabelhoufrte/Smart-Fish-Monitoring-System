
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <DHT.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <time.h>

// ── Pins ──
#define DHT_PIN     13
#define DHT_TYPE    DHT22
#define GAS_PIN     34
#define LED_GREEN   25
#define LED_RED     26
#define BUZZER_PIN  27

// ── WiFi ──
#define WIFI_SSID     "Wokwi-GUEST"
#define WIFI_PASSWORD ""

// ── Firebase URL ──
#define SERVER_URL "https://smart-fish-monitoring-default-rtdb.firebaseio.com/readings.json"

// ── GPS (Agadir port — simulated) ──
#define LATITUDE   30.4278
#define LONGITUDE  -9.5981
#define BATCH_ID   "BATCH-001"

// ── Reading counter ──
int readingNumber = 0;

// ── Objects ──
DHT dht(DHT_PIN, DHT_TYPE);
LiquidCrystal_I2C lcd(0x27, 16, 2);

// ── Get real timestamp from NTP ──
String getTimestamp() {
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo)) {
    // Fallback if NTP not synced yet
    char fallback[25];
    sprintf(fallback, "2026-04-29T%02d:%02d:%02d",
            6 + (readingNumber * 10 / 3600),
            (readingNumber * 10 % 3600) / 60,
            (readingNumber * 10) % 60);
    return String(fallback);
  }
  char ts[25];
  strftime(ts, sizeof(ts), "%Y-%m-%dT%H:%M:%S", &timeinfo);
  return String(ts);
}

// ── Quality Code ──
int getQualityCode(String grade) {
  if (grade == "A-Fresh")    return 0;
  if (grade == "B-Good")     return 1;
  if (grade == "C-Degraded") return 2;
  return 3;
}

// ── Quality Label ──
String getQualityLabel(String grade) {
  if (grade == "A-Fresh")    return "Grade A - Fresh";
  if (grade == "B-Good")     return "Grade B - Good";
  if (grade == "C-Degraded") return "Grade C - Degraded";
  return "Rejected - Spoiled";
}

// ── Buzzer ──
void beep(int times) {
  for (int i = 0; i < times; i++) {
    digitalWrite(BUZZER_PIN, HIGH);
    delay(200);
    digitalWrite(BUZZER_PIN, LOW);
    delay(200);
  }
}

// ── LEDs + Buzzer ──
void setAlert(bool alert, String grade) {
  if (!alert) {
    digitalWrite(LED_GREEN,  HIGH);
    digitalWrite(LED_RED,    LOW);
    digitalWrite(BUZZER_PIN, LOW);
  } else if (grade == "C-Degraded") {
    digitalWrite(LED_GREEN, LOW);
    digitalWrite(LED_RED,   HIGH);
    beep(2);
  } else {
    digitalWrite(LED_GREEN, LOW);
    for (int i = 0; i < 3; i++) {
      digitalWrite(LED_RED, HIGH); delay(100);
      digitalWrite(LED_RED, LOW);  delay(100);
    }
    beep(5);
  }
}

void setup() {
  pinMode(LED_GREEN,  OUTPUT);
  pinMode(LED_RED,    OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(LED_GREEN,  LOW);
  digitalWrite(LED_RED,    LOW);
  digitalWrite(BUZZER_PIN, LOW);

  Wire.begin(21, 22);
  dht.begin();
  lcd.init();
  lcd.backlight();

  // ── Startup ──
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("Fish Monitor");
  lcd.setCursor(0, 1);
  lcd.print("Agadir Port v1.0");
  digitalWrite(LED_GREEN, HIGH);
  digitalWrite(LED_RED,   HIGH);
  beep(1);
  delay(1500);
  digitalWrite(LED_GREEN, LOW);
  digitalWrite(LED_RED,   LOW);

  // ── Connect WiFi ──
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("Connecting WiFi");
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int tries = 0;
  while (WiFi.status() != WL_CONNECTED && tries < 20) {
    delay(500);
    tries++;
    lcd.setCursor(tries % 16, 1);
    lcd.print(".");
  }

  lcd.clear();
  if (WiFi.status() == WL_CONNECTED) {
    lcd.setCursor(0, 0);
    lcd.print("WiFi Connected!");
    lcd.setCursor(0, 1);
    lcd.print(WiFi.localIP());
    digitalWrite(LED_GREEN, HIGH);
    beep(1);
    delay(2000);
    digitalWrite(LED_GREEN, LOW);

    // ── Sync real time via NTP ──
    configTime(0, 0, "pool.ntp.org", "time.nist.gov");
    lcd.clear();
    lcd.setCursor(0, 0);
    lcd.print("Syncing time...");
    struct tm timeinfo;
    int attempts = 0;
    while (!getLocalTime(&timeinfo) && attempts < 10) {
      delay(500);
      attempts++;
      lcd.setCursor(attempts % 16, 1);
      lcd.print(".");
    }
    lcd.clear();
    lcd.setCursor(0, 0);
    if (getLocalTime(&timeinfo)) {
      lcd.print("Time synced!");
      lcd.setCursor(0, 1);
      char timeStr[16];
      strftime(timeStr, sizeof(timeStr), "%H:%M:%S", &timeinfo);
      lcd.print(timeStr);
    } else {
      lcd.print("Time sync fail");
      lcd.setCursor(0, 1);
      lcd.print("Using fallback");
    }
    delay(1500);

  } else {
    lcd.setCursor(0, 0);
    lcd.print("WiFi FAILED!");
    lcd.setCursor(0, 1);
    lcd.print("Check connection");
    digitalWrite(LED_RED, HIGH);
    beep(3);
    delay(2000);
    digitalWrite(LED_RED, LOW);
  }
}

void loop() {
  // ── Read sensors ──
  float temp = dht.readTemperature();
  float hum  = dht.readHumidity();
  int   gas  = analogRead(GAS_PIN);
  float gasV = round(gas * 3.3 / 4095.0 * 1000.0) / 1000.0;

  // ── Validate ──
  if (isnan(temp) || isnan(hum)) {
    lcd.clear();
    lcd.setCursor(0, 0);
    lcd.print("Sensor ERROR!");
    lcd.setCursor(0, 1);
    lcd.print("Check DHT22");
    digitalWrite(LED_RED, HIGH);
    beep(2);
    digitalWrite(LED_RED, LOW);
    delay(3000);
    return;
  }

  // ── Grade logic ──
  String grade;
  bool   alert = false;

  if      (temp <= 4.0  && gas <= 500)  { grade = "A-Fresh";    alert = false; }
  else if (temp <= 8.0  && gas <= 1500) { grade = "B-Good";     alert = false; }
  else if (temp <= 15.0 && gas <= 2800) { grade = "C-Degraded"; alert = true;  }
  else                                  { grade = "REJECTED";    alert = true;  }

  int    qualityCode  = getQualityCode(grade);
  String qualityLabel = getQualityLabel(grade);
  String timestamp    = getTimestamp();

  // ── LEDs + Buzzer ──
  setAlert(alert, grade);

  // ── LCD ──
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("T:");
  lcd.print(temp, 1);
  lcd.print("C H:");
  lcd.print(hum, 0);
  lcd.print("%");

  lcd.setCursor(0, 1);
  lcd.print(alert ? "!" : " ");
  lcd.print("G:");
  lcd.print(gas);
  lcd.print(" ");
  lcd.print(grade);

  delay(2000);

  // ── Send to Firebase ──
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(SERVER_URL);
    http.addHeader("Content-Type", "application/json");

    StaticJsonDocument<300> doc;
    doc["Timestamp"]        = timestamp;
    doc["Batch_ID"]         = BATCH_ID;
    doc["Temperature_C"]    = temp;
    doc["Humidity_Percent"] = hum;
    doc["Gas_ADC_Value"]    = gas;
    doc["Gas_Voltage_V"]    = gasV;
    doc["Latitude"]         = LATITUDE;
    doc["Longitude"]        = LONGITUDE;
    doc["Cold_Chain_Alert"] = alert ? "YES" : "NO";
    doc["Quality_Label"]    = qualityLabel;
    doc["Quality_Code"]     = qualityCode;

    String payload;
    serializeJson(doc, payload);

    int responseCode = http.POST(payload);

    // ── LCD feedback ──
    lcd.clear();
    lcd.setCursor(0, 0);
    lcd.print("T:");
    lcd.print(temp, 1);
    lcd.print("C H:");
    lcd.print(hum, 0);
    lcd.print("%");

    lcd.setCursor(0, 1);
    if (responseCode > 0) {
      lcd.print("Sent #");
      lcd.print(readingNumber);
      lcd.print(" OK!");
      digitalWrite(LED_GREEN, HIGH);
      delay(500);
      digitalWrite(LED_GREEN, LOW);
    } else {
      lcd.print("Firebase FAIL!");
      digitalWrite(LED_RED, HIGH);
      delay(500);
      digitalWrite(LED_RED, LOW);
    }

    http.end();
    readingNumber++;
    delay(2000);
  }

  // ── Wait 5 seconds ──
  delay(5000);
}
