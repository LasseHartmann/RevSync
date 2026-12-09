import React, { useEffect, useState } from 'react';
import {
  Disc3,
  Gauge,
  Pause,
  Play,
  Settings as SettingsIcon,
  Sliders
} from 'lucide-react';
import { createDefaultConfig } from '@shared/defaults';
import { createEmptyTelemetryFrame } from '@shared/helpers';
import {
  GAME_SHORT_LABELS,
  type AppConfig,
  type DrivingStateId,
  type GlobalSettings,
  type LiveAppSnapshot,
  type ProfileScope,
  type SimulatorInput,
  type SpotifyPlaylistSummary,
  type StateRule
} from '@shared/types';
import { RevSyncLogo } from './components/RevSyncLogo';
import { DashboardPage } from './pages/DashboardPage';
import { RulesPage } from './pages/RulesPage';
import { SpotifyPage } from './pages/SpotifyPage';
import { SettingsPage } from './pages/SettingsPage';

type TabId = 'dashboard' | 'rules' | 'spotify' | 'settings';

const INITIAL_SIM: SimulatorInput = {
  enabled: false,
  game: 'fh6',
  inMenuOrPaused: false,
  speedKmh: 120,
  rpm: 4600,
  gear: 4,
  driftScore: 0,
  sessionType: 'freeroam',
  inPitLane: false,
  rainLevel: 0
};

const INITIAL_SNAPSHOT: LiveAppSnapshot = {
  telemetry: createEmptyTelemetryFrame('none'),
  engine: {
    activeGame: 'none',
    activeState: 'idle',
    activeStateLabel: 'Standby',
    activeAccentColor: '#64748B',
    activeRuleId: null,
    autoAdaptEnabled: true,
    manualOverrideState: null,
    cooldownRemainingMs: 0,
    cooldownTotalMs: 25000,
    pending: null,
    lastSwitchAtMs: null,
    lastActionSummary: 'Waiting for a supported game...'
  },
  spotify: {
    connected: false,
    userDisplayName: null,
    userProduct: null,
    isPlaying: false,
    trackName: null,
    artistName: null,
    albumArtUrl: null,
    contextUri: null,
    volumePercent: null,
    activeDevice: null,
    devices: [],
    lastError: null
  },
  diagnostics: {
    detectedProcess: null,
    forzaPacketsReceived: 0,
    forzaLastPacketMs: null,
    accSharedMemoryConnected: false,
    accPacketId: 0,
    rlLogFileFound: false,
    rlLogPathResolved: '',
    rlRecentLines: [],
    simulatorActive: false
  }
};

