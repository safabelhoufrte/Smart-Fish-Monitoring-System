# Circuit Schematic

## Components Used
| Component | Pin | Purpose |
|---|---|---|
| ESP32 DevKit v1 | — | Main microcontroller |
| DHT22 | D13 | Temperature + Humidity |
| Potentiometer | D34 | Gas sensor simulation (MQ-136) |
| LCD 1602 I2C | D21 (SDA), D22 (SCL) | Live display |
| Green LED | D25 | Quality OK indicator |
| Red LED | D26 | Alert indicator |
| Buzzer | D27 | Audible alert |

## Pin Summary
| ESP32 Pin | Connected To |
|---|---|
| D13 | DHT22 Data |
| D34 | Potentiometer SIG |
| D21 | LCD SDA |
| D22 | LCD SCL |
| D25 | Green LED (+) |
| D26 | Red LED (+) |
| D27 | Buzzer (+) |
| 3V3 | All VCC |
| GND | All GND |
