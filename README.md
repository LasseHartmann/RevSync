# RevSync

**Dynamic Game-Telemetry-to-Spotify Desktop App** built for **Forza Horizon 5 (Steam)**, **Forza Horizon 6 (Steam)**, **Assetto Corsa Competizione**, and **Rocket League (Epic Games Store)**.

RevSync runs locally on Windows with a precision motorsport cockpit UI (*Apex Telemetry* dark design), automatically detects whichever supported game is running, and adapts your Spotify Premium playlists and volume smoothly without constant track skipping.

## Features

- **Automatic Game Detection (Zero-Subprocess Win32 Snapshot)**
  - `ForzaHorizon5.exe` & `ForzaHorizon6.exe` (Steam) — 324-byte Little-Endian UDP *Data Out* telemetry (`127.0.0.1:20055`).
  - `AC2-Win64-Shipping.exe` (ACC) — read-only Windows Shared Memory (`Local\acpmf_physics`, `Local\acpmf_graphics`, `Local\acpmf_static`) with native pit lane, rain intensity, session type, and pause detection.
  - `RocketLeague.exe` (Epic Games Store) — **100% mod-free & Easy Anti-Cheat safe** passive `Launch.log` watcher (Main Menu, Online Match, Free Play/Training, Replay Viewer) plus instant global hotkey (`Ctrl+Alt+O`) for Overtime/Clutch hype.
- **3-Layer Anti-Flapping Engine**
  - **Speed Hysteresis Band** (e.g., enter High-Speed at `200 km/h`, drop back to Cruising only below `180 km/h`).
  - **Per-State Sustain Delay** (must hold a state before switching).
  - **Customizable Playlist Switch Cooldown** (with decoupled volume-only ducking for Menus & Pit Lane).
- **Spotify Premium Integration (PKCE OAuth)**
  - Uses numeric loopback redirect `http://127.0.0.1:43821/callback` and encrypts tokens at rest via Windows DPAPI (`safeStorage`).
  - Defaults to **Pick Random** track offset + shuffle on playlist switch (configurable per rule: *Pick Random*, *Resume*, or *Track #1*).
  - Never restarts an already-playing playlist; smoothly ramps volume across 3 steps.
- **Built-in Live Telemetry Simulator** — Test every rule, speed threshold, cooldown, and Spotify transition right on the Dashboard without launching a game.

## Getting Started

### Prerequisites
- Windows 10 / 11 (x64)
- Node.js 20+ (tested on Node.js 24)
- Active **Spotify Premium** account + a personal Client ID from the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)

### Run in Development
```powershell
npm install
npm run dev
```

### Run Tests & Production Build
```powershell
npm run typecheck
npm test
npm run build
```

### Package Windows Installer / Portable `.exe`
```powershell
npm run dist:win
```

## Game Setup Notes

- **Forza Horizon 5 & 6 (Steam):** Open *Settings → HUD and Gameplay → Data Out*: **ON**, IP `127.0.0.1`, Port `20055` (avoid ports `5200–5300`).
- **Assetto Corsa Competizione:** Works automatically out of the box.
- **Rocket League (Epic Games Store):** Works automatically via `Documents\My Games\Rocket League\TAGame\Logs\Launch.log` (no BakkesMod or mods needed; never touches game memory).
- **Spotify Developer App:** Add `http://127.0.0.1:43821/callback` as the Redirect URI in your Spotify app settings, paste your Client ID into RevSync's **Spotify** tab, and click **Connect Spotify**.