export default function App() {
  const [tab, setTab] = useState<TabId>('dashboard');
  const [config, setConfig] = useState<AppConfig>(() => createDefaultConfig());
  const [snapshot, setSnapshot] = useState<LiveAppSnapshot>(INITIAL_SNAPSHOT);
  const [sim, setSim] = useState<SimulatorInput>(INITIAL_SIM);
  const [playlists, setPlaylists] = useState<SpotifyPlaylistSummary[]>([]);
  const [playlistsLoading, setPlaylistsLoading] = useState(false);

  const loadPlaylists = async () => {
    setPlaylistsLoading(true);
    try {
      const res = await window.revsync.spotifyGetPlaylists();
      if (res.ok) {
        setPlaylists(res.playlists);
      }
    } finally {
      setPlaylistsLoading(false);
    }
  };

  useEffect(() => {
    void window.revsync.getConfig().then((cfg) => setConfig(cfg));
    void window.revsync.getLiveSnapshot().then((snap) => {
      if (snap) {
        setSnapshot(snap);
        if (snap.spotify.connected) {
          void loadPlaylists();
        }
      }
    });

    const unsub = window.revsync.onLiveSnapshot((nextSnap) => {
      setSnapshot(nextSnap);
    });
    return unsub;
  }, []);

  const handleUpdateSettings = async (patch: Partial<GlobalSettings>) => {
    const updated = await window.revsync.updateSettings(patch);
    setConfig(updated);
  };

  const handleSaveProfile = async (
    scope: ProfileScope,
    useGlobalRacing: boolean,
    rules: StateRule[]
  ) => {
    const updated = await window.revsync.updateProfile(scope, useGlobalRacing, rules);
    setConfig(updated);
  };

  const handleResetDefaults = async () => {
    const reset = await window.revsync.resetConfig();
    setConfig(reset);
  };

  const handleSimChange = (next: SimulatorInput) => {
    setSim(next);
    void window.revsync.setSimulator(next);
  };

  const handleToggleAutoAdapt = async () => {
    const updated = await window.revsync.toggleAutoAdapt(!config.settings.autoAdaptEnabled);
    setConfig(updated);
  };

  const handleSetOverride = (state: DrivingStateId | null) => {
    void window.revsync.setManualOverride(state);
  };

  const handleSelectDevice = async (deviceId: string | null) => {
    const updated = await window.revsync.spotifySetDevice(deviceId);
    setConfig(updated);
  };

  const activeGame = snapshot.telemetry.game;
  const gameRunning = activeGame !== 'none';

  const navItems: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <Gauge className="h-4 w-4" /> },
    { id: 'rules', label: 'Rules & Modes', icon: <Sliders className="h-4 w-4" /> },
    { id: 'spotify', label: 'Spotify', icon: <Disc3 className="h-4 w-4" /> },
    { id: 'settings', label: 'Settings', icon: <SettingsIcon className="h-4 w-4" /> }
  ];

  return (
    <div className="h-screen w-screen flex flex-col carbon-bg text-slate-100 select-none overflow-hidden">
      {/* Integrated Frameless Dark Titlebar (40px, matches native Windows overlay controls) */}
      <header className="h-10 shrink-0 px-4 border-b border-asphalt-700/80 bg-asphalt-950/90 flex items-center justify-between app-drag pr-36">
        <div className="flex items-center gap-3 app-no-drag">
          <span className="font-display text-xs font-extrabold tracking-[0.14em] text-slate-200">
            REV<span className="text-ember-500">SYNC</span>
          </span>
          <span className="h-3.5 w-[1px] bg-asphalt-700" />
          {/* Detected Game Pill */}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-asphalt-800 border border-asphalt-700 text-[11px] font-semibold">
            <span
              className={`h-2 w-2 rounded-full ${
                gameRunning ? 'bg-signal-500 shadow-glowGreen' : 'bg-slate-600'
              }`}
            />
            <span className={gameRunning ? 'text-white' : 'text-slate-400'}>
              {GAME_SHORT_LABELS[activeGame]}
            </span>
            {snapshot.diagnostics.simulatorActive && (
              <span className="text-[9px] font-mono uppercase text-amberx-400 ml-0.5">SIM</span>
            )}
          </div>

          {/* Active Mode Pill */}
          <div
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
            style={{
              backgroundColor: `${snapshot.engine.activeAccentColor}18`,
              borderColor: `${snapshot.engine.activeAccentColor}55`,
              color: '#F8FAFC'
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: snapshot.engine.activeAccentColor }}
            />
            {snapshot.engine.activeStateLabel}
          </div>
        </div>

        {/* Master Auto-Adapt Toggle */}
        <div className="flex items-center gap-2 app-no-drag">
          <button
            onClick={() => void handleToggleAutoAdapt()}
            className={`px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border transition ${
              config.settings.autoAdaptEnabled
                ? 'bg-signal-500/15 border-signal-500/50 text-signal-400 hover:bg-signal-500/25'
                : 'bg-asphalt-800 border-asphalt-600 text-slate-400 hover:text-white'
            }`}
          >
            {config.settings.autoAdaptEnabled ? (
              <>
                <Pause className="h-3 w-3" />
                Auto-Adapt ON
              </>
            ) : (
              <>
                <Play className="h-3 w-3" />
                Auto-Adapt PAUSED
              </>
            )}
          </button>
        </div>
      </header>

      {/* Body Shell: Left Sidebar + Main Scrollable Viewport */}
      <div className="flex-1 flex min-h-0">
        {/* Left Navigation Rail */}
        <aside className="w-56 shrink-0 border-r border-asphalt-700/80 bg-asphalt-950/75 p-4 flex flex-col justify-between">
          <div className="space-y-6">
            <RevSyncLogo />

            <nav className="space-y-1">
              {navItems.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setTab(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition border ${
                      active
                        ? 'bg-asphalt-800 text-white border-asphalt-600 shadow-cockpit'
                        : 'bg-transparent text-slate-400 border-transparent hover:text-slate-100 hover:bg-asphalt-850'
                    }`}
                  >
                    <span className={active ? 'text-ember-500' : 'text-slate-500'}>
                      {item.icon}
                    </span>
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Sidebar Footer: Spotify Quick Status */}
          <button
            onClick={() => setTab('spotify')}
            className="cockpit-well rounded-xl p-3 text-left hover:border-asphalt-600 transition"
          >
            <div className="flex items-center justify-between">
              <span className="micro-label">Spotify</span>
              <span
                className={`h-2 w-2 rounded-full ${
                  snapshot.spotify.connected ? 'bg-signal-500' : 'bg-slate-600'
                }`}
              />
            </div>
            <div className="text-xs font-bold text-slate-200 truncate mt-1">
              {snapshot.spotify.connected
                ? snapshot.spotify.userDisplayName ?? 'Connected'
                : 'Not Linked'}
            </div>
            <div className="text-[10px] text-slate-500 truncate mt-0.5">
              {snapshot.spotify.connected
                ? snapshot.spotify.activeDevice?.name ?? 'Open Spotify on PC'
                : 'Click to connect Premium'}
            </div>
          </button>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-6xl mx-auto">
            {tab === 'dashboard' && (
              <DashboardPage
                config={config}
                snapshot={snapshot}
                sim={sim}
                onSimChange={handleSimChange}
                onSelectDevice={(id) => void handleSelectDevice(id)}
                onRefreshSpotify={() => void window.revsync.spotifyRefreshState()}
                onSetOverride={handleSetOverride}
                onNavigate={setTab}
              />
            )}
            {tab === 'rules' && (
              <RulesPage
                config={config}
                playlists={playlists}
                playlistsLoading={playlistsLoading}
                spotifyConnected={snapshot.spotify.connected}
                onRefreshPlaylists={() => void loadPlaylists()}
                onSaveProfile={(scope, inherit, rules) =>
                  void handleSaveProfile(scope, inherit, rules)
                }
                onTestRule={async (rule) => {
                  await window.revsync.spotifyTestRule(rule);
                }}
              />
            )}
            {tab === 'spotify' && (
              <SpotifyPage
                config={config}
                spotify={snapshot.spotify}
                playlistCount={playlists.length}
                onUpdateSettings={(patch) => void handleUpdateSettings(patch)}
                onConnect={() => window.revsync.spotifyConnect()}
                onDisconnect={() => window.revsync.spotifyDisconnect()}
                onRefreshState={() => void window.revsync.spotifyRefreshState()}
                onRefreshPlaylists={() => void loadPlaylists()}
                onSelectDevice={(id) => void handleSelectDevice(id)}
              />
            )}
            {tab === 'settings' && (
              <SettingsPage
                config={config}
                diagnostics={snapshot.diagnostics}
                onUpdateSettings={(patch) => void handleUpdateSettings(patch)}
                onResetDefaults={() => void handleResetDefaults()}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
