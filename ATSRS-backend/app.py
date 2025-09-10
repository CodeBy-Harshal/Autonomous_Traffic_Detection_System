from flask import Flask, request, jsonify
from flask_cors import CORS
from keras.models import load_model
from PIL import Image
from psycopg2.extras import RealDictCursor

import numpy as np
import os
import datetime
import psycopg2
import io

import threading
import time

# Import violation logic (pure functions, no DB writes)
from utils.violation_logic import check_violation

app = Flask(__name__)
CORS(app)

# Load trained model
model = load_model('./model/traffic_classifier.h5')

# File upload settings
UPLOAD_FOLDER = 'static/uploads'
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# PostgreSQL connection
conn = psycopg2.connect(
    database="trafficdb",
    user="postgres",
    password="Hbk@2509",
    host="localhost",
    port="5432"
)
cursor = conn.cursor()

# Mapping class IDs to sign names
SIGN_NAMES = {
    0: "Speed Limit (20 km/h)", 1: "Speed Limit (30 km/h)", 2: "Speed Limit (50 km/h)",
    3: "Speed Limit (60 km/h)", 4: "Speed Limit (70 km/h)", 5: "Speed Limit (80 km/h)",
    6: "End of Speed Limit (80 km/h)", 7: "Speed Limit (100 km/h)", 8: "Speed Limit (120 km/h)",
    9: "No passing", 10: "No passing for vehicles over 3.5 tons", 11: "Right-of-way at intersection",
    12: "Priority road", 13: "Yield", 14: "Stop", 15: "No vehicles",
    16: "Vehicles over 3.5 tons prohibited", 17: "No entry", 18: "General caution",
    19: "Dangerous curve to the left", 20: "Dangerous curve to the right", 21: "Double curve",
    22: "Bumpy road", 23: "Slippery road", 24: "Road narrows on the right", 25: "Road work",
    26: "Traffic signals", 27: "Pedestrians", 28: "Children crossing", 29: "Bicycles crossing",
    30: "Beware of ice/snow", 31: "Wild animals crossing", 32: "End of all restrictions",
    33: "Turn right ahead", 34: "Turn left ahead", 35: "Ahead only", 36: "Go straight or right",
    37: "Go straight or left", 38: "Keep right", 39: "Keep left", 40: "Roundabout mandatory",
    41: "End of no passing", 42: "End of no passing by vehicles over 3.5 tons"
}



def delayed_violation_check(realtime_id):
    """Run violation check after 10 seconds delay"""
    time.sleep(10)
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id, sign_id, vehicle_id, location, speed, timestamp FROM realtime_signs WHERE id = %s", (realtime_id,))
            record = cur.fetchone()
            if not record:
                return

            _, sign_id, vehicle_id, location, speed, ts = record

            # Run violation logic
            violation = check_violation(sign_id, vehicle_id, location, speed)
            if not violation:
                return

            # Insert violation
            cur.execute(
                """INSERT INTO violations (sign_id, vehicle_id, location, speed, severity, violation_type, timestamp)
                   VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id""",
                (
                    violation["sign_id"], violation["vehicle_id"], violation["location"],
                    violation["speed"], violation["severity"], violation["violation_type"],
                    violation["timestamp"]
                )
            )
            vio_id = cur.fetchone()[0]
            conn.commit()
            print(f"✅ Violation logged (id={vio_id}) for vehicle {vehicle_id}")
    except Exception as e:
        conn.rollback()
        print("❌ Violation check error:", e)



