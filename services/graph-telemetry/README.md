# Screenshot processor

Cloud Run service `process-screenshot`. Flask (`main.py`) imports `GraphTelemetryService` and exposes:

- `POST /` — weekly screen-time read (Firebase callable body)
- `GET /health`

`GOOGLE_API_KEY` comes from the Cloud Run service environment. The Firebase function reads the service URL from `CLOUD_RUN_SERVICE_URL`.

Run and deploy commands: [services/TODO.md](../TODO.md).
