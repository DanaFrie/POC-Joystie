# Selfie blending

Cloud Run service `generate-selfie`. Separate image from `process-screenshot`.

`main.py` (FastAPI) exposes:

- `GET /health`
- `POST /generate-selfie` — multipart (`parent_image`, `child_image`, genders)
- `POST /generate-selfie-json` — JSON + base64 (Firebase callable or browser direct)

Output is PNG bytes in the response. Nothing is stored on the server.

| Variable | Required | Notes |
|----------|----------|--------|
| `GOOGLE_API_KEY` | yes | Gemini key |
| `BACKGROUND_IMAGE_PATH` | no | Image bundles `/app/assets/castle-dori-selfie.webp` |
| `ASSETS_BUCKET_NAME` | no | Optional GCS override for the background |
| `SELFIE_MODEL_NAME` | no | Default `gemini-3.1-flash-image` |
| `CORS_ALLOW_ORIGINS` | no | Comma-separated origins for browser calls (default `*`) |

The callable reads the service URL from `CLOUD_RUN_SELFIE_SERVICE_URL`. That secret is separate from `CLOUD_RUN_SERVICE_URL`.

Run and deploy commands: [services/TODO.md](../TODO.md).
