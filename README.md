# VoicePhoneController

Voice-controlled phone assistant that runs your whole phone through voice commands, powered by **Google AI Studio (Gemini)** — latest models, multiple API keys, and full Android control.

## What it does
- Take voice commands (in-app mic or type in the web dashboard) and convert them into phone actions via Gemini.
- Open apps, call, SMS, camera/photo, video, flashlight, Wi-Fi, Bluetooth, brightness, volume, battery, location, files, gallery, calendar, contacts, clock, calculator, alarms, notes, web search, music, screenshot, shutdown/restart.
- Rotate across multiple Google AI Studio API keys automatically.
- Works for long sessions — server stays running and keeps executing commands.

## Prerequisites
- Node.js (>=20) on your phone (Termux) or computer
- A Google AI Studio API key: https://makersuite.google.com/app/apikey
- Android with Termux (best experience) — grants all permissions below

## Quick start

```bash
cd VoicePhoneController
npm install

cp .env.example .env
# edit .env and paste your Google AI Studio key(s)
```

Edit `.env`:
```
GEMINI_MODEL=gemini-2.5-flash
GEMINI_API_KEY=YOUR_GOOGLE_AI_STUDIO_KEY
# or multiple keys (comma-separated) for rotation:
# MULTIPLE_API_KEYS=key1,key2,key3
```

Run the server:
```bash
npm start
```

Open the dashboard: http://localhost:3000 (or your phone's IP, e.g. http://192.168.1.5:3000).

### On the Android app (in `android/`)
Build with Android Studio / Gradle, install on your phone, and grant these permissions:
- Internet, Record Audio, Call Phone, Send SMS, Camera
- Read/Write External Storage, Fine/Coarse Location, Flashlight
- Modify Audio Settings, Read/Write Contacts, System Alert Window
- Foreground Service, Schedule Exact Alarm, Post Notifications

Set the server URL in the app to your server's IP:port so voice commands reach the backend.

## API
- `POST /api/voice` — send text, get Gemini action + phone execution result
- `POST /api/understand` — convert text to a structured action JSON
- `POST /api/execute` — run an action on the phone
- `GET /api/commands` — list supported actions
- `GET /api/history` — command history
- `GET /api/status` — server & keys status

## Security note
This app can make calls, send SMS, control settings, and shutdown/restart the phone. Only run it on your own device and keep your Google AI Studio keys private (never commit `.env`).
