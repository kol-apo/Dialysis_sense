# DialysisGuard

Early warning for dialysis machines. It predicts which machine in a renal unit is likely to fail in the next 7 days, explains why, writes the repair ticket and books the repair into a slot with no patient session.

Prototype for the Norrsken Fixathon, Kigali 2026 (Health track). All machine data is simulated.

## What's in the app

- **`/`: dashboard.** Seven machines ranked by risk, what-if sliders, built-in machine data, "Why the model flagged it", the alert and repair ticket (English, Kinyarwanda, French), the repair slot, and how the prediction works.
- **"See live demo".** Opens a panel with a QR code and link. Scanning it on a phone opens **`/sensor`**, which turns the phone's motion sensor into the clip-on vibration sensor for Machine 3. Shake the phone and Machine 3's risk climbs live on the dashboard. A "Simulate the vibration" switch covers the case where no phone is available.

## How the live link works

The phone and dashboard talk over **MQTT over secure WebSockets**. This is the same protocol a real ESP32 sensor kit would use. Each message goes to two free public brokers at once (`broker.emqx.io` and `broker.hivemq.com`) for redundancy, on a random room topic. A message carries only a room code, a machine id and a vibration number; no personal or patient data is sent. No backend or login is needed.

The demo maps phone motion to vibration as `vib = clamp(1.4 + rms × 1.6, 0.5, 8)` mm/s, where `rms` is the 1-second RMS of acceleration with gravity removed. That mapping lives in `src/lib/live.ts`.

## The model

`src/lib/model.ts` is a logistic regression with fixed coefficients. It was trained on 15,000 simulated machine-weeks and reaches 0.85 AUC on 5,000 held-out weeks. Machine 3 loads at about 47% (High).

## AI ticket (optional)

"Write with AI" calls `api/write-ticket.ts`, a Vercel serverless function that asks Claude to write the alert and ticket in the chosen language. It needs an `ANTHROPIC_API_KEY` environment variable. Without one, the function returns an error and the built-in template ticket stays on screen.

## Run locally

```
npm install
cp .env.example .env.local   # optional: add ANTHROPIC_API_KEY for "Write with AI"
npm run dev
```

`npm run dev` also serves `api/write-ticket` locally, so the AI button works in development.

## Deploy on Vercel

1. Import the repository in Vercel and set **Root Directory** to `dialysisguard`. Vercel detects Vite: build `npm run build`, output `dist`.
2. Under **Settings → Environment Variables**, add `ANTHROPIC_API_KEY` (Production and Preview), then redeploy.
3. `vercel.json` sends every path except `/api/*` to `index.html`, so `/` and `/sensor` both load directly.

The "See live demo" QR code is built from the page's own address (`window.location.origin`), so on the deployed site it points to `https://<your-domain>/sensor?room=…&machine=3`. Phones only allow motion sensors over **HTTPS**, so test the live demo on the deployed link.
