import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Disc3,
  Play,
  Volume2
} from 'lucide-react';
import { formatSpeed } from '@shared/helpers';
import type {
  AppConfig,
  PlaylistPlayMode,
  ProfileScope,
  SpotifyPlaylistSummary,
  StateRule
} from '@shared/types';
import { PlaylistPickerModal } from '../components/PlaylistPickerModal';

interface RulesPageProps {
  config: AppConfig;
  playlists: SpotifyPlaylistSummary[];
  playlistsLoading: boolean;
  spotifyConnected: boolean;
  onRefreshPlaylists: () => void;
  onSaveProfile: (scope: ProfileScope, useGlobalRacing: boolean, rules: StateRule[]) => void;
  onTestRule: (rule: StateRule) => Promise<void>;
}

const SCOPE_TABS: Array<{ id: ProfileScope; label: string; subtitle: string }> = [
  { id: 'global_racing', label: 'Global Racing', subtitle: 'Shared defaults for FH5, FH6 & ACC' },
  { id: 'fh5', label: 'Forza Horizon 5', subtitle: 'Steam · UDP Data Out' },
  { id: 'fh6', label: 'Forza Horizon 6', subtitle: 'Steam · UDP Data Out' },
  { id: 'acc', label: 'ACC', subtitle: 'Shared Memory (Pit, Weather, Session)' },
  { id: 'rl', label: 'Rocket League', subtitle: 'Epic Games · EAC-Safe Launch.log + Hotkey' }
];

