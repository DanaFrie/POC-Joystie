# TODO — you run this

Folder move only. Nothing was deployed. Cloud Run keeps serving the current revisions until you build and deploy.

Service names, HTTP paths, and Firebase secrets stay the same. Skip a Functions redeploy unless a command below prints a new URL.

Run every command from the repo root.

`npm run deploy:cloud-run:intgr` and `npm run deploy:cloud-run:prod` build and deploy both `process-screenshot` and `generate-selfie`. They do not change `GOOGLE_API_KEY`. Redeploy functions only if a printed URL differs from the secret.

## Local — selfie

- [ ] Set the key, then start the service (hot reload on `services/selfie/main.py`):

```powershell
$env:GOOGLE_API_KEY = "your-gemini-key"
npm run selfie:service
```

- [ ] Health: `GET http://127.0.0.1:8081/health`
- [ ] In `.env.local`: `NEXT_PUBLIC_SELFIE_SERVICE_URL=http://127.0.0.1:8081`
- [ ] Restart `npm run dev`. Open `/onboarding/child` and run Mission 3.
- [ ] Remove that env var to send the browser back through the Firebase callable to deployed Cloud Run.

## Local — screenshot OCR

The app does not call this process. Ops goes through the Firebase callable, which calls deployed Cloud Run. This is only a local check of the same entrypoint.

- [ ] Python 3.11:

```powershell
$env:GOOGLE_API_KEY = "your-gemini-key"
py -3.11 -m pip install -r services/graph-telemetry/requirements.txt
py -3.11 services/graph-telemetry/main.py
```

- [ ] Health: `GET http://127.0.0.1:8080/health`

Docker equivalent:

```powershell
docker build -f services/graph-telemetry/Dockerfile -t graph-telemetry .
docker run --rm -p 8080:8080 -e GOOGLE_API_KEY=your-key graph-telemetry
```

## Deploy — integration `joystie-poc`

- [ ] `npm run deploy:cloud-run:intgr`
- [ ] Open each printed `/health` URL
- [ ] If a URL changed, set the matching secret, then `npm run deploy:functions:intgr`
  - `process-screenshot` → `CLOUD_RUN_SERVICE_URL`
  - `generate-selfie` → `CLOUD_RUN_SELFIE_SERVICE_URL`

## Deploy — production `joystie-poc-prod`

- [ ] `npm run deploy:cloud-run:prod`
- [ ] Open each printed `/health` URL
- [ ] If a URL changed, set the matching secret on `prod`, then `npm run deploy:functions:prod`
