# CardCom billing

Joystie charges the saved card each month. CardCom hosts the first payment (`ChargeAndCreateToken`, ₪45 or ₪270) and one-off sessions (`ChargeOnly`, ₪260). Do not create an הוראת קבע record in the CardCom console. A standing order there would charge again on top of the daily token charge.

There is no 30-day trial. Legacy `trialing` documents stay valid until `trialEndsAt`.

## What you change in CardCom and Firebase

Do this yourself. The app does not deploy these.

1. Ask CardCom to enable the Tokens model and a terminal that can charge a token without CVV.
2. Ask whether the terminal type is הוראת קבע. Only then set the secret below to `true`. Otherwise set it to `false`. `IsAutoRecurringPayment` does not create a standing order.
3. Keep Low Profile. Leave Documents off until the accountant confirms the receipt type.
4. Do not create הוראת קבע products in the console.
5. Webhook URL Cardcom stores is `{SERVICE_FUNCTION_BASE_URL}/api/cardcom/webhook` (`https://joystie.com/api/cardcom/webhook` on prod, `https://intgr.joystie.com/api/cardcom/webhook` on intgr). The app forwards that POST to the Cloud Function. Do not register the `cloudfunctions.net` host with Cardcom.
6. Redirects stay `/dashboard/subscription/pay/success` and `/dashboard/subscription/pay/failed`.
7. intgr can stay on the test terminal. Real charges use the production terminal on `joystie-poc-prod` only.

```bash
firebase use intgr
firebase functions:secrets:set CARDCOM_RECURRING_TERMINAL
# paste false, or true only after CardCom confirms מסוף הוראת קבע

firebase deploy --only firestore:rules,firestore:indexes
firebase deploy --only functions:createCardcomSubscriptionCheckout,functions:cardcomWebhook,functions:cancelSubscription,functions:setDoriAddon,functions:createCardUpdateCheckout,functions:buyPersonalSession,functions:redeemPromoCode,functions:scheduledBillingRenewals,functions:deleteMyAccount
```

Promotion codes are added in `functions/src/billing/cardcom/promoCodes.ts`, then the `redeemPromoCode` function is deployed again. The list starts empty.

TODO(code-review): after one successful intgr checkout, delete the old trial function. Prod stays until intgr is correct.

```bash
firebase functions:delete createCardcomTrialCheckout
```

Firestore indexes required before the daily job can query due charges:

- `users`: `subscription.status` + `subscription.nextChargeAt`
- `users`: `subscription.status` + `subscription.promoExpiresOn`

Archive collections are server-only. `npm run archive-user -- <userId>` moves the parent and related documents. It stops if `users_archive/<userId>` already exists.

## Previous trial gate

The notes below describe the old token-only trial and the secret / IAM setup that is still required.

## Secrets (Firebase Functions)

```bash
firebase use intgr
firebase functions:secrets:set CARDCOM_TERMINAL_NUMBER
firebase functions:secrets:set CARDCOM_API_NAME
firebase functions:secrets:set CARDCOM_API_PASSWORD
firebase functions:secrets:set SERVICE_FUNCTION_BASE_URL
```

| Secret | Source (Cardcom console) | Example |
|--------|--------------------------|---------|
| `CARDCOM_TERMINAL_NUMBER` | Terminal / מסוף (numeric) | `1000` |
| `CARDCOM_API_NAME` | API user name | from Low Profile + API subscription |
| `CARDCOM_API_PASSWORD` | API password | from Low Profile + API subscription |
| `SERVICE_FUNCTION_BASE_URL` | **Your public app URL** (homepage Cardcom + redirect base) | `https://intgr.joystie.com` or ngrok URL for local webhook testing |

`SERVICE_FUNCTION_BASE_URL` must match the domain Cardcom redirects to after checkout. For local dev, use a tunnel (ngrok / Cloudflare) — Cardcom cannot POST webhooks to `localhost`.

### Set each secret (interactive — paste value when prompted)