# ------------------------------
# Predict route (Stage 1: Detection + Auto Violation after 10s)
# ------------------------------
@app.route('/predict', methods=['POST'])
def predict():
    if 'image' not in request.files:
        return jsonify({'error': 'No image provided'}), 400

    vehicle = request.form.get('vehicle', 'UNKNOWN').strip().upper()
    location = request.form.get('location', 'UNKNOWN')
    speed = float(request.form.get('simulated_speed', 0))
    file = request.files['image']

    try:
        # Process image
        image = Image.open(file).convert("RGB").resize((30, 30))
        image_np = np.expand_dims(np.array(image) / 255.0, axis=0)

        # Predict sign
        preds = model.predict(image_np)
        pred = int(np.argmax(preds, axis=1)[0])
        confidence = float(np.max(preds))
        sign_name = SIGN_NAMES.get(pred, f"Sign {pred}")

        # Log realtime detection
        now = datetime.datetime.utcnow()
        cursor.execute(
            """INSERT INTO realtime_signs (sign_id, vehicle_id, location, speed, timestamp)
               VALUES (%s, %s, %s, %s, %s) RETURNING id""",
            (pred, vehicle, location, speed, now)
        )
        realtime_id = cursor.fetchone()[0]
        conn.commit()

        # 🔹 Start background violation check (after 10s)
        threading.Thread(target=delayed_violation_check, args=(realtime_id,), daemon=True).start()

        # Immediate driver alert
        alert_message = f"⚠️ {sign_name} ahead. Please follow traffic rules."

        return jsonify({
            'prediction': pred,
            'sign_name': sign_name,
            'confidence': confidence,
            'vehicle': vehicle,
            'location': location,
            'speed': speed,
            'realtime_id': realtime_id,
            'alert': alert_message
        })
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    

# ------------------------------
# Get latest alerts (from realtime_signs)
# ------------------------------
@app.route('/alerts/<vehicle_id>', methods=['GET'])
def get_alerts(vehicle_id):
    try:
        cursor.execute("""
            SELECT id, sign_id, vehicle_id, location, speed, timestamp
            FROM realtime_signs
            WHERE vehicle_id = %s
            ORDER BY timestamp DESC
            LIMIT 5
        """, (vehicle_id,))
        rows = cursor.fetchall()

        alerts = []
        for row in rows:
            id, sign_id, vehicle_id, location, speed, ts = row
            alerts.append({
                "id": id,
                "sign_id": sign_id,
                "sign_name": SIGN_NAMES.get(sign_id, f"Sign {sign_id}"),
                "vehicle_id": vehicle_id,
                "location": location,
                "speed": speed,
                "timestamp": ts
            })
        return jsonify(alerts)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ------------------------------
# Stage 2: Violation Check (after delay)
# ------------------------------
@app.route('/check-violation/<int:realtime_id>', methods=['POST'])
def check_violation_route(realtime_id):
    try:
        cursor.execute("SELECT id, sign_id, vehicle_id, location, speed, timestamp FROM realtime_signs WHERE id = %s", (realtime_id,))
        record = cursor.fetchone()
        if not record:
            return jsonify({'error': 'Realtime record not found'}), 404

        _, sign_id, vehicle_id, location, speed, ts = record

        # Run violation logic
        violation = check_violation(sign_id, vehicle_id, location, speed)
        if not violation:
            return jsonify({'message': 'No violation detected'})

        # Insert violation
        cursor.execute(
            """INSERT INTO violations (sign_id, vehicle_id, location, speed, severity, violation_type, timestamp)
               VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id""",
            (
                violation["sign_id"], violation["vehicle_id"], violation["location"],
                violation["speed"], violation["severity"], violation["violation_type"],
                violation["timestamp"]
            )
        )
        vio_id = cursor.fetchone()[0]
        conn.commit()

        return jsonify({**violation, "id": vio_id})
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500

# ------------------------------
# Violations list
# ------------------------------
@app.route('/violations', methods=['GET'])
def get_violations():
    with conn.cursor() as cur:
        cur.execute("""
            SELECT id, sign_id, timestamp, location, vehicle_id, severity, violation_type, speed
            FROM violations
            ORDER BY timestamp DESC, id DESC
        """)
        rows = cur.fetchall()
    
    result = []
    for row in rows:
        id, sign_id, timestamp, location, vehicle_id, severity, violation_type, speed = row
        sign_name = SIGN_NAMES.get(sign_id, f"Sign {sign_id}")
        result.append({
            "id": id, "vehicle_id": vehicle_id, "sign_id": sign_id,
            "sign_name": sign_name, "severity": severity,
            "violation_type": violation_type, "speed": speed,
            "timestamp": timestamp, "location": location
        })
    return jsonify(result)


