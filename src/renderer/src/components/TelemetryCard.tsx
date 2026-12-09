import React from 'react';
import {
  CloudRain,
  Flame,
  Flag,
  Gauge,
  PauseCircle,
  ShieldCheck,
  Wrench,
  Zap
} from 'lucide-react';
import { formatGear, formatSpeed } from '@shared/helpers';
import {
  GAME_LABELS,
  type DrivingStateId,
  type NormalizedTelemetryFrame,
  type SpeedUnit
} from '@shared/types';

interface TelemetryCardProps {
  telemetry: NormalizedTelemetryFrame;
  speedUnit: SpeedUnit;
  accentColor: string;
  manualOverrideState: DrivingStateId | null;
  onToggleRlOvertime: () => void;
}

const RPM_SEGMENTS = 18;

const SESSION_LABELS: Record<string, string> = {
  unknown: 'Standby',
  freeroam: 'Free Roam',
  practice: 'Practice',
  qualifying: 'Qualifying',
  race: 'Race Session',
  hotlap: 'Hotlap',
  rl_menu: 'Main Menu & Lobby',
  rl_freeplay: 'Free Play & Training',
  rl_match: 'Online Match',
  rl_replay: 'Replay Viewer'
};

export const TelemetryCard: React.FC<TelemetryCardProps> = ({
  telemetry,
  speedUnit,
  accentColor,
  manualOverrideState,
  onToggleRlOvertime
}) => {
  const isRocketLeague = telemetry.game === 'rl';

  if (isRocketLeague) {
    const overtimeActive = manualOverrideState === 'rl_overtime';
    const currentRlMode = SESSION_LABELS[telemetry.sessionType] ?? 'Main Menu & Lobby';

    return (
      <div className="cockpit-card rounded-2xl p-5 flex flex-col justify-between gap-5">
        <div className="flex items-center justify-between">
          <div>
            <div className="micro-label">Rocket League · Epic Games Store</div>
            <h2 className="font-display text-lg font-bold text-slate-100 mt-0.5">
              Live Match Activity
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-signal-500/10 text-signal-400 border border-signal-500/30">
            <ShieldCheck className="h-3.5 w-3.5" />
            EAC-Safe · Mod-Free
          </span>
        </div>

        <div className="cockpit-well rounded-xl p-5 flex flex-col items-center justify-center text-center gap-3 min-h-[175px]">
          <div
            className="h-12 w-12 rounded-xl flex items-center justify-center border"
            style={{
              backgroundColor: `${accentColor}1A`,
              borderColor: `${accentColor}55`,
              color: accentColor
            }}
          >
            {overtimeActive ? <Zap className="h-6 w-6" /> : <Flag className="h-6 w-6" />}
          </div>
          <div>
            <div className="micro-label">Detected Arena State</div>
            <div className="font-display text-2xl font-bold text-white mt-1">
              {overtimeActive ? 'Overtime / Clutch Hype' : currentRlMode}
            </div>
            <div className="text-xs text-slate-400 mt-1">{telemetry.sourceLabel}</div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="text-xs text-slate-400 leading-relaxed">
            Automatic mode detection via <span className="font-mono text-slate-300">Launch.log</span>.
            Hit <kbd className="px-1.5 py-0.5 rounded bg-asphalt-700 text-slate-200 font-mono text-[10px]">Ctrl+Alt+O</kbd>{' '}
            anytime for instant Overtime hype.
          </div>
          <button
            onClick={onToggleRlOvertime}
            className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold tracking-wide transition flex items-center gap-1.5 border ${
              overtimeActive
                ? 'bg-rose-500 text-white border-rose-400 shadow-glowRed'
                : 'bg-asphalt-750 text-slate-200 border-asphalt-600 hover:border-rose-500/60 hover:text-white'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            {overtimeActive ? 'Exit Overtime' : 'Overtime Hype'}
          </button>
        </div>
      </div>
    );
  }

  // Racing Cockpit Telemetry Card (FH5, FH6, ACC, or Standby)
  const displaySpeed = formatSpeed(telemetry.speedKmh, speedUnit);
  const unitLabel = speedUnit === 'mph' ? 'MPH' : 'KM/H';
  const maxGaugeKmh = 360;
  const speedRatio = Math.min(1, Math.max(0, telemetry.speedKmh / maxGaugeKmh));
  const rpmRatio =
    telemetry.maxRpm > 0 ? Math.min(1, Math.max(0, telemetry.rpm / telemetry.maxRpm)) : 0;
  const litSegments = Math.round(rpmRatio * RPM_SEGMENTS);
  const driftPct = Math.round(telemetry.driftScore * 100);

  // Semi-circular speed arc geometry
  const arcLen = 251.2; // approx PI * 80
  const dashOffset = arcLen * (1 - speedRatio);

  return (
    <div className="cockpit-card rounded-2xl p-5 flex flex-col gap-4">
      {/* Header + LED RPM Shift Strip */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="micro-label">
            {telemetry.game === 'none' ? 'Telemetry Standby' : GAME_LABELS[telemetry.game]}
          </div>
          <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-2">
            <span>{telemetry.sourceLabel}</span>
            {telemetry.carName && (
              <span className="text-slate-500">· {telemetry.carName.replace(/_/g, ' ')}</span>
            )}
          </div>
        </div>
        <div className="text-right">
          <div className="micro-label">Engine RPM</div>
          <div className="font-mono text-sm font-bold tabular-nums text-slate-200">
            {Math.round(telemetry.rpm).toLocaleString()}
          </div>
        </div>
      </div>

      {/* 18-Segment Motorsport Shift-Light Strip */}
      <div className="grid grid-cols-18 gap-1 px-1" style={{ gridTemplateColumns: 'repeat(18, minmax(0, 1fr))' }}>
        {Array.from({ length: RPM_SEGMENTS }).map((_, i) => {
          const isLit = i < litSegments;
          let color = '#22C55E';
          if (i >= 14) color = '#FF3B30';
          else if (i >= 10) color = '#FFB020';

          return (
            <div
              key={i}
              className="h-2 rounded-[2px] transition-all duration-75"
              style={{
                backgroundColor: isLit ? color : '#181E2B',
                boxShadow: isLit ? `0 0 8px ${color}99` : 'none',
                opacity: isLit ? 1 : 0.65
              }}
            />
          );
        })}
      </div>

      {/* Centerpiece Speedometer + Gear + Drift Readouts */}
      <div className="grid grid-cols-12 gap-4 items-center">
        {/* Radial Arc Speedometer */}
        <div className="col-span-7 cockpit-well rounded-xl p-4 flex flex-col items-center justify-center relative overflow-hidden">
          <svg viewBox="0 0 200 120" className="w-full max-w-[235px]">
            <path
              d="M 20 104 A 80 80 0 0 1 180 104"
              fill="none"
              stroke="#1A2233"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M 20 104 A 80 80 0 0 1 180 104"
              fill="none"
              stroke={accentColor}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={arcLen}
              strokeDashoffset={dashOffset}
              style={{
                transition: 'stroke-dashoffset 100ms linear, stroke 250ms ease',
                filter: `drop-shadow(0 0 8px ${accentColor}88)`
              }}
            />
          </svg>
          <div className="-mt-14 text-center">
            <div className="font-mono text-5xl font-extrabold tracking-tight tabular-nums text-white leading-none">
              {displaySpeed}
            </div>
            <div className="micro-label mt-1.5">{unitLabel}</div>
          </div>
        </div>

        {/* Right Telemetry Stack: Gear + Drift + Pedals */}
        <div className="col-span-5 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="cockpit-well rounded-xl p-3 flex flex-col items-center justify-center">
              <span className="micro-label">Gear</span>
              <span className="font-mono text-3xl font-extrabold text-amberx-400 leading-tight mt-0.5">
                {formatGear(telemetry.gear)}
              </span>
            </div>
            <div className="cockpit-well rounded-xl p-3 flex flex-col items-center justify-center">
              <span className="micro-label">Slip Angle</span>
              <span className="font-mono text-2xl font-bold tabular-nums text-slate-100 leading-tight mt-1">
                {Math.round(telemetry.slipAngleDeg)}°
              </span>
            </div>
          </div>

          {/* Drift Meter */}
          <div className="cockpit-well rounded-xl p-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="micro-label flex items-center gap-1">
                <Flame className="h-3 w-3 text-orange-400" />
                Drift Intensity
              </span>
              <span className="font-mono text-xs font-bold tabular-nums text-slate-200">
                {driftPct}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-asphalt-750 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-100"
                style={{
                  width: `${driftPct}%`,
                  background: 'linear-gradient(90deg, #F59E0B 0%, #F97316 55%, #FF3B30 100%)'
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Live Context Chips Strip */}
      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-asphalt-800 border border-asphalt-700 text-slate-300">
          <Gauge className="h-3.5 w-3.5 text-sky-400" />
          {SESSION_LABELS[telemetry.sessionType] ?? 'Standby'}
        </span>

        {telemetry.inMenuOrPaused && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-500/15 border border-slate-500/35 text-slate-200">
            <PauseCircle className="h-3.5 w-3.5" />
            Menus / Paused
          </span>
        )}

        {(telemetry.inPitLane || telemetry.inPitBox) && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-yellow-500/15 border border-yellow-500/40 text-yellow-300">
            <Wrench className="h-3.5 w-3.5" />
            Pit Lane
          </span>
        )}

        {telemetry.rainLevel > 0 && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-indigo-500/15 border border-indigo-400/40 text-indigo-300">
            <CloudRain className="h-3.5 w-3.5" />
            {telemetry.rainLevel >= 3 ? 'Heavy Rain' : 'Wet / Light Rain'}
          </span>
        )}

        {telemetry.trackName && (
          <span className="ml-auto text-[11px] font-mono text-slate-400 uppercase tracking-wider">
            {telemetry.trackName.replace(/_/g, ' ')}
          </span>
        )}
      </div>
    </div>
  );
};