```bash
firebase use intgr
echo "Paste terminal number when prompted:"
firebase functions:secrets:set CARDCOM_TERMINAL_NUMBER
echo "Paste API name when prompted:"
firebase functions:secrets:set CARDCOM_API_NAME
echo "Paste API password when prompted:"
firebase functions:secrets:set CARDCOM_API_PASSWORD
echo "Paste public app URL (no trailing slash) when prompted:"
firebase functions:secrets:set SERVICE_FUNCTION_BASE_URL
```

## Cardcom console — homepage / redirect URLs

In the Cardcom merchant console, set the **site homepage** (and allowed redirect domain if required) to the same host as `SERVICE_FUNCTION_BASE_URL`.

After checkout, Cardcom redirects the parent to:

| Outcome | URL |
|---------|-----|
| Success | `{SERVICE_FUNCTION_BASE_URL}/dashboard/subscription/pay/success` |
| Failure | `{SERVICE_FUNCTION_BASE_URL}/dashboard/subscription/pay/failed` |

**Do not rely on redirect alone** — unlock is driven by the server webhook + `GetLpResult`.

## Webhook

Cardcom server-to-server POST goes to the **official app host**, not the Cloud Functions project host:

| Environment | URL Cardcom calls |
|-------------|-------------------|
| prod | `https://joystie.com/api/cardcom/webhook` |
| intgr | `https://intgr.joystie.com/api/cardcom/webhook` |

The host is `SERVICE_FUNCTION_BASE_URL`. Each `Create` call also sends that URL as `WebHookUrl`.

`src/app/api/cardcom/webhook` forwards the raw body to `cardcomWebhook` in `us-central1`. Billing, `GetLpResult`, and the token write stay in that function. The function must stay publicly invokable, because the forwarder calls it. Cardcom itself never sees `cloudfunctions.net` or the project id.

## Callable

| Function | Role |
|----------|------|
| `createCardcomSubscriptionCheckout` | Hosted `ChargeAndCreateToken` for month 1 (₪45 or ₪270) |
| `cardcomWebhook` | On success → `active` and a stored token; card updates only replace the token |
| `scheduledBillingRenewals` | Daily token charge in Asia/Jerusalem |

Client: `src/lib/api/billing.ts` → `createCardcomSubscriptionCheckout({ plan })`.

## Manual test (frontend)

Requires a logged-in parent. Open the subscription gate on the real dashboard:

`/dashboard?subscription=1`

1. Pick annual / monthly plan  
2. Tap **התחלת 30 ימים ניסיון בחינם**  
3. Redirect to Cardcom hosted card form  
4. Return to success or failure routes above  

## Firestore (`users/{uid}.subscription`)

| Field | Meaning |
|-------|---------|
| `status` | `checkout_pending` → `trialing` / `payment_failed` |
| `plan` | `annual` \| `monthly` |
| `trialEndsAt` | ISO end of 30-day trial (set at checkout, kept after webhook) |
| `lowProfileId` | Cardcom LowProfile id |
| `hasStoredToken` | `true` when charge token saved (see `billing_tokens`) |
| `cardLast4` | Last 4 digits for UI only |

## `billing_tokens/{uid}` (server-only)

Written by `cardcomWebhook` on success. **Not readable from the client** — use Admin SDK in a future scheduled charge function.

| Field | Meaning |
|-------|---------|
| `token` | Cardcom token GUID — pass to Step 3 charge API |
| `tokenExDate` | `YYYYMMDD` token expiry |
| `cardMonth` / `cardYear` | Card expiry |
| `tokenApprovalNumber` | J5 approval code (if ever using hold + capture) |
| `last4` | Last 4 digits |
| `lowProfileId` | Source checkout deal |

Top-level `challengeUnlocked: true` after successful webhook.

## Deploy (intgr)

```bash
npm run build
cd functions && npm run build && cd ..
firebase deploy --only functions:createCardcomSubscriptionCheckout,functions:cardcomWebhook,functions:scheduledBillingRenewals
```