# ------------------------------
# Driver score
# ------------------------------
@app.route('/score/<vehicle_id>', methods=['GET'])
def get_score(vehicle_id):
    cursor.execute("SELECT COUNT(*) FROM violations WHERE vehicle_id = %s", (vehicle_id,))
    count = cursor.fetchone()[0]

    if count == 0: score = 100
    elif count <= 2: score = 90
    elif count <= 5: score = 75
    elif count <= 9: score = 50
    else: score = 25

    return jsonify({"vehicle_id": vehicle_id, "violation_count": count, "score": score})

# ------------------------------
# Top risky drivers
# ------------------------------
@app.route('/top-risky', methods=['GET'])
def top_risky_drivers():
    cursor.execute("""
        SELECT vehicle_id, COUNT(*) as total
        FROM violations
        WHERE vehicle_id IS NOT NULL AND vehicle_id != 'UNKNOWN'
        GROUP BY vehicle_id
        ORDER BY total DESC
        LIMIT 5
    """)
    rows = cursor.fetchall()
    result = []
    for rank, row in enumerate(rows, start=1):
        vehicle_id, total = row
        if total == 0: status = "Perfect"
        elif total <= 2: status = "Safe"
        elif total <= 5: status = "Moderate"
        elif total <= 9: status = "Risky"
        else: status = "High-Risk"
        result.append({"rank": rank, "vehicle_id": vehicle_id, "violations": total, "status": status})
    return jsonify(result)

# ------------------------------
# Analytics (with default date range)
# ------------------------------
@app.route('/analytics', methods=['GET'])
def get_analytics():
    try:
        start_date = request.args.get('start')
        end_date = request.args.get('end')

        if not start_date or not end_date:
            end_dt = datetime.datetime.utcnow()
            start_dt = end_dt - datetime.timedelta(days=30)
        else:
            start_dt = datetime.datetime.fromisoformat(start_date.replace('Z', '+00:00'))
            end_dt = datetime.datetime.fromisoformat(end_date.replace('Z', '+00:00'))

        params = [start_dt, end_dt]
        where_clause = "timestamp BETWEEN %s AND %s"

        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(f"""
                SELECT to_char(DATE(timestamp), 'YYYY-MM-DD') as day, COUNT(*) as violations
                FROM violations WHERE {where_clause}
                GROUP BY DATE(timestamp) ORDER BY DATE(timestamp)
            """, tuple(params))
            violations_by_day = cur.fetchall()

            cur.execute(f"""
                SELECT sign_id, COUNT(*) as count
                FROM violations WHERE {where_clause}
                GROUP BY sign_id ORDER BY count DESC LIMIT 5
            """, tuple(params))
            sign_distribution = [
                {'sign': SIGN_NAMES.get(row['sign_id'], 'Unknown'), 'count': row['count']}
                for row in cur.fetchall()
            ]

            cur.execute(f"""
                SELECT location, COUNT(*) as violations
                FROM violations WHERE {where_clause}
                AND location IS NOT NULL AND location != 'UNKNOWN'
                GROUP BY location ORDER BY violations DESC LIMIT 5
            """, tuple(params))
            location_hotspots = cur.fetchall()

            cur.execute(f"""
                SELECT EXTRACT(HOUR FROM timestamp)::int as hour, COUNT(*) as violations
                FROM violations WHERE {where_clause}
                GROUP BY EXTRACT(HOUR FROM timestamp) ORDER BY hour
            """, tuple(params))
            time_patterns = [{'hour': f"{int(row['hour']):02d}:00", 'violations': row['violations']}
                             for row in cur.fetchall()]

            cur.execute(f"""
                SELECT vehicle_id, COUNT(*) as count
                FROM violations WHERE {where_clause}
                AND vehicle_id IS NOT NULL AND vehicle_id != 'UNKNOWN'
                GROUP BY vehicle_id ORDER BY count DESC LIMIT 5
            """, tuple(params))
            risky_drivers = cur.fetchall()

        return jsonify({
            'violationsByDay': violations_by_day,
            'signDistribution': sign_distribution,
            'locationHotspots': location_hotspots,
            'timePatterns': time_patterns,
            'riskyDrivers': risky_drivers
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ------------------------------
# Run app
# ------------------------------
if __name__ == '__main__':
    app.run(debug=True)
