import React from 'react';
import { FlaskConical, Power } from 'lucide-react';
import type { GameId, SessionType, SimulatorInput } from '@shared/types';

interface SimulatorDrawerProps {
  sim: SimulatorInput;
  onChange: (next: SimulatorInput) => void;
}

const SIM_GAMES: Array<{ id: Exclude<GameId, 'none'>; label: string }> = [
  { id: 'fh6', label: 'FH6' },
  { id: 'fh5', label: 'FH5' },
  { id: 'acc', label: 'ACC' },
  { id: 'rl', label: 'Rocket League' }
];

export const SimulatorDrawer: React.FC<SimulatorDrawerProps> = ({ sim, onChange }) => {
  const update = (patch: Partial<SimulatorInput>) => onChange({ ...sim, ...patch });
  const isRl = sim.game === 'rl';

  return (
    <div className="cockpit-card rounded-2xl p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`h-8 w-8 rounded-lg flex items-center justify-center border ${
              sim.enabled
                ? 'bg-amberx-500/15 border-amberx-500/40 text-amberx-400'
                : 'bg-asphalt-800 border-asphalt-700 text-slate-400'
            }`}
          >
            <FlaskConical className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-bold text-slate-100">
                Live Telemetry Test Bench
              </span>
              {sim.enabled && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amberx-500/20 text-amberx-400 border border-amberx-500/40">
                  Simulating
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Preview playlist switching, hysteresis, and cooldowns without launching a game.
            </p>
          </div>
        </div>

        <button
          onClick={() => update({ enabled: !sim.enabled })}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition border ${
            sim.enabled
              ? 'bg-amberx-500 text-asphalt-950 border-amberx-400'
              : 'bg-asphalt-800 text-slate-300 border-asphalt-700 hover:border-slate-500 hover:text-white'
          }`}
        >
          <Power className="h-3.5 w-3.5" />
          {sim.enabled ? 'Stop Simulator' : 'Enable Simulator'}
        </button>
      </div>

      {sim.enabled && (
        <div className="mt-4 pt-4 border-t border-asphalt-700/80 space-y-4">
          {/* Game Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="micro-label mr-1">Simulated Game:</span>
            {SIM_GAMES.map((g) => (
              <button
                key={g.id}
                onClick={() =>
                  update({
                    game: g.id,
                    sessionType: g.id === 'rl' ? 'rl_match' : 'freeroam',
                    inMenuOrPaused: false,
                    inPitLane: false
                  })
                }
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition border ${
                  sim.game === g.id
                    ? 'bg-ember-500/20 text-ember-400 border-ember-500/50'
                    : 'bg-asphalt-900 text-slate-400 border-asphalt-700 hover:text-slate-200'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          {isRl ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="micro-label mr-1">RL Activity:</span>
              {(
                [
                  { id: 'rl_menu', label: 'Main Menu / Lobby' },
                  { id: 'rl_freeplay', label: 'Free Play / Training' },
                  { id: 'rl_match', label: 'Online Match' },
                  { id: 'rl_replay', label: 'Replay Viewer' }
                ] as Array<{ id: SessionType; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => update({ sessionType: m.id, inMenuOrPaused: m.id === 'rl_menu' })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition border ${
                    sim.sessionType === m.id
                      ? 'bg-purple-500/20 text-purple-300 border-purple-500/50'
                      : 'bg-asphalt-900 text-slate-400 border-asphalt-700 hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Speed slider */}
              <div className="cockpit-well rounded-xl p-3">
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="micro-label">Speed</span>
                  <span className="font-mono font-bold text-slate-200 tabular-nums">
                    {sim.speedKmh} km/h
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={350}
                  value={sim.speedKmh}
                  onChange={(e) => {
                    const spd = Number(e.target.value);
                    update({
                      speedKmh: spd,
                      rpm: Math.min(8900, Math.round(1400 + spd * 22)),
                      gear: spd === 0 ? 0 : Math.min(7, Math.max(1, Math.ceil(spd / 50)))
                    });
                  }}
                  className="telemetry-slider w-full"
                />
              </div>

              {/* Drift slider */}
              <div className="cockpit-well rounded-xl p-3">
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="micro-label">Drift Intensity</span>
                  <span className="font-mono font-bold text-orange-300 tabular-nums">
                    {Math.round(sim.driftScore * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(sim.driftScore * 100)}
                  onChange={(e) => update({ driftScore: Number(e.target.value) / 100 })}
                  className="telemetry-slider w-full"
                />
              </div>

              {/* Rain slider */}
              <div className="cockpit-well rounded-xl p-3">
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="micro-label">Weather / Rain</span>
                  <span className="font-mono font-bold text-indigo-300">
                    {['Dry', 'Drizzle', 'Light', 'Medium', 'Heavy', 'Storm'][sim.rainLevel]}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  value={sim.rainLevel}
                  onChange={(e) => update({ rainLevel: Number(e.target.value) })}
                  className="telemetry-slider w-full"
                />
              </div>

              {/* Quick State Toggles */}
              <div className="md:col-span-3 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => update({ inMenuOrPaused: !sim.inMenuOrPaused })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    sim.inMenuOrPaused
                      ? 'bg-slate-200 text-asphalt-950 border-white'
                      : 'bg-asphalt-900 text-slate-300 border-asphalt-700 hover:border-slate-500'
                  }`}
                >
                  {sim.inMenuOrPaused ? 'In Menus: ON' : 'Menus / Paused'}
                </button>

                {sim.game === 'acc' && (
                  <button
                    onClick={() => update({ inPitLane: !sim.inPitLane })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      sim.inPitLane
                        ? 'bg-yellow-400 text-asphalt-950 border-yellow-300'
                        : 'bg-asphalt-900 text-slate-300 border-asphalt-700 hover:border-yellow-500/50'
                    }`}
                  >
                    {sim.inPitLane ? 'Pit Lane: ON' : 'Pit Lane'}
                  </button>
                )}

                <select
                  value={sim.sessionType}
                  onChange={(e) => update({ sessionType: e.target.value as SessionType })}
                  className="bg-asphalt-900 border border-asphalt-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
                >
                  <option value="freeroam">Session: Free Roam</option>
                  <option value="practice">Session: Practice</option>
                  <option value="qualifying">Session: Qualifying</option>
                  <option value="race">Session: Race</option>
                </select>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
