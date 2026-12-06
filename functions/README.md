# Firebase Functions for Joystie

This directory contains Firebase Cloud Functions for processing screenshots and extracting screen time data.

## Setup

1. Install dependencies:
```bash
cd functions
npm install
```

2. Build TypeScript:
```bash
npm run build
```

3. Set environment variables:
```bash
firebase functions:config:set google.api_key="YOUR_GOOGLE_API_KEY"
```

Or use `.env` file for local development (not recommended for production).

## Local Testing

Run the emulator:
```bash
npm run serve
```

This will start the Firebase emulator with functions support.

## Deployment

Deploy to Firebase:
```bash
npm run deploy
```

## Function: processScreenshot

Processes a screenshot image and extracts screen time data for a specific day.

### Input:
```json
{
  "imageData": "base64_encoded_image",
  "targetDay": "ראשון"
}
```

### Output:
```json
{
  "success": true,
  "day": "ראשון",
  "minutes": 203.1,
  "found": true,
  "metadata": {
    "scale_min_per_px": 1.15,
    "max_val_y": 240.0
  }
}
```

## Python processor

This function does not run Python. It POSTs the image to the Cloud Run service `process-screenshot` (`services/graph-telemetry`). The service URL is the secret `CLOUD_RUN_SERVICE_URL`.

Build and deploy steps are in `services/TODO.md`. Redeploy this function only when the function code changes, or when that URL changes.

## Notes

- Timeout is 540 seconds
- Memory is 512MiB (the function only forwards the request)