## Troubleshooting

### Browser: CORS / `FirebaseError: internal` on localhost

Callable endpoints need Cloud Run **`roles/run.invoker` for `allUsers`** so the browser OPTIONS preflight succeeds. Handlers set `invoker: 'public'`; redeploy after code changes.

If deploy logs **org policy** / `Failed to set invoker`, your GCP project blocks public Cloud Run access. Until an org admin fixes that, **localhost cannot call deployed functions** (CORS 403).

### `cardcomWebhook` returns 500 — `PERMISSION_DENIED` on Firestore

The default Compute service account (`…-compute@developer.gserviceaccount.com`) cannot read/write Firestore. Billing functions must run as the Firebase Admin SDK service account:

`firebase-adminsdk-fbsvc@joystie-poc.iam.gserviceaccount.com`

Code sets `serviceAccount: getServiceAccount()` on `createCardcomTrialCheckout` and `cardcomWebhook`. Redeploy both after pulling.

If it still fails, grant Firestore access explicitly:

```bash
gcloud projects add-iam-policy-binding joystie-poc \
  --member="serviceAccount:firebase-adminsdk-fbsvc@joystie-poc.iam.gserviceaccount.com" \
  --role="roles/datastore.user"
```

Then run a **new** checkout — Cardcom will not replay old webhooks reliably.

**Option A — org admin (production + localhost):**

```bash
gcloud run services add-iam-policy-binding createcardcomtrialcheckout \
  --region=us-central1 \
  --project=joystie-poc \
  --member="allUsers" \
  --role="roles/run.invoker"
```

Same for `cardcomwebhook` if webhooks should receive Cardcom POSTs.

**Option B — Functions emulator (local dev only):**

1. In `.env.local`: `NEXT_PUBLIC_USE_FUNCTIONS_EMULATOR=true`
2. Terminal 1 — **functions + firestore together** (required; functions-only hits production Firestore and fails with `invalid_grant`):

   ```bash
   npm run emulators:billing
   ```

3. Terminal 2: `npm run dev`
4. Open `/dashboard?subscription=1` (logged-in parent) and run checkout

The emulator loads Cardcom secrets from Secret Manager (needs `firebase login`). Cardcom API calls use real HTTPS from the emulator.

If you see `invalid_grant` in emulator logs → you started **functions-only**; restart with `npm run emulators:billing`.

The browser error can also mean **`createCardcomTrialCheckout` failed to start** (Secret Manager permissions).

Check `firebase-debug.log` after deploy. Common failure:

```
Permission denied on secret: .../SERVICE_FUNCTION_BASE_URL/versions/...
506217601121-compute@developer.gserviceaccount.com
```

**Fix** — grant Secret Manager access to the default compute service account:

```bash
gcloud secrets add-iam-policy-binding SERVICE_FUNCTION_BASE_URL \
  --project=joystie-poc \
  --member="serviceAccount:506217601121-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

Then redeploy:

```bash
firebase deploy --only functions:createCardcomTrialCheckout
```

Repeat for any other secrets the deploy log names (`CARDCOM_*`).

### `cardcomWebhook` IAM / org policy

If deploy logs `Failed to set invoker function cardcomWebhook` with org-policy errors, the official `/api/cardcom/webhook` path cannot forward until the function is publicly reachable. Ask a GCP org admin to allow `allUsers` as Cloud Run invoker for that function, or set invoker manually in Cloud Console → Cloud Run → `cardcomwebhook` → Permissions.

### `SERVICE_FUNCTION_BASE_URL` value

Do **not** use `http://localhost:3000` for Cardcom redirects. Use your deployed intgr URL (or ngrok). Bonding invite links use the same secret.

## Branch scope

Billing: `functions/src/billing/`, exports in `functions/src/index.ts`, `src/lib/api/billing.ts`, pay routes under `src/app/dashboard/subscription/`.

OAuth / WhatsApp / bonding reminders live on `feat/v03-bonding` — see `docs/BACKEND-BONDING.md`.
