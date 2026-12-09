import React from 'react';
import { Activity, Clock, Lock, RotateCcw, Sliders, Sparkles } from 'lucide-react';
import type {
  AppConfig,
  DrivingStateId,
  LiveAppSnapshot,
  SimulatorInput
} from '@shared/types';
import { TelemetryCard } from '../components/TelemetryCard';
import { NowPlayingCard } from '../components/NowPlayingCard';
import { SimulatorDrawer } from '../components/SimulatorDrawer';

interface DashboardPageProps {
  config: AppConfig;
  snapshot: LiveAppSnapshot;
  sim: SimulatorInput;
  onSimChange: (next: SimulatorInput) => void;
  onSelectDevice: (deviceId: string | null) => void;
  onRefreshSpotify: () => void;
  onSetOverride: (state: DrivingStateId | null) => void;
  onNavigate: (tab: 'dashboard' | 'rules' | 'spotify' | 'settings') => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  config,
  snapshot,
  sim,
  onSimChange,
  onSelectDevice,
  onRefreshSpotify,
  onSetOverride,
  onNavigate
}) => {
  const { engine, telemetry, spotify } = snapshot;

  const pendingPct =
    engine.pending && engine.pending.requiredMs > 0
      ? Math.min(100, Math.round((engine.pending.elapsedMs / engine.pending.requiredMs) * 100))
      : 0;

  const cooldownSec = (engine.cooldownRemainingMs / 1000).toFixed(1);

  return (
    <div className="space-y-5">
      {/* Hero Active Music Mode Strip */}
      <div
        className="cockpit-card rounded-2xl p-5 relative overflow-hidden"
        style={{
          borderColor: `${engine.activeAccentColor}44`
        }}
      >
        {/* Dynamic Mode Accent Bar */}
        <div
          className="absolute left-0 top-0 bottom-0 w-1.5 transition-colors duration-300"
          style={{
            backgroundColor: engine.activeAccentColor,
            boxShadow: `0 0 18px ${engine.activeAccentColor}`
          }}
        />

        <div className="pl-2 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="micro-label flex items-center gap-2">
              <Activity className="h-3.5 w-3.5" style={{ color: engine.activeAccentColor }} />
              Active Music Mode
              {engine.manualOverrideState && (
                <span className="px-2 py-0.5 rounded-full text-[9px] bg-rose-500/20 text-rose-300 border border-rose-500/40">
                  MANUAL OVERRIDE
                </span>
              )}
            </div>
            <div className="flex items-baseline gap-3 mt-1">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {engine.activeStateLabel}
              </h1>
              <span className="text-xs text-slate-400">{engine.lastActionSummary}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {engine.manualOverrideState && (
              <button
                onClick={() => onSetOverride(null)}
                className="px-3 py-2 rounded-xl bg-asphalt-800 border border-asphalt-600 text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-1.5 transition"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear Override
              </button>
            )}
            <button
              onClick={() => onNavigate('rules')}
              className="px-3.5 py-2 rounded-xl bg-asphalt-800/90 border border-asphalt-700 hover:border-asphalt-600 text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-1.5 transition"
            >
              <Sliders className="h-3.5 w-3.5 text-ember-400" />
              Edit Rules
            </button>
          </div>
        </div>

        {/* Live Sustain / Cooldown Telemetry Bar */}
        <div className="pl-2 mt-4 pt-3.5 border-t border-asphalt-700/70 flex flex-wrap items-center justify-between gap-4">
          {engine.pending ? (
            <div className="flex-1 min-w-[240px]">
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  {engine.pending.reason === 'cooldown' ? (
                    <Lock className="h-3.5 w-3.5 text-amberx-400" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 text-sky-400" />
                  )}
                  {engine.pending.reason === 'cooldown'
                    ? `Queued: ${engine.pending.targetLabel} (waiting on playlist cooldown)`
                    : `Sustaining: ${engine.pending.targetLabel}`}
                </span>
                <span className="font-mono text-slate-300 tabular-nums">
                  {(engine.pending.elapsedMs / 1000).toFixed(1)}s /{' '}
                  {(engine.pending.requiredMs / 1000).toFixed(1)}s
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-asphalt-900 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-100"
                  style={{
                    width: `${pendingPct}%`,
                    backgroundColor: engine.pending.reason === 'cooldown' ? '#FFB020' : '#38BDF8'
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-slate-500" />
              {engine.autoAdaptEnabled
                ? 'Stability lock active — monitoring live telemetry with anti-flapping hysteresis.'
                : 'Auto-Adapt is paused — RevSync is observing without changing Spotify.'}
            </div>
          )}

          <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums shrink-0">
            <span className="px-2.5 py-1 rounded-lg bg-asphalt-900 border border-asphalt-700 text-slate-300">
              Cooldown:{' '}
              <strong
                className={engine.cooldownRemainingMs > 0 ? 'text-amberx-400' : 'text-signal-400'}
              >
                {engine.cooldownRemainingMs > 0 ? `${cooldownSec}s` : 'READY'}
              </strong>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-asphalt-900 border border-asphalt-700 text-slate-400">
              Hysteresis: {config.settings.speedHysteresisKmh} km/h
            </span>
          </div>
        </div>
      </div>

      {/* Main 2-Column Cockpit Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <TelemetryCard
            telemetry={telemetry}
            speedUnit={config.settings.speedUnit}
            accentColor={engine.activeAccentColor}
            manualOverrideState={engine.manualOverrideState}
            onToggleRlOvertime={() =>
              onSetOverride(engine.manualOverrideState === 'rl_overtime' ? null : 'rl_overtime')
            }
          />
        </div>
        <div className="lg:col-span-5 flex flex-col gap-5">
          <NowPlayingCard
            spotify={spotify}
            preferredDeviceId={config.settings.preferredDeviceId}
            onSelectDevice={onSelectDevice}
            onRefresh={onRefreshSpotify}
            onGoToSpotify={() => onNavigate('spotify')}
          />

          {/* Quick Anti-Flapping Glance Card */}
          <div className="cockpit-card rounded-2xl p-4 flex items-center justify-between gap-3">
            <div>
              <div className="micro-label">Anti-Flapping Guard</div>
              <div className="text-xs text-slate-300 mt-1">
                Min playlist switch interval:{' '}
                <strong className="font-mono text-white">
                  {config.settings.playlistCooldownSeconds}s
                </strong>{' '}
                · Speed buffer:{' '}
                <strong className="font-mono text-white">
                  {config.settings.speedHysteresisKmh} km/h
                </strong>
              </div>
            </div>
            <button
              onClick={() => onNavigate('settings')}
              className="px-3 py-1.5 rounded-lg bg-asphalt-800 border border-asphalt-700 text-[11px] font-semibold text-slate-300 hover:text-white transition shrink-0"
            >
              Tune
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Telemetry Test Bench */}
      <SimulatorDrawer sim={sim} onChange={onSimChange} />
    </div>
  );
};
