# Calypso Flight Checklist

The language of a UAV pilot's checks before and after each flight, and the log those checks produce.

## Language

**Flight**:
One takeoff to one landing by one aircraft. Taking off again after a battery swap is a new flight, even when it continues the same survey.
_Avoid_: Mission, sortie, session

**Flight ID**:
The name of one flight: the aircraft's code, the local date, and that aircraft's flight number for the day (for example E400-261220-02).
_Avoid_: Mission ID, flight number (that is only the last part)

**Build Profile**:
A named custom multirotor: its name, its own 4-character code, and which optional gear it carries.
_Avoid_: Config, preset, vehicle type

**Entry**:
The record made by one Save of a flight's pre-flight or post-flight checks. Saving again after a change makes another entry; the latest one is current.
_Avoid_: Log, record, row

**Log Sheet**:
The Google Sheet that holds one pilot's entries. Each pilot has their own.
_Avoid_: Database, shared log, spreadsheet

**Soak**:
The wait of at least 10 minutes that brings the payload sensor to ambient temperature before calibration.
_Avoid_: Warm-up, cooldown

**Calibration**:
Referencing the payload sensor against the black box once the soak is complete. One calibration can serve several flights.
_Avoid_: Sensor check (that is the aircraft's own gyro, accelerometer and compass check)

## Relationships

- A **Flight** has exactly one **Flight ID**
- A **Build Profile**'s code is the first part of its **Flight IDs**, so it is fixed once a flight has used it
- A **Flight** has one or more pre-flight **Entries** and one or more post-flight **Entries** when fully logged
- A **Calibration** follows one **Soak** and covers one or more **Flights**
