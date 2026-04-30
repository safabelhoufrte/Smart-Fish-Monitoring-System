# Wokwi Simulation

## Live Simulation Link
> Open this link to run the ESP32 simulation directly in your browser:
[▶ Run FreshFish Simulation on Wokwi]([https://wokwi.com/projects/YOUR-PROJECT-ID](https://wokwi.com/projects/462506259615649793))

## How to Run
1. Click the link above
2. Press the green Play button ▶
3. Watch the LCD display live sensor readings
4. Rotate the potentiometer to simulate gas levels changing
5. Watch grades change: A-Fresh → B-Good → C-Degraded → REJECTED

## What the Simulation Does
- ESP32 reads DHT22 (temperature + humidity)
- Potentiometer simulates MQ-136 gas sensor (ammonia)
- LCD displays live readings and fish quality grade
- Green LED = fish OK / Red LED + Buzzer = alert
- Connects to Wokwi-GUEST WiFi
- Sends JSON data to Firebase every 5 seconds

## Firebase Live Data
URL: https://smart-fish-monitoring-default-rtdb.firebaseio.com/readings.json
