import React, { useState } from 'react';
import {
  CheckCircle2,
  Gamepad2,
  Keyboard,
  Radio,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Terminal
} from 'lucide-react';
import type {
  AppConfig,
  DiagnosticsSnapshot,
  GlobalSettings,
  SpeedUnit,
  VolumeTransitionMode
} from '@shared/types';

interface SettingsPageProps {
  config: AppConfig;
  diagnostics: DiagnosticsSnapshot;
  onUpdateSettings: (patch: Partial<GlobalSettings>) => void;
  onResetDefaults: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  config,
  diagnostics,
  onUpdateSettings,
  onResetDefaults
}) => {
  const { settings } = config;
  const [forzaPort, setForzaPort] = useState(String(settings.forzaUdpPort));
  const [rlPath, setRlPath] = useState(settings.rlLogPath);

  const commitForzaPort = () => {
    const parsed = Number(forzaPort);
    if (Number.isInteger(parsed) && parsed >= 1024 && parsed <= 65535) {
      onUpdateSettings({ forzaUdpPort: parsed });
    } else {
      setForzaPort(String(settings.forzaUdpPort));
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="micro-label">System &amp; Calibration</div>
          <h1 className="font-display text-2xl font-extrabold text-white mt-0.5">
            Settings &amp; Game Setup
          </h1>
        </div>
        <button
          onClick={onResetDefaults}
          className="px-3 py-1.5 rounded-xl bg-asphalt-800 border border-asphalt-700 hover:border-ember-500/50 text-xs font-semibold text-slate-300 hover:text-ember-400 inline-flex items-center gap-1.5 transition"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Rules &amp; Settings
        </button>
      </div>

      {/* Anti-Flapping & Units */}
      <div className="cockpit-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-ember-400" />
          <h2 className="font-display text-base font-bold text-white">
            Anti-Flapping &amp; Audio Behavior
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="cockpit-well rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="micro-label">Playlist Switch Cooldown</span>
              <span className="font-mono text-xs font-bold text-amberx-400">
                {settings.playlistCooldownSeconds}s
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={120}
              step={5}
              value={settings.playlistCooldownSeconds}
              onChange={(e) =>
                onUpdateSettings({ playlistCooldownSeconds: Number(e.target.value) })
              }
              className="telemetry-slider w-full"
            />
            <p className="text-[11px] text-slate-400">
              Minimum lock time after changing playlists so tracks never skip back and forth.
            </p>
          </div>

          <div className="cockpit-well rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="micro-label">Speed Hysteresis Buffer</span>
              <span className="font-mono text-xs font-bold text-ember-400">
                {settings.speedHysteresisKmh} km/h
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={50}
              step={5}
              value={settings.speedHysteresisKmh}
              onChange={(e) => onUpdateSettings({ speedHysteresisKmh: Number(e.target.value) })}
              className="telemetry-slider w-full"
            />
            <p className="text-[11px] text-slate-400">
              Speed must fall this far below your High-Speed threshold before dropping back to
              Cruising.
            </p>
          </div>

          <div className="cockpit-well rounded-xl p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-white">Speed Display Units</div>
              <div className="text-[11px] text-slate-400">Default km/h across gauges and rules.</div>
            </div>
            <div className="flex gap-1.5">
              {(['kmh', 'mph'] as SpeedUnit[]).map((u) => (
                <button
                  key={u}
                  onClick={() => onUpdateSettings({ speedUnit: u })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase border transition ${
                    settings.speedUnit === u
                      ? 'bg-ember-500/20 border-ember-500/60 text-ember-400'
                      : 'bg-asphalt-900 border-asphalt-700 text-slate-400 hover:text-white'
                  }`}
                >
                  {u === 'kmh' ? 'km/h' : 'mph'}
                </button>
              ))}
            </div>
          </div>

          <div className="cockpit-well rounded-xl p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-white">Volume Transition Style</div>
              <div className="text-[11px] text-slate-400">
                Smooth 3-step ramp or instant volume jump.
              </div>
            </div>
            <div className="flex gap-1.5">
              {(['smooth', 'instant'] as VolumeTransitionMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => onUpdateSettings({ volumeTransition: m })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize border transition ${
                    settings.volumeTransition === m
                      ? 'bg-signal-500/20 border-signal-500/60 text-signal-400'
                      : 'bg-asphalt-900 border-asphalt-700 text-slate-400 hover:text-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Window Close & Hotkeys */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="cockpit-well rounded-xl p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-white">When Clicking Close (X)</div>
              <div className="text-[11px] text-slate-400">
                {settings.closeToTray
                  ? 'Minimizes to system tray and keeps running.'
                  : 'Quits RevSync completely and stops background tasks.'}
              </div>
            </div>
            <button
              onClick={() => onUpdateSettings({ closeToTray: !settings.closeToTray })}
              className="px-3 py-1.5 rounded-lg bg-asphalt-800 border border-asphalt-600 text-xs font-semibold text-white shrink-0"
            >
              {settings.closeToTray ? 'Minimize to Tray' : 'Quit App'}
            </button>
          </div>

          <div className="cockpit-well rounded-xl p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <Keyboard className="h-3.5 w-3.5 text-sky-400" />
              Global Shortcuts (Works In-Game)
            </div>
            <div className="text-[11px] text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-asphalt-800 text-slate-200 font-mono text-[10px]">
                  Ctrl+Alt+P
                </kbd>{' '}
                Pause/Resume
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-asphalt-800 text-slate-200 font-mono text-[10px]">
                  Ctrl+Alt+O
                </kbd>{' '}
                RL Overtime Hype
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-asphalt-800 text-slate-200 font-mono text-[10px]">
                  Ctrl+Alt+R
                </kbd>{' '}
                Clear Override
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Game Connections & Live Diagnostics */}
      <div className="cockpit-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gamepad2 className="h-4 w-4 text-sky-400" />
            <h2 className="font-display text-base font-bold text-white">
              Game Telemetry Setup &amp; Live Diagnostics
            </h2>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            Active Process: <strong className="text-slate-200">{diagnostics.detectedProcess ?? 'None'}</strong>
          </span>
        </div>

        {/* Forza Horizon 5 & 6 (Steam) */}
        <div className="cockpit-well rounded-xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-white">
                Forza Horizon 5 &amp; Forza Horizon 6 (Steam)
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                In-game: <strong>Settings → HUD and Gameplay → Data Out: ON</strong> · IP:{' '}
                <code className="text-slate-200">127.0.0.1</code> · Port:{' '}
                <code className="text-slate-200">{settings.forzaUdpPort}</code>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="micro-label">UDP Port</span>
              <input
                type="number"
                value={forzaPort}
                onChange={(e) => setForzaPort(e.target.value)}
                onBlur={commitForzaPort}
                className="w-24 px-2.5 py-1 rounded-lg bg-asphalt-950 border border-asphalt-700 font-mono text-xs text-white"
              />
            </div>
          </div>
          <div className="text-[11px] font-mono text-slate-400 flex items-center gap-2">
            <Radio className="h-3.5 w-3.5 text-ember-400" />
            UDP Packets Received: <strong className="text-white">{diagnostics.forzaPacketsReceived}</strong>
            <span className="text-slate-600">·</span>
            <span>Steam editions work directly with no UWP loopback block (avoid ports 5200–5300).</span>
          </div>
        </div>

        {/* Assetto Corsa Competizione */}
        <div className="cockpit-well rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-white">Assetto Corsa Competizione (ACC)</div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Zero in-game setup required — RevSync reads ACC Windows Shared Memory automatically
              when <code className="text-slate-200">AC2-Win64-Shipping.exe</code> launches.
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border ${
              diagnostics.accSharedMemoryConnected
                ? 'bg-signal-500/15 border-signal-500/40 text-signal-400'
                : 'bg-asphalt-900 border-asphalt-700 text-slate-400'
            }`}
          >
            {diagnostics.accSharedMemoryConnected
              ? `CONNECTED (pkt #${diagnostics.accPacketId})`
              : 'STANDBY'}
          </span>
        </div>

        {/* Rocket League (Epic Games Store) */}
        <div className="cockpit-well rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-white">
                  Rocket League (Epic Games Store)
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-signal-500/15 text-signal-400 border border-signal-500/30">
                  <ShieldCheck className="h-3 w-3" />
                  100% Mod-Free &amp; EAC-Safe
                </span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Passively tails <code className="text-slate-200">Launch.log</code> to switch between
                Main Menu, Online Match, Free Play, and Replays — never touches game memory.
              </div>
            </div>
            {diagnostics.rlLogFileFound && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-signal-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Log Found
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={rlPath}
              onChange={(e) => setRlPath(e.target.value)}
              onBlur={() => onUpdateSettings({ rlLogPath: rlPath.trim() })}
              className="flex-1 px-3 py-1.5 rounded-lg bg-asphalt-950 border border-asphalt-700 font-mono text-[11px] text-slate-200"
            />
            <button
              onClick={() => onUpdateSettings({ rlLogPath: rlPath.trim() })}
              className="px-3 py-1.5 rounded-lg bg-asphalt-800 border border-asphalt-600 text-xs font-semibold text-white"
            >
              Save Path
            </button>
          </div>

          {/* Live matched lines inspector */}
          <div className="rounded-lg bg-asphalt-950 border border-asphalt-800 p-2.5">
            <div className="micro-label flex items-center gap-1.5 mb-1.5">
              <Terminal className="h-3 w-3 text-slate-400" />
              Recent Detected Launch.log Transitions
            </div>
            {diagnostics.rlRecentLines.length === 0 ? (
              <div className="font-mono text-[11px] text-slate-500">
                Launch Rocket League to see real-time menu / match / freeplay events here.
              </div>
            ) : (
              <div className="max-h-28 overflow-y-auto space-y-1 font-mono text-[10px] text-slate-300">
                {diagnostics.rlRecentLines
                  .slice()
                  .reverse()
                  .map((line, i) => (
                    <div key={i} className="truncate">
                      {line}
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
