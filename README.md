# Nush AI

Nush AI is a mobile nutrition app with an Expo / React Native client and a FastAPI backend.

## Project layout

- `frontend/` — Expo Router app for iOS, Android, and web.
- `backend/` — FastAPI API, MongoDB access, seed data, and admin pages.
- `.codex/agents/` and `.claude/agents/` — project agent definitions.

## Run locally

Requirements: Node.js, Yarn 1.22.22 (pinned in `frontend/package.json`), Python, and a reachable MongoDB instance.

1. Configure the backend:
   - Keep the machine-specific `backend/.env`. On a fresh checkout, use `cp -n backend/.env.example backend/.env`, then set a MongoDB URL, a unique `JWT_SECRET`, and admin credentials.
   - From `backend/`, create a virtual environment with `python3 -m venv .venv`, activate it with `source .venv/bin/activate`, and install dependencies with `pip install -r requirements.txt`.
   - Start the API from `backend/`: `uvicorn server:app --host 0.0.0.0 --port 8001 --reload`.
2. Configure the phone app:
   - Keep the machine-specific `frontend/.env`. On a fresh checkout, use `cp -n frontend/.env.example frontend/.env`.
   - Set `EXPO_PUBLIC_BACKEND_URL` to `http://<computer-LAN-IP>:8001` (no `localhost` on a phone). Keep the phone and computer on the same network.
   - From `frontend/`, run `yarn install`, then `yarn start --lan`. Scan the fresh QR code in Expo Go, or enter `exp://<computer-LAN-IP>:8081` manually.
3. After changing frontend environment values, restart Metro so they are included in the bundle.

## VS Code

Open `NUSH AI NEW.code-workspace` to open this project's frontend and backend. Do not use **Go Live** for the mobile app; it serves static files on port 5500. Expo Go connects to the Expo/Metro server on port 8081.

AI chat and vision features also need an NVIDIA API key in `backend/.env`. Keep both `.env` files private; only the `.env.example` files belong in source control.

## Frontend checks

Run from `frontend/`: `yarn typecheck` and `yarn lint`.
