"""
HTTP entry for the screenshot processor.
Cloud Run service name: process-screenshot
"""
import base64
import os
import sys
import tempfile
import traceback

from flask import Flask, jsonify, request
from flask_cors import CORS

from graph_telemetry_service import GraphTelemetryService

app = Flask(__name__)
CORS(app)

GOOGLE_API_KEY = os.environ.get("GOOGLE_API_KEY", "")
service = GraphTelemetryService(GOOGLE_API_KEY)

print(f"Screenshot service initialized (API key: {'set' if GOOGLE_API_KEY else 'not set'})")


@app.route("/", methods=["POST"])
def process_screenshot():
    """
    Body (Firebase Functions wrapper or direct):
    { "data": { "imageData": "<base64>", "targetDay": "weekly" } }
    """
    try:
        request_data = request.get_json()
        if not request_data:
            return jsonify({"success": False, "error": "Missing request body"}), 400

        data = request_data["data"] if "data" in request_data else request_data
        image_data = data.get("imageData")
        target_day = data.get("targetDay")

        if not image_data:
            return jsonify({
                "success": False,
                "error": "Missing required parameter: imageData",
            }), 400

        print(f"[screenshot] Processing weekly (targetDay ignored: {target_day})")

        try:
            if "," in image_data:
                image_data = image_data.split(",", 1)[1]
            image_bytes = base64.b64decode(image_data)
        except Exception as exc:
            return jsonify({
                "success": False,
                "error": f"Invalid image data format: {exc}",
            }), 400

        with tempfile.NamedTemporaryFile(delete=False, suffix=".jpeg") as tmp_file:
            tmp_file.write(image_bytes)
            temp_path = tmp_file.name

        try:
            result = service.process_week(temp_path)
            if result.get("error"):
                return jsonify({
                    "success": False,
                    "minutes": 0,
                    "found": False,
                    "minutes_per_day": {},
                    "error": result["error"],
                })
            return jsonify({
                "success": True,
                "minutes": result.get("screen_time_minutes", 0),
                "found": bool(result.get("minutes_per_day")),
                "minutes_per_day": result.get("minutes_per_day", {}),
                "manual_review_required": result.get("manual_review_required", False),
                "metadata": {
                    "scale_min_per_px": result.get("scale_factor", 0),
                    "max_val_y": result.get("raw_max_value", 0),
                },
            })
        finally:
            try:
                os.unlink(temp_path)
            except OSError as exc:
                print(f"[screenshot] Warning: could not delete temp file: {exc}")
    except Exception as exc:
        print(f"[screenshot] Error: {exc}")
        traceback.print_exc()
        return jsonify({"success": False, "error": str(exc)}), 500


@app.route("/health", methods=["GET"])
def health_check():
    return jsonify({
        "status": "ok",
        "service": "graph-telemetry-processor",
        "python_version": sys.version,
    }), 200


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    print(f"Starting screenshot service on port {port}")
    app.run(host="0.0.0.0", port=port, debug=False)
