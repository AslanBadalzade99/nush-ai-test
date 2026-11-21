# Mobile app

Expo Router app for iOS, Android, and web. The app code lives in `app/`; shared API, auth, storage, theme, and UI code lives in `src/`.

## Setup

1. Install dependencies with `yarn install`.
2. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_BACKEND_URL` to the reachable backend address, for example `http://192.168.1.20:8001`. For a physical phone, use the computer LAN IP, not `localhost`; keep the phone and computer on the same network.
3. Run `yarn start --lan` and scan the fresh Expo Go QR code, or enter `exp://<computer-LAN-IP>:8081` manually. Restart Metro after changing `.env`.

Do not use VS Code **Go Live** for this app; it serves static files. Start Expo from this directory instead.

## Checks

- `yarn typecheck` — TypeScript check
- `yarn lint` — ESLint

Never commit `.env`.
