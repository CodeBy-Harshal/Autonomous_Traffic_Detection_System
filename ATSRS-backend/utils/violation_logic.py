from datetime import datetime, timezone

# ------------------------------
# Violation logic
# ------------------------------
def check_violation(sign_id, vehicle_id, location, speed):
    """
    Pure violation logic — no DB writes
    Returns violation dict if violation occurs, else None
    """

    violation = None

    # Speed limit signs
    speed_limits = {
        0: 20, 1: 30, 2: 50, 3: 60, 4: 70,
        5: 80, 7: 100, 8: 120
    }

    if sign_id in speed_limits:
        limit = speed_limits[sign_id]
        if speed > limit:
            violation = {
                "sign_id": sign_id,
                "vehicle_id": vehicle_id,
                "location": location,
                "speed": speed,
                "violation_type": "Overspeeding",
                "severity": "High" if speed > limit + 20 else "Medium",
                "timestamp": datetime.now(timezone.utc)
            }

    elif sign_id == 17:  # No Entry
        violation = {
            "sign_id": sign_id,
            "vehicle_id": vehicle_id,
            "location": location,
            "speed": speed,
            "violation_type": "No Entry Violation",
            "severity": "Critical",
            "timestamp": datetime.now(timezone.utc)
        }

    elif sign_id == 14:  # Stop sign
        if speed > 5:
            violation = {
                "sign_id": sign_id,
                "vehicle_id": vehicle_id,
                "location": location,
                "speed": speed,
                "violation_type": "Failed to Stop",
                "severity": "High",
                "timestamp": datetime.now(timezone.utc)
            }

    return violation