export const RulesPage: React.FC<RulesPageProps> = ({
  config,
  playlists,
  playlistsLoading,
  spotifyConnected,
  onRefreshPlaylists,
  onSaveProfile,
  onTestRule
}) => {
  const [scope, setScope] = useState<ProfileScope>('global_racing');
  const [expandedRuleId, setExpandedRuleId] = useState<string | null>('high_speed');
  const [pickerRule, setPickerRule] = useState<StateRule | null>(null);
  const [testingRuleId, setTestingRuleId] = useState<string | null>(null);

  const profile = config.profiles[scope];
  const isGameWithGlobalToggle = scope === 'fh5' || scope === 'fh6' || scope === 'acc';
  const effectiveRules =
    isGameWithGlobalToggle && profile.useGlobalRacing
      ? config.profiles.global_racing.rules
      : profile.rules;

  const sortedRules = [...effectiveRules].sort((a, b) => b.priority - a.priority);
  const readOnlyInherited = isGameWithGlobalToggle && profile.useGlobalRacing;

  const commitRules = (nextRules: StateRule[]) => {
    onSaveProfile(scope, false, nextRules);
  };

  const updateRule = (ruleId: string, updater: (r: StateRule) => StateRule) => {
    const next = sortedRules.map((r) => (r.id === ruleId ? updater(r) : r));
    commitRules(next);
  };

  const movePriority = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sortedRules.length) return;
    const swapped = [...sortedRules];
    const tmp = swapped[index];
    swapped[index] = swapped[targetIdx];
    swapped[targetIdx] = tmp;
    // Re-assign descending priorities cleanly
    const reindexed = swapped.map((r, i) => ({
      ...r,
      priority: (swapped.length - i) * 10
    }));
    commitRules(reindexed);
  };

  const handleToggleInherit = (inherit: boolean) => {
    const nextRules = inherit ? profile.rules : structuredClone(config.profiles.global_racing.rules);
    onSaveProfile(scope, inherit, nextRules);
  };

  const handleTest = async (rule: StateRule) => {
    setTestingRuleId(rule.id);
    try {
      await onTestRule(rule);
    } finally {
      setTimeout(() => setTestingRuleId(null), 500);
    }
  };

  const speedUnit = config.settings.speedUnit;
  const unitLabel = speedUnit === 'mph' ? 'mph' : 'km/h';

  return (
    <div className="space-y-5">
      {/* Header + Scope Tabs */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="micro-label">Adaptive Music Matrix</div>
          <h1 className="font-display text-2xl font-extrabold text-white mt-0.5">
            Driving States &amp; Playlists
          </h1>
        </div>
        <div className="text-xs text-slate-400">
          Higher-ranked rules take priority when multiple states overlap.
        </div>
      </div>

      {/* Game Tabs */}
      <div className="flex flex-wrap gap-2">
        {SCOPE_TABS.map((tab) => {
          const active = scope === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setScope(tab.id);
                setExpandedRuleId(null);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition border ${
                active
                  ? 'bg-ember-500/15 border-ember-500/60 text-white shadow-glowRed'
                  : 'bg-asphalt-800/80 border-asphalt-700 text-slate-400 hover:text-slate-200 hover:border-asphalt-600'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Per-Game Global Override Banner */}
      {isGameWithGlobalToggle && (
        <div className="cockpit-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-slate-100">
              {profile.useGlobalRacing
                ? 'Using Global Racing Profile'
                : `Custom Rules Enabled for ${SCOPE_TABS.find((t) => t.id === scope)?.label}`}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {profile.useGlobalRacing
                ? 'Changes made in Global Racing apply automatically here. Switch to Custom to override.'
                : 'These rules override Global Racing exclusively for this game.'}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleToggleInherit(!profile.useGlobalRacing)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                profile.useGlobalRacing
                  ? 'bg-ember-500 text-white border-ember-400'
                  : 'bg-asphalt-800 text-slate-300 border-asphalt-700 hover:text-white'
              }`}
            >
              {profile.useGlobalRacing ? 'Customize This Game' : 'Revert to Global Racing'}
            </button>
          </div>
        </div>
      )}

      {/* Priority Rule Cards */}
      <div className="space-y-3">
        {sortedRules.map((rule, idx) => {
          const isExpanded = expandedRuleId === rule.id;
          const minSpeedKmh = rule.conditions.minSpeedKmh ?? 200;
          const exitSpeedKmh = Math.max(0, minSpeedKmh - config.settings.speedHysteresisKmh);

          return (
            <div
              key={rule.id}
              className={`cockpit-card rounded-2xl transition overflow-hidden ${
                !rule.enabled ? 'opacity-55' : ''
              }`}
            >
              {/* Compact Row */}
              <div className="p-4 flex items-center gap-3">
                {/* Priority Reorder */}
                <div className="flex flex-col gap-0.5">
                  <button
                    disabled={readOnlyInherited || idx === 0}
                    onClick={() => movePriority(idx, -1)}
                    title="Increase priority"
                    className="p-0.5 rounded text-slate-500 hover:text-white disabled:opacity-25 transition"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    disabled={readOnlyInherited || idx === sortedRules.length - 1}
                    onClick={() => movePriority(idx, 1)}
                    title="Decrease priority"
                    className="p-0.5 rounded text-slate-500 hover:text-white disabled:opacity-25 transition"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Color Dot */}
                <div
                  className="h-3 w-3 rounded-full shrink-0"
                  style={{
                    backgroundColor: rule.accentColor,
                    boxShadow: `0 0 10px ${rule.accentColor}`
                  }}
                />

                {/* Title & Summary */}
                <button
                  onClick={() => setExpandedRuleId(isExpanded ? null : rule.id)}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-display font-bold text-sm text-white truncate">
                      {rule.label}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">#{idx + 1}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <Disc3 className="h-3 w-3 text-signal-400" />
                      {rule.playlistName ?? 'Volume Only (keep playlist)'}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Volume2 className="h-3 w-3 text-slate-400" />
                      {rule.volumePercent !== null ? `${rule.volumePercent}%` : 'Unchanged'}
                    </span>
                    <span className="font-mono text-slate-500">Hold {rule.sustainSeconds}s</span>
                    {rule.id === 'high_speed' && (
                      <span className="font-mono text-ember-400">
                        ≥ {formatSpeed(minSpeedKmh, speedUnit)} {unitLabel}
                      </span>
                    )}
                  </div>
                </button>

                {/* Quick Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  {spotifyConnected && (
                    <button
                      onClick={() => void handleTest(rule)}
                      title="Preview this rule on Spotify now"
                      className="px-2.5 py-1.5 rounded-lg bg-asphalt-800 border border-asphalt-700 hover:border-signal-500/60 text-[11px] font-semibold text-slate-300 hover:text-signal-400 flex items-center gap-1 transition"
                    >
                      <Play className="h-3 w-3" />
                      {testingRuleId === rule.id ? 'Sent' : 'Test'}
                    </button>
                  )}

                  {/* Enable Toggle */}
                  <button
                    disabled={readOnlyInherited}
                    onClick={() => updateRule(rule.id, (r) => ({ ...r, enabled: !r.enabled }))}
                    className={`w-10 h-5 rounded-full transition relative disabled:opacity-40 ${
                      rule.enabled ? 'bg-signal-500' : 'bg-asphalt-700'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                        rule.enabled ? 'left-5' : 'left-0.5'
                      }`}
                    />
                  </button>

                  <button
                    onClick={() => setExpandedRuleId(isExpanded ? null : rule.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white transition"
                  >
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Expanded Editor */}
              {isExpanded && (
                <div className="px-5 pb-5 pt-3 border-t border-asphalt-700/70 bg-asphalt-950/35 space-y-4">
                  <p className="text-xs text-slate-400">{rule.description}</p>

                  {readOnlyInherited && (
                    <div className="text-[11px] text-amberx-400 bg-amberx-500/10 border border-amberx-500/30 rounded-lg px-3 py-2">
                      Inherited from Global Racing. Switch to the <strong>Global Racing</strong> tab
                      or click <strong>Customize This Game</strong> above to edit.
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Spotify Playlist Picker */}
                    <div className="cockpit-well rounded-xl p-3.5 space-y-2.5">
                      <div className="micro-label">Assigned Spotify Playlist</div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {rule.playlistImage ? (
                            <img
                              src={rule.playlistImage}
                              alt=""
                              className="h-9 w-9 rounded-lg object-cover border border-asphalt-700 shrink-0"
                            />
                          ) : (
                            <div className="h-9 w-9 rounded-lg bg-asphalt-800 border border-asphalt-700 flex items-center justify-center text-signal-400 shrink-0">
                              {rule.playlistUri ? (
                                <Disc3 className="h-4 w-4" />
                              ) : (
                                <Volume2 className="h-4 w-4" />
                              )}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {rule.playlistName ?? 'Volume Only'}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {rule.playlistUri ?? 'Keeps current song playing'}
                            </div>
                          </div>
                        </div>

                        <button
                          disabled={readOnlyInherited}
                          onClick={() => {
                            if (playlists.length === 0 && spotifyConnected) {
                              onRefreshPlaylists();
                            }
                            setPickerRule(rule);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-asphalt-800 border border-asphalt-600 hover:border-signal-500 text-xs font-semibold text-white transition disabled:opacity-40 shrink-0"
                        >
                          Choose
                        </button>
                      </div>

                      {/* Track Return Mode */}
                      {rule.playlistUri && (
                        <div className="pt-2 border-t border-asphalt-700/60">
                          <div className="micro-label mb-1.5">When Switching to This Playlist</div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                { id: 'random', label: 'Pick Random' },
                                { id: 'resume', label: 'Resume' },
                                { id: 'start', label: 'Track #1' }
                              ] as Array<{ id: PlaylistPlayMode; label: string }>
                            ).map((mode) => (
                              <button
                                key={mode.id}
                                disabled={readOnlyInherited}
                                onClick={() =>
                                  updateRule(rule.id, (r) => ({ ...r, playMode: mode.id }))
                                }
                                className={`py-1.5 rounded-lg text-[11px] font-semibold border transition disabled:opacity-40 ${
                                  rule.playMode === mode.id
                                    ? 'bg-signal-500/20 border-signal-500/50 text-signal-400'
                                    : 'bg-asphalt-900 border-asphalt-700 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {mode.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Volume & Sustain Timing */}
                    <div className="cockpit-well rounded-xl p-3.5 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="micro-label">Volume Target</span>
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={readOnlyInherited}
                            checked={rule.volumePercent !== null}
                            onChange={(e) =>
                              updateRule(rule.id, (r) => ({
                                ...r,
                                volumePercent: e.target.checked ? 75 : null
                              }))
                            }
                            className="accent-signal-500"
                          />
                          Adjust Volume
                        </label>
                      </div>

                      {rule.volumePercent !== null && (
                        <div className="flex items-center gap-3">
                          <input
                            type="range"
                            disabled={readOnlyInherited}
                            min={0}
                            max={100}
                            value={rule.volumePercent}
                            onChange={(e) =>
                              updateRule(rule.id, (r) => ({
                                ...r,
                                volumePercent: Number(e.target.value)
                              }))
                            }
                            className="telemetry-slider slider-green flex-1"
                          />
                          <span className="font-mono text-xs font-bold text-signal-400 tabular-nums w-9 text-right">
                            {rule.volumePercent}%
                          </span>
                        </div>
                      )}

                      <div className="pt-2 border-t border-asphalt-700/60 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="micro-label">Sustain Delay Before Switching</span>
                          <span className="font-mono text-xs font-bold text-slate-200 tabular-nums">
                            {rule.sustainSeconds.toFixed(1)}s
                          </span>
                        </div>
                        <input
                          type="range"
                          disabled={readOnlyInherited}
                          min={0.5}
                          max={12}
                          step={0.5}
                          value={rule.sustainSeconds}
                          onChange={(e) =>
                            updateRule(rule.id, (r) => ({
                              ...r,
                              sustainSeconds: Number(e.target.value)
                            }))
                          }
                          className="telemetry-slider w-full"
                        />
                      </div>
                    </div>

                    {/* State-Specific Thresholds */}
                    {rule.id === 'high_speed' && (
                      <div className="md:col-span-2 cockpit-well rounded-xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="micro-label">High-Speed Activation Threshold</span>
                          <span className="font-mono text-xs font-bold text-ember-400 tabular-nums">
                            Enters ≥ {formatSpeed(minSpeedKmh, speedUnit)} {unitLabel} · Exits &lt;{' '}
                            {formatSpeed(exitSpeedKmh, speedUnit)} {unitLabel}
                          </span>
                        </div>
                        <input
                          type="range"
                          disabled={readOnlyInherited}
                          min={80}
                          max={320}
                          step={5}
                          value={minSpeedKmh}
                          onChange={(e) =>
                            updateRule(rule.id, (r) => ({
                              ...r,
                              conditions: { ...r.conditions, minSpeedKmh: Number(e.target.value) }
                            }))
                          }
                          className="telemetry-slider w-full"
                        />
                      </div>
                    )}

                    {rule.id === 'drifting' && (
                      <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 cockpit-well rounded-xl p-3.5">
                        <div>
                          <div className="flex justify-between mb-1">
                            <span className="micro-label">Drift Sensitivity</span>
                            <span className="font-mono text-xs font-bold text-orange-400">
                              {Math.round((rule.conditions.minDriftScore ?? 0.48) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            disabled={readOnlyInherited}
                            min={25}
                            max={85}
                            value={Math.round((rule.conditions.minDriftScore ?? 0.48) * 100)}
                            onChange={(e) =>
                              updateRule(rule.id, (r) => ({
                                ...r,
                                conditions: {
                                  ...r.conditions,
                                  minDriftScore: Number(e.target.value) / 100
                                }
                              }))
                            }
                            className="telemetry-slider w-full"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between mb-1">
                            <span className="micro-label">Minimum Drift Speed</span>
                            <span className="font-mono text-xs font-bold text-slate-200">
                              {formatSpeed(rule.conditions.minDriftSpeedKmh ?? 40, speedUnit)}{' '}
                              {unitLabel}
                            </span>
                          </div>
                          <input
                            type="range"
                            disabled={readOnlyInherited}
                            min={20}
                            max={120}
                            step={5}
                            value={rule.conditions.minDriftSpeedKmh ?? 40}
                            onChange={(e) =>
                              updateRule(rule.id, (r) => ({
                                ...r,
                                conditions: {
                                  ...r.conditions,
                                  minDriftSpeedKmh: Number(e.target.value)
                                }
                              }))
                            }
                            className="telemetry-slider w-full"
                          />
                        </div>
                      </div>
                    )}

                    {rule.id === 'weather_rain' && (
                      <div className="md:col-span-2 cockpit-well rounded-xl p-3.5 flex items-center justify-between gap-4">
                        <div>
                          <div className="micro-label">Minimum Rain Intensity (ACC / Wet Track)</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            Choose how heavy rain must be before triggering this soundtrack.
                          </div>
                        </div>
                        <select
                          disabled={readOnlyInherited}
                          value={rule.conditions.minRainLevel ?? 2}
                          onChange={(e) =>
                            updateRule(rule.id, (r) => ({
                              ...r,
                              conditions: { ...r.conditions, minRainLevel: Number(e.target.value) }
                            }))
                          }
                          className="bg-asphalt-900 border border-asphalt-700 rounded-lg px-3 py-1.5 text-xs text-slate-200"
                        >
                          <option value={1}>Drizzle (Level 1+)</option>
                          <option value={2}>Light Rain (Level 2+)</option>
                          <option value={3}>Medium Rain (Level 3+)</option>
                          <option value={4}>Heavy Rain / Storm (Level 4+)</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Playlist Picker Modal */}
      <PlaylistPickerModal
        open={Boolean(pickerRule)}
        ruleLabel={pickerRule?.label ?? ''}
        currentUri={pickerRule?.playlistUri ?? null}
        playlists={playlists}
        loading={playlistsLoading}
        onRefresh={onRefreshPlaylists}
        onClose={() => setPickerRule(null)}
        onSelect={(uri, name, imageUrl) => {
          if (!pickerRule) return;
          updateRule(pickerRule.id, (r) => ({
            ...r,
            playlistUri: uri,
            playlistName: name,
            playlistImage: imageUrl ?? null
          }));
        }}
      />
    </div>
  );
};
